import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock,
  Cone,
  Droplets,
  FileText,
  HelpCircle,
  Image,
  Layers,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
  X,
  XCircle,
} from "lucide-react";
import { Security2FAModal } from "../components/Security2FAModal";
import { RoadMonitorMap } from "../components/RoadMonitorMap";
import {
  INCIDENT_STATUS,
  SEVERITY_META,
  normalizeSeverityKey,
  getIncidentes,
  getIncidentesCercanos,
  getIncidenteById,
  getCategorias,
  getUbicacionYJurisdiccion,
  createIncidente,
  confirmarIncidente,
  actualizarEvidenciaIncidente,
  normalizeIncidente,
} from "../services/incidentService";
import {
  getNotificaciones,
  markNotificacionAsRead,
  markAllNotificacionesAsRead,
  normalizeNotificacion,
  formatNotificationDate,
} from "../services/notificationService";
import { getUserInitials } from "../services/authServices";
import { getSocket } from "../services/socketService";

const iconByName = { Cone, CircleDot, Droplets, HelpCircle, AlertTriangle };
const iconByCategoryId = {
  "CAT-01": Cone,
  "CAT-02": AlertTriangle,
  "CAT-03": CircleDot,
  "CAT-04": Droplets,
  "CAT-05": HelpCircle,
};
const categoryIconStyles = {
  "CAT-01": "border-amber-200 bg-amber-50 text-amber-600",
  "CAT-02": "border-orange-200 bg-orange-50 text-orange-600",
  "CAT-03": "border-red-200 bg-red-50 text-red-600",
  "CAT-04": "border-blue-200 bg-blue-50 text-blue-600",
  "CAT-05": "border-slate-300 bg-slate-100 text-slate-600",
};

const ALLOWED_PHOTO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_DESCRIPTION_LENGTH = 300;

const isValidHttpsUrl = (url) =>
  typeof url === "string" && /^https:\/\/.+/i.test(url.trim());

const canUpdateEvidenceStatus = (status) => {
  const normalized = String(status || "").toUpperCase();
  return normalized === "REGISTRADO" || normalized === "EVALUACION";
};

const getCitizenNotificationVisuals = (notif) => {
  const tipo = String(notif?.tipo || notif?.type || "").toUpperCase();
  const titleUpper = String(notif?.title || notif?.titulo || "").toUpperCase();

  switch (tipo) {
    case "RESOLUCION":
    case "RESUELTO":
    case "SOLUCIONADO":
      return {
        Icon: CheckCircle2,
        label: "Resuelto",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
        iconBgClass: "bg-emerald-600 text-white",
        unreadCardClass:
          "border-emerald-300 bg-emerald-50/70 shadow-2xs hover:bg-emerald-50",
        dotClass: "bg-emerald-600 ring-emerald-200",
      };
    case "ACTUALIZACION_ESTADO":
      return {
        Icon: RefreshCw,
        label: "Seguimiento",
        badgeClass: "bg-blue-100 text-blue-800 border-blue-300",
        iconBgClass: "bg-blue-600 text-white",
        unreadCardClass:
          "border-blue-200 bg-blue-50/60 shadow-2xs hover:bg-blue-50",
        dotClass: "bg-blue-600 ring-blue-200",
      };
    case "DESESTIMACION":
    case "DESESTIMADO":
      return {
        Icon: XCircle,
        label: "Desestimado",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
        iconBgClass: "bg-rose-600 text-white",
        unreadCardClass:
          "border-rose-300 bg-rose-50/70 shadow-2xs hover:bg-rose-50",
        dotClass: "bg-rose-600 ring-rose-200",
      };
    case "SOLICITUD_EVIDENCIA":
      return {
        Icon: Camera,
        label: "Evidencia",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
        iconBgClass: "bg-amber-500 text-white",
        unreadCardClass:
          "border-amber-300 bg-amber-50/70 shadow-2xs hover:bg-amber-50",
        dotClass: "bg-amber-600 ring-amber-200",
      };
    case "ADVERTENCIA":
    case "ALERTA":
    case "CRITICA":
    case "URGENTE":
      return {
        Icon: AlertTriangle,
        label: "Advertencia",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
        iconBgClass: "bg-amber-500 text-white",
        unreadCardClass:
          "border-amber-300 bg-amber-50/70 shadow-2xs hover:bg-amber-50",
        dotClass: "bg-amber-600 ring-amber-200",
      };
    default: {
      const isTitleWarning =
        titleUpper.includes("ADVERTENCIA") || titleUpper.includes("ALERTA");
      if (isTitleWarning) {
        return {
          Icon: AlertTriangle,
          label: "Advertencia",
          badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
          iconBgClass: "bg-amber-500 text-white",
          unreadCardClass:
            "border-amber-300 bg-amber-50/70 shadow-2xs hover:bg-amber-50",
          dotClass: "bg-amber-600 ring-amber-200",
        };
      }
      return {
        Icon: Bell,
        label: "Aviso",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        iconBgClass: "bg-[#081D30] text-white",
        unreadCardClass:
          "border-blue-200 bg-blue-50/60 shadow-2xs hover:bg-blue-50",
        dotClass: "bg-blue-600 ring-blue-200",
      };
    }
  }
};

const getCategoryIconComponent = (category) => {
  if (!category) return AlertTriangle;
  return (
    iconByName[category.iconName || category.icono] ||
    iconByCategoryId[category.id] ||
    AlertTriangle
  );
};

const getCategoryCompetenceLabel = (categoryId) => {
  const normalizedId = String(categoryId || "").toUpperCase();
  if (normalizedId === "CAT-03" || normalizedId === "CAT-04") {
    return "Competencia: SEDAPAL según zona";
  }
  return "Competencia: Municipalidad distrital";
};

const REFERENCE_ZONES = [
  { label: "Cercado de Lima (Centro)", lat: -12.046374, lng: -77.042793 },
  { label: "Miraflores / San Isidro", lat: -12.115523, lng: -77.029577 },
  { label: "La Victoria / Santa Beatriz", lat: -12.065903, lng: -77.037086 },
  { label: "Lima Norte (Los Olivos / SMP)", lat: -11.991389, lng: -77.070833 },
  { label: "Lima Este (SJL / Ate)", lat: -12.006389, lng: -76.995278 },
  { label: "Lima Sur (Surco / Chorrillos)", lat: -12.146944, lng: -76.991111 },
];

const formatDateShort = (isoString) => {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;
  return d.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDistanceLabel = (distanceKm) => {
  if (typeof distanceKm !== "number" || isNaN(distanceKm)) return null;
  if (distanceKm < 1) {
    return `a ${Math.max(10, Math.round(distanceKm * 1000))} m`;
  }
  return `a ${distanceKm.toFixed(2)} km`;
};

const BackButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-full p-1.5 text-slate-600 transition hover:bg-slate-200 cursor-pointer"
    aria-label="Volver"
  >
    <ArrowLeft size={18} />
  </button>
);

