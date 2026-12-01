import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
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
const categoryIconStyle = "border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]";

const getHistoryDotClass = (estado) => {
  switch (String(estado || "").toUpperCase()) {
    case "EVALUACION":
      return "bg-amber-600";
    case "REPARACION":
      return "bg-[#1E5678]";
    case "RESUELTO":
      return "bg-emerald-600";
    case "DESESTIMADO":
      return "bg-[#B91C1C]";
    default:
      return "bg-[#475569]";
  }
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
        badgeClass: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
        iconBgClass: "bg-[#065F46] text-white",
        unreadCardClass:
          "border-[#A7F3D0] bg-[#ECFDF5]/60 hover:bg-[#ECFDF5]",
        dotClass: "bg-emerald-600 ring-emerald-200",
      };
    case "ACTUALIZACION_ESTADO":
      return {
        Icon: RefreshCw,
        label: "Seguimiento",
        badgeClass: "bg-[#F0F9FF] text-[#075985] border-[#BAE6FD]",
        iconBgClass: "bg-[#1E5678] text-white",
        unreadCardClass:
          "border-[#BAE6FD] bg-[#F0F9FF]/70 hover:bg-[#F0F9FF]",
        dotClass: "bg-[#1E5678] ring-[#BAE6FD]",
      };
    case "DESESTIMACION":
    case "DESESTIMADO":
      return {
        Icon: XCircle,
        label: "Desestimado",
        badgeClass: "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]",
        iconBgClass: "bg-[#B91C1C] text-white",
        unreadCardClass:
          "border-[#FECACA] bg-[#FEF2F2]/70 hover:bg-[#FEF2F2]",
        dotClass: "bg-[#B91C1C] ring-[#FECACA]",
      };
    case "SOLICITUD_EVIDENCIA":
      return {
        Icon: Camera,
        label: "Evidencia",
        badgeClass: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
        iconBgClass: "bg-amber-600 text-white",
        unreadCardClass:
          "border-[#FDE68A] bg-[#FFFBEB]/80 hover:bg-[#FFFBEB]",
        dotClass: "bg-amber-600 ring-[#FDE68A]",
      };
    case "ADVERTENCIA":
    case "ALERTA":
    case "CRITICA":
    case "URGENTE":
      return {
        Icon: AlertTriangle,
        label: "Advertencia",
        badgeClass: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
        iconBgClass: "bg-amber-600 text-white",
        unreadCardClass:
          "border-[#FDE68A] bg-[#FFFBEB]/80 hover:bg-[#FFFBEB]",
        dotClass: "bg-amber-600 ring-[#FDE68A]",
      };
    default: {
      const isTitleWarning =
        titleUpper.includes("ADVERTENCIA") || titleUpper.includes("ALERTA");
      if (isTitleWarning) {
        return {
          Icon: AlertTriangle,
          label: "Advertencia",
          badgeClass: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
          iconBgClass: "bg-amber-600 text-white",
          unreadCardClass:
            "border-[#FDE68A] bg-[#FFFBEB]/80 hover:bg-[#FFFBEB]",
          dotClass: "bg-amber-600 ring-[#FDE68A]",
        };
      }
      return {
        Icon: Bell,
        label: "Aviso",
        badgeClass: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
        iconBgClass: "bg-[#081D30] text-white",
        unreadCardClass:
          "border-[#BAE6FD] bg-[#F0F9FF]/60 hover:bg-[#F0F9FF]",
        dotClass: "bg-[#1E5678] ring-[#BAE6FD]",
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
    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#475569] transition-colors duration-150 hover:bg-[#D8E0E8]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
    aria-label="Volver"
  >
    <ArrowLeft size={18} aria-hidden="true" />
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
    <div className="flex min-h-screen justify-center bg-[#081D30] px-0 sm:px-4 sm:py-6">
      <div className="relative flex min-h-screen w-full max-w-md flex-col bg-[#EEF2F6] shadow-[var(--shadow-modal)] sm:min-h-[820px] sm:overflow-hidden sm:rounded-2xl">
        {/* ================================================================= */}
        {/* BARRA SUPERIOR CIUDADANA (MOBILE-FIRST)                           */}
        {/* ================================================================= */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#D8E0E8] bg-white px-4 py-3 text-[#0F172A]">
          <button
            type="button"
            onClick={() => setCurrentScreen("home")}
            className="rounded-md px-1 py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
          >
            <h1
              className="text-base font-bold tracking-tight text-[#081D30]"
              translate="no"
            >
              VíaAlerta
            </h1>
          </button>

          {/* Controles Superiores: Campana de Notificaciones + Avatar de Iniciales */}
          <div className="flex items-center gap-2">
            {/* Botón de Notificaciones con Contador en Tiempo Real */}
            <button
              type="button"
              onClick={() => setCurrentScreen("notifications")}
              className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-[background-color,border-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                currentScreen === "notifications"
                  ? "border-[#1E5678] bg-[#F0F9FF] text-[#1E5678]"
                  : "border-[#D8E0E8] bg-white text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
              aria-label={
                unreadCount > 0
                  ? `Notificaciones (${unreadCount} sin leer)`
                  : "Notificaciones"
              }
              title="Centro de Notificaciones"
            >
              <Bell size={17} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-white bg-[#B91C1C] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {/* Círculo con Iniciales del Ciudadano */}
            <button
              type="button"
              onClick={() => setCurrentScreen("profile")}
              className={`flex h-9 w-9 items-center justify-center rounded-full bg-[#081D30] text-xs font-semibold tracking-wide text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer ${
                currentScreen === "profile"
                  ? "ring-2 ring-[#1E5678] ring-offset-2"
                  : ""
              }`}
              aria-label={`Abrir perfil de ${user?.name || "Ciudadano"}`}
              title="Mi Perfil"
            >
              {userInitials}
            </button>
          </div>
        </header>

        {/* ================================================================= */}
        {/* AVISO FLOTANTE EN TIEMPO REAL CUANDO LLEGA UNA NOTIFICACIÓN       */}
        {/* ================================================================= */}
        {realtimeToast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed right-4 top-16 z-40 w-[calc(100%-2rem)] max-w-sm animate-popover"
          >
            <div className="flex items-start gap-3 rounded-xl border border-[#D8E0E8] bg-white p-3.5 shadow-[var(--shadow-popover)]">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#081D30] text-white">
                <Bell size={16} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A]">
                  {realtimeToast.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#475569]">
                  {realtimeToast.message}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectNotification(realtimeToast)}
                    className="rounded text-[11px] font-semibold text-[#1E5678] hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    Ver reporte ahora
                  </button>
                  <button
                    type="button"
                    onClick={() => setRealtimeToast(null)}
                    className="rounded text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRealtimeToast(null)}
                className="rounded-md p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* PANTALLA PRINCIPAL: DASHBOARD CIUDADANO MOBILE-FIRST              */}
        {/* ================================================================= */}
        {currentScreen === "home" && (
          <main className="flex flex-1 flex-col space-y-5 p-4 sm:p-5">
            {/* Tarjeta Hero Principal */}
            <section className="rounded-xl bg-[#081D30] p-5 text-white">
              <h2 className="text-lg font-bold tracking-tight text-white leading-snug">
                ¿Detectaste un incidente en la vía pública?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Reporta daños de asfalto o redes para canalización a tu
                municipalidad o SEDAPAL según tu ubicación.
              </p>

              <button
                type="button"
                onClick={() => setCurrentScreen("select_category")}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#B91C1C] py-3 text-xs sm:text-sm font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#991B1B] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#081D30] cursor-pointer"
              >
                <AlertTriangle size={17} aria-hidden="true" />
                <span>Reportar incidente</span>
              </button>
            </section>

            {/* Sección 1: Reporte rápido */}
            <section aria-labelledby="home-quick-report-heading">
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="home-quick-report-heading"
                  className="text-xs font-semibold text-[#475569]"
                >
                  Reporte rápido
                </h3>
                <button
                  type="button"
                  onClick={() => setCurrentScreen("select_category")}
                  className="rounded text-[11px] font-semibold text-[#1E5678] hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  Ver todas
                </button>
              </div>

              {isCategoriesLoading ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#D8E0E8] bg-white px-3.5 py-4 text-xs text-[#475569]">
                  <Loader2
                    size={15}
                    className="animate-spin text-[#081D30]"
                    aria-hidden="true"
                  />
                  <span>Cargando categorías viales…</span>
                </div>
              ) : categoriesError ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
                  <span>No se pudo cargar el catálogo.</span>
                  <button
                    type="button"
                    onClick={fetchCategories}
                    className="shrink-0 rounded-lg border border-[#FDE68A] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FFFBEB] cursor-pointer"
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
                        className="flex items-center gap-2.5 rounded-xl border border-[#D8E0E8] bg-white p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                          <Icon size={15} aria-hidden="true" />
                        </div>
                        <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#0F172A]">
                          {category.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Sección 2: Seguimiento y mapa */}
            <section aria-labelledby="home-tracking-heading">
              <h3
                id="home-tracking-heading"
                className="mb-2 text-xs font-semibold text-[#475569]"
              >
                Seguimiento y mapa
              </h3>
              <div className="divide-y divide-[#D8E0E8] overflow-hidden rounded-xl border border-[#D8E0E8] bg-white">
                <button
                  type="button"
                  onClick={() => setCurrentScreen("history")}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#081D30] text-white">
                      <Clock size={17} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-[#0F172A]">
                        Mis Reportes
                      </span>
                      <span className="block text-xs text-[#64748B] tabular-nums">
                        {citizenIncidents.length}{" "}
                        {citizenIncidents.length === 1
                          ? "registrado"
                          : "registrados"}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={17}
                    className="shrink-0 text-[#64748B]"
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentScreen("monitor")}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E5678] text-white">
                      <Layers size={17} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-[#0F172A]">
                        Monitor Vial
                      </span>
                      <span className="block text-xs text-[#64748B]">
                        Mapa de incidentes en tu zona
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={17}
                    className="shrink-0 text-[#64748B]"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </section>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: CENTRO DE NOTIFICACIONES (NATIVO MÓVIL)                 */}
        {/* ================================================================= */}
        {currentScreen === "notifications" && (
          <main className="flex-1 overflow-y-auto p-4 sm:p-5">
            {/* Cabecera con BackButton y Título */}
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <h2 className="truncate text-base font-semibold tracking-tight text-[#0F172A]">
                  Centro de notificaciones
                </h2>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="shrink-0 rounded text-xs font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  Marcar leídas
                </button>
              )}
            </div>

            {/* Pestañas "Todas" y "No leídas" */}
            <div className="mb-4 flex rounded-xl border border-[#D8E0E8] bg-[#E2E8F0]/70 p-1">
              <button
                type="button"
                onClick={() => setNotificationTab("todas")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 cursor-pointer ${
                  notificationTab === "todas"
                    ? "bg-white text-[#081D30]"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                Todas ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setNotificationTab("no_leidas")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 cursor-pointer ${
                  notificationTab === "no_leidas"
                    ? "bg-white text-[#081D30]"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                No leídas ({unreadCount})
              </button>
            </div>

            {/* Lista de Notificaciones */}
            {notificationsError && (
              <div
                role="alert"
                className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    size={15}
                    className="mt-0.5 shrink-0 text-[#B91C1C]"
                    aria-hidden="true"
                  />
                  <span>{notificationsError}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchNotifications}
                  className="shrink-0 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            )}

            {isNotificationsLoading ? (
              <div className="py-12 text-center text-xs text-[#475569]">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                  aria-hidden="true"
                />
                Consultando tus notificaciones…
              </div>
            ) : displayedNotifications.length === 0 ? (
              <div className="rounded-xl border border-[#D8E0E8] bg-white px-4 py-12 text-center">
                <Bell
                  size={30}
                  className="mx-auto mb-2 text-[#64748B]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#0F172A]">
                  {notificationTab === "no_leidas"
                    ? "No tienes notificaciones pendientes por leer"
                    : "Aún no has recibido notificaciones"}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Las actualizaciones de tus reportes y avisos institucionales
                  aparecerán aquí.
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
                      className={`relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-[border-color,background-color] duration-150 cursor-pointer ${
                        !notif.is_read
                          ? unreadCardClass
                          : "border-[#D8E0E8] bg-white hover:border-[#1E5678] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBgClass}`}
                      >
                        <NotifIcon size={17} aria-hidden="true" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs font-semibold ${
                              !notif.is_read
                                ? "text-[#0F172A]"
                                : "text-[#475569]"
                            }`}
                          >
                            {notif.title}
                          </span>
                          {!notif.is_read && (
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ring-2 ${dotClass}`}
                              aria-label="No leída"
                            />
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                          >
                            {typeLabel}
                          </span>
                          {notif.ticket_folio && (
                            <span className="rounded border border-[#D8E0E8] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#475569]">
                              {notif.ticket_folio}
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 break-words text-xs leading-snug text-[#475569]">
                          {notif.message}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>{formatNotificationDate(notif.created_at)}</span>
                          {(notif.report_id || notif.ticket_folio) && (
                            <span className="font-semibold text-[#1E5678]">
                              Ver reporte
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
              <h2 className="text-base font-semibold tracking-tight text-[#0F172A]">
                Mi perfil ciudadano
              </h2>
            </div>

            <section className="rounded-xl border border-[#D8E0E8] bg-white p-5">
              {/* A. Cabecera Centrada del Usuario */}
              <div className="text-center">
                <div
                  className={`mx-auto mb-3 flex h-18 w-18 items-center justify-center rounded-full bg-[#081D30] text-xl font-bold tracking-wider text-white ${
                    user?.dos_pasos_activo
                      ? "ring-2 ring-emerald-600 ring-offset-2"
                      : ""
                  }`}
                >
                  {userInitials}
                </div>
                <h3 className="text-center text-base font-semibold text-[#0F172A]">
                  {user?.name}
                </h3>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-md border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                    Ciudadano registrado
                  </span>
                  {user?.dos_pasos_activo ? (
                    <span className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                      2FA activo
                    </span>
                  ) : (
                    <span className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                      2FA inactivo
                    </span>
                  )}
                </div>
              </div>

              {/* B. Lista Tipográfica de Datos */}
              <div className="mt-5 space-y-3.5 border-t border-[#D8E0E8] pt-4 text-left">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Nombres completos
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                    {user?.name || "No especificado"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Documento Nacional de Identidad (DNI)
                  </p>
                  <p
                    data-testid="profile-dni-value"
                    className="mt-0.5 font-mono text-xs font-semibold text-[#0F172A] tabular-nums"
                  >
                    {user?.dni || "No especificado"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Correo electrónico
                  </p>
                  <p className="mt-0.5 break-all text-xs font-semibold text-[#0F172A]">
                    {user?.email}
                  </p>
                </div>
              </div>

              {/* C. Fila compacta de Autenticación en Dos Pasos */}
              <div className="mt-5 border-t border-[#D8E0E8] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        user?.dos_pasos_activo
                          ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                          : "border-[#D8E0E8] bg-[#F8FAFC] text-[#475569]"
                      }`}
                    >
                      {user?.dos_pasos_activo ? (
                        <ShieldCheck size={16} aria-hidden="true" />
                      ) : (
                        <ShieldAlert size={16} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        Autenticación en dos pasos
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {user?.dos_pasos_activo
                          ? "Protección TOTP activa"
                          : "Protección TOTP inactiva"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSecurityModalOpen(true)}
                    className="shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-[background-color,border-color,transform] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    {user?.dos_pasos_activo ? "Gestionar" : "Configurar"}
                  </button>
                </div>
              </div>

              {/* D. Botón Cerrar Sesión */}
              <button
                type="button"
                onClick={logout}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#B91C1C] py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#991B1B] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 cursor-pointer"
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Cerrar sesión</span>
              </button>
            </section>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: SELECCIONAR CATEGORÍA DE REPORTE                        */}
        {/* ================================================================= */}
        {currentScreen === "select_category" && (
          <main className="mx-auto w-full max-w-2xl flex-1 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <BackButton onClick={() => setCurrentScreen("home")} />
              <h2 className="text-base font-semibold tracking-tight text-[#0F172A]">
                Seleccione el tipo de daño vial
              </h2>
            </div>

            {isCategoriesLoading ? (
              <div className="py-12 text-center text-xs text-[#475569]">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                  aria-hidden="true"
                />
                Cargando catálogo de categorías…
              </div>
            ) : categoriesError ? (
              <div className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-center">
                <AlertTriangle
                  size={22}
                  className="mx-auto text-[#B91C1C]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#991B1B]">
                  {categoriesError}
                </p>
                <button
                  type="button"
                  onClick={fetchCategories}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] cursor-pointer"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : categories.length === 0 ? (
              <div className="rounded-xl border border-[#D8E0E8] bg-white p-8 text-center text-xs text-[#475569]">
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
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#D8E0E8] bg-white p-3.5 text-left transition-[border-color,background-color,transform] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${categoryIconStyle}`}
                        >
                          <Icon size={19} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A]">
                            {category.name}
                          </p>
                          <span className="mt-0.5 block text-xs text-[#64748B]">
                            {competenceLabel}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        size={17}
                        className="shrink-0 text-[#64748B]"
                        aria-hidden="true"
                      />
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
          <main className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto p-4 sm:p-5">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (isReportSubmitBlocked) return;
                setSubmitError(null);
                setShowTransmitConfirm(true);
              }}
              className="space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <BackButton
                  onClick={() => setCurrentScreen("select_category")}
                />
                <h2 className="text-base font-semibold tracking-tight text-[#0F172A]">
                  Confirmar reporte ciudadano
                </h2>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]"
                >
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0 text-[#B91C1C]"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">{submitError}</span>
                </div>
              )}

              {/* Card 1: Resumen de clasificación */}
              <section className="space-y-2.5 rounded-xl border border-[#D8E0E8] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Resumen de clasificación
                  </h3>
                  {(() => {
                    const sevKey = normalizeSeverityKey(
                      selectedCategory.severidad_defecto ||
                        selectedCategory.defaultSeverity ||
                        "MEDIA",
                    );
                    const sevMeta = SEVERITY_META[sevKey] || SEVERITY_META.MEDIA;
                    return (
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${sevMeta.badge}`}
                        title="Nivel de severidad asignado por categoría"
                      >
                        Severidad: {sevMeta.label}
                      </span>
                    );
                  })()}
                </div>

                <p className="text-sm font-semibold text-[#0F172A]">
                  {selectedCategory.name}
                </p>

                <div className="border-t border-[#D8E0E8] pt-2 text-xs">
                  <span className="block text-[11px] font-medium text-[#64748B]">
                    Entidad receptora
                  </span>
                  {isLocating || isCheckingJurisdiction ? (
                    <span className="mt-0.5 block font-semibold text-[#1E5678]">
                      Verificando jurisdicción…
                    </span>
                  ) : assignedEntityLabel ? (
                    <span className="mt-0.5 block font-semibold text-[#081D30]">
                      {assignedEntityLabel}
                    </span>
                  ) : jurisdictionInfo?.cobertura === false ? (
                    <span className="mt-0.5 block font-semibold text-[#B91C1C]">
                      Sin cobertura en esta ubicación
                    </span>
                  ) : (
                    <span className="mt-0.5 block font-medium text-[#475569]">
                      {getCategoryCompetenceLabel(selectedCategory.id)}
                    </span>
                  )}
                </div>
              </section>

              {/* Alerta destacada si no hay cobertura de jurisdicción */}
              {jurisdictionInfo?.cobertura === false && (
                <section className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
                  <div className="flex items-start gap-2.5 text-xs text-[#991B1B]">
                    <AlertTriangle
                      size={17}
                      className="mt-0.5 shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold">
                        Ubicación fuera de cobertura
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#991B1B]">
                        {jurisdictionInfo.mensaje ||
                          "Lo sentimos, no hay una entidad con jurisdicción en tu ubicación para este tipo de incidente."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentScreen("select_category")}
                      className="rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] transition-colors duration-150 hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      Cambiar categoría
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentScreen("home")}
                      className="rounded-lg bg-[#081D30] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] cursor-pointer"
                    >
                      Volver al inicio
                    </button>
                  </div>
                </section>
              )}

              {/* Card 2: Ubicación georreferenciada */}
              <section className="space-y-3 rounded-xl border border-[#D8E0E8] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Ubicación georreferenciada
                  </h3>
                  {isLocating ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E5678]">
                      <Loader2
                        size={12}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      Capturando GPS…
                    </span>
                  ) : reportCoords ? (
                    <button
                      type="button"
                      onClick={() =>
                        requestReportGeolocation(selectedCategory.id)
                      }
                      disabled={isLocating || isCheckingJurisdiction}
                      className="rounded text-[11px] font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] disabled:opacity-50 cursor-pointer"
                    >
                      Actualizar GPS
                    </button>
                  ) : (
                    <span className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                      {reportGeoStatus === "denied"
                        ? "Permiso GPS denegado"
                        : "GPS no disponible"}
                    </span>
                  )}
                </div>

                {reportGeoError && (
                  <div className="space-y-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        size={15}
                        className="mt-0.5 shrink-0 text-[#92400E]"
                        aria-hidden="true"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                    >
                      <Navigation size={12} aria-hidden="true" />
                      <span>Reintentar GPS</span>
                    </button>
                  </div>
                )}

                {reportCoords && (
                  <div className="space-y-1 text-xs">
                    <p className="text-[#475569]">
                      Distrito detectado:{" "}
                      <strong className="font-semibold text-[#0F172A]">
                        {isCheckingJurisdiction
                          ? "Detectando…"
                          : districtName || "No detectado"}
                      </strong>
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      Lat {reportCoords.lat} · Lng {reportCoords.lng}
                    </p>
                  </div>
                )}

                {isCheckingJurisdiction && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-2 text-[11px] font-medium text-[#075985]">
                    <Loader2
                      size={13}
                      className="shrink-0 animate-spin"
                      aria-hidden="true"
                    />
                    <span>
                      Consultando dirección real y verificando cobertura…
                    </span>
                  </div>
                )}

                {jurisdictionError && (
                  <div className="space-y-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        size={15}
                        className="mt-0.5 shrink-0 text-[#B91C1C]"
                        aria-hidden="true"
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <RefreshCw size={12} aria-hidden="true" />
                        <span>Reintentar verificación</span>
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="report-address-reference"
                    className="mb-1.5 block text-xs font-medium text-[#475569]"
                  >
                    Referencia de lugar
                  </label>
                  <textarea
                    id="report-address-reference"
                    name="addressReference"
                    rows={2}
                    value={addressReference}
                    onChange={(e) => setAddressReference(e.target.value)}
                    disabled={isCheckingJurisdiction}
                    className="w-full resize-y rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                    placeholder="Ej. Av. Abancay cdra. 4, frente a…"
                  />
                </div>
              </section>

              {/* Card 3: Evidencia fotográfica */}
              <section className="space-y-2.5 rounded-xl border border-[#D8E0E8] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Evidencia fotográfica
                  </h3>
                  <span className="text-[11px] text-[#64748B]">
                    JPG, PNG o WebP · Máx. 5 MB
                  </span>
                </div>

                {photoError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11px] font-medium text-[#991B1B]"
                  >
                    <AlertTriangle
                      size={14}
                      className="mt-0.5 shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <span>{photoError}</span>
                  </div>
                )}

                {photoPreviewUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-40 overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#081D30]">
                      <img
                        src={photoPreviewUrl}
                        alt="Vista previa de evidencia"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        aria-label="Quitar fotografía"
                        className="absolute right-2 top-2 rounded-full bg-[#B91C1C] p-1 text-white transition-colors duration-150 hover:bg-[#991B1B] cursor-pointer"
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>
                    {photoFile && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569]">
                        <span className="truncate">{photoFile.name}</span>
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="shrink-0 font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Quitar foto
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-center text-xs font-semibold text-[#0F172A] transition-[border-color,background-color] duration-150 hover:border-[#1E5678] hover:bg-white">
                      <Image
                        size={19}
                        className="text-[#081D30]"
                        aria-hidden="true"
                      />
                      <span>Subir de Galería</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={uploadPhoto}
                        className="hidden"
                      />
                    </label>
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-center text-xs font-semibold text-[#0F172A] transition-[border-color,background-color] duration-150 hover:border-[#1E5678] hover:bg-white">
                      <Camera
                        size={19}
                        className="text-[#081D30]"
                        aria-hidden="true"
                      />
                      <span>Tomar Foto</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={uploadPhoto}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </section>

              {/* Card 4: Descripción adicional */}
              <section className="space-y-2 rounded-xl border border-[#D8E0E8] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="report-description"
                    className="text-xs font-semibold text-[#0F172A]"
                  >
                    Descripción adicional
                  </label>
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {MAX_DESCRIPTION_LENGTH - description.length} caracteres
                    restantes
                  </span>
                </div>
                <textarea
                  id="report-description"
                  name="description"
                  rows={3}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={description}
                  onChange={(event) =>
                    setDescription(
                      event.target.value.slice(0, MAX_DESCRIPTION_LENGTH),
                    )
                  }
                  placeholder="Observaciones opcionales sobre el incidente vial…"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                />
              </section>

              <button
                type="submit"
                disabled={isReportSubmitBlocked}
                className="w-full rounded-lg bg-[#081D30] py-3 text-xs sm:text-sm font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Enviar reporte oficial
              </button>
            </form>
          </main>
        )}

        {/* ================================================================= */}
        {/* PANTALLA: MONITOR VIAL REAL (GEOLOCALIZACIÓN + LEAFLET MAP)       */}
        {/* ================================================================= */}
        {currentScreen === "monitor" && (
          <main className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
            {/* Cabecera compacta con título y botón solo-ícono Actualizar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <h2 className="truncate text-base font-semibold tracking-tight text-[#0F172A]">
                  Monitor Vial
                </h2>
              </div>

              <button
                type="button"
                onClick={() => fetchNearbyReports()}
                disabled={isNearbyLoading}
                aria-label="Actualizar incidencias"
                title="Actualizar incidencias"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D8E0E8] bg-white text-[#475569] transition-[background-color,color,border-color,transform] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] hover:text-[#0F172A] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  size={16}
                  className={isNearbyLoading ? "animate-spin" : ""}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Banner explicativo si el usuario no concedió permiso GPS o falló la señal */}
            {geoErrorMessage && (
              <div className="flex flex-col gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0 text-[#92400E]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">Aviso de geolocalización</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#92400E]">
                      {geoErrorMessage}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={requestMonitorGeolocation}
                  className="self-start rounded-lg border border-[#FDE68A] bg-white px-3 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FFFBEB] cursor-pointer"
                >
                  Reintentar GPS
                </button>
              </div>
            )}

            {/* Barra de Filtros en Grilla 2x2 */}
            <section className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#D8E0E8] bg-white p-3">
              <div className="min-w-0">
                <label
                  htmlFor="monitor-zone-select"
                  className="mb-1 block text-[11px] font-medium text-[#475569]"
                >
                  Zona
                </label>
                <select
                  id="monitor-zone-select"
                  value={
                    REFERENCE_ZONES.find(
                      (z) =>
                        Math.abs(z.lat - monitorLocation.lat) < 0.001 &&
                        Math.abs(z.lng - monitorLocation.lng) < 0.001,
                    )?.label || "CUSTOM"
                  }
                  onChange={(e) => {
                    const zone = REFERENCE_ZONES.find(
                      (z) => z.label === e.target.value,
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
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                >
                  {monitorLocation.source === "gps" && (
                    <option value="CUSTOM">Mi ubicación GPS actual</option>
                  )}
                  {monitorLocation.source === "manual" &&
                    !REFERENCE_ZONES.some(
                      (z) =>
                        Math.abs(z.lat - monitorLocation.lat) < 0.001 &&
                        Math.abs(z.lng - monitorLocation.lng) < 0.001,
                    ) && (
                      <option value="CUSTOM">
                        Punto en mapa ({monitorLocation.lat.toFixed(3)},{" "}
                        {monitorLocation.lng.toFixed(3)})
                      </option>
                    )}
                  {REFERENCE_ZONES.map((zone) => (
                    <option key={zone.label} value={zone.label}>
                      {zone.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="monitor-radius-select"
                  className="mb-1 block text-[11px] font-medium text-[#475569]"
                >
                  Radio
                </label>
                <select
                  id="monitor-radius-select"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                >
                  {[1, 3, 5, 10, 25, 50].map((r) => (
                    <option key={r} value={r}>
                      Radio de {r} km
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="monitor-category-select"
                  className="mb-1 block text-[11px] font-medium text-[#475569]"
                >
                  Categoría
                </label>
                <select
                  id="monitor-category-select"
                  value={monitorCategoryFilter}
                  onChange={(e) => setMonitorCategoryFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                >
                  <option value="TODAS">Todas las categorías</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="monitor-status-select"
                  className="mb-1 block text-[11px] font-medium text-[#475569]"
                >
                  Estado
                </label>
                <select
                  id="monitor-status-select"
                  value={monitorStatusFilter}
                  onChange={(e) => setMonitorStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                >
                  <option value="ACTIVOS">Activos</option>
                  <option value="TODOS">Todos los estados</option>
                  <option value="REGISTRADO">Registrado</option>
                  <option value="EVALUACION">En evaluación</option>
                  <option value="REPARACION">En reparación</option>
                  <option value="RESUELTO">Resuelto</option>
                </select>
              </div>
            </section>

            {/* Mapa Interactivo Leaflet + Control GPS flotante integrado */}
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
              onRequestGeolocation={requestMonitorGeolocation}
              isLocating={geoPermissionState === "locating"}
            />

            {/* Tarjeta de Detalle Rápido cuando se selecciona un marcador en el mapa */}
            {selectedMonitorIncident && (
              <section className="rounded-xl border border-[#081D30] bg-white p-4 animate-in fade-in">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#334155]">
                        {selectedMonitorIncident.ticketNumber}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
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
                        selectedMonitorIncident.distanceKm,
                      ) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-semibold text-[#075985] tabular-nums">
                          <MapPin size={10} aria-hidden="true" />
                          {formatDistanceLabel(
                            selectedMonitorIncident.distanceKm,
                          )}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                      {selectedMonitorIncident.categoryName}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMonitorIncident(null)}
                    className="rounded-lg p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                    aria-label="Cerrar selección"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                  {selectedMonitorIncident.description ||
                    "Incidente vial reportado en la vía pública."}
                </p>

                {selectedMonitorIncident.photoUrl && (
                  <div className="mt-3 h-40 overflow-hidden rounded-lg border border-[#D8E0E8] bg-[#081D30]">
                    <img
                      src={selectedMonitorIncident.photoUrl}
                      alt="Evidencia del incidente vial"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0E8] pt-3 text-[11px] text-[#64748B]">
                  <div>
                    <span className="font-semibold text-[#0F172A]">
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
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Ver trazabilidad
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
                      className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-3 py-1.5 text-xs font-semibold text-white tabular-nums transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                    >
                      <ThumbsUp size={13} aria-hidden="true" />
                      <span>
                        Confirmar (
                        {selectedMonitorIncident.confirmaciones_count ?? 0})
                      </span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Retroalimentación al confirmar un incidente */}
            {confirmFeedback && (
              <div
                role="status"
                className={`rounded-xl border p-3 text-xs font-medium ${
                  confirmFeedback.type === "success"
                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                {confirmFeedback.message}
              </div>
            )}

            {/* Lista de Reportes Cercanos Ordenados por Cercanía */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0F172A] tabular-nums">
                Reportes cercanos ({filteredNearbyIncidents.length})
              </h3>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {monitorLocation.lat.toFixed(4)},{" "}
                {monitorLocation.lng.toFixed(4)}
              </span>
            </div>

            {isNearbyLoading ? (
              <div className="py-10 text-center text-xs text-[#475569]">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                  aria-hidden="true"
                />
                Buscando reportes dentro de {radiusKm} km…
              </div>
            ) : nearbyError ? (
              <div className="space-y-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-8 text-center">
                <AlertTriangle
                  size={22}
                  className="mx-auto text-[#B91C1C]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#991B1B]">
                  {nearbyError}
                </p>
                <button
                  type="button"
                  onClick={() => fetchNearbyReports()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : filteredNearbyIncidents.length === 0 ? (
              <div className="rounded-xl border border-[#D8E0E8] bg-white px-4 py-10 text-center">
                <MapPin
                  size={26}
                  className="mx-auto mb-2 text-[#64748B]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#0F172A]">
                  No se encontraron reportes en un radio de {radiusKm} km
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Puedes ampliar el radio de búsqueda o elegir otra zona de
                  referencia.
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
                      className={`flex flex-col justify-between rounded-xl border bg-white p-4 transition-[border-color,box-shadow] duration-150 cursor-pointer ${
                        isSelected
                          ? "border-[#081D30] ring-2 ring-[#081D30]/15"
                          : "border-[#D8E0E8] hover:border-[#1E5678]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#475569]">
                              {incident.ticketNumber}
                            </span>
                            {distLabel && (
                              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46] tabular-nums">
                                {distLabel}
                              </span>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${status.badge}`}
                          >
                            {status.label}
                          </span>
                        </div>

                        <h4 className="mt-2 text-sm font-semibold text-[#0F172A]">
                          {incident.categoryName}
                        </h4>

                        {incident.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                            {incident.description}
                          </p>
                        )}

                        {incident.photoUrl && (
                          <div className="mt-2.5 h-32 overflow-hidden rounded-lg border border-[#D8E0E8] bg-[#F8FAFC]">
                            <img
                              src={incident.photoUrl}
                              alt="Evidencia fotográfica del incidente"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-2 border-t border-[#D8E0E8] pt-2.5 text-[11px] text-[#64748B]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <MapPin
                            size={12}
                            className="shrink-0 text-[#1E5678]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium text-[#0F172A]">
                            {incident.address} ({incident.district})
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>{formatDateShort(incident.createdAt)}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReportDetail(incident);
                              }}
                              className="font-semibold text-[#1E5678] hover:text-[#16425E] hover:underline cursor-pointer"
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
                                className="inline-flex items-center gap-1 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-semibold text-[#075985] tabular-nums transition-colors duration-150 hover:bg-[#E0F2FE] cursor-pointer"
                              >
                                <ThumbsUp size={11} aria-hidden="true" />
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
              <div className="flex min-w-0 items-center gap-2">
                <BackButton onClick={() => setCurrentScreen("home")} />
                <h2 className="truncate text-base font-semibold tracking-tight text-[#0F172A]">
                  Mis reportes
                </h2>
              </div>
              <span className="shrink-0 rounded-full border border-[#D8E0E8] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569] tabular-nums">
                {citizenIncidents.length}
              </span>
            </div>

            {/* Tira compacta unificada de resumen KPI */}
            <div className="mb-4 grid grid-cols-4 divide-x divide-[#D8E0E8] rounded-xl border border-[#D8E0E8] bg-white py-2.5 text-center">
              <div className="px-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Total
                </span>
                <p className="mt-0.5 text-sm font-bold text-[#081D30] tabular-nums">
                  {citizenStats.total}
                </p>
              </div>
              <div className="px-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Evaluación
                </span>
                <p className="mt-0.5 text-sm font-bold text-[#92400E] tabular-nums">
                  {citizenStats.enEvaluacion}
                </p>
              </div>
              <div className="px-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Reparación
                </span>
                <p className="mt-0.5 text-sm font-bold text-[#075985] tabular-nums">
                  {citizenStats.enReparacion}
                </p>
              </div>
              <div className="px-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Resueltos
                </span>
                <p className="mt-0.5 text-sm font-bold text-[#065F46] tabular-nums">
                  {citizenStats.resueltos}
                </p>
              </div>
            </div>

            {evidenceSuccessBanner && (
              <div
                role="status"
                className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-[#065F46]"
                    aria-hidden="true"
                  />
                  <span className="font-semibold leading-snug">
                    {evidenceSuccessBanner.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEvidenceSuccessBanner(null)}
                  className="rounded p-0.5 text-[#065F46] hover:bg-[#D1FAE5] cursor-pointer"
                  aria-label="Cerrar confirmación"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 text-center text-xs text-[#475569]">
                <Loader2
                  size={20}
                  className="mx-auto mb-2 animate-spin text-[#081D30]"
                  aria-hidden="true"
                />
                Consultando historial de reportes…
              </div>
            ) : incidentsError ? (
              <div className="space-y-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-10 text-center">
                <AlertTriangle
                  size={24}
                  className="mx-auto text-[#B91C1C]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#991B1B]">
                  {incidentsError}
                </p>
                <button
                  type="button"
                  onClick={fetchIncidents}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : citizenIncidents.length === 0 ? (
              <div className="rounded-xl border border-[#D8E0E8] bg-white px-4 py-12 text-center">
                <FileText
                  size={30}
                  className="mx-auto mb-2 text-[#64748B]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[#0F172A]">
                  No tiene incidentes registrados en su historial.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {citizenIncidents.map((item) => {
                  const status =
                    INCIDENT_STATUS[item.status] || INCIDENT_STATUS.REGISTRADO;
                  const hasPhoto = isValidHttpsUrl(item.photoUrl);
                  const canEditEvidence = canUpdateEvidenceStatus(item.status);
                  return (
                    <article
                      key={item.id}
                      onClick={() => openReportDetail(item)}
                      className="group cursor-pointer rounded-xl border border-[#D8E0E8] bg-white p-4 transition-[border-color,background-color] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC]"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#475569]">
                          {item.ticketNumber}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${status.badge}`}
                          >
                            {status.label}
                          </span>
                          <ArrowUpRight
                            size={15}
                            className="shrink-0 text-[#64748B] transition-colors duration-150 group-hover:text-[#1E5678]"
                            aria-hidden="true"
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {item.categoryName}
                        </p>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          {item.address} · {item.district}
                        </p>
                        {item.description && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-[#475569]">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0E8] pt-2.5 text-[11px] text-[#64748B]">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-semibold text-[#0F172A]">
                            {item.entityName}
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <Clock size={12} aria-hidden="true" />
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
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E5678] transition-colors duration-150 hover:bg-[#E0F2FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                          >
                            <Camera size={12} aria-hidden="true" />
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
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-send-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
          >
            <div className="animate-modal-in w-full max-w-sm rounded-xl border border-[#D8E0E8] bg-white p-6 shadow-[var(--shadow-modal)]">
              <h3
                id="confirm-send-title"
                className="text-sm font-semibold text-[#0F172A]"
              >
                Confirmar envío
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                ¿Desea transmitir este reporte a{" "}
                <strong className="font-semibold text-[#0F172A]">
                  {assignedEntityLabel || "la entidad competente"}
                </strong>
                ?
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowTransmitConfirm(false)}
                  disabled={isSubmitting}
                  className="rounded-lg border border-[#CBD5E1] bg-white py-2.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Revisar
                </button>
                <button
                  type="button"
                  onClick={submitReport}
                  disabled={isSubmitting}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#081D30] px-2 py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        size={14}
                        className="shrink-0 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Procesando reporte…</span>
                    </>
                  ) : (
                    "Confirmar envío"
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
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="success-ticket-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
          >
            <div className="animate-modal-in w-full max-w-sm rounded-xl border border-[#D8E0E8] bg-white p-6 text-center shadow-[var(--shadow-modal)]">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]">
                <CheckCircle2 size={26} aria-hidden="true" />
              </div>
              <h3
                id="success-ticket-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                Reporte transmitido
              </h3>
              <p className="mt-1 text-xs text-[#475569]">
                El incidente fue ingresado al sistema de fiscalización y se ha
                generado tu notificación de recepción.
              </p>
              <div className="my-4 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-3 text-left font-mono text-xs text-[#0F172A]">
                <p>
                  Folio: <strong>{successTicket.ticketNumber}</strong>
                </p>
                <p className="mt-1 font-sans">
                  Entidad:{" "}
                  <strong className="font-semibold">
                    {successTicket.entityName}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuccessTicket(null);
                  setCurrentScreen("history");
                }}
                className="w-full rounded-lg bg-[#081D30] py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] cursor-pointer"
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
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-detail-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReportDetailModal(null);
            }}
          >
            <div className="animate-modal-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)]">
              <div className="flex shrink-0 items-center justify-between bg-[#081D30] px-5 py-4 text-white">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-slate-300">
                    {reportDetailModal.ticketNumber || "Detalle de reporte"}
                  </span>
                  <h3
                    id="report-detail-title"
                    className="text-sm font-semibold text-white"
                  >
                    {reportDetailModal.categoryName || "Incidente vial"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportDetailModal(null)}
                  className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white cursor-pointer"
                  aria-label="Cerrar detalle"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="modal-scroll flex-1 space-y-4 overflow-y-auto p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded border px-2.5 py-1 text-xs font-semibold ${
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
                  <span className="text-[11px] text-[#475569] tabular-nums">
                    Confirmaciones vecinales:{" "}
                    <strong className="font-semibold text-[#0F172A]">
                      {reportDetailModal.confirmaciones_count ?? 0}
                    </strong>
                  </span>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3.5">
                  <p>
                    <span className="text-[#64748B]">Entidad asignada:</span>{" "}
                    <strong className="font-semibold text-[#0F172A]">
                      {reportDetailModal.entityName}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Ubicación:</span>{" "}
                    <strong className="font-semibold text-[#0F172A]">
                      {reportDetailModal.address} ({reportDetailModal.district})
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Coordenadas:</span>{" "}
                    <span className="font-mono text-[#0F172A] tabular-nums">
                      {reportDetailModal.lat}, {reportDetailModal.lng}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Descripción:</span>{" "}
                    <span className="text-[#0F172A]">
                      {reportDetailModal.description || "Sin observaciones"}
                    </span>
                  </p>
                  {reportDetailModal.motivo_desestimacion && (
                    <p className="font-semibold text-[#B91C1C]">
                      Motivo de desestimación:{" "}
                      {reportDetailModal.motivo_desestimacion}
                    </p>
                  )}
                </div>

                {isValidHttpsUrl(reportDetailModal.photoUrl) ? (
                  <div className="space-y-2">
                    <div className="h-44 overflow-hidden rounded-xl border border-[#D8E0E8] bg-[#081D30]">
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
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[11px] font-semibold text-[#1E5678] transition-colors duration-150 hover:bg-[#E0F2FE] cursor-pointer"
                          >
                            <Camera size={13} aria-hidden="true" />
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
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3">
                      <span className="text-[11px] text-[#475569]">
                        Este reporte aún no tiene fotografía adjunta.
                      </span>
                      <button
                        type="button"
                        onClick={() => openEvidenceModal(reportDetailModal)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[11px] font-semibold text-[#1E5678] transition-colors duration-150 hover:bg-[#E0F2FE] cursor-pointer"
                      >
                        <Camera size={13} aria-hidden="true" />
                        <span>Adjuntar foto</span>
                      </button>
                    </div>
                  )
                )}

                {/* Línea de tiempo del historial de estados */}
                <div>
                  <h4 className="mb-2.5 text-xs font-semibold text-[#0F172A]">
                    Historial auditable de estados
                  </h4>
                  {isDetailLoading ? (
                    <div className="py-4 text-center text-[#64748B]">
                      <Loader2
                        size={16}
                        className="mx-auto animate-spin text-[#081D30]"
                        aria-hidden="true"
                      />
                    </div>
                  ) : Array.isArray(reportDetailModal.historial) &&
                    reportDetailModal.historial.length > 0 ? (
                    <ol className="relative ml-2 space-y-3 border-l-2 border-[#D8E0E8] pl-4">
                      {reportDetailModal.historial.map((h) => {
                        const st =
                          INCIDENT_STATUS[h.estado_nuevo] ||
                          INCIDENT_STATUS.REGISTRADO;
                        const dotColorClass = getHistoryDotClass(
                          h.estado_nuevo,
                        );
                        return (
                          <li key={h.id} className="relative">
                            <span
                              className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${dotColorClass}`}
                              aria-hidden="true"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${st.badge}`}
                              >
                                {st.label}
                              </span>
                              <span className="text-[10px] text-[#64748B]">
                                {formatDateShort(h.creado_en)}
                              </span>
                            </div>
                            {h.nota_observacion && (
                              <p className="mt-1 text-[11px] text-[#475569]">
                                {h.nota_observacion}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-[11px] text-[#64748B]">
                      Reporte registrado en el sistema.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-[#D8E0E8] bg-[#F8FAFC] px-5 py-3 text-right">
                <button
                  type="button"
                  onClick={() => setReportDetailModal(null)}
                  className="rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] cursor-pointer"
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
            role="dialog"
            aria-modal="true"
            aria-labelledby="evidence-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeEvidenceModal();
            }}
          >
            <div className="animate-modal-in w-full max-w-md overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)]">
              <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-slate-300">
                    {evidenceEditIncident.ticketNumber}
                  </span>
                  <h3
                    id="evidence-modal-title"
                    className="text-sm font-semibold text-white"
                  >
                    {isValidHttpsUrl(evidenceEditIncident.photoUrl)
                      ? "Actualizar evidencia fotográfica"
                      : "Adjuntar evidencia fotográfica"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeEvidenceModal}
                  disabled={isUploadingEvidence}
                  className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white disabled:opacity-40 cursor-pointer"
                  aria-label="Cerrar actualización de evidencia"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="modal-scroll space-y-4 p-5 text-xs">
                <p className="leading-relaxed text-[#475569]">
                  Adjunte una fotografía nítida de la incidencia vial. La nueva
                  evidencia será almacenada y re-evaluada automáticamente por el
                  sistema.
                </p>

                {evidenceError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-[11px] font-medium text-[#991B1B]"
                  >
                    <AlertTriangle
                      size={14}
                      className="mt-0.5 shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <span>{evidenceError}</span>
                  </div>
                )}

                {evidencePreviewUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-44 overflow-hidden rounded-xl border border-[#CBD5E1] bg-[#081D30]">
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
                          className="absolute right-2 top-2 rounded-full bg-[#B91C1C] p-1 text-white transition-colors duration-150 hover:bg-[#991B1B] cursor-pointer"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {evidenceFile && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569]">
                        <span className="truncate">{evidenceFile.name}</span>
                        {!isUploadingEvidence && (
                          <button
                            type="button"
                            onClick={handleClearEvidenceFile}
                            className="shrink-0 font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Cambiar foto
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-center text-xs font-semibold text-[#0F172A] transition-[border-color,background-color] duration-150 hover:border-[#1E5678] hover:bg-white">
                        <Image
                          size={19}
                          className="text-[#081D30]"
                          aria-hidden="true"
                        />
                        <span>Subir de Galería</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleEvidenceFileSelect}
                          className="hidden"
                        />
                      </label>
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-center text-xs font-semibold text-[#0F172A] transition-[border-color,background-color] duration-150 hover:border-[#1E5678] hover:bg-white">
                        <Camera
                          size={19}
                          className="text-[#081D30]"
                          aria-hidden="true"
                        />
                        <span>Tomar Foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="environment"
                          onChange={handleEvidenceFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <p className="text-center text-[11px] text-[#64748B]">
                      Formatos permitidos: JPG, PNG o WebP · Máximo 5 MB
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#D8E0E8] pt-3">
                  <button
                    type="button"
                    onClick={closeEvidenceModal}
                    disabled={isUploadingEvidence}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitEvidenceUpdate}
                    disabled={!evidenceFile || isUploadingEvidence}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isUploadingEvidence ? (
                      <>
                        <Loader2
                          size={14}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                        <span>Subiendo y analizando con IA…</span>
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
