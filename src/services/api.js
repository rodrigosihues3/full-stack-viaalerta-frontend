const RAW_ENV_API_URL = (import.meta.env.VITE_API_URL || "")
  .trim()
  .replace(/\/+$/, "");
const LOCAL_API_URL = "http://localhost:3000";

const isLocalHostRuntime =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1");

// En producción (fuera de localhost), resolver consistentemente VITE_API_URL.
// En entorno local, usar VITE_API_URL si existe o http://localhost:3000 por defecto.
const BASE_URL =
  RAW_ENV_API_URL ||
  (isLocalHostRuntime
    ? LOCAL_API_URL
    : typeof window !== "undefined"
      ? window.location.origin
      : LOCAL_API_URL);

export const API_URL = BASE_URL;

const DEFAULT_TIMEOUT_MS = 60000;
const SLOW_REQUEST_THRESHOLD_MS = 10000;
let activeSlowRequestsCount = 0;

const emitSlowRequestState = (active) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("via_alerta:slow_request", {
      detail: { active },
    }),
  );
};

const dispatchSessionTermination = (reason, status) => {
  localStorage.removeItem("via_alerta_token");
  localStorage.removeItem("via_alerta_user");
  window.dispatchEvent(
    new CustomEvent("via_alerta:unauthorized", {
      detail: { reason, status },
    }),
  );
};

/**
 * Cliente HTTP centralizado para la API REST de VíaAlerta.
 * Soporta JSON y FormData (multipart/form-data sin Content-Type manual),
 * inyecta automáticamente el token Bearer y gestiona 401/403 de sesión.
 */
export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem("via_alerta_token");
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...options.headers,
  };

  // Dejar que el navegador genere automáticamente el boundary multipart para FormData
  if (isFormData) {
    delete headers["Content-Type"];
    delete headers["content-type"];
  }

  // Inyectar Authorization si hay token y no se ha definido manualmente
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = endpoint.startsWith("http") ? endpoint : `${BASE_URL}${endpoint}`;
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } =
    options;

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  const method = (options.method || "GET").toUpperCase();
  const isMultipart = isFormData;
  const isHeavyIncidentMutation =
    isMultipart ||
    (method === "POST" &&
      endpoint.includes("/api/incidentes") &&
      !endpoint.includes("/notificar")) ||
    (method === "PATCH" && endpoint.includes("/evidencia"));

  let markedAsSlow = false;
  let slowTimerId = null;
  if (!isHeavyIncidentMutation) {
    slowTimerId = setTimeout(() => {
      markedAsSlow = true;
      activeSlowRequestsCount += 1;
      emitSlowRequestState(true);
    }, SLOW_REQUEST_THRESHOLD_MS);
  }

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (networkErr) {
    if (networkErr?.name === "AbortError") {
      const timeoutError = new Error(
        "El servidor tardó demasiado en responder. Verifique su conexión o reintente en unos segundos.",
      );
      timeoutError.code = "TIMEOUT";
      throw timeoutError;
    }
    throw networkErr;
  } finally {
    clearTimeout(timerId);
    if (slowTimerId !== null) {
      clearTimeout(slowTimerId);
    }
    if (markedAsSlow) {
      activeSlowRequestsCount = Math.max(0, activeSlowRequestsCount - 1);
      if (activeSlowRequestsCount === 0) {
        emitSlowRequestState(false);
      }
    }
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  // Manejo de respuesta vacía o no JSON
  const contentType = response.headers.get("content-type");
  let data;
  if (contentType && contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    data = await response.text();
  }

  const message =
    (data &&
      typeof data === "object" &&
      (data.mensaje || data.message || data.error)) ||
    (typeof data === "string" && data.trim()) ||
    `Error HTTP ${response.status}: ${response.statusText}`;

  // Manejo centralizado de 401 Unauthorized
  if (response.status === 401) {
    const isAuthEndpoint =
      endpoint.includes("/api/auth/login") ||
      endpoint.includes("/api/auth/2fa/verificar") ||
      endpoint.includes("/api/auth/2fa/activar") ||
      endpoint.includes("/api/auth/2fa/desactivar") ||
      endpoint.includes("/api/auth/registro");

    if (!isAuthEndpoint) {
      dispatchSessionTermination(
        "Tu sesión ha expirado. Inicia sesión nuevamente.",
        401,
      );
    }
  }

  // Manejo de 403 Forbidden por cuenta suspendida/desactivada/inactiva
  if (response.status === 403) {
    const lowerMsg = String(message).toLowerCase();
    const isDisabledAccount =
      /desactivad|suspendid|inactiv|inhabilitad|bloquead/.test(lowerMsg);
    if (isDisabledAccount) {
      dispatchSessionTermination(
        message ||
          "Tu cuenta ha sido desactivada o suspendida. Contacta al administrador.",
        403,
      );
    }
  }

  if (!response.ok) {
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};
