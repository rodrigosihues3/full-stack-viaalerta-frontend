import { apiFetch } from "./api";

const buildEntidadPayload = (datos) => {
  const distritos = Array.isArray(datos.distritos_cobertura)
    ? datos.distritos_cobertura
        .map((d) => String(d).trim())
        .filter(Boolean)
    : typeof datos.distritos_cobertura === "string"
      ? datos.distritos_cobertura
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean)
      : [];

  const latParsed =
    datos.latitud !== "" && datos.latitud !== null && datos.latitud !== undefined
      ? Number(datos.latitud)
      : null;
  const lngParsed =
    datos.longitud !== "" &&
    datos.longitud !== null &&
    datos.longitud !== undefined
      ? Number(datos.longitud)
      : null;

  return {
    ...datos,
    tipo: datos.tipo || "MUNICIPALIDAD",
    latitud: Number.isFinite(latParsed) ? latParsed : null,
    longitud: Number.isFinite(lngParsed) ? lngParsed : null,
    distritos_cobertura: distritos,
  };
};

/**
 * Consulta las métricas globales de gobernanza para la consola de administración.
 */
export const getMetricasAdmin = async () => {
  return await apiFetch("/api/admin/metricas");
};

/**
 * Obtiene el padrón de usuarios registrados con métricas de fiscalización y fiabilidad.
 */
export const getUsuariosAdmin = async () => {
  const data = await apiFetch("/api/admin/usuarios");
  return Array.isArray(data) ? data : data?.usuarios || [];
};

/**
 * Modifica el estado de acceso (activo / suspendido) de un usuario en el sistema.
 */
export const cambiarEstadoUsuario = async (id, activo) => {
  return await apiFetch(`/api/admin/usuarios/${id}/estado`, {
    method: "PATCH",
    body: JSON.stringify({ activo }),
  });
};

/**
 * Emite una notificación institucional o advertencia administrativa a un usuario.
 */
export const enviarNotificacionUsuario = async (
  id,
  { titulo, mensaje, tipo = "ADVERTENCIA" },
) => {
  return await apiFetch(`/api/admin/usuarios/${id}/notificar`, {
    method: "POST",
    body: JSON.stringify({ titulo, mensaje, tipo }),
  });
};

/**
 * Obtiene el catálogo completo de entidades públicas adscritas a la red metropolitana.
 */
export const getEntidadesAdmin = async () => {
  const data = await apiFetch("/api/entidades");
  return Array.isArray(data) ? data : data?.entidades || [];
};

/**
 * Registra una nueva entidad pública en la plataforma.
 * Incluye obligatoriamente tipo, latitud, longitud y distritos_cobertura (string[]).
 */
export const crearEntidad = async (datos) => {
  const payload = buildEntidadPayload(datos);
  const data = await apiFetch("/api/entidades", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data?.entidad || data;
};

/**
 * Actualiza los datos institucionales de una entidad pública existente.
 * Incluye obligatoriamente tipo, latitud, longitud y distritos_cobertura (string[]).
 */
export const actualizarEntidad = async (id, datos) => {
  const payload = buildEntidadPayload(datos);
  const data = await apiFetch(`/api/entidades/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return data?.entidad || data;
};

/**
 * Modifica el estado operativo (activa / inactiva) de una entidad pública.
 */
export const cambiarEstadoEntidad = async (id, activa) => {
  const data = await apiFetch(`/api/entidades/${id}/estado`, {
    method: "PATCH",
    body: JSON.stringify({ activa, activo: activa }),
  });
  return data?.entidad || data;
};

/**
 * Aprovisiona un nuevo operador técnico adscrito a una entidad pública.
 */
export const createOperador = async (payload) => {
  const data = await apiFetch("/api/admin/operadores", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data?.operador || data?.usuario || data;
};
