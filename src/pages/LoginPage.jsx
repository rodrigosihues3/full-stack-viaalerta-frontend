import { useState, useRef, useEffect, useId } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  registerCitizen,
  consultarDniDecolecta,
} from "../services/authServices";
import {
  ShieldAlert,
  Lock,
  UserCheck,
  AlertCircle,
  Loader2,
  Mail,
  UserRound,
  BadgeCheck,
  KeyRound,
  ArrowLeft,
  Search,
  XCircle,
  Eye,
  EyeOff,
  Check,
} from "lucide-react";

const isRouteAllowedForRole = (role, pathname) => {
  if (!pathname || pathname === "/login") return false;
  if (role === "SUPER_ADMIN") {
    return pathname === "/admin/dashboard" || pathname.startsWith("/admin/");
  }
  if (role === "OPERADOR_ENTIDAD") {
    return (
      pathname === "/entidad/dashboard" || pathname.startsWith("/entidad/")
    );
  }
  return (
    pathname === "/" ||
    (!pathname.startsWith("/admin") && !pathname.startsWith("/entidad"))
  );
};

const getPasswordChecks = (pass) => ({
  minLength: pass.length >= 8,
  uppercase: /[A-Z]/.test(pass),
  number: /[0-9]/.test(pass),
  symbol: /[!@#$%^&*(),.?":{}|<>_-]/.test(pass),
});

const isPasswordStrong = (pass) => {
  const checks = getPasswordChecks(pass);
  return checks.minLength && checks.uppercase && checks.number && checks.symbol;
};

export const LoginPage = () => {
  const [mode, setMode] = useState("login"); // "login" | "register" | "2fa"
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  const [registration, setRegistration] = useState({
    dni: "",
    name: "",
    nombres: "",
    apellidos: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [touchedFields, setTouchedFields] = useState({
    dni: false,
    name: false,
    email: false,
    password: false,
    confirmPassword: false,
  });
  const [isDniSearching, setIsDniSearching] = useState(false);
  const [dniNotFound, setDniNotFound] = useState(false);
  const [isNameAutoFilled, setIsNameAutoFilled] = useState(false);

  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const contentRef = useRef(null);
  const [containerHeight, setContainerHeight] = useState("auto");

  const { login, completar2FA, cancelar2FA, sessionNotice, clearSessionNotice } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const syncHeight = () => {
      setContainerHeight(`${el.scrollHeight}px`);
    };

    syncHeight();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [
    mode,
    dniNotFound,
    touchedFields,
    registration.name,
    registration.password,
    isPasswordFocused,
    error,
    sessionNotice,
  ]);

  const markTouched = (field) => {
    setTouchedFields((prev) =>
      prev[field] ? prev : { ...prev, [field]: true }
    );
  };

  const passwordChecks = getPasswordChecks(registration.password);
  const allPasswordRulesMet =
    passwordChecks.minLength &&
    passwordChecks.uppercase &&
    passwordChecks.number &&
    passwordChecks.symbol;

  const showPasswordHint =
    (isPasswordFocused || registration.password.length > 0) &&
    !allPasswordRulesMet;

  const validations = {
    dni: /^\d{8}$/.test(registration.dni) && isNameAutoFilled && !dniNotFound,
    name: isNameAutoFilled && registration.name.trim().length >= 3,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registration.email),
    password: isPasswordStrong(registration.password),
    confirmPassword:
      registration.confirmPassword.length > 0 &&
      registration.confirmPassword === registration.password,
  };

  const getValidationMessage = (field) => {
    if (!touchedFields[field] || validations[field]) return null;

    switch (field) {
      case "dni":
        if (dniNotFound) {
          return "No se encontró el DNI en RENIEC. Verifique los 8 dígitos.";
        }
        if (!/^\d{8}$/.test(registration.dni)) {
          return "Debe contener 8 dígitos numéricos.";
        }
        return null;
      case "name":
        return null;
      case "email":
        return "Ingrese un correo válido (ej. usuario@correo.pe).";
      case "password":
        if (!registration.password) {
          return "Ingrese una contraseña.";
        }
        return null;
      case "confirmPassword":
        if (!registration.confirmPassword) {
          return "Confirme su contraseña.";
        }
        return "Las contraseñas no coinciden.";
      default:
        return null;
    }
  };

  const ejecutarBusquedaDni = async (dniValue) => {
    const targetDni = dniValue || registration.dni;
    if (!targetDni || targetDni.length !== 8 || isDniSearching) return;

    setIsDniSearching(true);
    setDniNotFound(false);

    try {
      const res = await consultarDniDecolecta(targetDni);
      const nombreCompleto =
        [res?.nombres, res?.apellidos].filter(Boolean).join(" ").trim() ||
        res?.nombreCompleto ||
        res?.nombres ||
        "";

      if (res && nombreCompleto) {
        setRegistration((prev) => ({
          ...prev,
          dni: targetDni,
          name: nombreCompleto,
          nombres: (res.nombres || "").trim(),
          apellidos: (res.apellidos || "").trim(),
        }));
        setIsNameAutoFilled(true);
        markTouched("dni");
        markTouched("name");
        setDniNotFound(false);
      } else {
        setRegistration((prev) => ({
          ...prev,
          name: "",
          nombres: "",
          apellidos: "",
        }));
        setDniNotFound(true);
        setIsNameAutoFilled(false);
        markTouched("dni");
      }
    } catch {
      setRegistration((prev) => ({
        ...prev,
        name: "",
        nombres: "",
        apellidos: "",
      }));
      setDniNotFound(true);
      setIsNameAutoFilled(false);
      markTouched("dni");
    } finally {
      setIsDniSearching(false);
    }
  };

  const handleDniChange = (val) => {
    const clean = val.replace(/\D/g, "").slice(0, 8);
    if (dniNotFound) {
      setDniNotFound(false);
    }
    if (clean.length > 0) {
      markTouched("dni");
    }
    setRegistration((prev) => ({
      ...prev,
      dni: clean,
      ...(clean !== prev.dni ? { name: "", nombres: "", apellidos: "" } : {}),
    }));
    if (isNameAutoFilled) {
      setIsNameAutoFilled(false);
    }
    if (clean.length === 8 && clean !== registration.dni) {
      ejecutarBusquedaDni(clean);
    }
  };

  const handleClearDniAutoFill = () => {
    setIsNameAutoFilled(false);
    setRegistration((prev) => ({
      ...prev,
      dni: "",
      name: "",
      nombres: "",
      apellidos: "",
    }));
    setDniNotFound(false);
    setTouchedFields((prev) => ({ ...prev, dni: false, name: false }));
  };

  const handleRedirectByRole = (user) => {
    const role = user?.role || user?.rol;
    const fromLocation = location.state?.from;
    const fromPathname = fromLocation?.pathname;

    if (fromPathname && isRouteAllowedForRole(role, fromPathname)) {
      const target = `${fromPathname}${fromLocation.search || ""}${fromLocation.hash || ""}`;
      navigate(target, { replace: true });
      return;
    }

    if (role === "SUPER_ADMIN") {
      navigate("/admin/dashboard", { replace: true });
    } else if (role === "OPERADOR_ENTIDAD") {
      navigate("/entidad/dashboard", { replace: true });
    } else {
      navigate("/", { replace: true });
    }
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
    clearSessionNotice?.();
    setDniNotFound(false);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setError(null);
    clearSessionNotice?.();
    if (!identifier || !password) {
      return setError("Todos los campos son obligatorios.");
    }

    try {
      setIsSubmitting(true);
      const res = await login(identifier, password);

      if (res?.requiere2FA) {
        setTwoFactorCode("");
        setMode("2fa");
      } else if (res) {
        handleRedirectByRole(res);
      }
    } catch (err) {
      setError(err.message || "Error al autenticar credenciales.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify2FA = async (event) => {
    event.preventDefault();
    setError(null);
    const cleanCode = twoFactorCode.trim();

    if (!cleanCode || cleanCode.length < 6) {
      return setError("Ingrese el código TOTP completo de 6 dígitos.");
    }

    try {
      setIsSubmitting(true);
      const user = await completar2FA(cleanCode);
      handleRedirectByRole(user);
    } catch (err) {
      setError(err.message || "Código 2FA incorrecto o expirado.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBackFrom2FA = () => {
    cancelar2FA();
    setTwoFactorCode("");
    setError(null);
    setMode("login");
  };

  const handleRegistration = async (event) => {
    event.preventDefault();
    setError(null);

    setTouchedFields({
      dni: true,
      name: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (!/^\d{8}$/.test(registration.dni)) {
      return setError("El DNI debe contener exactamente 8 dígitos numéricos.");
    }
    if (!isNameAutoFilled || dniNotFound || !registration.name.trim()) {
      return setError(
        "Debe verificar un DNI válido en RENIEC antes de crear su cuenta."
      );
    }
    if (!registration.email.trim() || !registration.password) {
      return setError("Complete todos los campos obligatorios.");
    }
    if (!isPasswordStrong(registration.password)) {
      return setError(
        "La contraseña debe cumplir los 4 requisitos de seguridad."
      );
    }
    if (registration.password !== registration.confirmPassword) {
      return setError("Las contraseñas no coinciden.");
    }

    try {
      setIsSubmitting(true);
      await registerCitizen({
        dni: registration.dni,
        name: registration.name,
        nombres: registration.nombres,
        apellidos: registration.apellidos,
        email: registration.email,
        password: registration.password,
      });

      const loginRes = await login(registration.email, registration.password);
      if (loginRes?.requiere2FA) {
        setMode("2fa");
      } else {
        handleRedirectByRole(loginRes);
      }
    } catch (err) {
      setError(err.message || "No fue posible crear la cuenta.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const dniHasError =
    dniNotFound || (touchedFields.dni && !/^\d{8}$/.test(registration.dni));

  const dniRightAction = (
    <>
      {isDniSearching ? (
        <span className="flex items-center text-[#081D30]" aria-label="Consultando RENIEC">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        </span>
      ) : isNameAutoFilled ? (
        <button
          type="button"
          onClick={handleClearDniAutoFill}
          className="flex items-center justify-center rounded-md p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
          title="Borrar DNI y datos consultados"
          aria-label="Borrar DNI y datos consultados"
        >
          <XCircle size={16} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          disabled={registration.dni.length < 8 || isDniSearching}
          onClick={() => ejecutarBusquedaDni(registration.dni)}
          className={`flex items-center justify-center rounded-md p-1 text-[#475569] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] ${
            registration.dni.length < 8
              ? "opacity-40 cursor-not-allowed"
              : "hover:bg-[#F8FAFC] hover:text-[#081D30] cursor-pointer"
          }`}
          title={
            registration.dni.length < 8
              ? "Ingrese 8 dígitos para consultar"
              : "Consultar datos en RENIEC"
          }
          aria-label="Consultar datos en RENIEC"
        >
          <Search size={16} aria-hidden="true" />
        </button>
      )}
    </>
  );

  const renderPasswordToggle = (visible, onToggle) => (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center justify-center rounded-md p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
      aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
      aria-pressed={visible}
    >
      {visible ? (
        <EyeOff size={16} aria-hidden="true" />
      ) : (
        <Eye size={16} aria-hidden="true" />
      )}
    </button>
  );

  const canSubmitRegister =
    !isSubmitting &&
    !isDniSearching &&
    isNameAutoFilled &&
    !dniNotFound;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#EEF2F6] px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-[#D8E0E8] bg-white p-6 sm:p-8">
        {/* ENCABEZADO INSTITUCIONAL */}
        <div className="mb-6 flex flex-col items-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-[#081D30] text-white">
            <ShieldAlert size={24} aria-hidden="true" />
          </div>
          <h1
            className="text-xl font-bold tracking-tight text-[#0F172A]"
            translate="no"
          >
            Sistema VíaAlerta
          </h1>
          <p className="mt-1 text-center text-xs text-[#475569]">
            Plataforma Unificada de Control e Incidentes Viales
          </p>

          <div className="my-4 w-full border-b border-[#D8E0E8]" />

          {mode === "login" && (
            <h2 className="text-center text-sm font-semibold text-[#0F172A]">
              Iniciar sesión
            </h2>
          )}
          {mode === "register" && (
            <h2 className="text-center text-sm font-semibold text-[#0F172A]">
              Registro ciudadano
            </h2>
          )}
        </div>

        {sessionNotice && !error && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]"
          >
            <AlertCircle
              size={16}
              className="shrink-0 mt-0.5 text-[#92400E]"
              aria-hidden="true"
            />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-4 flex gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
          >
            <AlertCircle
              size={16}
              className="shrink-0 mt-0.5 text-[#B91C1C]"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        {/* CONTENEDOR CON TRANSICIÓN ORGÁNICA DE ALTURA ENTRE VISTAS */}
        <div
          style={{ height: containerHeight }}
          className="transition-[height] duration-400 ease-in-out overflow-hidden -mx-1 px-1"
        >
          <div ref={contentRef} className="py-0.5">
            {/* MODO 2FA: VERIFICACIÓN TOTP */}
            {mode === "2fa" && (
              <form
                onSubmit={handleVerify2FA}
                className="animate-in fade-in space-y-4"
              >
                <div className="rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-4 text-center">
                  <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-[#081D30] text-white">
                    <KeyRound size={18} aria-hidden="true" />
                  </div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Segundo factor de autenticación
                  </h2>
                  <p className="mt-1 text-xs text-[#475569]">
                    Ingrese el código de 6 dígitos generado por su aplicación
                    autenticadora.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-totp-code"
                    className="mb-1.5 block text-center text-xs font-semibold text-[#0F172A]"
                  >
                    Código TOTP (6 dígitos)
                  </label>
                  <div className="rounded-lg border border-[#CBD5E1] bg-white transition-[border-color,box-shadow] duration-150 focus-within:border-[#1E5678] focus-within:ring-2 focus-within:ring-[#1E5678]/25">
                    <input
                      id="login-totp-code"
                      name="totpCode"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoComplete="one-time-code"
                      spellCheck={false}
                      value={twoFactorCode}
                      onChange={(e) =>
                        setTwoFactorCode(
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      disabled={isSubmitting}
                      autoFocus
                      className="w-full border-0 bg-transparent py-3 text-center font-mono text-2xl font-semibold tracking-[0.45em] text-[#0F172A] tabular-nums placeholder:text-[#64748B] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || twoFactorCode.length < 6}
                  className="flex w-full items-center justify-center rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold tracking-wide text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        size={16}
                        className="mr-2 animate-spin"
                        aria-hidden="true"
                      />
                      Verificando código…
                    </>
                  ) : (
                    "Verificar y acceder"
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleBackFrom2FA}
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[#475569] transition-colors duration-150 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  Volver a ingresar credenciales
                </button>
              </form>
            )}

            {/* MODO LOGIN TRADICIONAL */}
            {mode === "login" && (
              <form
                onSubmit={handleLogin}
                className="animate-in fade-in space-y-4"
              >
                <Field
                  label="Correo o DNI institucional"
                  name="identifier"
                  icon={<UserCheck size={17} aria-hidden="true" />}
                  value={identifier}
                  onChange={setIdentifier}
                  autoComplete="username"
                  spellCheck={false}
                  placeholder="ciudadano@correo.pe u operaciones@mml.gob.pe…"
                  disabled={isSubmitting}
                />
                <Field
                  label="Contraseña"
                  name="password"
                  icon={<Lock size={17} aria-hidden="true" />}
                  value={password}
                  onChange={setPassword}
                  autoComplete="current-password"
                  placeholder="Ingrese su contraseña…"
                  type={showLoginPassword ? "text" : "password"}
                  disabled={isSubmitting}
                  rightAction={renderPasswordToggle(showLoginPassword, () =>
                    setShowLoginPassword((prev) => !prev)
                  )}
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold tracking-wide text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        size={16}
                        className="mr-2 animate-spin"
                        aria-hidden="true"
                      />
                      Validando identidad…
                    </>
                  ) : (
                    "Ingresar al sistema"
                  )}
                </button>

                <p className="pt-1 text-center text-xs text-[#475569]">
                  ¿No cuenta con una credencial?{" "}
                  <button
                    type="button"
                    onClick={() => changeMode("register")}
                    className="rounded font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                  >
                    Regístrese aquí
                  </button>
                </p>
              </form>
            )}

            {/* MODO REGISTRO CIUDADANO */}
            {mode === "register" && (
              <form
                onSubmit={handleRegistration}
                className="animate-in fade-in space-y-3"
              >
                {/* CAMPO DNI */}
                <Field
                  label="DNI"
                  name="dni"
                  required
                  icon={<BadgeCheck size={17} aria-hidden="true" />}
                  value={registration.dni}
                  onChange={handleDniChange}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && registration.dni.length === 8) {
                      e.preventDefault();
                      ejecutarBusquedaDni(registration.dni);
                    }
                  }}
                  placeholder="8 dígitos…"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSubmitting}
                  isValid={validations.dni}
                  hasError={dniHasError}
                  errorText={
                    dniNotFound
                      ? "No se encontró el DNI en RENIEC. Verifique los 8 dígitos."
                      : getValidationMessage("dni")
                  }
                  rightAction={dniRightAction}
                />

                {/* CAMPO NOMBRES Y APELLIDOS (ALTURA FIJA DE UNA LÍNEA, READONLY) */}
                <Field
                  label="Nombres y apellidos"
                  name="name"
                  required
                  icon={<UserRound size={17} aria-hidden="true" />}
                  value={registration.name}
                  onChange={() => {}}
                  autoComplete="name"
                  placeholder="Se completará automáticamente vía RENIEC…"
                  disabled={isSubmitting}
                  readOnly={true}
                  isValid={validations.name}
                  hasError={false}
                />

                {/* CAMPO CORREO ELECTRÓNICO */}
                <Field
                  label="Correo electrónico"
                  name="email"
                  required
                  icon={<Mail size={17} aria-hidden="true" />}
                  value={registration.email}
                  onChange={(value) => {
                    if (value.length > 0) markTouched("email");
                    setRegistration({ ...registration, email: value });
                  }}
                  autoComplete="email"
                  spellCheck={false}
                  placeholder="nombre@correo.pe…"
                  type="email"
                  disabled={isSubmitting}
                  isValid={validations.email}
                  hasError={touchedFields.email && !validations.email}
                  errorText={getValidationMessage("email")}
                />

                {/* CAMPO CONTRASEÑA + INDICADOR REACTIVO COMPACTO */}
                <div>
                  <Field
                    label="Contraseña"
                    name="newPassword"
                    required
                    icon={<Lock size={17} aria-hidden="true" />}
                    value={registration.password}
                    onChange={(value) => {
                      if (value.length > 0) markTouched("password");
                      setRegistration({ ...registration, password: value });
                    }}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => setIsPasswordFocused(false)}
                    autoComplete="new-password"
                    placeholder="Cree una contraseña segura…"
                    type={showRegisterPassword ? "text" : "password"}
                    disabled={isSubmitting}
                    isValid={validations.password}
                    hasError={
                      touchedFields.password &&
                      !validations.password &&
                      !isPasswordFocused
                    }
                    errorText={
                      !showPasswordHint
                        ? getValidationMessage("password")
                        : null
                    }
                    rightAction={renderPasswordToggle(
                      showRegisterPassword,
                      () => setShowRegisterPassword((prev) => !prev)
                    )}
                  />

                  {showPasswordHint && (
                    <div
                      aria-live="polite"
                      className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] px-2.5 py-2 text-[11px]"
                    >
                      <PasswordRequirement
                        met={passwordChecks.minLength}
                        label="8+ caracteres"
                      />
                      <PasswordRequirement
                        met={passwordChecks.uppercase}
                        label="1 mayúscula"
                      />
                      <PasswordRequirement
                        met={passwordChecks.number}
                        label="1 número"
                      />
                      <PasswordRequirement
                        met={passwordChecks.symbol}
                        label="1 símbolo"
                      />
                    </div>
                  )}
                </div>

                {/* CAMPO CONFIRMAR CONTRASEÑA (SOLO COINCIDENCIA) */}
                <Field
                  label="Confirmar contraseña"
                  name="confirmPassword"
                  required
                  icon={<Lock size={17} aria-hidden="true" />}
                  value={registration.confirmPassword}
                  onChange={(value) => {
                    if (value.length > 0) markTouched("confirmPassword");
                    setRegistration({
                      ...registration,
                      confirmPassword: value,
                    });
                  }}
                  autoComplete="new-password"
                  placeholder="Repita su contraseña…"
                  type={showConfirmPassword ? "text" : "password"}
                  disabled={isSubmitting}
                  isValid={validations.confirmPassword}
                  hasError={
                    touchedFields.confirmPassword &&
                    !validations.confirmPassword
                  }
                  errorText={getValidationMessage("confirmPassword")}
                  rightAction={renderPasswordToggle(showConfirmPassword, () =>
                    setShowConfirmPassword((prev) => !prev)
                  )}
                />

                <button
                  type="submit"
                  disabled={!canSubmitRegister}
                  className="mt-1 flex w-full items-center justify-center rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold tracking-wide text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        size={16}
                        className="mr-2 animate-spin"
                        aria-hidden="true"
                      />
                      Creando cuenta…
                    </>
                  ) : (
                    "Crear cuenta ciudadana"
                  )}
                </button>

                <p className="pt-1 text-center text-xs text-[#475569]">
                  ¿Ya posee credenciales?{" "}
                  <button
                    type="button"
                    onClick={() => changeMode("login")}
                    className="rounded font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                  >
                    Iniciar sesión
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const PasswordRequirement = ({ met, label }) => (
  <span
    className={`flex items-center gap-1.5 transition-colors duration-150 ${
      met ? "font-medium text-[#065F46]" : "text-[#64748B]"
    }`}
  >
    <span
      aria-hidden="true"
      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
        met
          ? "border-[#065F46] bg-[#ECFDF5] text-[#065F46]"
          : "border-[#CBD5E1] bg-white"
      }`}
    >
      {met && <Check size={9} strokeWidth={3} />}
    </span>
    <span>{label}</span>
  </span>
);

const Field = ({
  label,
  name,
  required = false,
  icon,
  value,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  placeholder,
  type = "text",
  inputMode,
  disabled,
  readOnly = false,
  autoComplete,
  spellCheck,
  isValid = false,
  hasError = false,
  errorText = null,
  rightAction = null,
}) => {
  const inputId = useId();
  const errorId = `${inputId}-error`;

  let iconColorClass = "text-[#64748B]";
  if (hasError) {
    iconColorClass = "text-[#B91C1C]";
  } else if (isValid) {
    iconColorClass = "text-[#065F46]";
  }

  let groupBorderClass =
    "border-[#CBD5E1] focus-within:border-[#1E5678] focus-within:ring-2 focus-within:ring-[#1E5678]/25";
  if (hasError) {
    groupBorderClass =
      "border-[#B91C1C] focus-within:border-[#B91C1C] focus-within:ring-2 focus-within:ring-[#B91C1C]/20";
  } else if (isValid) {
    groupBorderClass =
      "border-emerald-600/60 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-600/20";
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className="mb-1 block text-xs font-semibold text-[#0F172A]"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-[#B91C1C]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div
        className={`flex h-10 items-center rounded-lg border transition-[border-color,box-shadow] duration-150 ${
          readOnly || disabled ? "bg-[#F8FAFC]" : "bg-white"
        } ${groupBorderClass}`}
      >
        <span
          className={`flex shrink-0 items-center pl-3 transition-colors duration-150 ${iconColorClass}`}
        >
          {icon}
        </span>

        <input
          id={inputId}
          name={name}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          spellCheck={spellCheck}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          aria-required={required || undefined}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError && errorText ? errorId : undefined}
          className={`h-full w-full min-w-0 border-0 bg-transparent px-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none ${
            readOnly
              ? "cursor-default text-[#475569]"
              : disabled
              ? "cursor-not-allowed text-[#64748B]"
              : ""
          }`}
        />

        {rightAction && (
          <div className="flex shrink-0 items-center pr-2">{rightAction}</div>
        )}
      </div>

      {hasError && Boolean(errorText) && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-[11px] font-medium text-[#B91C1C] animate-in fade-in"
        >
          {errorText}
        </p>
      )}
    </div>
  );
};