export const CitizenPortalPage = () => {
  const { user, logout, refreshProfile } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [incidentsError, setIncidentsError] = useState(null);
  const [currentScreen, setCurrentScreen] = useState("home");

  // Catálogo real de categorías viales desde el backend
  const [categories, setCategories] = useState([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);

  // Estados para creación de nuevo reporte
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [description, setDescription] = useState("");
  const [addressReference, setAddressReference] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [reportCoords, setReportCoords] = useState(null);
  const [reportGeoStatus, setReportGeoStatus] = useState("idle"); // 'idle' | 'locating' | 'granted' | 'denied' | 'error'
  const [reportGeoError, setReportGeoError] = useState(null);
  const [isCheckingJurisdiction, setIsCheckingJurisdiction] = useState(false);
  const [jurisdictionInfo, setJurisdictionInfo] = useState(null);
  const [jurisdictionError, setJurisdictionError] = useState(null);

  // Evidencia fotográfica real (File + ObjectURL)
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState(null);

  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [showTransmitConfirm, setShowTransmitConfirm] = useState(false);
  const [successTicket, setSuccessTicket] = useState(null);

  // Modal de Seguridad 2FA (accesible desde Mi Perfil)
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  // Sistema de Notificaciones Persistentes y Tiempo Real
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNotificationsLoading, setIsNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState(null);
  const [notificationTab, setNotificationTab] = useState("todas"); // 'todas' | 'no_leidas'
  const [realtimeToast, setRealtimeToast] = useState(null);

  // Estado del Monitor Vial Georreferenciado
  const [monitorLocation, setMonitorLocation] = useState({
    lat: -12.046374,
    lng: -77.042793,
    source: "default", // 'gps' | 'manual' | 'default'
    label: "Cercado de Lima (Centro)",
  });
  const [geoPermissionState, setGeoPermissionState] = useState("idle"); // 'idle' | 'locating' | 'granted' | 'denied' | 'error'
  const [geoErrorMessage, setGeoErrorMessage] = useState(null);
  const [radiusKm, setRadiusKm] = useState(15);
  const [monitorCategoryFilter, setMonitorCategoryFilter] = useState("TODAS");
  const [monitorStatusFilter, setMonitorStatusFilter] = useState("ACTIVOS");
  const [nearbyIncidents, setNearbyIncidents] = useState([]);
  const [isNearbyLoading, setIsNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState(null);
  const [selectedMonitorIncident, setSelectedMonitorIncident] = useState(null);
  const [confirmingIncidentId, setConfirmingIncidentId] = useState(null);
  const [confirmFeedback, setConfirmFeedback] = useState(null);

  // Modal de Detalle y Trazabilidad de Reporte
  const [reportDetailModal, setReportDetailModal] = useState(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);

  // Modal de Subsanación / Actualización de Evidencia (Opción A)
  const [evidenceEditIncident, setEvidenceEditIncident] = useState(null);
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState(null);
  const [evidenceError, setEvidenceError] = useState(null);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [evidenceSuccessBanner, setEvidenceSuccessBanner] = useState(null);

  // Secuenciador para evitar condiciones de carrera al consultar GPS/jurisdicción
  const reportGeoSeqRef = useRef(0);
  const notificationsRef = useRef([]);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  // Iniciales dinámicas del usuario autenticado (Primera letra del primer nombre + Primera letra del primer apellido)
  const userInitials = useMemo(
    () => user?.initials || getUserInitials(user),
    [user],
  );

  // Liberar ObjectURL al cambiar la foto seleccionada o desmontar
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  // Liberar ObjectURL de subsanación de evidencia al cambiar o desmontar
  useEffect(() => {
    return () => {
      if (evidencePreviewUrl) {
        URL.revokeObjectURL(evidencePreviewUrl);
      }
    };
  }, [evidencePreviewUrl]);

  // Cargar catálogo real de categorías viales desde el backend
  const fetchCategories = useCallback(async () => {
    try {
      setIsCategoriesLoading(true);
      setCategoriesError(null);
      const data = await getCategorias();
      setCategories(data);
    } catch (err) {
      console.error("Error al consultar categorías viales:", err);
      setCategoriesError(
        err.message ||
          "No se pudo cargar el catálogo de categorías desde el servidor.",
      );
    } finally {
      setIsCategoriesLoading(false);
    }
  }, []);

  // Cargar incidentes reales del portal
  const fetchIncidents = useCallback(async () => {
    try {
      setIsLoading(true);
      setIncidentsError(null);
      const incData = await getIncidentes();
      setIncidents(incData);
    } catch (err) {
      console.error("Error al cargar incidentes del portal ciudadano:", err);
      setIncidentsError(
        err.message || "No se pudo consultar el historial de reportes.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cargar notificaciones desde el Backend
  const fetchNotifications = useCallback(async () => {
    try {
      setIsNotificationsLoading(true);
      setNotificationsError(null);
      const { notificaciones, noLeidasCount } = await getNotificaciones();
      setNotifications(notificaciones);
      setUnreadCount(noLeidasCount);
    } catch (err) {
      console.error("Error al consultar notificaciones:", err);
      setNotificationsError(
        err.message || "No se pudieron cargar tus notificaciones.",
      );
    } finally {
      setIsNotificationsLoading(false);
    }
  }, []);

  // Consultar reportes cercanos reales desde el Backend
  const fetchNearbyReports = useCallback(
    async (
      coords = monitorLocation,
      rad = radiusKm,
      cat = monitorCategoryFilter,
    ) => {
      if (
        !coords ||
        typeof coords.lat !== "number" ||
        typeof coords.lng !== "number"
      ) {
        return;
      }
      try {
        setIsNearbyLoading(true);
        setNearbyError(null);
        const data = await getIncidentesCercanos({
          lat: coords.lat,
          lng: coords.lng,
          radio: rad,
          categoriaId: cat !== "TODAS" ? cat : null,
        });
        setNearbyIncidents(data);
      } catch (err) {
        console.error("Error al consultar incidentes cercanos:", err);
        setNearbyError(
          err.message || "No se pudieron consultar los incidentes cercanos.",
        );
      } finally {
        setIsNearbyLoading(false);
      }
    },
    [monitorLocation, radiusKm, monitorCategoryFilter],
  );

  // Solicitar geolocalización del navegador para el Monitor Vial
  const requestMonitorGeolocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoPermissionState("error");
      setGeoErrorMessage(
        "Tu navegador no soporta geolocalización. Puedes seleccionar una zona de referencia o tocar cualquier punto del mapa.",
      );
      return;
    }

    setGeoPermissionState("locating");
    setGeoErrorMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          source: "gps",
          label: "Tu ubicación GPS actual",
        };
        setMonitorLocation(nextCoords);
        setGeoPermissionState("granted");
        setGeoErrorMessage(null);
      },
      (err) => {
        const isDenied = err?.code === 1;
        setGeoPermissionState(isDenied ? "denied" : "error");
        setGeoErrorMessage(
          isDenied
            ? "No se concedió el permiso de ubicación en el navegador. Puedes reintentar o explorar reportes seleccionando una zona de referencia abajo."
            : "No se pudo obtener la señal GPS exacta en este momento. Se muestran los reportes usando la ubicación de referencia seleccionada.",
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      },
    );
  }, []);

  // Carga inicial de incidentes, categorías, notificaciones, perfil y suscripción WebSocket
  useEffect(() => {
    let isMounted = true;

    const loadInitialPortalData = async () => {
      setIsLoading(true);
      setIsCategoriesLoading(true);
      setIncidentsError(null);
      setCategoriesError(null);
      setNotificationsError(null);

      const [incResult, catResult, notifResult] = await Promise.allSettled([
        getIncidentes(),
        getCategorias(),
        getNotificaciones(),
        refreshProfile?.(),
      ]);

      if (!isMounted) return;

      if (incResult.status === "fulfilled") {
        setIncidents(incResult.value);
      } else {
        console.error(
          "Error al cargar incidentes del portal ciudadano:",
          incResult.reason,
        );
        setIncidentsError(
          incResult.reason?.message ||
            "No se pudo consultar el historial de reportes.",
        );
      }

      if (catResult.status === "fulfilled") {
        setCategories(catResult.value);
      } else {
        console.error("Error al cargar categorías viales:", catResult.reason);
        setCategoriesError(
          catResult.reason?.message ||
            "No se pudo cargar el catálogo de categorías desde el servidor.",
        );
      }

      if (notifResult.status === "fulfilled") {
        setNotifications(notifResult.value?.notificaciones || []);
        setUnreadCount(notifResult.value?.noLeidasCount || 0);
      } else {
        console.error("Error al cargar notificaciones:", notifResult.reason);
        setNotificationsError(
          notifResult.reason?.message ||
            "No se pudieron cargar tus notificaciones.",
        );
      }

      setIsLoading(false);
      setIsCategoriesLoading(false);
    };

    loadInitialPortalData();

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!isMounted) return;
          const nextCoords = {
            lat: Number(position.coords.latitude.toFixed(6)),
            lng: Number(position.coords.longitude.toFixed(6)),
            source: "gps",
            label: "Tu ubicación GPS actual",
          };
          setMonitorLocation(nextCoords);
          setGeoPermissionState("granted");
          setGeoErrorMessage(null);
        },
        (err) => {
          if (!isMounted) return;
          const isDenied = err?.code === 1;
          setGeoPermissionState(isDenied ? "denied" : "error");
          setGeoErrorMessage(
            isDenied
              ? "No se concedió el permiso de ubicación en el navegador. Puedes reintentar o explorar reportes seleccionando una zona de referencia abajo."
              : "No se pudo obtener la señal GPS exacta en este momento. Se muestran los reportes usando la ubicación de referencia seleccionada.",
          );
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    }

    const socket = getSocket();

    const handleNuevoIncidente = (nuevo) => {
      const normalized = normalizeIncidente(nuevo);
      setIncidents((prev) => {
        if (prev.some((i) => i.id === normalized.id)) return prev;
        return [normalized, ...prev];
      });
    };

    const handleEstadoActualizado = (payload) => {
      const id = payload?.incidenteId || payload?.id;
      const nuevoEstado = (
        payload?.nuevoEstado ||
        payload?.estado ||
        ""
      ).toUpperCase();

      setIncidents((prev) =>
        prev.map((item) =>
          item.id === id || item._id === id
            ? { ...item, status: nuevoEstado, estado: nuevoEstado }
            : item
        )
      );

      setNearbyIncidents((prev) =>
        prev.map((item) =>
          item.id === id || item._id === id
            ? { ...item, status: nuevoEstado, estado: nuevoEstado }
            : item
        )
      );

      setReportDetailModal((curr) =>
        curr && (curr.id === id || curr._id === id)
          ? { ...curr, status: nuevoEstado, estado: nuevoEstado }
          : curr
      );
    };

    const handleConfirmado = (payload) => {
      const id = payload?.incidenteId || payload?.id;
      const updateList = (list) =>
        list.map((item) =>
          item.id === id || item._id === id
            ? {
                ...item,
                confirmaciones_count:
                  payload?.nuevoContador ?? item.confirmaciones_count + 1,
              }
            : item
        );
      setIncidents(updateList);
      setNearbyIncidents(updateList);
    };

    const handleIncidenteActualizado = (rawPayload) => {
      const normalized = normalizeIncidente(rawPayload?.incidente || rawPayload);
      if (!normalized?.id) return;

      const mergeUpdated = (list) =>
        list.map((item) =>
          item.id === normalized.id || item._id === normalized.id
            ? {
                ...item,
                ...normalized,
                distanceKm: item.distanceKm ?? normalized.distanceKm,
                distancia_km: item.distancia_km ?? normalized.distancia_km,
                historial:
                  Array.isArray(normalized.historial) &&
                  normalized.historial.length > 0
                    ? normalized.historial
                    : item.historial || [],
              }
            : item,
        );

      setIncidents(mergeUpdated);
      setNearbyIncidents(mergeUpdated);
      setSelectedMonitorIncident((curr) =>
        curr && (curr.id === normalized.id || curr._id === normalized.id)
          ? {
              ...curr,
              ...normalized,
              distanceKm: curr.distanceKm ?? normalized.distanceKm,
              distancia_km: curr.distancia_km ?? normalized.distancia_km,
            }
          : curr,
      );
      setReportDetailModal((curr) =>
        curr && (curr.id === normalized.id || curr._id === normalized.id)
          ? {
              ...curr,
              ...normalized,
              historial:
                Array.isArray(normalized.historial) &&
                normalized.historial.length > 0
                  ? normalized.historial
                  : curr.historial || [],
            }
          : curr,
      );
    };

    const handleNuevaNotificacion = (rawNotif) => {
      const notif = normalizeNotificacion(rawNotif);
      if (!notif) return;
      if (notificationsRef.current.some((n) => n.id === notif.id)) return;

      notificationsRef.current = [notif, ...notificationsRef.current];
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notif.id)) return prev;
        return [notif, ...prev];
      });
      setUnreadCount((prev) => prev + (notif.is_read ? 0 : 1));
      setRealtimeToast(notif);
    };

    socket.on("incidente:creado", handleNuevoIncidente);
    socket.on("incidente:estado_actualizado", handleEstadoActualizado);
    socket.on("incidente:actualizado", handleIncidenteActualizado);
    socket.on("incidente:confirmado", handleConfirmado);
    socket.on("notificacion:nueva", handleNuevaNotificacion);

    return () => {
      isMounted = false;
      socket.off("incidente:creado", handleNuevoIncidente);
      socket.off("incidente:estado_actualizado", handleEstadoActualizado);
      socket.off("incidente:actualizado", handleIncidenteActualizado);
      socket.off("incidente:confirmado", handleConfirmado);
      socket.off("notificacion:nueva", handleNuevaNotificacion);
    };
  }, [fetchNotifications, refreshProfile, requestMonitorGeolocation]);

  // Auto-ocultar el toast de notificación en tiempo real tras 7 segundos
  useEffect(() => {
    if (!realtimeToast) return;
    const timer = setTimeout(() => {
      setRealtimeToast(null);
    }, 7000);
    return () => clearTimeout(timer);
  }, [realtimeToast]);

  // Actualizar reportes cercanos cuando cambia ubicación, radio o categoría
  useEffect(() => {
    let active = true;
    getIncidentesCercanos({
      lat: monitorLocation.lat,
      lng: monitorLocation.lng,
      radio: radiusKm,
      categoriaId:
        monitorCategoryFilter !== "TODAS" ? monitorCategoryFilter : null,
    })
      .then((data) => {
        if (active) {
          setNearbyIncidents(data);
          setNearbyError(null);
        }
      })
      .catch((err) => {
        console.error("Error al consultar incidentes cercanos:", err);
        if (active) {
          setNearbyError(
            err.message || "No se pudieron consultar los incidentes cercanos.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [monitorLocation, radiusKm, monitorCategoryFilter]);

  // Al entrar a la pantalla de perfil, refrescar datos desde la BD por seguridad
  useEffect(() => {
    if (currentScreen === "profile") {
      refreshProfile?.();
    }
  }, [currentScreen, refreshProfile]);

  // Verificar dirección real (Nominatim) y cobertura de jurisdicción vía backend
  const verifyLocationAndJurisdiction = useCallback(
    async (lat, lng, categoryId, requestSeq = null) => {
      const seq = requestSeq ?? ++reportGeoSeqRef.current;
      setIsCheckingJurisdiction(true);
      setJurisdictionError(null);
      setJurisdictionInfo(null);

      try {
        const res = await getUbicacionYJurisdiccion(lat, lng, categoryId);
        if (seq !== reportGeoSeqRef.current) return;

        const detectedDistrict =
          res?.distrito || res?.ubicacion?.distrito || "";
        const detectedAddress =
          res?.direccion_referencial ||
          res?.direccion ||
          res?.ubicacion?.direccion_referencial ||
          "";

        if (detectedDistrict) {
          setDistrictName(detectedDistrict);
        }
        if (detectedAddress) {
          setAddressReference(detectedAddress);
        }
        setJurisdictionInfo(res);
      } catch (err) {
        if (seq !== reportGeoSeqRef.current) return;
        console.error("Error al verificar ubicación y jurisdicción:", err);
        setJurisdictionInfo(null);
        setJurisdictionError(
          err.message ||
            "No fue posible verificar la cobertura y dirección en el servidor.",
        );
      } finally {
        if (seq === reportGeoSeqRef.current) {
          setIsCheckingJurisdiction(false);
        }
      }
    },
    [],
  );

  // Captura de GPS del dispositivo para el formulario de reporte (sin fallback silencioso)
  const requestReportGeolocation = useCallback(
    (categoryId) => {
      const seq = ++reportGeoSeqRef.current;
      setReportGeoError(null);
      setJurisdictionInfo(null);
      setJurisdictionError(null);
      setSubmitError(null);

      if (!navigator.geolocation) {
        setIsLocating(false);
        setReportCoords(null);
        setReportGeoStatus("error");
        setReportGeoError(
          "Tu navegador no soporta geolocalización. Se requieren coordenadas válidas para emitir un reporte.",
        );
        return;
      }

      setIsLocating(true);
      setReportCoords(null);
      setReportGeoStatus("locating");

      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (seq !== reportGeoSeqRef.current) return;
          const nextCoords = {
            lat: Number(position.coords.latitude.toFixed(6)),
            lng: Number(position.coords.longitude.toFixed(6)),
          };
          setReportCoords(nextCoords);
          setReportGeoStatus("granted");
          setReportGeoError(null);
          setIsLocating(false);
          verifyLocationAndJurisdiction(
            nextCoords.lat,
            nextCoords.lng,
            categoryId,
            seq,
          );
        },
        (err) => {
          if (seq !== reportGeoSeqRef.current) return;
          const isDenied = err?.code === 1;
          setIsLocating(false);
          setReportCoords(null);
          setReportGeoStatus(isDenied ? "denied" : "error");
          setReportGeoError(
            isDenied
              ? "Permiso de ubicación denegado. Habilita el acceso al GPS en tu navegador y pulsa Reintentar GPS para continuar."
              : "No se pudo obtener una señal GPS válida (tiempo de espera agotado o señal no disponible). Reintenta para obtener tu ubicación exacta.",
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    },
    [verifyLocationAndJurisdiction],
  );

  // Filtrar reportes que pertenecen al ciudadano autenticado
  const citizenIncidents = useMemo(
    () =>
      incidents.filter(
        (incident) =>
          (user?.id &&
            (incident.usuario_id === user.id ||
              incident.usuario_creador_id === user.id)) ||
          (user?.dni &&
            (incident.citizenDni === user.dni ||
              String(incident.ciudadano_dni) === String(user.dni))) ||
          (user?.email &&
            (incident.citizenEmail === user.email ||
              incident.usuario_email === user.email)),
      ),
    [incidents, user],
  );

  // KPIs personales del ciudadano para el Dashboard
  const citizenStats = useMemo(() => {
    const total = citizenIncidents.length;
    const enEvaluacion = citizenIncidents.filter(
      (i) => i.status === "REGISTRADO" || i.status === "EVALUACION",
    ).length;
    const enReparacion = citizenIncidents.filter(
      (i) => i.status === "REPARACION",
    ).length;
    const resueltos = citizenIncidents.filter(
      (i) => i.status === "RESUELTO",
    ).length;
    return { total, enEvaluacion, enReparacion, resueltos };
  }, [citizenIncidents]);

  // Filtrar notificaciones según la pestaña seleccionada ('todas' | 'no_leidas')
  const displayedNotifications = useMemo(() => {
    if (notificationTab === "no_leidas") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, notificationTab]);

  // Filtrar incidentes cercanos según el filtro de estado del Monitor Vial
  const filteredNearbyIncidents = useMemo(() => {
    return nearbyIncidents.filter((inc) => {
      if (monitorStatusFilter === "ACTIVOS") {
        return inc.status !== "RESUELTO" && inc.status !== "DESESTIMADO";
      }
      if (monitorStatusFilter === "TODOS") {
        return true;
      }
      return inc.status === monitorStatusFilter;
    });
  }, [nearbyIncidents, monitorStatusFilter]);

  const resolvedAssignedEntity =
    jurisdictionInfo?.cobertura === true
      ? jurisdictionInfo?.entidad_asignada || jurisdictionInfo?.entidad || null
      : null;

  const assignedEntityLabel = resolvedAssignedEntity
    ? [
        resolvedAssignedEntity.nombre || resolvedAssignedEntity.nombre_oficial,
        resolvedAssignedEntity.sigla
          ? `(${resolvedAssignedEntity.sigla})`
          : null,
      ]
        .filter(Boolean)
        .join(" ")
    : null;

  const isReportSubmitBlocked =
    isSubmitting ||
    isLocating ||
    isCheckingJurisdiction ||
    !reportCoords ||
    jurisdictionInfo?.cobertura !== true;

  // Marcar una notificación como leída
  const handleMarkAsRead = async (notifId) => {
    try {
      await markNotificacionAsRead(notifId);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notifId ? { ...n, is_read: true, leido: true } : n,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error("Error al marcar notificación como leída:", err);
      setNotificationsError(
        err.message || "No se pudo marcar la notificación como leída.",
      );
    }
  };

  // Marcar todas las notificaciones como leídas
  const handleMarkAllAsRead = async () => {
    try {
      await markAllNotificacionesAsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, leido: true })),
      );
      setUnreadCount(0);
    } catch (err) {
      console.error(
        "Error al marcar todas las notificaciones como leídas:",
        err,
      );
      setNotificationsError(
        err.message ||
          "No se pudieron marcar todas las notificaciones como leídas.",
      );
    }
  };

  // Abrir el detalle completo y trazabilidad de un reporte
  const openReportDetail = async (incidentOrId, fallbackTicketFolio = null) => {
    let targetId =
      typeof incidentOrId === "object" ? incidentOrId?.id : incidentOrId;

    if (!targetId && fallbackTicketFolio) {
      const found = incidents.find(
        (i) =>
          i.ticketNumber === fallbackTicketFolio ||
          i.folio === fallbackTicketFolio,
      );
      targetId = found?.id;
    }

    if (!targetId) {
      setCurrentScreen("history");
      return;
    }

    const baseIncident =
      typeof incidentOrId === "object"
        ? incidentOrId
        : incidents.find((i) => i.id === targetId) ||
          nearbyIncidents.find((i) => i.id === targetId) || { id: targetId };

    setReportDetailModal(baseIncident);
    setIsDetailLoading(true);

    try {
      const fullDetail = await getIncidenteById(targetId);
      if (fullDetail) {
        setReportDetailModal(fullDetail);
      }
    } catch (err) {
      console.warn("No se pudo cargar el historial detallado:", err.message);
    } finally {
      setIsDetailLoading(false);
    }
  };

  // Al seleccionar una notificación en la vista interna o aviso flotante
  const handleSelectNotification = async (notif) => {
    if (!notif) return;
    if (!notif.is_read) {
      try {
        await handleMarkAsRead(notif.id);
      } catch (err) {
        console.error("Error al marcar notificación seleccionada:", err);
      }
    }
    setRealtimeToast(null);
    if (notif.report_id || notif.ticket_folio || notif.incidente_id) {
      await openReportDetail(
        notif.report_id || notif.incidente_id,
        notif.ticket_folio,
      );
    }
  };

  // Confirmar un incidente cercano de otro ciudadano (+1 confirmación)
  const handleConfirmNearbyIncident = async (incident) => {
    if (!incident?.id || confirmingIncidentId) return;
    try {
      setConfirmingIncidentId(incident.id);
      setConfirmFeedback(null);
      const res = await confirmarIncidente(incident.id);
      const nuevoTotal =
        res?.confirmaciones_count ?? (incident.confirmaciones_count ?? 0) + 1;

      const updateCount = (list) =>
        list.map((item) =>
          item.id === incident.id
            ? { ...item, confirmaciones_count: nuevoTotal }
            : item,
        );

      setNearbyIncidents(updateCount);
      setIncidents(updateCount);
      if (selectedMonitorIncident?.id === incident.id) {
        setSelectedMonitorIncident((prev) => ({
          ...prev,
          confirmaciones_count: nuevoTotal,
        }));
      }
      setConfirmFeedback({
        type: "success",
        incidentId: incident.id,
        message:
          "Has confirmado este incidente vial. ¡Gracias por tu participación!",
      });
    } catch (err) {
      setConfirmFeedback({
        type: "error",
        incidentId: incident.id,
        message: err.message || "No fue posible confirmar este incidente.",
      });
    } finally {
      setConfirmingIncidentId(null);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
  };

  // Flujo de Subsanación / Actualización de Evidencia Fotográfica (Opción A)
  const openEvidenceModal = (incident) => {
    if (!incident || !canUpdateEvidenceStatus(incident.status)) return;
    setEvidenceEditIncident(incident);
    setEvidenceFile(null);
    setEvidencePreviewUrl(null);
    setEvidenceError(null);
  };

  const closeEvidenceModal = () => {
    if (isUploadingEvidence) return;
    setEvidenceEditIncident(null);
    setEvidenceFile(null);
    setEvidencePreviewUrl(null);
    setEvidenceError(null);
  };

  const handleEvidenceFileSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_MIME_TYPES.has(file.type)) {
      setEvidenceError(
        "Formato no permitido. Adjunte una imagen JPG, PNG o WebP.",
      );
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setEvidenceError(
        "La imagen excede el límite permitido de 5 MB. Seleccione una fotografía más ligera.",
      );
      event.target.value = "";
      return;
    }

    setEvidenceError(null);
    setEvidenceFile(file);
    setEvidencePreviewUrl(URL.createObjectURL(file));
    event.target.value = "";
  };

  const handleClearEvidenceFile = () => {
    setEvidenceFile(null);
    setEvidencePreviewUrl(null);
    setEvidenceError(null);
  };

  const handleSubmitEvidenceUpdate = async () => {
    if (!evidenceEditIncident?.id || !evidenceFile || isUploadingEvidence) {
      return;
    }

    try {
      setIsUploadingEvidence(true);
      setEvidenceError(null);

      const updated = await actualizarEvidenciaIncidente(
        evidenceEditIncident.id,
        evidenceFile,
      );

      if (updated?.id) {
        const applyUpdate = (list) =>
          list.map((item) =>
            item.id === updated.id
              ? {
                  ...item,
                  ...updated,
                  distanceKm: item.distanceKm ?? updated.distanceKm,
                  distancia_km: item.distancia_km ?? updated.distancia_km,
                  historial:
                    Array.isArray(updated.historial) &&
                    updated.historial.length > 0
                      ? updated.historial
                      : item.historial || [],
                }
              : item,
          );

        setIncidents(applyUpdate);
        setNearbyIncidents(applyUpdate);
        setReportDetailModal((curr) =>
          curr && curr.id === updated.id
            ? {
                ...curr,
                ...updated,
                historial:
                  Array.isArray(updated.historial) &&
                  updated.historial.length > 0
                    ? updated.historial
                    : curr.historial || [],
              }
            : curr,
        );
      }

      setEvidenceSuccessBanner({
        incidentId: evidenceEditIncident.id,
        message: "Evidencia fotográfica actualizada y enviada a re-evaluación.",
      });
      setEvidenceEditIncident(null);
      setEvidenceFile(null);
      setEvidencePreviewUrl(null);
    } catch (err) {
      console.error("Error al actualizar evidencia fotográfica:", err);
      setEvidenceError(
        err.message ||
          "No se pudo actualizar la evidencia fotográfica. Intente nuevamente.",
      );
    } finally {
      setIsUploadingEvidence(false);
    }
  };

  const selectCategory = (category) => {
    setSelectedCategory(category);
    setDescription("");
    setDistrictName("");
    setAddressReference("");
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
    setSubmitError(null);
    setCurrentScreen("confirm_report");
    requestReportGeolocation(category.id);
  };

  const uploadPhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_MIME_TYPES.has(file.type)) {
      setPhotoError(
        "Formato no permitido. Adjunte una imagen JPG, PNG o WebP.",
      );
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError(
        "La imagen excede el límite permitido de 5 MB. Seleccione una fotografía más ligera.",
      );
      event.target.value = "";
      return;
    }

    setPhotoError(null);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    event.target.value = "";
  };

  const submitReport = async () => {
    if (
      !selectedCategory ||
      !reportCoords ||
      jurisdictionInfo?.cobertura !== true
    ) {
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const ticket = await createIncidente({
        categoria_id: selectedCategory.id,
        latitud: reportCoords.lat,
        longitud: reportCoords.lng,
        distrito: districtName.trim(),
        direccion_referencial:
          addressReference.trim() || "Ubicación georreferenciada",
        observaciones_ciudadano: description
          .trim()
          .slice(0, MAX_DESCRIPTION_LENGTH),
        fotoFile: photoFile,
      });

      setIncidents((prev) => {
        if (prev.some((i) => i.id === ticket.id)) return prev;
        return [ticket, ...prev];
      });

      try {
        await fetchNotifications();
      } catch (notifErr) {
        console.warn("No se pudo actualizar notificaciones tras envío:", notifErr);
      }

      try {
        await fetchNearbyReports();
      } catch (nearbyErr) {
        console.warn("No se pudo actualizar reportes cercanos tras envío:", nearbyErr);
      }

      setSuccessTicket(ticket);
      setShowTransmitConfirm(false);
      setSelectedCategory(null);
      setDescription("");
      setDistrictName("");
      setAddressReference("");
      setReportCoords(null);
      setJurisdictionInfo(null);
      setPhotoFile(null);
      setPhotoPreviewUrl(null);
      setPhotoError(null);
    } catch (err) {
      console.error("Error al transmitir reporte:", err);
      setShowTransmitConfirm(false);
      setSubmitError(
        err.message ||
          "No se pudo transmitir el reporte al servidor. Verifique su conexión e intente nuevamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-slate-900 px-0 sm:px-4 sm:py-6">
      <div className="relative flex min-h-screen w-full max-w-md flex-col bg-slate-50 shadow-2xl sm:min-h-[820px] sm:rounded-2xl sm:overflow-hidden">
        {/* ================================================================= */}
        {/* BARRA SUPERIOR CIUDADANA (MOBILE-FIRST)                           */}
        {/* ================================================================= */}
        <header className="sticky top-0 z-30 flex items-center justify-between bg-[#081D30] px-4 py-3.5 text-white shadow-md">
          <button
            type="button"
            onClick={() => setCurrentScreen("home")}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="rounded-lg bg-blue-600 p-2 shadow-xs">
              <ShieldAlert size={19} />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight">
                VíaAlerta
              </h1>
              <p className="text-[10px] text-slate-300">Portal Ciudadano</p>
            </div>
          </button>

          {/* Controles Superiores: Campana de Notificaciones + Avatar de Iniciales */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Botón de Notificaciones con Contador en Tiempo Real */}
            <button
              type="button"
              onClick={() => setCurrentScreen("notifications")}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition cursor-pointer ${
                currentScreen === "notifications"
                  ? "border-blue-400 bg-blue-600 text-white ring-2 ring-blue-400/40"
                  : "border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700 hover:text-white"
              }`}
              aria-label={
                unreadCount > 0
                  ? `Notificaciones (${unreadCount} sin leer)`
                  : "Notificaciones"
              }
              title="Centro de Notificaciones"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#081D30] bg-red-600 px-1 text-[10px] font-extrabold text-white shadow-xs">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {/* Círculo con Iniciales del Ciudadano (Acceso al Detalle del Perfil con Indicador 2FA) */}
            <button
              type="button"
              onClick={() => setCurrentScreen("profile")}
              className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-extrabold tracking-wider text-white shadow-sm transition hover:scale-105 cursor-pointer bg-linear-to-br from-blue-600 to-indigo-700 ${
                user?.dos_pasos_activo
                  ? "border-2 border-emerald-400 ring-2 ring-emerald-400/30"
                  : "border-2 border-slate-500"
              }`}
              aria-label={`Abrir perfil de ${user?.name || "Ciudadano"}`}
              title="Mi Perfil"
            >
              {userInitials}
            </button>
          </div>
        </header>

        {/* ================================================================= */}
        {/* AVISO FLOTANTE EN TIEMPO REAL CUANDO LLEGA UNA NOTIFICACIÓN        */}
        {/* ================================================================= */}
        {realtimeToast && (
          <div className="fixed right-4 top-18 z-40 w-full max-w-sm animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-white p-3.5 shadow-2xl ring-1 ring-slate-900/5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Bell size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-slate-900">
                  {realtimeToast.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 leading-snug">
                  {realtimeToast.message}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectNotification(realtimeToast)}
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Ver reporte ahora
                  </button>
                  <button
                    type="button"
                    onClick={() => setRealtimeToast(null)}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRealtimeToast(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* PANTALLA PRINCIPAL: DASHBOARD CIUDADANO MOBILE-FIRST              */}
        {/* ================================================================= */}
        {currentScreen === "home" && (
          <main className="flex-1 flex flex-col justify-between p-4 sm:p-6">
            <div>
              {/* Banner de Acción Principal + Accesos Rápidos por Categoría */}
              <section className="rounded-2xl bg-linear-to-r from-[#081D30] via-[#0d2b47] to-[#12385b] p-5 text-white shadow-lg">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-white">
                    ¿Detectaste un incidente en la vía pública?
                  </h2>
                  <p className="mt-1 text-xs text-slate-300 leading-snug">
                    Reporta daños de asfalto o redes para canalización inmediata a MML y Sedapal.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentScreen("select_category")}
                  className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl bg-red-600 py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:bg-red-500 active:scale-[0.98] cursor-pointer"
                >
                  <AlertTriangle size={18} />
                  <span>Reportar Incidente</span>
                </button>

                {/* Atajos rápidos por tipo de incidente (2x2 compacto e interactivo) */}
                <div className="mt-4 border-t border-white/10 pt-3.5">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Acceso rápido por categoría frecuente:
                  </p>
                  {isCategoriesLoading ? (
                    <div className="flex items-center gap-2 py-3 text-[11px] text-slate-300">
                      <Loader2 size={14} className="animate-spin" />
                      <span>Cargando categorías viales...</span>
                    </div>
                  ) : categoriesError ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-100">
                      <span>No se pudo cargar el catálogo.</span>
                      <button
                        type="button"
                        onClick={fetchCategories}
                        className="shrink-0 rounded-md bg-white/15 px-2.5 py-1 font-bold text-white hover:bg-white/25 transition cursor-pointer"
                      >
                        Reintentar
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {categories.slice(0, 4).map((category) => {
                        const Icon = getCategoryIconComponent(category);
                        return (
                          <button
                            key={category.id}
                            type="button"
                            onClick={() => selectCategory(category)}
                            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2 text-left hover:bg-white/15 hover:border-white/25 active:scale-[0.97] transition cursor-pointer"
                          >
                            <div className="rounded-lg bg-white/10 p-1.5 text-blue-300 shrink-0">
                              <Icon size={15} />
                            </div>
                            <span className="line-clamp-2 text-[11px] font-semibold text-slate-100 leading-tight">
                              {category.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Cuadrícula de 2 Tarjetas de Navegación */}
              <div className="grid grid-cols-2 gap-3 mt-4">
                {/* Tarjeta Mis Reportes */}
                <button
                  type="button"
                  onClick={() => setCurrentScreen("history")}
                  className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-blue-400 hover:shadow-xs cursor-pointer"
                >
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-600 mb-3">
                    <Clock size={20} />
                  </div>
                  <span className="text-xs font-bold text-slate-800">Mis Reportes</span>
                  <span className="text-[11px] text-slate-500">{citizenIncidents.length} registrados</span>
                </button>

                {/* Tarjeta Monitor Vial */}
                <button
                  type="button"
                  onClick={() => setCurrentScreen("monitor")}
                  className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-emerald-400 hover:shadow-xs cursor-pointer"
                >
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600 mb-3">
                    <Layers size={20} />
                  </div>
                  <span className="text-xs font-bold text-slate-800">Monitor Vial</span>
                  <span className="text-[11px] text-slate-500">Lima Metropolitana</span>
                </button>
              </div>
            </div>

            {/* Nota Institucional al Pie */}
            <p className="mt-auto pt-6 pb-2 text-center text-[11px] leading-relaxed text-slate-400">
              Canalización directa con las cuadrillas de MML y SEDAPAL vía REST y WebSockets.
            </p>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: CENTRO DE NOTIFICACIONES (NATIVO MÓVIL)                */}
        {/* ================================================================= */}
        {currentScreen === "notifications" && (
          <main className="flex-1 overflow-y-auto p-4 sm:p-5">
            {/* Cabecera con BackButton y Título */}
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <h2 className="truncate text-sm sm:text-base font-bold uppercase tracking-wide text-slate-800">
                  Centro de Notificaciones
                </h2>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="shrink-0 text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                >
                  Marcar leídas
                </button>
              )}
            </div>

            {/* Pestañas "Todas" y "No leídas" */}
            <div className="mb-4 flex rounded-xl bg-slate-200/80 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setNotificationTab("todas")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  notificationTab === "todas"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Todas ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setNotificationTab("no_leidas")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  notificationTab === "no_leidas"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                No leídas ({unreadCount})
              </button>
            </div>

            {/* Lista de Notificaciones */}
            {notificationsError && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-600" />
                  <span>{notificationsError}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchNotifications}
                  className="shrink-0 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            )}

            {isNotificationsLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                />
                Consultando tus notificaciones...
              </div>
            ) : displayedNotifications.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <Bell size={36} className="mx-auto mb-2 opacity-40" />
                <p className="text-xs font-semibold text-slate-600">
                  {notificationTab === "no_leidas"
                    ? "No tienes notificaciones pendientes por leer"
                    : "Aún no has recibido notificaciones"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Las actualizaciones de tus reportes y avisos institucionales aparecerán aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayedNotifications.map((notif) => {
                  const {
                    Icon: NotifIcon,
                    label: typeLabel,
                    badgeClass,
                    iconBgClass,
                    unreadCardClass,
                    dotClass,
                  } = getCitizenNotificationVisuals(notif);

                  return (
                    <article
                      key={notif.id}
                      onClick={() => handleSelectNotification(notif)}
                      className={`relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        !notif.is_read
                          ? unreadCardClass
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 shadow-2xs"
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBgClass}`}
                      >
                        <NotifIcon size={18} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs font-bold ${
                              !notif.is_read ? "text-slate-900" : "text-slate-700"
                            }`}
                          >
                            {notif.title}
                          </span>
                          {!notif.is_read && (
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ring-2 ${dotClass}`}
                            />
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
                          >
                            {typeLabel}
                          </span>
                          {notif.ticket_folio && (
                            <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              {notif.ticket_folio}
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 text-xs text-slate-600 leading-snug break-words">
                          {notif.message}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{formatNotificationDate(notif.created_at)}</span>
                          {(notif.report_id || notif.ticket_folio) && (
                            <span className="font-semibold text-blue-600 hover:underline">
                              Ver reporte →
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: MI PERFIL (CON DNI DESDE BD + 2FA INTEGRADO)            */}
        {/* ================================================================= */}
        {currentScreen === "profile" && (
          <main className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <BackButton onClick={() => setCurrentScreen("home")} />
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                Mi Perfil Ciudadano
              </h2>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              {/* A. Cabecera Centrada del Usuario */}
              <div className="text-center">
                <div
                  className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-linear-to-br from-[#081D30] to-blue-700 text-2xl font-extrabold tracking-wider text-white shadow-md mb-3 ${
                    user?.dos_pasos_activo ? "ring-2 ring-emerald-500 ring-offset-2" : ""
                  }`}
                >
                  {userInitials}
                </div>
                <h3 className="text-center text-base font-extrabold text-slate-900">
                  {user?.name}
                </h3>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <span className="border border-slate-300 bg-slate-100 text-slate-700 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase">
                    Ciudadano Registrado
                  </span>
                  {user?.dos_pasos_activo ? (
                    <span className="border border-emerald-300 bg-emerald-50 text-emerald-800 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase">
                      2FA Activo
                    </span>
                  ) : (
                    <span className="border border-amber-300 bg-amber-50 text-amber-800 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase">
                      Sin 2FA Activo
                    </span>
                  )}
                </div>
              </div>

              {/* B. Lista Tipográfica de Datos (Sin cajas grises pesadas) */}
              <div className="mt-5 space-y-3.5 border-t border-slate-100 pt-4 text-left">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Nombres completos
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800">
                    {user?.name || "No especificado"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Documento Nacional de Identidad (DNI)
                  </p>
                  <p
                    data-testid="profile-dni-value"
                    className="mt-0.5 font-mono text-xs font-bold text-slate-800"
                  >
                    {user?.dni || "No especificado"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Correo electrónico
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800 break-all">
                    {user?.email}
                  </p>
                </div>
              </div>

              {/* C. Módulo 2FA como Fila de Acción (No tarjeta dentro de tarjeta) */}
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-2 rounded-lg border ${
                        user?.dos_pasos_activo
                          ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                          : "bg-amber-100 text-amber-700 border-amber-200"
                      }`}
                    >
                      {user?.dos_pasos_activo ? (
                        <ShieldCheck size={18} />
                      ) : (
                        <ShieldAlert size={18} />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Autenticación en Dos Pasos
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {user?.dos_pasos_activo
                          ? "Protección TOTP activa"
                          : "Seguridad adicional requerida"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSecurityModalOpen(true)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-100 active:scale-95 transition cursor-pointer"
                  >
                    {user?.dos_pasos_activo ? "Gestionar" : "Configurar"}
                  </button>
                </div>
              </div>

              {/* D. Botón Cerrar Sesión */}
              <button
                type="button"
                onClick={logout}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-xs font-bold uppercase text-white shadow-sm transition hover:bg-red-700 active:scale-[0.98] cursor-pointer"
              >
                <LogOut size={16} />
                <span>Cerrar Sesión</span>
              </button>
            </section>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: SELECCIONAR CATEGORÍA DE REPORTE                        */}
        {/* ================================================================= */}
        {currentScreen === "select_category" && (
          <main className="flex-1 p-4 sm:p-6 max-w-2xl w-full mx-auto">
            <div className="mb-4 flex items-center gap-2">
              <BackButton onClick={() => setCurrentScreen("home")} />
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                Seleccione el tipo de daño vial
              </h2>
            </div>

            {isCategoriesLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Loader2
                  size={22}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                />
                Cargando catálogo de categorías desde el servidor...
              </div>
            ) : categoriesError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center space-y-3">
                <AlertTriangle size={24} className="mx-auto text-red-600" />
                <p className="text-xs font-semibold text-red-800">
                  {categoriesError}
                </p>
                <button
                  type="button"
                  onClick={fetchCategories}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : categories.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                No existen categorías viales disponibles en este momento.
              </div>
            ) : (
              <div className="space-y-2.5">
                {categories.map((category) => {
                  const Icon = getCategoryIconComponent(category);
                  const competenceLabel = getCategoryCompetenceLabel(
                    category.id,
                  );
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => selectCategory(category)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white p-4 text-left shadow-2xs transition hover:border-[#081D30] cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`rounded-lg border p-2.5 ${
                            categoryIconStyles[category.id] ||
                            categoryIconStyles["CAT-05"]
                          }`}
                        >
                          <Icon size={21} />
                        </div>
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-slate-800">
                            {category.name}
                          </p>
                          <span className="mt-0.5 block text-[11px] text-slate-500">
                            {competenceLabel}
                          </span>
                        </div>
                      </div>
                      <ChevronRight size={18} className="text-slate-400" />
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: CONFIRMAR Y ENVIAR REPORTE                              */}
        {/* ================================================================= */}
        {currentScreen === "confirm_report" && selectedCategory && (
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-2xl w-full mx-auto">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (isReportSubmitBlocked) return;
                setSubmitError(null);
                setShowTransmitConfirm(true);
              }}
              className="space-y-4"
            >
              <div className="flex items-center gap-2">
                <BackButton
                  onClick={() => setCurrentScreen("select_category")}
                />
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                    Confirmar reporte ciudadano
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Revise la ubicación y detalles antes de transmitir.
                  </p>
                </div>
              </div>

              {submitError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0 text-red-600"
                  />
                  <span className="leading-relaxed">{submitError}</span>
                </div>
              )}

              {/* Resumen de Clasificación con severidad fija de solo lectura */}
              <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Resumen de Clasificación
                  </p>
                  {(() => {
                    const sevKey = normalizeSeverityKey(
                      selectedCategory.severidad_defecto ||
                        selectedCategory.defaultSeverity ||
                        "MEDIA",
                    );
                    const sevMeta = SEVERITY_META[sevKey] || SEVERITY_META.MEDIA;
                    return (
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${sevMeta.badge}`}
                        title="Nivel de severidad asignado por categoría"
                      >
                        Severidad: {sevMeta.label}
                      </span>
                    );
                  })()}
                </div>
                <div className="text-xs">
                  <p className="font-bold text-slate-800 text-sm">
                    {selectedCategory.name}
                  </p>
                  <p className="mt-1 text-slate-500">
                    Entidad receptora:{" "}
                    {isLocating || isCheckingJurisdiction ? (
                      <strong className="text-blue-700">
                        Verificando jurisdicción...
                      </strong>
                    ) : assignedEntityLabel ? (
                      <strong className="text-slate-800">
                        {assignedEntityLabel}
                      </strong>
                    ) : jurisdictionInfo?.cobertura === false ? (
                      <strong className="text-rose-700">
                        Sin cobertura en esta ubicación
                      </strong>
                    ) : (
                      <strong className="text-slate-600">
                        {getCategoryCompetenceLabel(selectedCategory.id)}
                      </strong>
                    )}
                  </p>
                </div>
              </section>

              {/* Alerta destacada si no hay cobertura de jurisdicción */}
              {jurisdictionInfo?.cobertura === false && (
                <section className="rounded-xl border border-rose-300 bg-rose-50 p-4 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-rose-900">
                    <AlertTriangle
                      size={18}
                      className="mt-0.5 shrink-0 text-rose-600"
                    />
                    <div>
                      <p className="font-bold">Ubicación fuera de cobertura</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-rose-800">
                        {jurisdictionInfo.mensaje ||
                          "Lo sentimos, no hay una entidad con jurisdicción en tu ubicación para este tipo de incidente."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentScreen("select_category")}
                      className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      Cambiar categoría
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentScreen("home")}
                      className="rounded-lg bg-[#081D30] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Volver al inicio
                    </button>
                  </div>
                </section>
              )}

              {/* Ubicación Georreferenciada y Verificación Nominatim */}
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Ubicación Georreferenciada
                  </p>
                  {isLocating ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                      <Loader2 size={11} className="animate-spin" />
                      Capturando GPS...
                    </span>
                  ) : reportGeoStatus === "granted" && reportCoords ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      GPS fijado
                    </span>
                  ) : (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                      {reportGeoStatus === "denied"
                        ? "Permiso GPS denegado"
                        : "GPS no disponible"}
                    </span>
                  )}
                </div>

                {reportGeoError && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        size={15}
                        className="mt-0.5 shrink-0 text-amber-600"
                      />
                      <p className="text-[11px] leading-relaxed">
                        {reportGeoError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        requestReportGeolocation(selectedCategory.id)
                      }
                      disabled={isLocating}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Navigation size={12} />
                      <span>Reintentar GPS</span>
                    </button>
                  </div>
                )}

                {reportCoords && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
                      <div className="flex items-center gap-2">
                        <MapPin size={16} className="text-blue-600" />
                        <span>Coordenadas capturadas</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          requestReportGeolocation(selectedCategory.id)
                        }
                        disabled={isLocating || isCheckingJurisdiction}
                        className="text-[11px] font-bold text-blue-600 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        Actualizar GPS
                      </button>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                      <p className="font-mono text-[11px] text-slate-600">
                        Lat: {reportCoords.lat} | Lng: {reportCoords.lng}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Distrito detectado:{" "}
                        <strong className="font-bold text-slate-800">
                          {isCheckingJurisdiction
                            ? "Detectando..."
                            : districtName || "No detectado"}
                        </strong>
                      </p>
                    </div>
                  </>
                )}

                {isCheckingJurisdiction && (
                  <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-semibold text-blue-800">
                    <Loader2 size={13} className="animate-spin shrink-0" />
                    <span>
                      Consultando dirección real y verificando cobertura de
                      entidad...
                    </span>
                  </div>
                )}

                {jurisdictionError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2 text-xs text-red-800">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        size={15}
                        className="mt-0.5 shrink-0 text-red-600"
                      />
                      <p className="text-[11px] leading-relaxed">
                        {jurisdictionError}
                      </p>
                    </div>
                    {reportCoords && (
                      <button
                        type="button"
                        onClick={() =>
                          verifyLocationAndJurisdiction(
                            reportCoords.lat,
                            reportCoords.lng,
                            selectedCategory.id,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        <span>Reintentar verificación</span>
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Dirección o referencia
                  </label>
                  <textarea
                    rows={2}
                    value={addressReference}
                    onChange={(e) => setAddressReference(e.target.value)}
                    disabled={isCheckingJurisdiction}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs leading-relaxed outline-none focus:border-[#081D30] disabled:bg-slate-100 resize-y"
                    placeholder="Ej. Av. Abancay cdra. 4, frente a..."
                  />
                </div>
              </section>

              {/* Evidencia fotográfica real (File + ObjectURL + validación 5MB) */}
              <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Evidencia fotográfica opcional
                  </p>
                  <span className="text-[10px] text-slate-400">
                    JPG, PNG o WebP · Máx. 5 MB
                  </span>
                </div>

                {photoError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] font-medium text-red-700">
                    <AlertTriangle
                      size={14}
                      className="mt-0.5 shrink-0 text-red-600"
                    />
                    <span>{photoError}</span>
                  </div>
                )}

                {photoPreviewUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-40 overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
                      <img
                        src={photoPreviewUrl}
                        alt="Vista previa de evidencia"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        aria-label="Quitar fotografía"
                        className="absolute right-2 top-2 rounded-full bg-red-600 p-1 text-white shadow hover:bg-red-700 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    {photoFile && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">{photoFile.name}</span>
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="shrink-0 font-bold text-red-600 hover:underline cursor-pointer"
                        >
                          Quitar foto
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-center text-[11px] font-bold text-slate-700 transition hover:border-[#081D30]">
                      <Camera size={20} className="text-[#081D30]" />
                      Tomar Foto
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={uploadPhoto}
                        className="hidden"
                      />
                    </label>
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-center text-[11px] font-bold text-slate-700 transition hover:border-[#081D30]">
                      <Image size={20} className="text-[#081D30]" />
                      Subir de Galería
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={uploadPhoto}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </section>

              {/* Descripción adicional con límite de 300 caracteres */}
              <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Descripción adicional
                </label>
                <textarea
                  rows={3}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={description}
                  onChange={(event) =>
                    setDescription(
                      event.target.value.slice(0, MAX_DESCRIPTION_LENGTH),
                    )
                  }
                  placeholder="Observaciones opcionales sobre el incidente vial..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs outline-none focus:ring-1 focus:ring-[#081D30]"
                />
                <p className="text-right text-[11px] text-slate-400">
                  {MAX_DESCRIPTION_LENGTH - description.length} caracteres
                  restantes
                </p>
              </section>

              <button
                type="submit"
                disabled={isReportSubmitBlocked}
                className="w-full rounded-xl bg-[#081D30] py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-md transition hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Enviar Reporte Oficial
              </button>
            </form>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: MONITOR VIAL REAL (GEOLOCALIZACIÓN + LEAFLET MAP)       */}
        {/* ================================================================= */}
        {currentScreen === "monitor" && (
          <main className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-slate-800">
                    Monitor Vial Georreferenciado
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Incidentes reales reportados cerca de tu ubicación
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={requestMonitorGeolocation}
                  disabled={geoPermissionState === "locating"}
                  className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {geoPermissionState === "locating" ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Navigation size={14} />
                  )}
                  <span>
                    {geoPermissionState === "locating"
                      ? "Obteniendo GPS..."
                      : "Usar mi ubicación GPS"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => fetchNearbyReports()}
                  disabled={isNearbyLoading}
                  className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Actualizar incidentes cercanos"
                >
                  <RefreshCw
                    size={14}
                    className={isNearbyLoading ? "animate-spin" : ""}
                  />
                  <span>Actualizar</span>
                </button>
              </div>
            </div>

            {/* Banner explicativo si el usuario no concedió permiso GPS o falló la señal */}
            {geoErrorMessage && (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    size={17}
                    className="mt-0.5 shrink-0 text-amber-600"
                  />
                  <div>
                    <p className="font-bold">Aviso de geolocalización</p>
                    <p className="mt-0.5 text-[11px] text-amber-800 leading-relaxed">
                      {geoErrorMessage}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={requestMonitorGeolocation}
                  className="shrink-0 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Reintentar GPS
                </button>
              </div>
            )}

            {/* Barra de Configuración del Monitor Vial (Zona de referencia, Radio, Categoría y Estado) */}
            <section className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                  Zona / Punto de referencia
                </label>
                <select
                  value={
                    REFERENCE_ZONES.find(
                      (z) =>
                        Math.abs(z.lat - monitorLocation.lat) < 0.001 &&
                        Math.abs(z.lng - monitorLocation.lng) < 0.001
                    )?.label || "CUSTOM"
                  }
                  onChange={(e) => {
                    const zone = REFERENCE_ZONES.find(
                      (z) => z.label === e.target.value
                    );
                    if (zone) {
                      setMonitorLocation({
                        lat: zone.lat,
                        lng: zone.lng,
                        source: "manual",
                        label: zone.label,
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#081D30]"
                >
                  {monitorLocation.source === "gps" && (
                    <option value="CUSTOM">📍 Mi ubicación GPS actual</option>
                  )}
                  {monitorLocation.source === "manual" &&
                    !REFERENCE_ZONES.some(
                      (z) =>
                        Math.abs(z.lat - monitorLocation.lat) < 0.001 &&
                        Math.abs(z.lng - monitorLocation.lng) < 0.001
                    ) && (
                      <option value="CUSTOM">
                        📌 Punto elegido en el mapa ({monitorLocation.lat},{" "}
                        {monitorLocation.lng})
                      </option>
                    )}
                  {REFERENCE_ZONES.map((zone) => (
                    <option key={zone.label} value={zone.label}>
                      {zone.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                  Radio de búsqueda
                </label>
                <select
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#081D30]"
                >
                  {[1, 3, 5, 10, 25, 50].map((r) => (
                    <option key={r} value={r}>
                      Radio de {r} km
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                  Categoría de incidente
                </label>
                <select
                  value={monitorCategoryFilter}
                  onChange={(e) => setMonitorCategoryFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#081D30]"
                >
                  <option value="TODAS">Todas las categorías</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                  Estado del reporte
                </label>
                <select
                  value={monitorStatusFilter}
                  onChange={(e) => setMonitorStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#081D30]"
                >
                  <option value="ACTIVOS">Activos (En atención)</option>
                  <option value="TODOS">Todos los estados</option>
                  <option value="REGISTRADO">Registrado</option>
                  <option value="EVALUACION">En Evaluación</option>
                  <option value="REPARACION">En Reparación</option>
                  <option value="RESUELTO">Resuelto</option>
                </select>
              </div>
            </section>

            {/* Mapa Interactivo Leaflet + OpenStreetMap */}
            <RoadMonitorMap
              userLocation={monitorLocation}
              radiusKm={radiusKm}
              incidents={filteredNearbyIncidents}
              selectedIncidentId={selectedMonitorIncident?.id}
              onSelectIncident={(inc) => setSelectedMonitorIncident(inc)}
              onChangeReferenceLocation={(coords) => {
                setMonitorLocation({
                  ...coords,
                  label: `Punto seleccionado (${coords.lat}, ${coords.lng})`,
                });
              }}
            />

            {/* Tarjeta de Detalle Rápido cuando se selecciona un marcador en el mapa */}
            {selectedMonitorIncident && (
              <section className="rounded-xl border-2 border-[#081D30] bg-white p-4 shadow-md animate-in fade-in duration-150">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                        {selectedMonitorIncident.ticketNumber}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                          (
                            INCIDENT_STATUS[selectedMonitorIncident.status] ||
                            INCIDENT_STATUS.REGISTRADO
                          ).badge
                        }`}
                      >
                        {
                          (
                            INCIDENT_STATUS[selectedMonitorIncident.status] ||
                            INCIDENT_STATUS.REGISTRADO
                          ).label
                        }
                      </span>
                      {formatDistanceLabel(
                        selectedMonitorIncident.distanceKm
                      ) && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200">
                          📍{" "}
                          {formatDistanceLabel(
                            selectedMonitorIncident.distanceKm
                          )}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                      {selectedMonitorIncident.categoryName}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMonitorIncident(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    aria-label="Cerrar selección"
                  >
                    <X size={16} />
                  </button>
                </div>

                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {selectedMonitorIncident.description ||
                    "Incidente vial reportado en la vía pública."}
                </p>

                {selectedMonitorIncident.photoUrl && (
                  <div className="mt-3 h-40 overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                    <img
                      src={selectedMonitorIncident.photoUrl}
                      alt="Evidencia del incidente vial"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <div>
                    <span className="font-semibold text-slate-700">
                      {selectedMonitorIncident.address}
                    </span>{" "}
                    · {selectedMonitorIncident.district}
                  </div>
                  <span>
                    Reportado:{" "}
                    {formatDateShort(selectedMonitorIncident.createdAt)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openReportDetail(selectedMonitorIncident)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Ver trazabilidad completa
                  </button>

                  {!selectedMonitorIncident.esMio && (
                    <button
                      type="button"
                      disabled={
                        confirmingIncidentId === selectedMonitorIncident.id
                      }
                      onClick={() =>
                        handleConfirmNearbyIncident(selectedMonitorIncident)
                      }
                      className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      <ThumbsUp size={13} />
                      <span>
                        Confirmar incidencia (
                        {selectedMonitorIncident.confirmaciones_count ?? 0})
                      </span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* retroalimentación al confirmar un incidente */}
            {confirmFeedback && (
              <div
                className={`rounded-xl border p-3 text-xs font-medium ${
                  confirmFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {confirmFeedback.message}
              </div>
            )}

            {/* Lista de Reportes Cercanos Ordenados por Cercanía */}
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Reportes Cercanos Ordenados por Distancia (
                {filteredNearbyIncidents.length})
              </h3>
              <span className="font-mono text-[11px] text-slate-500">
                Ref: {monitorLocation.lat.toFixed(4)},{" "}
                {monitorLocation.lng.toFixed(4)}
              </span>
            </div>

            {isNearbyLoading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <Loader2
                  size={22}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                />
                Buscando reportes viales dentro de {radiusKm} km...
              </div>
            ) : nearbyError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 py-8 px-4 text-center space-y-2.5">
                <AlertTriangle size={24} className="mx-auto text-red-600" />
                <p className="text-xs font-bold text-red-800">{nearbyError}</p>
                <button
                  type="button"
                  onClick={() => fetchNearbyReports()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : filteredNearbyIncidents.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white py-10 px-4 text-center">
                <MapPin size={28} className="mx-auto mb-2 text-slate-400" />
                <p className="text-xs font-bold text-slate-700">
                  No se encontraron reportes en un radio de {radiusKm} km
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Puedes ampliar el radio de búsqueda a 25 km o 50 km, o elegir
                  otra zona de referencia.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredNearbyIncidents.map((incident) => {
                  const status =
                    INCIDENT_STATUS[incident.status] ||
                    INCIDENT_STATUS.REGISTRADO;
                  const distLabel = formatDistanceLabel(incident.distanceKm);
                  const isSelected = selectedMonitorIncident?.id === incident.id;

                  return (
                    <article
                      key={incident.id}
                      onClick={() => setSelectedMonitorIncident(incident)}
                      className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-2xs transition cursor-pointer ${
                        isSelected
                          ? "border-[#081D30] ring-2 ring-[#081D30]/15"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              {incident.ticketNumber}
                            </span>
                            {distLabel && (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                {distLabel}
                              </span>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${status.badge}`}
                          >
                            {status.label}
                          </span>
                        </div>

                        <h4 className="mt-2 text-xs sm:text-sm font-bold text-slate-800">
                          {incident.categoryName}
                        </h4>

                        {incident.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600 leading-relaxed">
                            {incident.description}
                          </p>
                        )}

                        {incident.photoUrl && (
                          <div className="mt-2.5 h-32 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            <img
                              src={incident.photoUrl}
                              alt="Evidencia fotográfica del incidente"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-700">
                            📍 {incident.address} ({incident.district})
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>{formatDateShort(incident.createdAt)}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReportDetail(incident);
                              }}
                              className="font-bold text-blue-600 hover:underline cursor-pointer"
                            >
                              Detalles
                            </button>
                            {!incident.esMio && (
                              <button
                                type="button"
                                disabled={confirmingIncidentId === incident.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConfirmNearbyIncident(incident);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                              >
                                <ThumbsUp size={11} />
                                <span>
                                  Confirmar ({incident.confirmaciones_count ?? 0})
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: HISTORIAL DE MIS REPORTES                               */}
        {/* ================================================================= */}
        {currentScreen === "history" && (
          <main className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <h2 className="truncate text-sm sm:text-base font-bold uppercase tracking-wide text-slate-800">
                  Mis Reportes Ciudadanos
                </h2>
              </div>
              <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700">
                {citizenIncidents.length} reportes
              </span>
            </div>

            {/* Cinta compacta de estadísticas de participación ciudadana */}
            <div className="mb-4 grid grid-cols-4 gap-2">
              <div className="rounded-xl border border-slate-200 bg-white p-2 text-center shadow-2xs">
                <span className="block text-[10px] font-semibold uppercase text-slate-500">
                  Total
                </span>
                <p className="mt-0.5 text-base sm:text-lg font-extrabold text-[#081D30]">
                  {citizenStats.total}
                </p>
                <span className="block text-[9px] text-slate-400">Enviados</span>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-2 text-center shadow-2xs">
                <span className="block text-[10px] font-semibold uppercase text-amber-800">
                  Eval.
                </span>
                <p className="mt-0.5 text-base sm:text-lg font-extrabold text-amber-700">
                  {citizenStats.enEvaluacion}
                </p>
                <span className="block text-[9px] text-amber-700/80">Revisión</span>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-2 text-center shadow-2xs">
                <span className="block text-[10px] font-semibold uppercase text-blue-800">
                  Repar.
                </span>
                <p className="mt-0.5 text-base sm:text-lg font-extrabold text-blue-700">
                  {citizenStats.enReparacion}
                </p>
                <span className="block text-[9px] text-blue-700/80">Cuadrilla</span>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2 text-center shadow-2xs">
                <span className="block text-[10px] font-semibold uppercase text-emerald-800">
                  Resuelt.
                </span>
                <p className="mt-0.5 text-base sm:text-lg font-extrabold text-emerald-700">
                  {citizenStats.resueltos}
                </p>
                <span className="block text-[9px] text-emerald-700/80">Concluido</span>
              </div>
            </div>

            {evidenceSuccessBanner && (
              <div className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <div className="flex items-start gap-2">
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-emerald-600"
                  />
                  <span className="font-semibold leading-snug">
                    {evidenceSuccessBanner.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEvidenceSuccessBanner(null)}
                  className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  aria-label="Cerrar confirmación"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                />
                Consultando historial de reportes...
              </div>
            ) : incidentsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 py-10 px-4 text-center space-y-2.5">
                <AlertTriangle size={26} className="mx-auto text-red-600" />
                <p className="text-xs font-bold text-red-800">
                  {incidentsError}
                </p>
                <button
                  type="button"
                  onClick={fetchIncidents}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : citizenIncidents.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <FileText size={36} className="mx-auto mb-2 opacity-40" />
                <p className="text-xs font-semibold text-slate-600">
                  No tiene incidentes registrados en su historial.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {citizenIncidents.map((item) => {
                  const status =
                    INCIDENT_STATUS[item.status] || INCIDENT_STATUS.REGISTRADO;
                  const hasPhoto = isValidHttpsUrl(item.photoUrl);
                  const canEditEvidence = canUpdateEvidenceStatus(item.status);
                  return (
                    <article
                      key={item.id}
                      onClick={() => openReportDetail(item)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-blue-400 hover:shadow-sm"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                          {item.ticketNumber}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${status.badge}`}
                        >
                          {status.label}
                        </span>
                      </div>

                      <div className="flex items-start gap-3">
                        {hasPhoto && (
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            <img
                              src={item.photoUrl}
                              alt="Evidencia del reporte"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-slate-800">
                            {item.categoryName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.address} · {item.district}
                          </p>
                          {item.description && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[10px] text-slate-500">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate font-semibold text-slate-700">
                            {item.entityName}
                          </span>
                          <span className="shrink-0 flex items-center gap-1">
                            <Clock size={12} />
                            {formatDateShort(item.createdAt)}
                          </span>
                        </div>

                        {canEditEvidence && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEvidenceModal(item);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                          >
                            <Camera size={12} />
                            <span>
                              {hasPhoto ? "Actualizar foto" : "Adjuntar foto"}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* ================================================================= */}
        {/* MODAL DE CONFIRMACIÓN DE ENVÍO DE REPORTE                         */}
        {/* ================================================================= */}
        {showTransmitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
              <h3 className="text-sm font-bold text-slate-800">
                Confirmar envío
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                ¿Desea transmitir este reporte a{" "}
                {assignedEntityLabel || "la entidad competente"}?
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowTransmitConfirm(false)}
                  disabled={isSubmitting}
                  className="rounded-lg border border-slate-300 py-2.5 text-xs font-bold text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Revisar
                </button>
                <button
                  type="button"
                  onClick={submitReport}
                  disabled={isSubmitting}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#081D30] px-2 py-2.5 text-xs font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={14} className="shrink-0 animate-spin" />
                      <span>Procesando reporte...</span>
                    </>
                  ) : (
                    "Confirmar Envío"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODAL DE ÉXITO AL CREAR UN REPORTE                                */}
        {/* ================================================================= */}
        {successTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-2xl">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 size={28} />
              </div>
              <h3 className="text-sm font-bold uppercase text-slate-800">
                Reporte transmitido
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                El incidente fue ingresado al sistema de fiscalización y se ha
                generado tu notificación de recepción.
              </p>
              <div className="my-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left font-mono text-xs">
                <p>
                  Folio: <strong>{successTicket.ticketNumber}</strong>
                </p>
                <p className="mt-1">
                  Entidad: <strong>{successTicket.entityName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuccessTicket(null);
                  setCurrentScreen("history");
                }}
                className="w-full rounded-lg bg-[#081D30] py-2.5 text-xs font-bold uppercase text-white cursor-pointer"
              >
                Ver en Mis Reportes
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODAL DE DETALLE Y TRAZABILIDAD DEL REPORTE                       */}
        {/* ================================================================= */}
        {reportDetailModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReportDetailModal(null);
            }}
          >
            <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
                <div>
                  <span className="font-mono text-[11px] font-bold text-blue-300">
                    {reportDetailModal.ticketNumber || "Detalle de Reporte"}
                  </span>
                  <h3 className="text-sm font-bold">
                    {reportDetailModal.categoryName || "Incidente Vial"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportDetailModal(null)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                  aria-label="Cerrar detalle"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded border px-2.5 py-1 text-xs font-bold ${
                      (
                        INCIDENT_STATUS[reportDetailModal.status] ||
                        INCIDENT_STATUS.REGISTRADO
                      ).badge
                    }`}
                  >
                    Estado actual:{" "}
                    {
                      (
                        INCIDENT_STATUS[reportDetailModal.status] ||
                        INCIDENT_STATUS.REGISTRADO
                      ).label
                    }
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Confirmaciones vecinales:{" "}
                    <strong>
                      {reportDetailModal.confirmaciones_count ?? 0}
                    </strong>
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                  <p>
                    <span className="text-slate-400">Entidad asignada:</span>{" "}
                    <strong className="text-slate-800">
                      {reportDetailModal.entityName}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Ubicación:</span>{" "}
                    <strong className="text-slate-800">
                      {reportDetailModal.address} ({reportDetailModal.district})
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Coordenadas:</span>{" "}
                    <span className="font-mono text-slate-700">
                      {reportDetailModal.lat}, {reportDetailModal.lng}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-400">Descripción:</span>{" "}
                    <span className="text-slate-700">
                      {reportDetailModal.description || "Sin observaciones"}
                    </span>
                  </p>
                  {reportDetailModal.motivo_desestimacion && (
                    <p className="text-rose-700 font-semibold">
                      Motivo de desestimación:{" "}
                      {reportDetailModal.motivo_desestimacion}
                    </p>
                  )}
                </div>

                {isValidHttpsUrl(reportDetailModal.photoUrl) ? (
                  <div className="space-y-2">
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 h-44">
                      <img
                        src={reportDetailModal.photoUrl}
                        alt="Evidencia del incidente"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    {citizenIncidents.some(
                      (i) => i.id === reportDetailModal.id,
                    ) &&
                      canUpdateEvidenceStatus(reportDetailModal.status) && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => openEvidenceModal(reportDetailModal)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                          >
                            <Camera size={13} />
                            <span>Actualizar foto</span>
                          </button>
                        </div>
                      )}
                  </div>
                ) : (
                  citizenIncidents.some(
                    (i) => i.id === reportDetailModal.id,
                  ) &&
                  canUpdateEvidenceStatus(reportDetailModal.status) && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
                      <span className="text-[11px] text-slate-500">
                        Este reporte aún no tiene fotografía adjunta.
                      </span>
                      <button
                        type="button"
                        onClick={() => openEvidenceModal(reportDetailModal)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Camera size={13} />
                        <span>Adjuntar foto</span>
                      </button>
                    </div>
                  )
                )}

                {/* Línea de tiempo del historial de estados */}
                <div>
                  <h4 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Historial Auditable de Estados
                  </h4>
                  {isDetailLoading ? (
                    <div className="py-4 text-center text-slate-400">
                      <Loader2 size={16} className="mx-auto animate-spin" />
                    </div>
                  ) : Array.isArray(reportDetailModal.historial) &&
                    reportDetailModal.historial.length > 0 ? (
                    <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3 pl-4">
                      {reportDetailModal.historial.map((h) => {
                        const st =
                          INCIDENT_STATUS[h.estado_nuevo] ||
                          INCIDENT_STATUS.REGISTRADO;
                        return (
                          <li key={h.id} className="relative">
                            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-white" />
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${st.badge}`}
                              >
                                {st.label}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {formatDateShort(h.creado_en)}
                              </span>
                            </div>
                            {h.nota_observacion && (
                              <p className="mt-1 text-[11px] text-slate-600">
                                {h.nota_observacion}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Reporte registrado en el sistema.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-right">
                <button
                  type="button"
                  onClick={() => setReportDetailModal(null)}
                  className="rounded-lg bg-[#081D30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODAL COMPACTO: SUBSANACIÓN / ACTUALIZACIÓN DE EVIDENCIA (OPCIÓN A)*/}
        {/* ================================================================= */}
        {evidenceEditIncident && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeEvidenceModal();
            }}
          >
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
                <div>
                  <span className="font-mono text-[11px] font-bold text-blue-300">
                    {evidenceEditIncident.ticketNumber}
                  </span>
                  <h3 className="text-sm font-bold">
                    {isValidHttpsUrl(evidenceEditIncident.photoUrl)
                      ? "Actualizar evidencia fotográfica"
                      : "Adjuntar evidencia fotográfica"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeEvidenceModal}
                  disabled={isUploadingEvidence}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40 cursor-pointer"
                  aria-label="Cerrar actualización de evidencia"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  Adjunte una fotografía nítida de la incidencia vial. La nueva
                  evidencia será almacenada y re-evaluada automáticamente por el
                  sistema.
                </p>

                {evidenceError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-[11px] font-medium text-red-700">
                    <AlertTriangle
                      size={14}
                      className="mt-0.5 shrink-0 text-red-600"
                    />
                    <span>{evidenceError}</span>
                  </div>
                )}

                {evidencePreviewUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-44 overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
                      <img
                        src={evidencePreviewUrl}
                        alt="Vista previa de nueva evidencia"
                        className="h-full w-full object-cover"
                      />
                      {!isUploadingEvidence && (
                        <button
                          type="button"
                          onClick={handleClearEvidenceFile}
                          aria-label="Quitar fotografía seleccionada"
                          className="absolute right-2 top-2 rounded-full bg-red-600 p-1 text-white shadow hover:bg-red-700 cursor-pointer"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                    {evidenceFile && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">{evidenceFile.name}</span>
                        {!isUploadingEvidence && (
                          <button
                            type="button"
                            onClick={handleClearEvidenceFile}
                            className="shrink-0 font-bold text-red-600 hover:underline cursor-pointer"
                          >
                            Cambiar foto
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 p-4 text-center text-[11px] font-bold text-slate-700 transition hover:border-[#081D30]">
                        <Camera size={20} className="text-[#081D30]" />
                        Tomar Foto
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="environment"
                          onChange={handleEvidenceFileSelect}
                          className="hidden"
                        />
                      </label>
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 p-4 text-center text-[11px] font-bold text-slate-700 transition hover:border-[#081D30]">
                        <Image size={20} className="text-[#081D30]" />
                        Subir de Galería
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleEvidenceFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <p className="text-center text-[10px] text-slate-400">
                      Formatos permitidos: JPG, PNG o WebP · Máximo 5 MB
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={closeEvidenceModal}
                    disabled={isUploadingEvidence}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitEvidenceUpdate}
                    disabled={!evidenceFile || isUploadingEvidence}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isUploadingEvidence ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Subiendo y analizando con IA...</span>
                      </>
                    ) : (
                      <span>Guardar y re-evaluar</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODAL DE SEGURIDAD 2FA (DESDE MI PERFIL)                          */}
        {/* ================================================================= */}
        <Security2FAModal
          isOpen={isSecurityModalOpen}
          onClose={() => setIsSecurityModalOpen(false)}
        />
      </div>
    </div>
  );
};
