import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import {
  login as loginService,
  verify2FA as verify2FAService,
  activate2FA as activate2FAService,
  disable2FA as disable2FAService,
  getProfile,
  normalizeUser,
} from "../services/authServices";
import { disconnectSocket } from "../services/socketService";

const AuthContext = createContext(null);

/**
 * Decodifica el payload de un JWT y valida si ya expiró (exp * 1000 <= Date.now()).
 */
const isJwtExpired = (jwt) => {
  if (!jwt || typeof jwt !== "string") return true;
  const parts = jwt.split(".");
  if (parts.length !== 3) return true;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
};

/**
 * Hidrata la sesión inicial desde localStorage validando expiración del JWT
 * antes de renderizar dashboards protegidos.
 */
const readInitialSession = () => {
  const storedToken = localStorage.getItem("via_alerta_token");
  const storedUser = localStorage.getItem("via_alerta_user");

  if (!storedToken) {
    if (storedUser) {
      localStorage.removeItem("via_alerta_user");
    }
    return { token: null, user: null, notice: null };
  }

  if (isJwtExpired(storedToken)) {
    localStorage.removeItem("via_alerta_token");
    localStorage.removeItem("via_alerta_user");
    return {
      token: null,
      user: null,
      notice: "Tu sesión ha expirado. Inicia sesión nuevamente.",
    };
  }

  if (!storedUser) {
    localStorage.removeItem("via_alerta_token");
    return { token: null, user: null, notice: null };
  }

  try {
    return {
      token: storedToken,
      user: normalizeUser(JSON.parse(storedUser)),
      notice: null,
    };
  } catch {
    localStorage.removeItem("via_alerta_token");
    localStorage.removeItem("via_alerta_user");
    return { token: null, user: null, notice: null };
  }
};

export const AuthProvider = ({ children }) => {
  const [initialSession] = useState(() => readInitialSession());
  const [token, setToken] = useState(initialSession.token);
  const [user, setUser] = useState(initialSession.user);
  const [sessionNotice, setSessionNotice] = useState(initialSession.notice);
  const [tempToken, setTempToken] = useState(null);
  const [loading] = useState(false);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const logout = useCallback((notice = null) => {
    setToken(null);
    setUser(null);
    setTempToken(null);
    if (typeof notice === "string" && notice.trim()) {
      setSessionNotice(notice);
    }
    disconnectSocket();
    localStorage.removeItem("via_alerta_token");
    localStorage.removeItem("via_alerta_user");
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken = localStorage.getItem("via_alerta_token");
    if (!activeToken || isJwtExpired(activeToken)) return null;
    try {
      const freshUser = await getProfile();
      if (freshUser) {
        setUser(freshUser);
        localStorage.setItem("via_alerta_user", JSON.stringify(freshUser));
      }
      return freshUser;
    } catch (err) {
      console.warn(
        "No se pudo sincronizar el perfil con el servidor:",
        err.message,
      );
      return null;
    }
  }, []);

  // Sincronizar datos reales del usuario cuando hay sesión activa válida
  useEffect(() => {
    if (!token) return;
    let active = true;
    getProfile()
      .then((freshUser) => {
        if (active && freshUser) {
          setUser(freshUser);
          localStorage.setItem("via_alerta_user", JSON.stringify(freshUser));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  // Cierre limpio de sesión ante 401/403 (cuenta suspendida) o fallo de auth en Socket.IO
  useEffect(() => {
    const handleUnauthorized = (event) => {
      const reason =
        event?.detail?.reason ||
        "Tu sesión ha expirado. Inicia sesión nuevamente.";
      logout(reason);
    };
    window.addEventListener("via_alerta:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener(
        "via_alerta:unauthorized",
        handleUnauthorized,
      );
    };
  }, [logout]);

  const login = async (email, password) => {
    const result = await loginService(email, password);

    if (result.requiere2FA) {
      setTempToken(result.tokenTemporal);
      setSessionNotice(null);
      return { requiere2FA: true };
    }

    setToken(result.tokenAcceso);
    setUser(result.user);
    setTempToken(null);
    setSessionNotice(null);
    localStorage.setItem("via_alerta_token", result.tokenAcceso);
    localStorage.setItem("via_alerta_user", JSON.stringify(result.user));
    return result.user;
  };

  const completar2FA = async (codigo) => {
    if (!tempToken) {
      throw new Error(
        "No hay una sesión de verificación 2FA activa. Inicie sesión nuevamente.",
      );
    }

    const result = await verify2FAService(tempToken, codigo);
    setToken(result.tokenAcceso);
    setUser(result.user);
    setTempToken(null);
    setSessionNotice(null);
    localStorage.setItem("via_alerta_token", result.tokenAcceso);
    localStorage.setItem("via_alerta_user", JSON.stringify(result.user));
    return result.user;
  };

  const cancelar2FA = () => {
    setTempToken(null);
  };

  const marcar2FAActivo = useCallback(() => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, dos_pasos_activo: true };
      localStorage.setItem("via_alerta_user", JSON.stringify(updated));
      return updated;
    });
  }, []);

  const activar2FA = async (codigo) => {
    const result = await activate2FAService(codigo);
    marcar2FAActivo();
    return result;
  };

  const desactivar2FA = async (codigo) => {
    const result = await disable2FAService(codigo);
    setUser((prev) => {
      const actualizado = { ...prev, dos_pasos_activo: false };
      localStorage.setItem("via_alerta_user", JSON.stringify(actualizado));
      return actualizado;
    });
    return result;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        tempToken,
        isAuthenticated: Boolean(token && user),
        loading,
        sessionNotice,
        clearSessionNotice,
        login,
        completar2FA,
        cancelar2FA,
        logout,
        desactivar2FA,
        marcar2FAActivo,
        activar2FA,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe ser utilizado dentro de un AuthProvider");
  }
  return context;
};
