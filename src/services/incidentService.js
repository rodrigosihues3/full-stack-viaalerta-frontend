import { apiFetch } from "./api";

/**
 * Estados del ciclo de vida de trazabilidad de un incidente vial.
 */
export const INCIDENT_STATUS = {
  REGISTRADO: {
    label: "Registrado",
    badge: "bg-slate-100 text-slate-700 border-slate-300",
  },
  EVALUACION: {
    label: "En Evaluación",
    badge: "bg-amber-100 text-amber-800 border-amber-300",
  },
  REPARACION: {
    label: "En Reparación",
    badge: "bg-blue-100 text-blue-800 border-blue-300",
  },
  RESUELTO: {
    label: "Resuelto",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  DESESTIMADO: {
    label: "Desestimado",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

/**
 * Normaliza la clave de severidad a mayúsculas sin acentos (CRITICA | ALTA | MEDIA | BAJA).
 */
export const normalizeSeverityKey = (value) => {
  const upper = String(value || "MEDIA")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();

  if (upper === "CRITICA" || upper === "CRITICAL") return "CRITICA";
  if (upper === "ALTA" || upper === "HIGH") return "ALTA";
  if (upper === "BAJA" || upper === "LOW") return "BAJA";
  return "MEDIA";
};

/**
 * Metadatos visuales y etiquetas legibles por nivel de severidad.
 */
export const SEVERITY_META = {
  CRITICA: {
    key: "CRITICA",
    label: "Crítica",
    badge: "bg-red-100 text-red-700 border border-red-200",
  },
  ALTA: {
    key: "ALTA",
    label: "Alta",
    badge: "bg-amber-100 text-amber-700 border border-amber-200",
  },
  MEDIA: {
    key: "MEDIA",
    label: "Media",
    badge: "bg-blue-100 text-blue-700 border border-blue-200",
  },
  BAJA: {
    key: "BAJA",
    label: "Baja",
    badge: "bg-slate-100 text-slate-700 border border-slate-200",
  },
};

/**
 * Normaliza un objeto incidente proveniente de la API REST o Socket.IO
 * preservando exactamente los datos reales del backend sin inyectar mocks.
 */
export const normalizeIncidente = (raw) => {
  if (!raw) return null;

  const id = raw.id || raw._id;
  const ticketNumber =
    raw.ticket_folio ||
    raw.folio ||
    raw.ticketNumber ||
    raw.ticket_codigo ||
    raw.codigo_ticket ||
    `TKT-2026-${String(id).slice(-4)}`;

  const usuarioId =
    raw.usuario_creador_id || raw.usuario_id || raw.userId || null;

  const status = (raw.estado || raw.status || "REGISTRADO").toUpperCase();
  const severityKey = normalizeSeverityKey(raw.severidad || raw.severity || "MEDIA");
  const severityLabel = SEVERITY_META[severityKey]?.label || severityKey;

  const lat = Number(raw.latitud ?? raw.lat);
  const lng = Number(raw.longitud ?? raw.lng);

  const address =
    raw.direccion_referencial || raw.address || "Dirección no especificada";
  const district = raw.distrito || raw.district || "Distrito no especificado";
  const description = raw.observaciones_ciudadano ?? raw.description ?? "";
  const photoUrl = raw.foto_url || raw.photoUrl || null;
  const createdAt =
    raw.creado_en ||
    raw.fecha_creacion ||
    raw.createdAt ||
    new Date().toISOString();

  const categoryId =
    raw.categoria_id || raw.categoryId || raw.categoria?.id || null;
  const categoryName =
    raw.categoria_nombre ||
    raw.categoryName ||
    raw.categoria?.nombre ||
    "Incidente Vial";

  const entityId =
    raw.entidad_asignada_id ||
    raw.entidad_id ||
    raw.entityId ||
    raw.entidad?.id ||
    null;
  const entityName =
    raw.entidad_nombre ||
    raw.entityName ||
    raw.entidad?.nombre ||
    raw.entidad?.nombre_oficial ||
    "Entidad Asignada";

  const citizenDni =
    raw.ciudadano_dni || raw.creador_dni || raw.usuario?.dni || null;
  const citizenEmail =
    raw.ciudadano_email || raw.usuario_email || raw.usuario?.email || null;
  const citizenName =
    [raw.ciudadano_nombres, raw.ciudadano_apellidos].filter(Boolean).join(" ") ||
    raw.ciudadano_nombre ||
    [raw.usuario?.nombres, raw.usuario?.apellidos].filter(Boolean).join(" ") ||
    null;

  const confirmacionesCount =
    typeof raw.confirmaciones_count === "number"
      ? raw.confirmaciones_count
      : typeof raw.confirmaciones === "number"
        ? raw.confirmaciones
        : 0;

  const iaDiagnostico = raw.ia_diagnostico ?? null;
  const iaRecomendacion = raw.ia_recomendacion ?? null;
  const iaConfianza = raw.ia_confianza ?? null;
  const iaSeveridad = raw.ia_severidad ?? null;

  return {
    ...raw,
    id,
    ticketNumber,
    folio: ticketNumber,
    ticket_codigo: ticketNumber,
    usuario_id: usuarioId,
    usuario_creador_id: usuarioId,
    status,
    estado: status,
    severity: severityLabel,
    severityKey,
    severidad: severityKey,
    lat: Number.isFinite(lat) ? lat : null,
    latitud: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    longitud: Number.isFinite(lng) ? lng : null,
    address,
    direccion_referencial: address,
    district,
    distrito: district,
    description,
    observaciones_ciudadano: description,
    photoUrl,
    foto_url: photoUrl,
    createdAt,
    fecha_creacion: createdAt,
    creado_en: createdAt,
    citizenDni,
    citizenEmail,
    citizenName,
    usuario_email: citizenEmail,
    categoryId,
    categoria_id: categoryId,
    categoryName,
    categoria_nombre: categoryName,
    entityId,
    entidad_asignada_id: entityId,
    entityName,
    entidad_nombre: entityName,
    confirmaciones_count: confirmacionesCount,
    distanceKm:
      raw.distancia_km !== undefined && raw.distancia_km !== null
        ? Number(raw.distancia_km)
        : raw.distanceKm ?? null,
    distancia_km:
      raw.distancia_km !== undefined && raw.distancia_km !== null
        ? Number(raw.distancia_km)
        : raw.distanceKm ?? null,
    esMio: Boolean(raw.es_mio ?? raw.esMio),
    historial: Array.isArray(raw.historial) ? raw.historial : [],
    confirmaciones: Array.isArray(raw.confirmaciones) ? raw.confirmaciones : [],
    ia_diagnostico: iaDiagnostico,
    ia_recomendacion: iaRecomendacion,
    ia_confianza: iaConfianza,
    ia_severidad: iaSeveridad,
  };
};

/**
 * Consulta Nominatim (vía backend) y verifica jurisdicción/cobertura para unas coordenadas.
 * @param {number} lat
 * @param {number} lng
 * @param {string|null} [categoriaId]
 */
export const getUbicacionYJurisdiccion = async (
  lat,
  lng,
  categoriaId = null,
) => {
  const params = new URLSearchParams({
    lat: String(Number(lat)),
    lng: String(Number(lng)),
  });
  if (categoriaId) {
    params.set("categoria_id", String(categoriaId));
  }
  return await apiFetch(`/api/incidentes/ubicacion?${params.toString()}`);
};

/**
 * Obtiene el listado de incidentes desde el backend.
 * Si el usuario es OPERADOR_ENTIDAD, el backend ya filtra por su entidad.
 */
export const getIncidentes = async () => {
  const data = await apiFetch("/api/incidentes");
  const list = Array.isArray(data) ? data : data?.incidentes || [];
  return list.map(normalizeIncidente);
};

/**
 * Calcula la distancia geodésica Haversine en kilómetros entre dos coordenadas.
 */
const calculateHaversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
};

/**
 * Obtiene los incidentes cercanos a las coordenadas del ciudadano desde el backend.
 */
export const getIncidentesCercanos = async ({
  lat,
  lng,
  radio = 10,
  estado = null,
  categoriaId = null,
}) => {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  const radioKm = Number(radio) || 10;

  const params = new URLSearchParams({
    lat: String(latNum),
    lng: String(lngNum),
    radio: String(radioKm),
  });
  if (estado && estado !== "TODOS") {
    params.set("estado", estado);
  }
  if (categoriaId && categoriaId !== "TODAS") {
    params.set("categoria_id", categoriaId);
  }

  try {
    const data = await apiFetch(`/api/incidentes/cercanos?${params.toString()}`);
    const list = Array.isArray(data) ? data : data?.incidentes || [];
    return list.map(normalizeIncidente);
  } catch (err) {
    if (err?.status === 404) {
      const allIncidents = await getIncidentes();
      return allIncidents
        .filter((inc) => inc.lat !== null && inc.lng !== null)
        .map((inc) => {
          const distanceKm = calculateHaversineKm(
            latNum,
            lngNum,
            Number(inc.lat),
            Number(inc.lng),
          );
          return {
            ...inc,
            distanceKm,
            distancia_km: distanceKm,
          };
        })
        .filter((inc) => {
          if (inc.distanceKm > radioKm) return false;
          if (estado && estado !== "TODOS" && inc.status !== estado) return false;
          if (!estado && inc.status === "DESESTIMADO") return false;
          if (
            categoriaId &&
            categoriaId !== "TODAS" &&
            inc.categoryId !== categoriaId
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }
    throw err;
  }
};

/**
 * Obtiene el detalle completo de un incidente por su ID, incluyendo su historial de estados.
 */
export const getIncidenteById = async (id) => {
  const data = await apiFetch(`/api/incidentes/${id}`);
  if (data?.incidente) {
    return normalizeIncidente({
      ...data.incidente,
      historial: Array.isArray(data.historial)
        ? data.historial
        : data.incidente.historial || [],
    });
  }
  return normalizeIncidente(data);
};

/**
 * Registra un nuevo incidente vial (Rol Ciudadano).
 * Si existe payload.fotoFile (File), envía multipart/form-data con campo `foto`.
 * Nunca envía campos IA ficticios, severidad manual ni Data URLs Base64.
 */
export const createIncidente = async (payload) => {
  const categoriaId = payload.categoria_id || payload.categoryId;
  const latitud = Number(payload.latitud ?? payload.lat);
  const longitud = Number(payload.longitud ?? payload.lng);
  const direccionReferencial =
    payload.direccion_referencial ||
    payload.address ||
    "Ubicación georreferenciada";
  const distrito = payload.distrito || payload.district || "";
  const observaciones =
    payload.observaciones_ciudadano ?? payload.description ?? "";

  let requestBody;

  if (payload.fotoFile instanceof File) {
    const formData = new FormData();
    formData.append("categoria_id", String(categoriaId));
    formData.append("latitud", String(latitud));
    formData.append("longitud", String(longitud));
    formData.append("direccion_referencial", direccionReferencial);
    formData.append("distrito", distrito);
    formData.append("observaciones_ciudadano", observaciones);
    formData.append("foto", payload.fotoFile);
    requestBody = formData;
  } else {
    requestBody = JSON.stringify({
      categoria_id: categoriaId,
      latitud,
      longitud,
      direccion_referencial: direccionReferencial,
      distrito,
      observaciones_ciudadano: observaciones,
    });
  }

  const response = await apiFetch("/api/incidentes", {
    method: "POST",
    body: requestBody,
  });

  const created = response?.incidente || response;
  return normalizeIncidente(created);
};

/**
 * Actualiza el estado operativo de un incidente (Operador / Admin).
 * Envía el contrato estandarizado en snake_case.
 */
export const updateIncidenteEstado = async (
  id,
  {
    nuevo_estado,
    nuevoEstado,
    motivo_desestimacion,
    motivoDesestimacion,
    nota_observacion,
    notaObservacion,
  },
) => {
  const payload = {
    nuevo_estado: (nuevo_estado || nuevoEstado || "").toUpperCase(),
    motivo_desestimacion: motivo_desestimacion ?? motivoDesestimacion ?? null,
    nota_observacion: nota_observacion ?? notaObservacion ?? null,
  };

  const response = await apiFetch(`/api/incidentes/${id}/estado`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  const updated = response?.incidente || response;
  return normalizeIncidente(updated);
};

/**
 * Envía una notificación directa desde un Operador de Entidad al ciudadano autor del incidente.
 */
export const notificarCiudadanoIncidente = async (
  incidenteId,
  { titulo, mensaje, tipo = "INFORMATIVO" },
) => {
  return await apiFetch(`/api/incidentes/${incidenteId}/notificar`, {
    method: "POST",
    body: JSON.stringify({
      titulo: String(titulo || "").trim(),
      mensaje: String(mensaje || "").trim(),
      tipo: String(tipo || "INFORMATIVO").toUpperCase(),
    }),
  });
};

/**
 * Actualiza/subsana la evidencia fotográfica de un incidente en curso (REGISTRADO / EVALUACION)
 * mediante multipart/form-data y dispara la re-evaluación automática con IA en backend.
 */
export const actualizarEvidenciaIncidente = async (incidenteId, fotoFile) => {
  const formData = new FormData();
  formData.append("foto", fotoFile);

  const response = await apiFetch(`/api/incidentes/${incidenteId}/evidencia`, {
    method: "PATCH",
    body: formData,
  });

  const updated = response?.incidente || response;
  return normalizeIncidente(updated);
};

/**
 * Confirma un incidente reportado previamente (Rol Ciudadano).
 * Si recibe un File, envía FormData con el campo `foto_adicional`.
 */
export const confirmarIncidente = async (id, fotoFile = null) => {
  const file =
    fotoFile instanceof File
      ? fotoFile
      : fotoFile?.fotoFile instanceof File
        ? fotoFile.fotoFile
        : null;

  if (file) {
    const formData = new FormData();
    formData.append("foto_adicional", file);
    return await apiFetch(`/api/incidentes/${id}/confirmar`, {
      method: "POST",
      body: formData,
    });
  }

  return await apiFetch(`/api/incidentes/${id}/confirmar`, {
    method: "POST",
    body: JSON.stringify({}),
  });
};

/**
 * Obtiene el catálogo de entidades públicas desde el backend.
 */
export const getEntidades = async () => {
  const data = await apiFetch("/api/entidades");
  return Array.isArray(data) ? data : data?.entidades || [];
};

/**
 * Obtiene el catálogo de categorías viales desde el backend.
 */
export const getCategorias = async () => {
  const data = await apiFetch("/api/entidades/categorias");
  const list = Array.isArray(data) ? data : data?.categorias || [];
  return list.map((cat) => {
    const sevKey = normalizeSeverityKey(
      cat.severidad_defecto || cat.defaultSeverity || cat.severidad || "MEDIA",
    );
    return {
      ...cat,
      id: cat.id || cat._id,
      nombre: cat.nombre || cat.name || "",
      name: cat.nombre || cat.name || "",
      severidad_defecto: sevKey,
      defaultSeverity: SEVERITY_META[sevKey]?.label || sevKey,
      icono: cat.icono || cat.iconName || null,
      iconName: cat.icono || cat.iconName || null,
    };
  });
};
