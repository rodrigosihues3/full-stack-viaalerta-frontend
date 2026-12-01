import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import {
  INCIDENT_STATUS,
  SEVERITY_META,
  normalizeSeverityKey,
  getIncidentes,
  getIncidenteById,
  updateIncidenteEstado,
  notificarCiudadanoIncidente,
  normalizeIncidente,
} from "../services/incidentService";
import { getSocket } from "../services/socketService";
import { Security2FAModal } from "../components/Security2FAModal";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ShieldAlert,
  ShieldCheck,
  LogOut,
  Search,
  Clock,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  FileText,
  Layers,
  X,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Cpu,
  AlertTriangle,
  Loader2,
  Check,
  ArrowRight,
  RefreshCw,
  Table,
  LayoutGrid,
  Bell,
  Send,
} from "lucide-react";

const OPERATOR_NOTIFY_TEMPLATES = [
  {
    id: "foto_clara",
    label: "Solicitar fotografía clara de la avería",
    tipo: "ADVERTENCIA",
    titulo: "Solicitud de fotografía clara de la incidencia vial",
    mensaje:
      "Para continuar con la evaluación técnica de tu reporte, necesitamos una fotografía más nítida donde se aprecie claramente el daño en la vía. Por favor actualiza la foto directamente en tu ticket desde la sección 'Mis Reportes'.",
  },
  {
    id: "referencia",
    label: "Solicitar precisión de referencia o ubicación",
    tipo: "ADVERTENCIA",
    titulo: "Solicitud de precisión de ubicación o referencia",
    mensaje:
      "Nuestro equipo operativo requiere una referencia más precisa (cruce cercano, número de cuadra o punto visible) para localizar el incidente con exactitud. Por favor verifica la ubicación reportada.",
  },
  {
    id: "inspeccion",
    label: "Aviso de inspección en campo programada",
    tipo: "INFORMATIVO",
    titulo: "Inspección técnica en campo programada",
    mensaje:
      "Te informamos que una cuadrilla técnica de nuestra entidad ha programado la inspección en campo en el punto reportado. Recibirás una nueva actualización al concluir la verificación.",
  },
  {
    id: "personalizado",
    label: "Otro (mensaje personalizado)",
    tipo: "INFORMATIVO",
    titulo: "",
    mensaje: "",
  },
];

const MAX_NOTIFY_TITLE_LENGTH = 120;
const MAX_NOTIFY_MESSAGE_LENGTH = 500;

/**
 * Formateador de fecha en estándar institucional peruano (es-PE)
 */
const formatearFecha = (isoString) => {
  if (!isoString) return "Fecha no registrada";
  const fecha = new Date(isoString);
  if (isNaN(fecha.getTime())) return isoString;
  return fecha.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/**
 * Obtención de iniciales para avatar
 */
const obtenerIniciales = (nombre, fallback = "OP") => {
  if (!nombre) return fallback;
  const partes = String(nombre).trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
};

/**
 * Fases secuenciales del pipeline de trazabilidad
 */
const PIPELINE_STAGES = [
  { key: "REGISTRADO", label: "Registrado" },
  { key: "EVALUACION", label: "Evaluación" },
  { key: "REPARACION", label: "Reparación" },
  { key: "RESUELTO", label: "Resuelto" },
];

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

const ViewModeToggle = ({ value, onChange }) => (
  <div
    role="group"
    aria-label="Modo de visualización"
    className="inline-flex items-center gap-0.5 rounded-lg border border-[#D8E0E8] bg-[#EEF2F6] p-0.5"
  >
    <div className="group/tip relative">
      <button
        type="button"
        onClick={() => onChange("cards")}
        aria-label="Vista en tarjetas"
        aria-pressed={value === "cards"}
        className={`flex h-8 w-8 items-center justify-center rounded-md transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
          value === "cards"
            ? "bg-white text-[#081D30] ring-1 ring-[#D8E0E8]"
            : "text-[#475569] hover:text-[#0F172A]"
        }`}
      >
        <LayoutGrid size={15} aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md bg-[#081D30] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-[var(--shadow-popover)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100"
      >
        Vista en tarjetas
      </span>
    </div>

    <div className="group/tip relative">
      <button
        type="button"
        onClick={() => onChange("tabla")}
        aria-label="Vista en tabla"
        aria-pressed={value === "tabla"}
        className={`flex h-8 w-8 items-center justify-center rounded-md transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
          value === "tabla"
            ? "bg-white text-[#081D30] ring-1 ring-[#D8E0E8]"
            : "text-[#475569] hover:text-[#0F172A]"
        }`}
      >
        <Table size={15} aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md bg-[#081D30] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-[var(--shadow-popover)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100"
      >
        Vista en tabla
      </span>
    </div>
  </div>
);

/**
 * Mini Mapa Leaflet para evidencias geográficas de expedientes
 */
const MiniIncidentMap = ({ lat, lng }) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const latitude = Number(lat) || -12.046374;
    const longitude = Number(lng) || -77.042793;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 15,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
    }).addTo(map);

    const markerIcon = L.divIcon({
      className: "viaalerta-mini-marker",
      html: `
        <div style="
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          background: #B91C1C;
          border: 3px solid #ffffff;
          box-shadow: 0 0 0 4px rgba(185, 28, 28, 0.28), 0 2px 6px rgba(8, 29, 48, 0.36);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="width: 6px; height: 6px; border-radius: 9999px; background: #ffffff;"></div>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    L.marker([latitude, longitude], { icon: markerIcon }).addTo(map);
    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, [lat, lng]);

  return <div ref={containerRef} className="w-full h-full" />;
};

export const EntityDashboardPage = () => {
  const { user, logout } = useAuth();

  const [incidents, setIncidents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusUpdateError, setStatusUpdateError] = useState(null);
  const [filterStatus, setFilterStatus] = useState("TODOS");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [vistaActual, setVistaActual] = useState("cards");
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const detailRequestSeqRef = useRef(0);

  const [actionState, setActionState] = useState({
    mode: "IDLE",
    targetStatus: null,
    reason: "Reporte duplicado o ya atendido",
  });

  // Panel lateral expandible "Notificar Ciudadano"
  const [isNotifyPanelOpen, setIsNotifyPanelOpen] = useState(false);
  const [notifyTemplateId, setNotifyTemplateId] = useState(
    OPERATOR_NOTIFY_TEMPLATES[0].id,
  );
  const [notifyTitle, setNotifyTitle] = useState(
    OPERATOR_NOTIFY_TEMPLATES[0].titulo,
  );
  const [notifyMessage, setNotifyMessage] = useState(
    OPERATOR_NOTIFY_TEMPLATES[0].mensaje,
  );
  const [notifyType, setNotifyType] = useState(
    OPERATOR_NOTIFY_TEMPLATES[0].tipo,
  );
  const [isSendingNotify, setIsSendingNotify] = useState(false);
  const [notifyError, setNotifyError] = useState(null);
  const [notifySuccess, setNotifySuccess] = useState(null);

  const resetNotifyPanel = useCallback(() => {
    const defaultTpl = OPERATOR_NOTIFY_TEMPLATES[0];
    setIsNotifyPanelOpen(false);
    setNotifyTemplateId(defaultTpl.id);
    setNotifyTitle(defaultTpl.titulo);
    setNotifyMessage(defaultTpl.mensaje);
    setNotifyType(defaultTpl.tipo);
    setNotifyError(null);
    setNotifySuccess(null);
    setIsSendingNotify(false);
  }, []);

  // Cerrar popover de perfil al interactuar fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Carga inicial vía API y suscripción en tiempo real vía Socket.IO
  useEffect(() => {
    let isMounted = true;
    const fetchIncidents = async () => {
      try {
        const data = await getIncidentes();
        if (isMounted) {
          setIncidents(data);
          setLoadError(null);
        }
      } catch (err) {
        console.error("Error al cargar incidentes de la entidad:", err);
        if (isMounted) {
          setLoadError(
            err.message ||
              "No fue posible cargar los incidentes asignados desde el servidor.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchIncidents();

    const socket = getSocket();
    const handleNuevoIncidente = (nuevo) => {
      const normalized = normalizeIncidente(nuevo);
      if (!normalized) return;

      // Validar que el incidente corresponda a la entidad del operador autenticado
      if (
        user?.entityId &&
        normalized.entityId &&
        String(normalized.entityId) !== String(user.entityId)
      ) {
        return;
      }

      setIncidents((prev) => {
        if (prev.some((i) => i.id === normalized.id)) return prev;
        return [normalized, ...prev];
      });
    };

    const handleEstadoActualizado = (payload) => {
      const id = payload?.incidenteId || payload?.id;
      const nuevoEstado = (
        payload?.nuevo_estado ||
        payload?.nuevoEstado ||
        payload?.estado ||
        ""
      ).toUpperCase();
      setIncidents((prev) =>
        prev.map((item) =>
          item.id === id || item._id === id
            ? { ...item, status: nuevoEstado, estado: nuevoEstado }
            : item,
        ),
      );
      setSelectedIncident((curr) => {
        if (curr && (curr.id === id || curr._id === id)) {
          return { ...curr, status: nuevoEstado, estado: nuevoEstado };
        }
        return curr;
      });
    };

    const handleIncidenteActualizado = (rawPayload) => {
      const normalized = normalizeIncidente(rawPayload?.incidente || rawPayload);
      if (!normalized?.id) return;

      if (
        user?.entityId &&
        normalized.entityId &&
        String(normalized.entityId) !== String(user.entityId)
      ) {
        return;
      }

      setIncidents((prev) =>
        prev.map((item) =>
          item.id === normalized.id || item._id === normalized.id
            ? {
                ...item,
                ...normalized,
                historial:
                  Array.isArray(normalized.historial) &&
                  normalized.historial.length > 0
                    ? normalized.historial
                    : item.historial || [],
              }
            : item,
        ),
      );

      setSelectedIncident((curr) => {
        if (curr && (curr.id === normalized.id || curr._id === normalized.id)) {
          return {
            ...curr,
            ...normalized,
            historial:
              Array.isArray(normalized.historial) &&
              normalized.historial.length > 0
                ? normalized.historial
                : curr.historial || [],
          };
        }
        return curr;
      });
    };

    const handleConfirmado = (payload) => {
      const id = payload?.incidenteId || payload?.id;
      setIncidents((prev) =>
        prev.map((item) =>
          item.id === id || item._id === id
            ? {
                ...item,
                confirmaciones_count:
                  payload?.nuevoContador ?? (item.confirmaciones_count ?? 0) + 1,
              }
            : item,
        ),
      );
    };

    socket.on("incidente:creado", handleNuevoIncidente);
    socket.on("incidente:estado_actualizado", handleEstadoActualizado);
    socket.on("incidente:actualizado", handleIncidenteActualizado);
    socket.on("incidente:confirmado", handleConfirmado);

    return () => {
      isMounted = false;
      socket.off("incidente:creado", handleNuevoIncidente);
      socket.off("incidente:estado_actualizado", handleEstadoActualizado);
      socket.off("incidente:actualizado", handleIncidenteActualizado);
      socket.off("incidente:confirmado", handleConfirmado);
    };
  }, [user?.entityId]);

  // Recarga manual de incidentes desde el backend
  const handleRefrescarIncidentes = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await getIncidentes();
      setIncidents(data);
    } catch (err) {
      console.error("Error al refrescar incidentes:", err);
      setLoadError(
        err.message ||
          "No fue posible sincronizar los incidentes con el servidor.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Abrir modal de inspección y consultar detalle completo + bitácora auditable
  const handleOpenIncidentDetail = useCallback(
    async (incident) => {
      if (!incident) return;
      const seq = ++detailRequestSeqRef.current;
      setSelectedIncident(incident);
      setStatusUpdateError(null);
      setDetailError(null);
      resetNotifyPanel();
      setActionState({
        mode: "IDLE",
        targetStatus: null,
        reason: "Reporte duplicado o ya atendido",
      });
      setIsDetailLoading(true);

      try {
        const fullDetail = await getIncidenteById(incident.id);
        if (seq !== detailRequestSeqRef.current) return;
        if (fullDetail) {
          setSelectedIncident(fullDetail);
          setIncidents((prev) =>
            prev.map((item) => (item.id === fullDetail.id ? fullDetail : item)),
          );
        }
      } catch (err) {
        if (seq !== detailRequestSeqRef.current) return;
        console.error("Error al consultar el historial del expediente:", err);
        setDetailError(
          err.message || "No se pudo cargar la bitácora completa del expediente.",
        );
      } finally {
        if (seq === detailRequestSeqRef.current) {
          setIsDetailLoading(false);
        }
      }
    },
    [resetNotifyPanel],
  );

  // Recalcular métricas operativas
  const totalCount = incidents.length;
  const evaluacionCount = incidents.filter(
    (i) => i.status === "EVALUACION",
  ).length;
  const reparacionCount = incidents.filter(
    (i) => i.status === "REPARACION",
  ).length;
  const resueltosCount = incidents.filter(
    (i) => i.status === "RESUELTO",
  ).length;

  // Filtrado compuesto (estado + término de búsqueda)
  const filteredIncidents = incidents.filter((item) => {
    const matchesStatus =
      filterStatus === "TODOS" || item.status === filterStatus;
    const matchesSearch =
      (item.ticketNumber || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.district || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.categoryName || "").toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });
  const pageSize = 6;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredIncidents.length / pageSize),
  );
  const paginatedIncidents = filteredIncidents.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const showingFrom =
    filteredIncidents.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const showingTo = Math.min(currentPage * pageSize, filteredIncidents.length);

  // Manejo del cambio de estado conectado al Backend REST (snake_case)
  const handleStatusChange = async (newStatus) => {
    if (!selectedIncident || isUpdatingStatus) return;
    try {
      setIsUpdatingStatus(true);
      setStatusUpdateError(null);

      const updated = await updateIncidenteEstado(selectedIncident.id, {
        nuevo_estado: newStatus,
        motivo_desestimacion:
          newStatus === "DESESTIMADO" ? actionState.reason : null,
        nota_observacion: "Actualizado desde panel de control institucional",
      });

      setIncidents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSelectedIncident((prev) => ({
        ...(prev || {}),
        ...updated,
        historial:
          Array.isArray(updated.historial) && updated.historial.length > 0
            ? updated.historial
            : prev?.historial || [],
      }));
      setActionState({
        mode: "IDLE",
        targetStatus: null,
        reason: "Reporte duplicado o ya atendido",
      });

      // Sincronizar la bitácora actualizada desde el backend
      try {
        const refreshed = await getIncidenteById(updated.id);
        if (refreshed) {
          setSelectedIncident(refreshed);
          setIncidents((prev) =>
            prev.map((item) => (item.id === refreshed.id ? refreshed : item)),
          );
        }
      } catch (refreshErr) {
        console.warn("No se pudo recargar el historial tras cambio de estado:", refreshErr);
      }
    } catch (err) {
      console.error("Error al actualizar estado del incidente:", err);
      setStatusUpdateError(
        err.message || "Error al actualizar el estado en el servidor.",
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const resetActionState = () => {
    setStatusUpdateError(null);
    setActionState({
      mode: "IDLE",
      targetStatus: null,
      reason: "Reporte duplicado o ya atendido",
    });
  };

  const closeInspection = () => {
    detailRequestSeqRef.current += 1;
    setSelectedIncident(null);
    setDetailError(null);
    setIsDetailLoading(false);
    resetNotifyPanel();
    resetActionState();
  };

  const handleSelectNotifyTemplate = (templateId) => {
    const found = OPERATOR_NOTIFY_TEMPLATES.find((t) => t.id === templateId);
    if (!found) return;
    setNotifyTemplateId(found.id);
    setNotifyTitle(found.titulo);
    setNotifyMessage(found.mensaje);
    setNotifyType(found.tipo);
    setNotifyError(null);
  };

  const handleSendCitizenNotification = async (event) => {
    event.preventDefault();
    if (!selectedIncident?.id || isSendingNotify) return;

    const cleanTitle = notifyTitle.trim();
    const cleanMessage = notifyMessage.trim();

    if (cleanTitle.length < 3) {
      setNotifyError("Ingrese un título de al menos 3 caracteres.");
      return;
    }
    if (cleanMessage.length < 10) {
      setNotifyError("Ingrese un mensaje descriptivo de al menos 10 caracteres.");
      return;
    }

    try {
      setIsSendingNotify(true);
      setNotifyError(null);
      await notificarCiudadanoIncidente(selectedIncident.id, {
        titulo: cleanTitle,
        mensaje: cleanMessage,
        tipo: notifyType,
      });
      setNotifySuccess(
        "Notificación enviada correctamente al ciudadano reportante.",
      );
      setIsNotifyPanelOpen(false);
    } catch (err) {
      console.error("Error al notificar al ciudadano:", err);
      setNotifyError(
        err.message ||
          "No fue posible enviar la notificación al ciudadano. Intente nuevamente.",
      );
    } finally {
      setIsSendingNotify(false);
    }
  };

  // Metadatos para el pipeline de estado en el modal
  const currentStatus = (
    selectedIncident?.status ||
    selectedIncident?.estado ||
    "REGISTRADO"
  ).toUpperCase();
  const currentStageIndex = PIPELINE_STAGES.findIndex(
    (stage) => stage.key === currentStatus,
  );
  const isResolved = currentStatus === "RESUELTO";
  const isDismissed = currentStatus === "DESESTIMADO";
  const canAdvance =
    !isResolved &&
    !isDismissed &&
    currentStageIndex >= 0 &&
    currentStageIndex < PIPELINE_STAGES.length - 1;
  const nextStage = canAdvance ? PIPELINE_STAGES[currentStageIndex + 1] : null;
  const photoUrl = selectedIncident?.photoUrl || selectedIncident?.foto_url;
  const isValidHttpsPhoto =
    typeof photoUrl === "string" && /^https:\/\/.+/i.test(photoUrl.trim());

  return (
    <div className="flex min-h-screen flex-col bg-[#EEF2F6] font-sans text-[#0F172A]">
      {/* Barra de Navegación Institucional */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#081D30] text-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200">
              <ShieldAlert size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1
                className="truncate text-sm font-semibold tracking-tight text-white sm:text-base"
                translate="no"
              >
                VíaAlerta Operaciones
              </h1>
              <p className="truncate text-xs text-slate-300">
                {user?.entityName ||
                  user?.entidad_nombre ||
                  "Panel de Operaciones"}
              </p>
            </div>
          </div>

          {/* Cluster de Perfil con Menú Desplegable (Popover) */}
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-lg p-1.5 transition-colors duration-150 hover:bg-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              aria-expanded={isDropdownOpen}
              aria-haspopup="true"
              aria-label={`Menú de perfil de ${user?.name || "Operador de Entidad"}`}
            >
              {/* Extremo derecho: Nombre y sede/correo en font-sans */}
              <div className="hidden text-right text-xs leading-tight sm:block">
                <span className="block font-semibold text-white">
                  {user?.name || "Operador de Entidad"}
                </span>
                <span className="block text-[11px] text-slate-300">
                  {user?.jurisdiction
                    ? `Sede técnica · ${user.jurisdiction}`
                    : user?.email || "operaciones@entidad.gob.pe"}
                </span>
              </div>

              {/* Avatar circular con iniciales e indicador discreto 2FA */}
              <div
                title={
                  user?.dos_pasos_activo
                    ? "2FA Activo: cuenta protegida"
                    : "2FA Inactivo"
                }
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#1E5678] text-xs font-semibold text-white"
              >
                <span>
                  {obtenerIniciales(user?.name || user?.entityName, "OP")}
                </span>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#081D30] ${
                    user?.dos_pasos_activo ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                  aria-hidden="true"
                />
              </div>

              <ChevronDown
                size={14}
                className={`text-slate-300 transition-transform duration-150 ${
                  isDropdownOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Menú flotante (Popover) */}
            {isDropdownOpen && (
              <div className="animate-popover absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-[#D8E0E8] bg-white text-[#0F172A] shadow-[var(--shadow-popover)]">
                {/* Cabecera con datos de la entidad asignada y rol */}
                <div className="border-b border-[#D8E0E8] bg-[#F8FAFC] px-4 py-3">
                  <p className="truncate text-xs font-semibold text-[#0F172A]">
                    {user?.entityName ||
                      user?.entidad_nombre ||
                      "Entidad Asignada"}
                  </p>
                  <p className="truncate text-[11px] text-[#475569]">
                    {user?.email || "operador@entidad.gob.pe"}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="inline-block rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-semibold text-[#075985]">
                      {user?.rol || user?.role || "OPERADOR_ENTIDAD"}
                    </span>
                    {user?.jurisdiction && (
                      <span className="truncate text-[10px] text-[#64748B]">
                        {user.jurisdiction}
                      </span>
                    )}
                  </div>
                </div>

                {/* Opciones */}
                <div className="space-y-0.5 p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsSecurityModalOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        size={15}
                        className={
                          user?.dos_pasos_activo
                            ? "text-[#065F46]"
                            : "text-[#475569]"
                        }
                        aria-hidden="true"
                      />
                      <span>Seguridad / 2FA</span>
                    </div>
                    {user?.dos_pasos_activo ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                          aria-hidden="true"
                        />
                        Activo
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-amber-600"
                          aria-hidden="true"
                        />
                        Inactivo
                      </span>
                    )}
                  </button>

                  <div className="my-1 border-t border-[#D8E0E8]" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#B91C1C] transition-colors duration-150 hover:bg-[#FEF2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] cursor-pointer"
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Contenedor Principal */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        {/* Fila de Tarjetas KPI */}
        <section className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Asignados
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                <Layers size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {totalCount}
            </p>
            <span className="mt-1 block truncate text-[11px] text-[#64748B]">
              Total en jurisdicción
            </span>
          </article>

          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                En Evaluación
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#92400E]">
                <AlertCircle size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {evaluacionCount}
            </p>
            <span className="mt-1 block truncate text-[11px] text-[#64748B]">
              Pendientes de verificación
            </span>
          </article>

          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                En Reparación
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#1E5678]">
                <Clock size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {reparacionCount}
            </p>
            <span className="mt-1 block truncate text-[11px] text-[#64748B]">
              Trabajos en ejecución
            </span>
          </article>

          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Resueltos
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#065F46]">
                <CheckCircle2 size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {resueltosCount}
            </p>
            <span className="mt-1 block truncate text-[11px] text-[#64748B]">
              Atenciones concluidas
            </span>
          </article>
        </section>

        {/* Panel Central: Bandeja de Incidentes */}
        <section className="rounded-xl border border-[#D8E0E8] bg-white">
          {/* Toolbar Principal: Estados + Buscador ampliado + Toggle solo-íconos + Actualizar */}
          <div className="flex flex-col justify-between gap-3 rounded-t-xl border-b border-[#D8E0E8] bg-white p-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {[
                "TODOS",
                "REGISTRADO",
                "EVALUACION",
                "REPARACION",
                "RESUELTO",
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setFilterStatus(st);
                    setCurrentPage(1);
                  }}
                  aria-pressed={filterStatus === st}
                  className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                    filterStatus === st
                      ? "border-[#081D30] bg-[#081D30] text-white"
                      : "border-[#D8E0E8] bg-white text-[#475569] hover:border-[#1E5678]/60 hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  {st === "TODOS" ? "Todos" : INCIDENT_STATUS[st]?.label || st}
                </button>
              ))}
            </div>

            {/* Controles Derecha: 1. Buscador ampliado -> 2. Toggle solo-íconos -> 3. Actualizar (extremo derecho) */}
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 lg:max-w-xl">
              <div className="relative min-w-[260px] flex-1 max-w-sm">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Buscar ticket, distrito o avería"
                  placeholder="Buscar ticket, distrito o avería…"
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                />
              </div>

              <ViewModeToggle value={vistaActual} onChange={setVistaActual} />

              <button
                type="button"
                onClick={handleRefrescarIncidentes}
                disabled={isLoading}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D8E0E8] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-[background-color,border-color,transform] duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] disabled:opacity-50 cursor-pointer"
                title="Sincronizar incidentes"
              >
                <RefreshCw
                  size={14}
                  className={
                    isLoading
                      ? "animate-spin text-[#1E5678]"
                      : "text-[#475569]"
                  }
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Actualizar</span>
              </button>
            </div>
          </div>

          {/* Vista Dual: Tabla vs Cards */}
          {isLoading ? (
            <div className="py-12 text-center text-xs text-[#475569]">
              <Loader2
                size={22}
                className="mx-auto mb-2 animate-spin text-[#081D30]"
                aria-hidden="true"
              />
              Conectando con el servidor y sincronizando incidentes…
            </div>
          ) : loadError ? (
            <div className="space-y-3 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
                <AlertTriangle size={22} aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Error al consultar expedientes
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#B91C1C]">
                  {loadError}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRefrescarIncidentes}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] cursor-pointer"
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : filteredIncidents.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              <FileText
                size={28}
                className="mx-auto mb-2 text-[#64748B]"
                aria-hidden="true"
              />
              No se encontraron incidentes con los criterios seleccionados.
            </div>
          ) : vistaActual === "tabla" ? (
            <div className="overflow-x-auto bg-white">
              <table className="w-full text-left text-xs text-[#475569]">
                <thead className="border-b border-[#D8E0E8] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Categoría / Tipo</th>
                    <th className="px-4 py-3">Ubicación / Distrito</th>
                    <th className="px-4 py-3 text-center">Severidad</th>
                    <th className="px-4 py-3 text-center">Estado</th>
                    <th className="px-4 py-3 text-right">Fecha</th>
                    <th className="px-4 py-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E0E8] bg-white">
                  {paginatedIncidents.map((inc) => {
                    const statusInfo =
                      INCIDENT_STATUS[inc.status] || INCIDENT_STATUS.REGISTRADO;
                    const sevKey = normalizeSeverityKey(
                      inc.severidad || inc.severity,
                    );
                    const sevMeta = SEVERITY_META[sevKey] || SEVERITY_META.MEDIA;
                    const isSelected = selectedIncident?.id === inc.id;
                    return (
                      <tr
                        key={inc.id}
                        tabIndex={0}
                        onClick={() => handleOpenIncidentDetail(inc)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOpenIncidentDetail(inc);
                          }
                        }}
                        className={`cursor-pointer transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:bg-[#F0F9FF] focus-visible:outline-none ${
                          isSelected ? "bg-[#F0F9FF]" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-[#0F172A]">
                          {inc.ticketNumber}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0F172A]">
                          {inc.categoryName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-medium text-[#0F172A]">
                            {inc.district}
                          </span>
                          <span className="block max-w-xs truncate text-[11px] text-[#64748B]">
                            {inc.address}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${sevMeta.badge}`}
                          >
                            {sevMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusInfo.badge}`}
                          >
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-sans text-[11px] text-[#475569] tabular-nums">
                          {formatearFecha(inc.createdAt || inc.creado_en)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenIncidentDetail(inc);
                            }}
                            aria-label={`Abrir expediente ${inc.ticketNumber}`}
                            title="Abrir expediente"
                            className="rounded-lg p-1.5 text-[#475569] transition-colors duration-150 hover:bg-[#EEF2F6] hover:text-[#1E5678] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                          >
                            <ArrowUpRight size={15} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 bg-[#EEF2F6]/70 p-4 sm:p-5 md:grid-cols-2 lg:grid-cols-3">
              {paginatedIncidents.map((inc) => {
                const statusInfo =
                  INCIDENT_STATUS[inc.status] || INCIDENT_STATUS.REGISTRADO;
                const sevKey = normalizeSeverityKey(
                  inc.severidad || inc.severity,
                );
                const sevMeta = SEVERITY_META[sevKey] || SEVERITY_META.MEDIA;

                return (
                  <article
                    key={inc.id}
                    className="flex flex-col justify-between rounded-xl border border-[#D8E0E8] bg-white p-4 transition-colors duration-150 hover:border-[#1E5678]/60"
                  >
                    <div className="space-y-3">
                      {/* Fila superior: Folio, Severidad y Estado */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0F172A]">
                          {inc.ticketNumber}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${sevMeta.badge}`}
                          >
                            {sevMeta.label}
                          </span>
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusInfo.badge}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                      </div>

                      {/* Categoría y Ubicación */}
                      <div>
                        <h4
                          className="line-clamp-1 text-sm font-semibold text-[#0F172A]"
                          title={inc.categoryName}
                        >
                          {inc.categoryName}
                        </h4>
                        <p
                          className="mt-0.5 line-clamp-1 text-xs text-[#475569]"
                          title={`${inc.address} · ${inc.district}`}
                        >
                          {inc.address} · {inc.district}
                        </p>
                      </div>
                    </div>

                    {/* Base del Card: Fecha (font-sans tabular-nums) y Botón de Apertura */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#D8E0E8] pt-3">
                      <span className="font-sans text-[11px] text-[#475569] tabular-nums">
                        {formatearFecha(inc.createdAt || inc.creado_en)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenIncidentDetail(inc)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#081D30] px-3 py-1.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                      >
                        <span>Abrir Expediente</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Paginación */}
          <div className="flex flex-col gap-3 rounded-b-xl border-t border-[#D8E0E8] bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[#475569] tabular-nums">
              Mostrando {showingFrom} a {showingTo} de{" "}
              {filteredIncidents.length} incidentes
            </span>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="font-medium text-[#475569] tabular-nums">
                Página {currentPage} de {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft size={14} aria-hidden="true" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.min(totalPages, page + 1))
                }
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                Siguiente
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Modal / Panel de Inspección y Trazabilidad de Expediente */}
      {selectedIncident && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expediente-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isUpdatingStatus && !isSendingNotify) {
              closeInspection();
            }
          }}
        >
          <div
            className={`animate-modal-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)] transition-[max-width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
              isNotifyPanelOpen ? "max-w-6xl" : "max-w-4xl"
            }`}
          >
            {/* Cabecera del Detalle */}
            <div className="flex shrink-0 items-center justify-between bg-[#081D30] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                  {selectedIncident.ticketNumber}
                </span>
                <h2
                  id="expediente-modal-title"
                  className="text-xs font-medium text-slate-300 sm:text-sm"
                >
                  Expediente de Fiscalización
                </h2>
              </div>
              <button
                type="button"
                onClick={closeInspection}
                aria-label="Cerrar expediente"
                className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
              {/* Cuerpo principal con fondo Slate Ice para destacar las 5 tarjetas blancas */}
              <div className="modal-scroll flex-1 overflow-y-auto bg-[#EEF2F6]">
                {notifySuccess && (
                  <div
                    role="status"
                    className="mx-5 mt-4 flex items-center justify-between gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#065F46]"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        size={15}
                        className="shrink-0 text-[#065F46]"
                        aria-hidden="true"
                      />
                      <span className="font-semibold">{notifySuccess}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotifySuccess(null)}
                      className="rounded p-0.5 text-[#065F46] hover:bg-[#D1FAE5] cursor-pointer"
                      aria-label="Cerrar aviso"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-12">
                  {/* Columna Izquierda: Triaje IA, Expediente Ciudadano y Bitácora */}
                  <div className="space-y-4 md:col-span-7">
                    {/* Tarjeta 1: Evaluación Automática (IA) */}
                    <section className="rounded-xl border border-[#D8E0E8] bg-white p-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#EEF2F6] text-[#1E5678]">
                          <Cpu size={16} aria-hidden="true" />
                        </span>
                        <h3 className="text-xs font-semibold text-[#0F172A]">
                          Evaluación automática (IA)
                        </h3>
                      </div>
                      <div className="mt-3 space-y-1.5 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
                        {selectedIncident.ia_diagnostico ||
                        selectedIncident.ia_recomendacion ? (
                          <>
                            <p>
                              <span className="font-semibold text-[#0F172A]">
                                Avería identificada:
                              </span>{" "}
                              {selectedIncident.ia_diagnostico ||
                                "Sin evaluación automática registrada"}
                            </p>
                            <p>
                              <span className="font-semibold text-[#0F172A]">
                                Recomendación técnica:
                              </span>{" "}
                              {selectedIncident.ia_recomendacion ||
                                "Sin evaluación automática registrada"}
                            </p>
                          </>
                        ) : (
                          <p className="text-[#64748B]">
                            Sin evaluación automática registrada
                          </p>
                        )}
                      </div>
                    </section>

                    {/* Tarjeta 2: Expediente Ciudadano */}
                    <section className="space-y-3 rounded-xl border border-[#D8E0E8] bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#0F172A]">
                          Expediente ciudadano
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifySuccess(null);
                            setNotifyError(null);
                            setIsNotifyPanelOpen((prev) => !prev);
                          }}
                          aria-expanded={isNotifyPanelOpen}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                            isNotifyPanelOpen
                              ? "border-[#1E5678] bg-[#EEF2F6] text-[#081D30]"
                              : "border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1E5678] hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <Bell
                            size={12}
                            className="text-[#1E5678]"
                            aria-hidden="true"
                          />
                          <span>Notificar Ciudadano</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-medium text-[#64748B]">
                            Ubicación física
                          </p>
                          <p className="mt-0.5 font-semibold text-[#0F172A]">
                            {selectedIncident.address ||
                              selectedIncident.direccion_referencial}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#475569]">
                            {selectedIncident.district} ·{" "}
                            <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
                              ({selectedIncident.lat}, {selectedIncident.lng})
                            </span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-medium text-[#64748B]">
                            Ciudadano reportante
                          </p>
                          {selectedIncident.citizenName && (
                            <p className="mt-0.5 truncate text-xs font-semibold text-[#0F172A]">
                              {selectedIncident.citizenName}
                            </p>
                          )}
                          <p className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                            DNI: {selectedIncident.citizenDni || "No registrado"}
                          </p>
                          <p className="truncate text-xs text-[#475569]">
                            {selectedIncident.citizenEmail || "No registrado"}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[11px] font-medium text-[#64748B]">
                          Observación complementaria
                        </p>
                        <p className="rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-2.5 text-xs text-[#475569]">
                          {selectedIncident.description ||
                            selectedIncident.observaciones_ciudadano ||
                            "Sin observaciones"}
                        </p>
                      </div>
                    </section>

                    {/* Tarjeta 3: Historial Auditable de Estados */}
                    <section className="space-y-2.5 rounded-xl border border-[#D8E0E8] bg-white p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#0F172A]">
                          Historial auditable de estados
                        </h3>
                        {isDetailLoading && (
                          <Loader2
                            size={13}
                            className="animate-spin text-[#1E5678]"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      {detailError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#92400E]"
                        >
                          {detailError}
                        </p>
                      )}

                      {isDetailLoading &&
                      (!Array.isArray(selectedIncident.historial) ||
                        selectedIncident.historial.length === 0) ? (
                        <div className="py-3 text-center text-[11px] text-[#64748B]">
                          Consultando bitácora del expediente…
                        </div>
                      ) : Array.isArray(selectedIncident.historial) &&
                        selectedIncident.historial.length > 0 ? (
                        <ol className="relative ml-2 space-y-2.5 border-l-2 border-[#D8E0E8] pl-4 text-xs">
                          {selectedIncident.historial.map((h, idx) => {
                            const nextKey = (
                              h.estado_nuevo ||
                              h.estado ||
                              "REGISTRADO"
                            ).toUpperCase();
                            const prevKey = h.estado_anterior
                              ? String(h.estado_anterior).toUpperCase()
                              : null;
                            const nextMeta =
                              INCIDENT_STATUS[nextKey] ||
                              INCIDENT_STATUS.REGISTRADO;
                            const prevMeta = prevKey
                              ? INCIDENT_STATUS[prevKey] || null
                              : null;
                            const operadorNombre =
                              h.operador_nombre ||
                              h.usuario_nombre ||
                              h.cambiado_por_nombre ||
                              [h.usuario?.nombres, h.usuario?.apellidos]
                                .filter(Boolean)
                                .join(" ") ||
                              null;
                            const dotColorClass = getHistoryDotClass(nextKey);

                            return (
                              <li
                                key={h.id || `${nextKey}-${idx}`}
                                className="relative"
                              >
                                <span
                                  className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${dotColorClass}`}
                                  aria-hidden="true"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {prevMeta && (
                                      <>
                                        <span
                                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${prevMeta.badge}`}
                                        >
                                          {prevMeta.label}
                                        </span>
                                        <span
                                          className="text-[10px] text-[#64748B]"
                                          aria-hidden="true"
                                        >
                                          →
                                        </span>
                                      </>
                                    )}
                                    <span
                                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${nextMeta.badge}`}
                                    >
                                      {nextMeta.label}
                                    </span>
                                  </div>
                                  <span className="font-sans text-[11px] text-[#64748B] tabular-nums">
                                    {formatearFecha(h.creado_en || h.fecha)}
                                  </span>
                                </div>
                                {operadorNombre && (
                                  <p className="mt-1 text-[11px] font-semibold text-[#0F172A]">
                                    Responsable: {operadorNombre}
                                  </p>
                                )}
                                {h.motivo_desestimacion && (
                                  <p className="mt-0.5 text-[11px] font-medium text-[#B91C1C]">
                                    Motivo: {h.motivo_desestimacion}
                                  </p>
                                )}
                                {h.nota_observacion && (
                                  <p className="mt-0.5 text-[11px] text-[#475569]">
                                    {h.nota_observacion}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      ) : (
                        <p className="text-[11px] text-[#64748B]">
                          Sin transiciones registradas aún para este expediente.
                        </p>
                      )}
                    </section>
                  </div>

                  {/* Columna Derecha: Foto y Mapa */}
                  <div className="space-y-4 md:col-span-5">
                    {/* Tarjeta 4: Evidencia Fotográfica */}
                    <section className="rounded-xl border border-[#D8E0E8] bg-white p-4">
                      <h4 className="mb-2 text-xs font-semibold text-[#0F172A]">
                        Evidencia fotográfica
                      </h4>
                      {isValidHttpsPhoto ? (
                        <div>
                          <img
                            src={photoUrl}
                            alt="Evidencia del daño"
                            className="h-32 w-full rounded-lg border border-[#D8E0E8] object-cover"
                          />
                          <a
                            href={photoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1 rounded text-[11px] font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678]"
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                            <span>Ver imagen completa en nueva pestaña</span>
                          </a>
                        </div>
                      ) : (
                        <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-[11px] text-[#64748B]">
                          Sin evidencia fotográfica adjunta
                        </div>
                      )}
                    </section>

                    {/* Tarjeta 5: Ubicación Georreferenciada */}
                    <section className="rounded-xl border border-[#D8E0E8] bg-white p-4">
                      <h4 className="mb-2 text-xs font-semibold text-[#0F172A]">
                        Ubicación georreferenciada
                      </h4>
                      <div className="relative h-36 overflow-hidden rounded-lg border border-[#D8E0E8]">
                        <MiniIncidentMap
                          lat={selectedIncident.lat ?? selectedIncident.latitud}
                          lng={
                            selectedIncident.lng ?? selectedIncident.longitud
                          }
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-[#475569] tabular-nums">
                          {selectedIncident.lat}, {selectedIncident.lng}
                        </span>
                        <a
                          href={`https://www.google.com/maps?q=${selectedIncident.lat},${selectedIncident.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded font-semibold text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678]"
                        >
                          <ExternalLink size={12} aria-hidden="true" />
                          <span>Abrir en Google Maps</span>
                        </a>
                      </div>
                    </section>
                  </div>
                </div>
              </div>

              {/* Panel Lateral Expandible: Notificar Ciudadano */}
              {isNotifyPanelOpen && (
                <aside className="modal-scroll flex w-full shrink-0 flex-col overflow-y-auto border-t border-[#D8E0E8] bg-white lg:w-[360px] lg:border-l lg:border-t-0">
                  <div className="flex items-center justify-between border-b border-[#D8E0E8] bg-white px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#EEF2F6] text-[#1E5678]">
                        <Bell size={15} aria-hidden="true" />
                      </span>
                      <div>
                        <h4 className="text-xs font-semibold text-[#0F172A]">
                          Notificar Ciudadano
                        </h4>
                        <p className="text-[11px] text-[#64748B]">
                          Vinculado al ticket{" "}
                          <span className="font-mono font-medium text-[#475569]">
                            {selectedIncident.ticketNumber}
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNotifyPanelOpen(false)}
                      disabled={isSendingNotify}
                      className="rounded-lg p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                      aria-label="Cerrar panel de notificación"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleSendCitizenNotification}
                    className="flex flex-1 flex-col space-y-3.5 p-4 text-xs"
                  >
                    {notifyError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11px] text-[#991B1B]"
                      >
                        <AlertTriangle
                          size={14}
                          className="mt-0.5 shrink-0 text-[#B91C1C]"
                          aria-hidden="true"
                        />
                        <span>{notifyError}</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="notify-template-select"
                        className="mb-1 block text-xs font-semibold text-[#0F172A]"
                      >
                        Plantilla rápida
                      </label>
                      <select
                        id="notify-template-select"
                        value={notifyTemplateId}
                        onChange={(e) =>
                          handleSelectNotifyTemplate(e.target.value)
                        }
                        disabled={isSendingNotify}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                      >
                        {OPERATOR_NOTIFY_TEMPLATES.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="notify-title-input"
                          className="text-xs font-semibold text-[#0F172A]"
                        >
                          Título
                        </label>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {MAX_NOTIFY_TITLE_LENGTH - notifyTitle.length}{" "}
                          restantes
                        </span>
                      </div>
                      <input
                        id="notify-title-input"
                        type="text"
                        required
                        maxLength={MAX_NOTIFY_TITLE_LENGTH}
                        value={notifyTitle}
                        disabled={isSendingNotify}
                        onChange={(e) => {
                          setNotifyTitle(
                            e.target.value.slice(0, MAX_NOTIFY_TITLE_LENGTH),
                          );
                          if (notifyError) setNotifyError(null);
                        }}
                        placeholder="Asunto de la notificación…"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-1 flex-col">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="notify-message-input"
                          className="text-xs font-semibold text-[#0F172A]"
                        >
                          Mensaje
                        </label>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {MAX_NOTIFY_MESSAGE_LENGTH - notifyMessage.length}{" "}
                          restantes
                        </span>
                      </div>
                      <textarea
                        id="notify-message-input"
                        rows={5}
                        required
                        maxLength={MAX_NOTIFY_MESSAGE_LENGTH}
                        value={notifyMessage}
                        disabled={isSendingNotify}
                        onChange={(e) => {
                          setNotifyMessage(
                            e.target.value.slice(0, MAX_NOTIFY_MESSAGE_LENGTH),
                          );
                          if (notifyError) setNotifyError(null);
                        }}
                        placeholder="Redacte las indicaciones para el ciudadano…"
                        className="w-full resize-none rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                      />
                    </div>

                    <div className="mt-auto flex items-center justify-end gap-2 border-t border-[#D8E0E8] pt-3">
                      <button
                        type="button"
                        onClick={() => setIsNotifyPanelOpen(false)}
                        disabled={isSendingNotify}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSendingNotify ||
                          !notifyTitle.trim() ||
                          !notifyMessage.trim()
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#081D30] px-3.5 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {isSendingNotify ? (
                          <>
                            <Loader2
                              size={13}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            <span>Enviando…</span>
                          </>
                        ) : (
                          <>
                            <Send size={13} aria-hidden="true" />
                            <span>Enviar Notificación</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </aside>
              )}
            </div>

            {/* Pie de Expediente: Pipeline de Trazabilidad */}
            <footer className="shrink-0 border-t border-[#D8E0E8] bg-white p-5">
              {statusUpdateError && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]"
                >
                  <AlertTriangle
                    size={15}
                    className="mt-0.5 shrink-0 text-[#B91C1C]"
                    aria-hidden="true"
                  />
                  <span>{statusUpdateError}</span>
                </div>
              )}
              {isDismissed && (
                <div className="mb-3 flex justify-end">
                  <span className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                    Expediente Desestimado
                  </span>
                </div>
              )}

              {/* Pipeline Secuencial de Estados */}
              <div className="relative mb-5 px-3">
                {/* Barra horizontal base */}
                <div className="absolute left-6 right-6 top-4 z-0 h-1 -translate-y-1/2 bg-[#E2E8F0]" />
                {/* Barra horizontal de progreso completado */}
                <div
                  className="absolute left-6 top-4 z-0 h-1 -translate-y-1/2 bg-emerald-600 transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{
                    width: isResolved
                      ? "calc(100% - 3rem)"
                      : currentStageIndex <= 0 || isDismissed
                        ? "0%"
                        : `${(currentStageIndex / (PIPELINE_STAGES.length - 1)) * 100}%`,
                  }}
                />

                <div className="relative z-10 flex items-center justify-between">
                  {PIPELINE_STAGES.map((stage, idx) => {
                    const isCompleted =
                      isResolved || (!isDismissed && currentStageIndex > idx);
                    const isCurrent =
                      !isResolved && !isDismissed && currentStageIndex === idx;

                    let circleClasses =
                      "border border-[#CBD5E1] text-[#64748B] bg-white";
                    if (isCompleted) {
                      circleClasses =
                        "bg-emerald-600 text-white border border-emerald-600";
                    } else if (isCurrent) {
                      circleClasses =
                        "bg-[#081D30] text-white border border-[#081D30] ring-2 ring-[#1E5678]/35";
                    }

                    let textClasses = "font-medium text-[#64748B]";
                    if (isCompleted) {
                      textClasses = "font-medium text-[#475569]";
                    } else if (isCurrent) {
                      textClasses = "font-semibold text-[#081D30]";
                    }

                    return (
                      <div
                        key={stage.key}
                        className="flex flex-col items-center"
                      >
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors duration-150 ${circleClasses}`}
                        >
                          {isCompleted ? (
                            <Check
                              size={14}
                              strokeWidth={3}
                              aria-hidden="true"
                            />
                          ) : (
                            <span>{idx + 1}</span>
                          )}
                        </div>
                        <span
                          className={`mt-2 text-center text-xs ${textClasses}`}
                        >
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Controles de Acción (Solo si el expediente está en curso) */}
              {!isResolved && !isDismissed && actionState.mode === "IDLE" && (
                <div className="flex flex-col justify-between gap-3 border-t border-[#D8E0E8] pt-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() =>
                      setActionState({
                        mode: "REJECT",
                        targetStatus: "DESESTIMADO",
                        reason: "Reporte duplicado o ya atendido",
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors duration-150 hover:bg-red-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] cursor-pointer"
                  >
                    <span>Desestimar / Rechazar</span>
                  </button>

                  {canAdvance && nextStage ? (
                    <button
                      type="button"
                      onClick={() =>
                        setActionState({
                          mode: "CONFIRM",
                          targetStatus: nextStage.key,
                          reason: "Transición de etapa operativa",
                        })
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                    >
                      <span>
                        Avanzar a:{" "}
                        {INCIDENT_STATUS[nextStage.key]?.label ||
                          nextStage.label}
                      </span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ) : (
                    <div />
                  )}
                </div>
              )}

              {actionState.mode === "CONFIRM" && (
                <div className="mt-2 flex flex-col gap-3 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-center gap-2 text-xs font-medium text-[#081D30]">
                    <AlertTriangle
                      size={16}
                      className="shrink-0 text-[#1E5678]"
                      aria-hidden="true"
                    />
                    <span>
                      ¿Confirmar actualización a estado{" "}
                      <strong className="font-semibold underline">
                        {INCIDENT_STATUS[actionState.targetStatus]?.label ||
                          actionState.targetStatus}
                      </strong>{" "}
                      para este expediente?
                    </span>
                  </p>
                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={resetActionState}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() =>
                        handleStatusChange(actionState.targetStatus)
                      }
                      className="rounded-lg bg-[#081D30] px-3.5 py-1.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdatingStatus
                        ? "Actualizando…"
                        : "Confirmar Transición"}
                    </button>
                  </div>
                </div>
              )}

              {actionState.mode === "REJECT" && (
                <div className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#991B1B]">
                    <AlertTriangle size={15} aria-hidden="true" />
                    Desestimación del expediente
                  </p>
                  <label
                    htmlFor="reject-reason-select"
                    className="mt-2 block text-[11px] font-semibold text-[#991B1B]"
                  >
                    Motivo de desestimación
                  </label>
                  <select
                    id="reject-reason-select"
                    value={actionState.reason}
                    onChange={(event) =>
                      setActionState((state) => ({
                        ...state,
                        reason: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#FECACA] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20 focus:outline-none"
                  >
                    <option value="Reporte duplicado o ya atendido">
                      Reporte duplicado o ya atendido
                    </option>
                    <option value="Evidencia fotográfica inconsistente o falsa">
                      Evidencia fotográfica inconsistente o falsa
                    </option>
                    <option value="Incidente fuera de competencia territorial">
                      Incidente fuera de competencia territorial / jurisdicción
                    </option>
                    <option value="Dirección o coordenadas imprecisas">
                      Dirección o coordenadas imprecisas
                    </option>
                  </select>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={resetActionState}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("DESESTIMADO")}
                      className="rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#991B1B] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdatingStatus ? "Procesando…" : "Confirmar Rechazo"}
                    </button>
                  </div>
                </div>
              )}
            </footer>
          </div>
        </div>
      )}

      {/* Modal de Seguridad 2FA */}
      <Security2FAModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </div>
  );
};
