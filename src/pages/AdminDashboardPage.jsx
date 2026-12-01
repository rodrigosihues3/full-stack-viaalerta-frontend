import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useAuth } from "../context/AuthContext";
import { Security2FAModal } from "../components/Security2FAModal";
import { getUserInitials } from "../services/authServices";
import { getUbicacionYJurisdiccion } from "../services/incidentService";
import {
  getMetricasAdmin,
  getUsuariosAdmin,
  cambiarEstadoUsuario,
  enviarNotificacionUsuario,
  getEntidadesAdmin,
  crearEntidad,
  actualizarEntidad,
  cambiarEstadoEntidad,
  createOperador,
} from "../services/adminService";
import {
  Building2,
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Activity,
  Search,
  Filter,
  Plus,
  LayoutGrid,
  Table as TableIcon,
  Pencil,
  Power,
  Bell,
  Send,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  Mail,
  Phone,
  MapPin,
  Map as MapIcon,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  FileText,
  ChevronDown,
  Eye,
  EyeOff,
} from "lucide-react";

const normalizeDistritosList = (raw) => {
  if (Array.isArray(raw)) {
    return raw.map((d) => String(d).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
  }
  return [];
};

const normalizeTextKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const normalizeEntidadRecord = (e) => {
  if (!e) return null;
  const lat =
    e.latitud !== null && e.latitud !== undefined && e.latitud !== ""
      ? Number(e.latitud)
      : null;
  const lng =
    e.longitud !== null && e.longitud !== undefined && e.longitud !== ""
      ? Number(e.longitud)
      : null;

  return {
    ...e,
    id: e.id || e._id,
    nombre_oficial: e.nombre_oficial || e.nombre || e.name || "",
    nombre: e.nombre_oficial || e.nombre || e.name || "",
    sigla: e.sigla || e.acronym || "",
    ruc: e.ruc || "",
    tipo: String(e.tipo || "MUNICIPALIDAD").toUpperCase(),
    jurisdiccion:
      e.jurisdiccion || e.jurisdiccion_competencia || e.jurisdiction || "",
    email_despacho:
      e.email_despacho || e.correo_despacho || e.email_contacto || e.email || "",
    email:
      e.email_despacho || e.correo_despacho || e.email_contacto || e.email || "",
    telefono:
      e.telefono || e.telefono_emergencia || e.central_telefonica || e.phone || "",
    central_telefonica:
      e.telefono || e.telefono_emergencia || e.central_telefonica || "",
    latitud: Number.isFinite(lat) ? lat : null,
    longitud: Number.isFinite(lng) ? lng : null,
    distritos_cobertura: normalizeDistritosList(e.distritos_cobertura),
    activa: e.activa ?? e.activo ?? true,
  };
};

const normalizeAdminUserRecord = (u) => ({
  ...u,
  id: u.id || u._id,
  dni: u.dni || "No registrado",
  nombres: u.nombres || u.name || "Usuario",
  apellidos: u.apellidos || "",
  email: u.email || "",
  rol: u.rol || u.role || "CIUDADANO",
  activo: u.activo ?? true,
  fiabilidad_pct:
    typeof u.fiabilidad_pct === "number" ? u.fiabilidad_pct : null,
  total_reportes: typeof u.total_reportes === "number" ? u.total_reportes : 0,
});

const NOTIFICATION_TEMPLATES = [
  {
    id: "desestimados",
    label: "Exceso de reportes desestimados",
    tipo: "ADVERTENCIA",
    titulo: "Advertencia por reportes desestimados reiterados",
    mensaje:
      "Se ha detectado una tasa reiterada de reportes no conformes o desestimados por los equipos de fiscalización vial. Le instamos a verificar la veracidad de la incidencia antes de emitirla.",
  },
  {
    id: "evidencia",
    label: "Evidencia inconsistente",
    tipo: "ADVERTENCIA",
    titulo: "Observación de evidencia fotográfica adjunta",
    mensaje:
      "Las fotografías remitidas en sus expedientes recientes no concuerdan con la calzada o coordenadas geográficas declaradas. Asegúrese de enviar material nítido y fidedigno.",
  },
  {
    id: "suspension",
    label: "Aviso de suspensión preventiva",
    tipo: "URGENTE",
    titulo: "Aviso de suspensión preventiva de cuenta ciudadana",
    mensaje:
      "Debido a reiteradas alertas desestimadas y uso indebido del canal metropolitano, su cuenta ha entrado en régimen de observación y podría ser inhabilitada preventivamente.",
  },
  {
    id: "personalizado",
    label: "Texto personalizado",
    tipo: "INFORMATIVO",
    titulo: "Comunicado oficial de supervisión metropolitana",
    mensaje: "",
  },
];

const PAGE_SIZE = 9;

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
        onClick={() => onChange("table")}
        aria-label="Vista en tabla"
        aria-pressed={value === "table"}
        className={`flex h-8 w-8 items-center justify-center rounded-md transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
          value === "table"
            ? "bg-white text-[#081D30] ring-1 ring-[#D8E0E8]"
            : "text-[#475569] hover:text-[#0F172A]"
        }`}
      >
        <TableIcon size={15} aria-hidden="true" />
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

export const AdminDashboardPage = () => {
  const { user, logout } = useAuth();

  // Estados principales de datos
  const [metricas, setMetricas] = useState(null);
  const [entities, setEntities] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [entitiesError, setEntitiesError] = useState(null);
  const [usersError, setUsersError] = useState(null);
  const [metricasError, setMetricasError] = useState(null);

  // Pestaña activa: "entidades" | "operadores" | "ciudadanos"
  const [activeTab, setActiveTab] = useState("entidades");

  // Filtros del Módulo Entidades
  const [queryEntities, setQueryEntities] = useState("");
  const [filterEntityType, setFilterEntityType] = useState("TODAS");
  const [viewEntities, setViewEntities] = useState("cards"); // "cards" | "table"
  const [pageEntities, setPageEntities] = useState(1);

  // Filtros compartidos de Cuentas de Entidades y Padrón Ciudadano
  const [queryUsers, setQueryUsers] = useState("");
  const [viewUsers, setViewUsers] = useState("cards"); // "cards" | "table"
  const [pageUsers, setPageUsers] = useState(1);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setPageEntities(1);
    setPageUsers(1);
    setQueryEntities("");
    setFilterEntityType("TODAS");
    setQueryUsers("");
  };

  // Dropdown de perfil
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Modales
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [securityModalForceSetup, setSecurityModalForceSetup] = useState(false);
  const [entityModalOpen, setEntityModalOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState(null);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [targetUser, setTargetUser] = useState(null);
  const [isCreateOperatorOpen, setIsCreateOperatorOpen] = useState(false);

  // Mensaje flotante de feedback
  const [toast, setToast] = useState(null);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast(null);
    }, 3800);
  }, []);

  // Cierre del dropdown de perfil al hacer clic afuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const adminDisplayName =
    user?.name ||
    [user?.nombres, user?.apellidos].filter(Boolean).join(" ") ||
    "Super Administrador";
  const adminEmail = user?.email || "";
  const adminInitials = user?.initials || getUserInitials(user);

  // Función reutilizable para consultar métricas, entidades y usuarios reales
  const fetchAdminData = useCallback(async ({ showSpinner = true } = {}) => {
    if (showSpinner) setIsLoading(true);
    setEntitiesError(null);
    setUsersError(null);
    setMetricasError(null);

    const [metricasRes, entidadesRes, usuariosRes] = await Promise.allSettled([
      getMetricasAdmin(),
      getEntidadesAdmin(),
      getUsuariosAdmin(),
    ]);

    if (metricasRes.status === "fulfilled" && metricasRes.value) {
      setMetricas(metricasRes.value);
    } else if (metricasRes.status === "rejected") {
      console.error("Error al consultar métricas:", metricasRes.reason);
      setMetricasError(
        metricasRes.reason?.message ||
          "No se pudieron cargar las métricas de gobernanza.",
      );
    }

    if (
      entidadesRes.status === "fulfilled" &&
      Array.isArray(entidadesRes.value)
    ) {
      setEntities(
        entidadesRes.value.map(normalizeEntidadRecord).filter(Boolean),
      );
    } else {
      const errMsg =
        entidadesRes.status === "rejected"
          ? entidadesRes.reason?.message
          : "Respuesta inválida al cargar entidades.";
      console.error("Error al consultar entidades:", errMsg);
      setEntities([]);
      setEntitiesError(
        errMsg || "No fue posible cargar el directorio de entidades públicas.",
      );
    }

    if (
      usuariosRes.status === "fulfilled" &&
      Array.isArray(usuariosRes.value)
    ) {
      setUsers(usuariosRes.value.map(normalizeAdminUserRecord));
    } else {
      const errMsg =
        usuariosRes.status === "rejected"
          ? usuariosRes.reason?.message
          : "Respuesta inválida al cargar usuarios.";
      console.error("Error al consultar usuarios:", errMsg);
      setUsers([]);
      setUsersError(
        errMsg || "No fue posible cargar el padrón de usuarios.",
      );
    }

    setIsLoading(false);
  }, []);

  // Carga inicial de datos administrativos
  useEffect(() => {
    let isMounted = true;

    const loadInitial = async () => {
      const [metricasRes, entidadesRes, usuariosRes] = await Promise.allSettled(
        [getMetricasAdmin(), getEntidadesAdmin(), getUsuariosAdmin()],
      );

      if (!isMounted) return;

      if (metricasRes.status === "fulfilled" && metricasRes.value) {
        setMetricas(metricasRes.value);
        setMetricasError(null);
      } else if (metricasRes.status === "rejected") {
        console.error("Error al consultar métricas:", metricasRes.reason);
        setMetricasError(
          metricasRes.reason?.message ||
            "No se pudieron cargar las métricas de gobernanza.",
        );
      }

      if (
        entidadesRes.status === "fulfilled" &&
        Array.isArray(entidadesRes.value)
      ) {
        setEntities(
          entidadesRes.value.map(normalizeEntidadRecord).filter(Boolean),
        );
        setEntitiesError(null);
      } else {
        const errMsg =
          entidadesRes.status === "rejected"
            ? entidadesRes.reason?.message
            : "Respuesta inválida al cargar entidades.";
        console.error("Error al consultar entidades:", errMsg);
        setEntities([]);
        setEntitiesError(
          errMsg || "No fue posible cargar el directorio de entidades públicas.",
        );
      }

      if (
        usuariosRes.status === "fulfilled" &&
        Array.isArray(usuariosRes.value)
      ) {
        setUsers(usuariosRes.value.map(normalizeAdminUserRecord));
        setUsersError(null);
      } else {
        const errMsg =
          usuariosRes.status === "rejected"
            ? usuariosRes.reason?.message
            : "Respuesta inválida al cargar usuarios.";
        console.error("Error al consultar usuarios:", errMsg);
        setUsers([]);
        setUsersError(
          errMsg || "No fue posible cargar el padrón de usuarios.",
        );
      }

      setIsLoading(false);
    };

    loadInitial();

    return () => {
      isMounted = false;
    };
  }, []);

  // Subconjuntos separados por rol para las pestañas independientes
  const operatorUsers = useMemo(
    () => users.filter((u) => u.rol === "OPERADOR_ENTIDAD"),
    [users],
  );

  const citizenUsers = useMemo(
    () => users.filter((u) => u.rol === "CIUDADANO"),
    [users],
  );

  // Cálculos consolidados para Tarjetas KPI de Gobernanza (sin valores hardcodeados)
  const kpiData = useMemo(() => {
    const totalEntidades = metricas?.total_entidades ?? entities.length;

    const totalOperadores = metricas?.total_operadores ?? operatorUsers.length;

    const totalCiudadanos = metricas?.total_ciudadanos ?? citizenUsers.length;

    let fiabilidadGlobal =
      typeof metricas?.fiabilidad_global === "number"
        ? metricas.fiabilidad_global
        : null;

    if (fiabilidadGlobal === null) {
      const ciudadanosConFiabilidad = citizenUsers.filter(
        (c) => typeof c.fiabilidad_pct === "number",
      );
      if (ciudadanosConFiabilidad.length > 0) {
        const sum = ciudadanosConFiabilidad.reduce(
          (acc, c) => acc + c.fiabilidad_pct,
          0,
        );
        fiabilidadGlobal = Math.round(sum / ciudadanosConFiabilidad.length);
      }
    }

    return {
      totalEntidades,
      totalOperadores,
      totalCiudadanos,
      fiabilidadGlobal,
    };
  }, [entities.length, operatorUsers.length, citizenUsers, metricas]);

  // Filtrado reactivo de Entidades (usando el atributo real entidad.tipo)
  const filteredEntities = useMemo(() => {
    const q = queryEntities.trim().toLowerCase();
    return entities.filter((ent) => {
      const matchText =
        !q ||
        (ent.nombre || ent.name || "").toLowerCase().includes(q) ||
        (ent.sigla || ent.acronym || "").toLowerCase().includes(q) ||
        (ent.ruc || "").toLowerCase().includes(q) ||
        (ent.jurisdiccion || ent.jurisdiction || "").toLowerCase().includes(q) ||
        (Array.isArray(ent.distritos_cobertura) &&
          ent.distritos_cobertura.some((d) => d.toLowerCase().includes(q)));

      const matchType =
        filterEntityType === "TODAS" ||
        String(ent.tipo || "").toUpperCase() === filterEntityType;

      return matchText && matchType;
    });
  }, [entities, queryEntities, filterEntityType]);

  // Paginación de Entidades
  const totalEntityPages = Math.max(1, Math.ceil(filteredEntities.length / PAGE_SIZE));
  const paginatedEntities = useMemo(() => {
    const start = (pageEntities - 1) * PAGE_SIZE;
    return filteredEntities.slice(start, start + PAGE_SIZE);
  }, [filteredEntities, pageEntities]);

  // Filtrado reactivo según pestaña activa ("operadores" vs "ciudadanos")
  const filteredUsers = useMemo(() => {
    const sourceList =
      activeTab === "operadores" ? operatorUsers : citizenUsers;
    const q = queryUsers.trim().toLowerCase();
    return sourceList.filter((usr) => {
      if (!q) return true;
      return (
        (usr.dni || "").toLowerCase().includes(q) ||
        `${usr.nombres || ""} ${usr.apellidos || ""}`.toLowerCase().includes(q) ||
        (usr.email || "").toLowerCase().includes(q) ||
        (usr.entidad_nombre || "").toLowerCase().includes(q)
      );
    });
  }, [activeTab, operatorUsers, citizenUsers, queryUsers]);

  // Paginación de Cuentas / Ciudadanos
  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const paginatedUsers = useMemo(() => {
    const start = (pageUsers - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, pageUsers]);

  // Acciones: Entidades (sin silenciamiento de errores ni IDs sintéticos)
  const handleOpenCreateEntity = () => {
    setEditingEntity(null);
    setEntityModalOpen(true);
  };

  const handleOpenEditEntity = (entity) => {
    setEditingEntity(entity);
    setEntityModalOpen(true);
  };

  const handleSaveEntity = async (entityData) => {
    try {
      if (editingEntity) {
        const updatedRaw = await actualizarEntidad(editingEntity.id, entityData);
        const normalized = normalizeEntidadRecord({
          ...editingEntity,
          ...entityData,
          ...(updatedRaw && typeof updatedRaw === "object" ? updatedRaw : {}),
        });
        setEntities((prev) =>
          prev.map((item) => (item.id === editingEntity.id ? normalized : item)),
        );
        showToast("Entidad pública actualizada satisfactoriamente.");
      } else {
        const createdRaw = await crearEntidad(entityData);
        const normalized = normalizeEntidadRecord(createdRaw);
        if (normalized?.id) {
          setEntities((prev) => [normalized, ...prev]);
        } else {
          await fetchAdminData({ showSpinner: false });
        }
        try {
          const freshMetricas = await getMetricasAdmin();
          if (freshMetricas) setMetricas(freshMetricas);
        } catch (metricErr) {
          console.warn("No se pudo refrescar métricas tras crear entidad:", metricErr);
        }
        showToast("Entidad pública registrada en la red metropolitana.");
      }
      setEntityModalOpen(false);
    } catch (err) {
      console.error("Error al guardar entidad:", err);
      showToast(err.message || "Error al procesar la entidad.", "error");
      throw err;
    }
  };

  const handleToggleEntityStatus = async (entity) => {
    const nuevoEstado = !entity.activa;
    try {
      const updatedRaw = await cambiarEstadoEntidad(entity.id, nuevoEstado);
      const nextActive =
        updatedRaw && typeof updatedRaw.activa === "boolean"
          ? updatedRaw.activa
          : nuevoEstado;
      setEntities((prev) =>
        prev.map((item) =>
          item.id === entity.id ? { ...item, activa: nextActive } : item,
        ),
      );
      showToast(
        `La entidad ${entity.sigla || entity.nombre} fue ${
          nextActive ? "habilitada" : "suspendida temporalmente"
        }.`,
      );
    } catch (err) {
      console.error("Error al cambiar estado de entidad:", err);
      showToast(
        err.message || "No se pudo actualizar el estado de la entidad.",
        "error",
      );
    }
  };

  // Acciones: Usuarios
  const handleToggleUserStatus = async (target) => {
    const nuevoEstado = !target.activo;
    try {
      await cambiarEstadoUsuario(target.id, nuevoEstado);
      setUsers((prev) =>
        prev.map((item) =>
          item.id === target.id ? { ...item, activo: nuevoEstado } : item,
        ),
      );
      showToast(
        `La cuenta de ${target.nombres} fue ${
          nuevoEstado ? "reactivada" : "suspendida"
        }.`,
      );
    } catch (err) {
      console.error("Error al cambiar estado del usuario:", err);
      showToast(
        err.message || "No se pudo modificar el estado del usuario.",
        "error",
      );
    }
  };

  const handleOpenNotifyUser = (target) => {
    setTargetUser(target);
    setNotifyModalOpen(true);
  };

  const handleSendNotification = async (payload) => {
    if (!targetUser) return;
    try {
      await enviarNotificacionUsuario(targetUser.id, payload);
      showToast(
        `Notificación emitida exitosamente a ${targetUser.nombres} ${targetUser.apellidos}.`,
      );
      setNotifyModalOpen(false);
      setTargetUser(null);
    } catch (err) {
      console.error("Error al notificar al usuario:", err);
      showToast(
        err.message || "No fue posible despachar la advertencia.",
        "error",
      );
      throw err;
    }
  };

  const handleCreateOperator = async (payload) => {
    const nuevoOperador = await createOperador(payload);

    try {
      const [usuariosRes, metricasRes] = await Promise.allSettled([
        getUsuariosAdmin(),
        getMetricasAdmin(),
      ]);

      if (usuariosRes.status === "fulfilled" && Array.isArray(usuariosRes.value)) {
        setUsers(usuariosRes.value.map(normalizeAdminUserRecord));
      } else if (nuevoOperador) {
        setUsers((prev) => [
          normalizeAdminUserRecord({
            ...nuevoOperador,
            rol: nuevoOperador.rol || "OPERADOR_ENTIDAD",
            fiabilidad_pct: null,
            total_reportes: 0,
          }),
          ...prev,
        ]);
      }

      if (metricasRes.status === "fulfilled" && metricasRes.value) {
        setMetricas(metricasRes.value);
      } else {
        setMetricas((prev) =>
          prev
            ? { ...prev, total_operadores: (prev.total_operadores || 0) + 1 }
            : prev,
        );
      }
    } catch (refreshErr) {
      console.warn("Advertencia al sincronizar tras crear operador:", refreshErr);
    }

    showToast("Operador técnico aprovisionado exitosamente.");
    setIsCreateOperatorOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#EEF2F6] font-sans text-[#0F172A]">
      {/* Toast Flotante */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-[var(--shadow-popover)] animate-in fade-in ${
            toast.type === "error"
              ? "border-[#991B1B] bg-[#991B1B] text-white"
              : "border-[#081D30] bg-[#081D30] text-white"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle
              size={15}
              className="shrink-0 text-red-200"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              size={15}
              className="shrink-0 text-emerald-300"
              aria-hidden="true"
            />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* 1. NAVBAR INSTITUCIONAL CON DROPDOWN DE PERFIL 2FA        */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#081D30] text-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          {/* Identidad Institucional Sobria */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200">
              <ShieldCheck size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
                  Consola Central Metropolitana
                </h1>
                <span className="hidden rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200 sm:inline-flex">
                  SUPERADMIN
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-300">
                Supervisión operativa y gobernanza institucional
              </p>
            </div>
          </div>

          {/* Cluster de Perfil con Dropdown y Estado 2FA */}
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-lg p-1.5 transition-colors duration-150 hover:bg-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              aria-expanded={isDropdownOpen}
              aria-haspopup="true"
              aria-label={`Menú de perfil de ${adminDisplayName}`}
            >
              <div className="hidden text-right text-xs leading-tight sm:block">
                <span className="block font-semibold text-white">
                  {adminDisplayName}
                </span>
                <span className="block text-[11px] text-slate-300">
                  {adminEmail}
                </span>
              </div>

              {/* Avatar Circular Neutro/Acero con Indicador Discreto 2FA */}
              <div
                title={
                  user?.dos_pasos_activo
                    ? "2FA Activo: cuenta protegida"
                    : "2FA Inactivo"
                }
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#1E5678] text-xs font-semibold text-white"
              >
                <span>{adminInitials}</span>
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

            {/* Menú Desplegable (Popover) */}
            {isDropdownOpen && (
              <div className="animate-popover absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-[#D8E0E8] bg-white text-[#0F172A] shadow-[var(--shadow-popover)]">
                <div className="border-b border-[#D8E0E8] bg-[#F8FAFC] px-4 py-3">
                  <p className="truncate text-xs font-semibold text-[#0F172A]">
                    {adminDisplayName}
                  </p>
                  <p className="truncate text-[11px] text-[#475569]">
                    {adminEmail}
                  </p>
                </div>

                <div className="space-y-0.5 p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setSecurityModalForceSetup(false);
                      setIsSecurityModalOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        size={15}
                        className="text-[#475569]"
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

      {/* ========================================================= */}
      {/* CUERPO PRINCIPAL ALINEADO AL PÍXEL                        */}
      {/* ========================================================= */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        {metricasError && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle
                size={15}
                className="shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <span>{metricasError}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchAdminData()}
              className="inline-flex items-center gap-1.5 self-end rounded-lg border border-[#FDE68A] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#92400E] transition-colors duration-150 hover:bg-[#FFFBEB] sm:self-auto cursor-pointer"
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>Reintentar</span>
            </button>
          </div>
        )}

        {/* ========================================================= */}
        {/* TARJETAS KPI DE GOBERNANZA                                */}
        {/* ========================================================= */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Entidades Registradas */}
          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Entidades registradas
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                <Building2 size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {kpiData.totalEntidades}
            </p>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              Entidades públicas activas
            </p>
          </article>

          {/* Card 2: Operadores Técnicos */}
          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Operadores técnicos
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                <Users size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {kpiData.totalOperadores}
            </p>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              Cuentas técnicas institucionales
            </p>
          </article>

          {/* Card 3: Padrón Ciudadano */}
          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Padrón ciudadano
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                <UserCheck size={15} aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
              {kpiData.totalCiudadanos}
            </p>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              Ciudadanos habilitados
            </p>
          </article>

          {/* Card 4: Fiabilidad Global */}
          <article className="rounded-xl border border-[#D8E0E8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#475569]">
                Fiabilidad global
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] text-[#081D30]">
                <Activity size={15} aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums sm:text-3xl">
                {kpiData.fiabilidadGlobal !== null
                  ? `${kpiData.fiabilidadGlobal}%`
                  : "N/A"}
              </p>
              {kpiData.fiabilidadGlobal !== null ? (
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                    kpiData.fiabilidadGlobal >= 80
                      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                      : kpiData.fiabilidadGlobal >= 50
                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                        : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                  }`}
                >
                  {kpiData.fiabilidadGlobal >= 80
                    ? "Salud óptima"
                    : kpiData.fiabilidadGlobal >= 50
                      ? "Atención"
                      : "En riesgo"}
                </span>
              ) : (
                <span className="rounded-md border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                  Sin datos
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              Precisión de reportes vs. fiscalización
            </p>
          </article>
        </section>

        {/* ========================================================= */}
        {/* PESTAÑAS DE NAVEGACIÓN (3 PESTAÑAS INDEPENDIENTES)        */}
        {/* ========================================================= */}
        <section className="rounded-xl border border-[#D8E0E8] bg-white">
          <nav
            role="tablist"
            aria-label="Secciones administrativas"
            className="flex items-center gap-1 overflow-x-auto overflow-y-hidden rounded-t-xl border-b border-[#D8E0E8] bg-[#F8FAFC] px-4 pt-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "entidades"}
              onClick={() => handleTabChange("entidades")}
              className={`flex shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E5678] sm:text-sm cursor-pointer ${
                activeTab === "entidades"
                  ? "border-[#081D30] bg-white text-[#081D30]"
                  : "border-transparent text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Building2 size={15} aria-hidden="true" />
              <span>Directorio de Entidades Públicas</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                  activeTab === "entidades"
                    ? "bg-[#081D30] text-white"
                    : "bg-[#E2E8F0] text-[#334155]"
                }`}
              >
                {entities.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "operadores"}
              onClick={() => handleTabChange("operadores")}
              className={`flex shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E5678] sm:text-sm cursor-pointer ${
                activeTab === "operadores"
                  ? "border-[#081D30] bg-white text-[#081D30]"
                  : "border-transparent text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Users size={15} aria-hidden="true" />
              <span>Cuentas de Entidades</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                  activeTab === "operadores"
                    ? "bg-[#081D30] text-white"
                    : "bg-[#E2E8F0] text-[#334155]"
                }`}
              >
                {operatorUsers.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ciudadanos"}
              onClick={() => handleTabChange("ciudadanos")}
              className={`flex shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E5678] sm:text-sm cursor-pointer ${
                activeTab === "ciudadanos"
                  ? "border-[#081D30] bg-white text-[#081D30]"
                  : "border-transparent text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <UserCheck size={15} aria-hidden="true" />
              <span>Padrón Ciudadano</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                  activeTab === "ciudadanos"
                    ? "bg-[#081D30] text-white"
                    : "bg-[#E2E8F0] text-[#334155]"
                }`}
              >
                {citizenUsers.length}
              </span>
            </button>
          </nav>

          <div className="p-4 sm:p-6">
            {/* ===================================================== */}
            {/* MÓDULO DE ENTIDADES PÚBLICAS                          */}
            {/* ===================================================== */}
            {activeTab === "entidades" && (
              <div className="space-y-4">
                {/* Fila 2 (Toolbar): 1. Buscador -> 2. Filtro -> 3. Toggle vista -> 4. CTA Navy */}
                <div className="flex flex-col items-stretch justify-between gap-2.5 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={queryEntities}
                      onChange={(e) => {
                        setQueryEntities(e.target.value);
                        setPageEntities(1);
                      }}
                      aria-label="Buscar entidad pública"
                      placeholder="Buscar entidad por razón social, sigla, RUC o competencia…"
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#475569] transition-[border-color,box-shadow] duration-150 focus-within:border-[#1E5678] focus-within:ring-2 focus-within:ring-[#1E5678]/20">
                      <Filter
                        size={14}
                        className="shrink-0 text-[#64748B]"
                        aria-hidden="true"
                      />
                      <select
                        value={filterEntityType}
                        onChange={(e) => {
                          setFilterEntityType(e.target.value);
                          setPageEntities(1);
                        }}
                        aria-label="Filtrar por tipo de entidad"
                        className="bg-transparent text-xs font-medium text-[#0F172A] focus:outline-none cursor-pointer"
                      >
                        <option value="TODAS">Todas las Entidades</option>
                        <option value="MUNICIPALIDAD">Municipalidades</option>
                        <option value="EMPRESA_ESTATAL">
                          Empresas Estatales
                        </option>
                      </select>
                    </div>

                    <ViewModeToggle
                      value={viewEntities}
                      onChange={setViewEntities}
                    />

                    <button
                      type="button"
                      onClick={handleOpenCreateEntity}
                      className="flex h-9 items-center gap-1.5 rounded-lg bg-[#081D30] px-3.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                    >
                      <Plus size={15} aria-hidden="true" />
                      <span>Registrar Entidad Pública</span>
                    </button>
                  </div>
                </div>

                {/* Banner de error al cargar entidades */}
                {entitiesError && (
                  <div
                    role="alert"
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        size={16}
                        className="mt-0.5 shrink-0 text-[#B91C1C]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">
                          Error al cargar entidades públicas
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#991B1B]">
                          {entitiesError}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchAdminData()}
                      className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-lg bg-[#081D30] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] sm:self-auto cursor-pointer"
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      <span>Reintentar</span>
                    </button>
                  </div>
                )}

                {/* Vista Cards / Grid 3x3 de Entidades */}
                {viewEntities === "cards" ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {isLoading ? (
                      <div className="col-span-full py-12 text-center text-xs text-[#475569]">
                        <Loader2
                          size={22}
                          className="mx-auto mb-2 animate-spin text-[#081D30]"
                          aria-hidden="true"
                        />
                        Sincronizando entidades metropolitanas…
                      </div>
                    ) : paginatedEntities.length ? (
                      paginatedEntities.map((ent) => {
                        const isMuni =
                          String(ent.tipo || "").toUpperCase() ===
                          "MUNICIPALIDAD";

                        return (
                          <article
                            key={ent.id}
                            className="flex flex-col justify-between rounded-xl border border-[#D8E0E8] bg-white p-4 transition-colors duration-150 hover:border-[#1E5678]"
                          >
                            <div className="space-y-3">
                              {/* Header Card */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                        isMuni
                                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                                          : "border-[#BAE6FD] bg-[#F0F9FF] text-[#075985]"
                                      }`}
                                    >
                                      {ent.sigla || "ENT"}
                                    </span>
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                        isMuni
                                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                                          : "border-[#BAE6FD] bg-[#F0F9FF] text-[#075985]"
                                      }`}
                                    >
                                      {isMuni
                                        ? "Municipalidad"
                                        : "Empresa Estatal"}
                                    </span>
                                  </div>
                                  <h3 className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-[#0F172A]">
                                    {ent.nombre_oficial ||
                                      ent.nombre ||
                                      "Sin denominación"}
                                  </h3>
                                </div>

                                {/* Estado Activa / Inactiva */}
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                    ent.activa
                                      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                      : "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      ent.activa
                                        ? "bg-emerald-600"
                                        : "bg-[#64748B]"
                                    }`}
                                    aria-hidden="true"
                                  />
                                  {ent.activa ? "Activa" : "Inactiva"}
                                </span>
                              </div>

                              {/* Datos Institucionales */}
                              <div className="space-y-1.5 text-xs text-[#475569]">
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <span className="font-medium text-[#64748B]">
                                    RUC:
                                  </span>
                                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                                    {ent.ruc || "No registrado"}
                                  </span>
                                </div>

                                <div className="flex items-start gap-1.5 text-[11px] text-[#475569]">
                                  <MapPin
                                    size={13}
                                    className="mt-0.5 shrink-0 text-[#64748B]"
                                    aria-hidden="true"
                                  />
                                  <span className="line-clamp-2">
                                    {ent.jurisdiccion ||
                                      "Sin jurisdicción asignada"}
                                  </span>
                                </div>

                                {/* Coordenadas si existen */}
                                {ent.latitud !== null &&
                                  ent.longitud !== null && (
                                    <div className="flex items-center gap-1.5 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] px-2 py-1 text-[10px] text-[#475569]">
                                      <span className="font-semibold text-[#0F172A]">
                                        Coord:
                                      </span>
                                      <span className="font-mono tabular-nums">
                                        {ent.latitud}, {ent.longitud}
                                      </span>
                                    </div>
                                  )}

                                {/* Distritos de cobertura si existen */}
                                {Array.isArray(ent.distritos_cobertura) &&
                                  ent.distritos_cobertura.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {ent.distritos_cobertura.map((dist) => (
                                        <span
                                          key={dist}
                                          className="rounded-md border border-[#D8E0E8] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]"
                                        >
                                          {dist}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                              </div>

                              {/* Contacto (font-sans) */}
                              <div className="space-y-1 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569]">
                                <div className="flex items-center gap-1.5 truncate">
                                  <Mail
                                    size={12}
                                    className="shrink-0 text-[#64748B]"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {ent.email_despacho ||
                                      ent.email_contacto ||
                                      ent.email ||
                                      "No asignado"}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Phone
                                    size={12}
                                    className="shrink-0 text-[#64748B]"
                                    aria-hidden="true"
                                  />
                                  <span className="tabular-nums">
                                    {ent.telefono ||
                                      ent.central_telefonica ||
                                      "No registrado"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Acciones Rápidas */}
                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#D8E0E8] pt-3">
                              <button
                                type="button"
                                onClick={() => handleOpenEditEntity(ent)}
                                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                              >
                                <Pencil size={13} aria-hidden="true" />
                                <span>Editar</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleEntityStatus(ent)}
                                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                  ent.activa
                                    ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-red-100/70 focus-visible:ring-[#B91C1C]"
                                    : "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:bg-emerald-100/70 focus-visible:ring-emerald-700"
                                }`}
                              >
                                <Power size={13} aria-hidden="true" />
                                <span>
                                  {ent.activa ? "Desactivar" : "Habilitar"}
                                </span>
                              </button>
                            </div>
                          </article>
                        );
                      })
                    ) : (
                      <div className="col-span-full py-12 text-center text-xs text-[#64748B]">
                        <FileText
                          size={26}
                          className="mx-auto mb-2 text-[#64748B]"
                          aria-hidden="true"
                        />
                        No se encontraron entidades públicas adscritas.
                      </div>
                    )}
                  </div>
                ) : (
                  /* Vista Tabla de Entidades */
                  <div className="overflow-x-auto rounded-xl border border-[#D8E0E8]">
                    <table className="w-full min-w-[800px] text-left text-xs">
                      <thead className="border-b border-[#D8E0E8] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                        <tr>
                          <th className="px-4 py-3">RUC</th>
                          <th className="px-4 py-3">Entidad / Sigla</th>
                          <th className="px-4 py-3">Tipo institucional</th>
                          <th className="px-4 py-3">Jurisdicción / Despacho</th>
                          <th className="px-4 py-3">Contacto</th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D8E0E8] bg-white">
                        {isLoading ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="py-12 text-center text-[#475569]"
                            >
                              <Loader2
                                size={22}
                                className="mx-auto mb-2 animate-spin text-[#081D30]"
                                aria-hidden="true"
                              />
                              Cargando registros…
                            </td>
                          </tr>
                        ) : paginatedEntities.length ? (
                          paginatedEntities.map((ent) => {
                            const isMuni =
                              String(ent.tipo || "").toUpperCase() ===
                              "MUNICIPALIDAD";

                            return (
                              <tr
                                key={ent.id}
                                className="transition-colors duration-150 hover:bg-[#F8FAFC]"
                              >
                                <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] tabular-nums">
                                  {ent.ruc || "No registrado"}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                        isMuni
                                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                                          : "border-[#BAE6FD] bg-[#F0F9FF] text-[#075985]"
                                      }`}
                                    >
                                      {ent.sigla || "ENT"}
                                    </span>
                                    <span className="font-semibold text-[#0F172A]">
                                      {ent.nombre_oficial ||
                                        ent.nombre ||
                                        "Sin denominación"}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                      isMuni
                                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                                        : "border-[#BAE6FD] bg-[#F0F9FF] text-[#075985]"
                                    }`}
                                  >
                                    {isMuni
                                      ? "Municipalidad"
                                      : "Empresa Estatal"}
                                  </span>
                                </td>
                                <td className="max-w-xs truncate px-4 py-3 text-[#475569]">
                                  {ent.jurisdiccion ||
                                    "Sin jurisdicción asignada"}
                                </td>
                                <td className="px-4 py-3 text-[11px] text-[#475569]">
                                  <p>
                                    {ent.email_despacho ||
                                      ent.email_contacto ||
                                      ent.email ||
                                      "No asignado"}
                                  </p>
                                  <p className="text-[#64748B] tabular-nums">
                                    {ent.telefono ||
                                      ent.central_telefonica ||
                                      "No registrado"}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                      ent.activa
                                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                        : "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        ent.activa
                                          ? "bg-emerald-600"
                                          : "bg-[#64748B]"
                                      }`}
                                      aria-hidden="true"
                                    />
                                    {ent.activa ? "Activa" : "Inactiva"}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditEntity(ent)}
                                      className="rounded-lg p-1.5 text-[#475569] transition-colors duration-150 hover:bg-[#EEF2F6] hover:text-[#1E5678] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                                      title="Editar datos de entidad"
                                      aria-label={`Editar ${ent.nombre_oficial || ent.sigla}`}
                                    >
                                      <Pencil size={15} aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleEntityStatus(ent)
                                      }
                                      className={`rounded-lg p-1.5 text-[#475569] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                        ent.activa
                                          ? "hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:ring-[#B91C1C]"
                                          : "hover:bg-[#ECFDF5] hover:text-[#065F46] focus-visible:ring-emerald-700"
                                      }`}
                                      title={
                                        ent.activa
                                          ? "Desactivar entidad"
                                          : "Habilitar entidad"
                                      }
                                      aria-label={
                                        ent.activa
                                          ? `Desactivar ${ent.nombre_oficial || ent.sigla}`
                                          : `Habilitar ${ent.nombre_oficial || ent.sigla}`
                                      }
                                    >
                                      <Power size={15} aria-hidden="true" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-12 text-center text-[#64748B]"
                            >
                              <FileText
                                size={22}
                                className="mx-auto mb-1 text-[#64748B]"
                                aria-hidden="true"
                              />
                              No hay registros que coincidan con la búsqueda.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Paginación Entidades */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-[#D8E0E8] pt-3 text-xs text-[#475569] sm:flex-row">
                  <span className="tabular-nums">
                    Mostrando{" "}
                    {filteredEntities.length
                      ? (pageEntities - 1) * PAGE_SIZE + 1
                      : 0}{" "}
                    a{" "}
                    {Math.min(
                      pageEntities * PAGE_SIZE,
                      filteredEntities.length,
                    )}{" "}
                    de {filteredEntities.length} entidades
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">
                      Página {pageEntities} de {totalEntityPages}
                    </span>
                    <button
                      type="button"
                      disabled={pageEntities <= 1}
                      onClick={() => setPageEntities((p) => p - 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      disabled={pageEntities >= totalEntityPages}
                      onClick={() => setPageEntities((p) => p + 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                    >
                      Siguiente
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================== */}
            {/* MÓDULOS: CUENTAS DE ENTIDADES Y PADRÓN CIUDADANO      */}
            {/* ===================================================== */}
            {(activeTab === "operadores" || activeTab === "ciudadanos") && (
              <div className="space-y-4">
                {/* Fila 2 (Toolbar): 1. Buscador -> 2. Toggle vista -> 3. CTA Navy (extremo derecho) */}
                <div className="flex flex-col items-stretch justify-between gap-2.5 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={queryUsers}
                      onChange={(e) => {
                        setQueryUsers(e.target.value);
                        setPageUsers(1);
                      }}
                      aria-label={
                        activeTab === "operadores"
                          ? "Buscar operador técnico"
                          : "Buscar ciudadano"
                      }
                      placeholder={
                        activeTab === "operadores"
                          ? "Buscar operador por DNI, nombres, correo o entidad…"
                          : "Buscar ciudadano por DNI, nombres, apellidos o correo electrónico…"
                      }
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <ViewModeToggle
                      value={viewUsers}
                      onChange={setViewUsers}
                    />

                    {activeTab === "operadores" && (
                      <button
                        type="button"
                        onClick={() => setIsCreateOperatorOpen(true)}
                        className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#081D30] px-3.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                      >
                        <UserPlus size={15} aria-hidden="true" />
                        <span>Crear Operador Técnico</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Banner de error al cargar usuarios */}
                {usersError && (
                  <div
                    role="alert"
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        size={16}
                        className="mt-0.5 shrink-0 text-[#B91C1C]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">
                          Error al cargar padrón de usuarios
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#991B1B]">
                          {usersError}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchAdminData()}
                      className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-lg bg-[#081D30] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#102A43] sm:self-auto cursor-pointer"
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      <span>Reintentar</span>
                    </button>
                  </div>
                )}

                {/* Vista Cards / Grid 3x3 de Usuarios */}
                {viewUsers === "cards" ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {isLoading ? (
                      <div className="col-span-full py-12 text-center text-xs text-[#475569]">
                        <Loader2
                          size={22}
                          className="mx-auto mb-2 animate-spin text-[#081D30]"
                          aria-hidden="true"
                        />
                        Sincronizando padrón de usuarios y fiscalización…
                      </div>
                    ) : paginatedUsers.length ? (
                      paginatedUsers.map((usr) => {
                        const isCitizen = usr.rol === "CIUDADANO";
                        const hasFiabilidad =
                          typeof usr.fiabilidad_pct === "number";
                        const fiab = hasFiabilidad ? usr.fiabilidad_pct : null;

                        return (
                          <article
                            key={usr.id}
                            className="flex flex-col justify-between rounded-xl border border-[#D8E0E8] bg-white p-4 transition-colors duration-150 hover:border-[#1E5678]"
                          >
                            <div className="space-y-3">
                              {/* Header Card Usuario */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D8E0E8] bg-[#F8FAFC] text-xs font-semibold text-[#081D30]">
                                    {(usr.nombres?.[0] || "U").toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className="truncate text-xs font-semibold leading-tight text-[#0F172A]">
                                      {usr.nombres} {usr.apellidos}
                                    </h3>
                                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                                      DNI {usr.dni}
                                    </span>
                                  </div>
                                </div>

                                {/* Estado Activo / Suspendido */}
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                    usr.activo
                                      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                      : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      usr.activo
                                        ? "bg-emerald-600"
                                        : "bg-[#B91C1C]"
                                    }`}
                                    aria-hidden="true"
                                  />
                                  {usr.activo ? "Activo" : "Suspendido"}
                                </span>
                              </div>

                              {/* Correo (font-sans, sin badges redundantes por pestaña) */}
                              <p className="truncate text-xs text-[#475569]">
                                {usr.email}
                              </p>

                              {/* Bloque específico según rol */}
                              {isCitizen ? (
                                <div className="space-y-2 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-3">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-[11px] font-medium text-[#475569]">
                                      Fiabilidad ciudadana
                                    </span>
                                    {hasFiabilidad ? (
                                      <span
                                        className={`text-xs font-semibold tabular-nums ${
                                          fiab >= 80
                                            ? "text-[#065F46]"
                                            : fiab >= 50
                                              ? "text-[#92400E]"
                                              : "text-[#991B1B]"
                                        }`}
                                      >
                                        {fiab}%
                                      </span>
                                    ) : (
                                      <span className="text-[11px] font-medium text-[#64748B]">
                                        Sin reportes
                                      </span>
                                    )}
                                  </div>

                                  {hasFiabilidad ? (
                                    <>
                                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                        <div
                                          className={`h-full transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                                            fiab >= 80
                                              ? "bg-emerald-600"
                                              : fiab >= 50
                                                ? "bg-amber-600"
                                                : "bg-[#B91C1C]"
                                          }`}
                                          style={{
                                            width: `${Math.min(100, Math.max(5, fiab))}%`,
                                          }}
                                        />
                                      </div>

                                      <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <span
                                          className={`font-medium ${
                                            fiab >= 80
                                              ? "text-[#065F46]"
                                              : fiab >= 50
                                                ? "text-[#92400E]"
                                                : "text-[#991B1B]"
                                          }`}
                                        >
                                          {fiab >= 80
                                            ? "Alta fiabilidad"
                                            : fiab >= 50
                                              ? "Atención / Reportes desestimados"
                                              : "Baja fiabilidad / Posible reincidencia"}
                                        </span>
                                        <span className="shrink-0 text-[#64748B] tabular-nums">
                                          {usr.total_reportes} reportes
                                        </span>
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                                      <span>Sin historial evaluable</span>
                                      <span className="tabular-nums">
                                        {usr.total_reportes} reportes
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-0.5 rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] p-3 text-xs">
                                  <span className="block text-[11px] font-medium text-[#64748B]">
                                    Entidad asignada
                                  </span>
                                  <span className="block font-semibold text-[#0F172A]">
                                    {usr.entidad_nombre ||
                                      "Gobierno Central Metropolitano"}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Acciones Administrativas según Matriz de Roles */}
                            <div className="mt-4 border-t border-[#D8E0E8] pt-3">
                              {usr.rol === "SUPER_ADMIN" ? (
                                <div className="w-full rounded-lg border border-[#D8E0E8] bg-[#F8FAFC] px-2.5 py-2 text-center text-[11px] font-semibold text-[#475569]">
                                  <span>
                                    Cuenta Raíz Metropolitana (No mutable)
                                  </span>
                                </div>
                              ) : usr.rol === "OPERADOR_ENTIDAD" ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(usr)}
                                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                    usr.activo
                                      ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-red-100/70 focus-visible:ring-[#B91C1C]"
                                      : "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:bg-emerald-100/70 focus-visible:ring-emerald-700"
                                  }`}
                                >
                                  {usr.activo ? (
                                    <>
                                      <UserX size={13} aria-hidden="true" />
                                      <span>Suspender</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck
                                        size={13}
                                        aria-hidden="true"
                                      />
                                      <span>Reactivar</span>
                                    </>
                                  )}
                                </button>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenNotifyUser(usr)}
                                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                                  >
                                    <Bell
                                      size={13}
                                      className="text-[#1E5678]"
                                      aria-hidden="true"
                                    />
                                    <span>Notificar</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(usr)}
                                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                      usr.activo
                                        ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-red-100/70 focus-visible:ring-[#B91C1C]"
                                        : "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:bg-emerald-100/70 focus-visible:ring-emerald-700"
                                    }`}
                                  >
                                    {usr.activo ? (
                                      <>
                                        <UserX size={13} aria-hidden="true" />
                                        <span>Suspender</span>
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck
                                          size={13}
                                          aria-hidden="true"
                                        />
                                        <span>Reactivar</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })
                    ) : (
                      <div className="col-span-full py-12 text-center text-xs text-[#64748B]">
                        <FileText
                          size={26}
                          className="mx-auto mb-2 text-[#64748B]"
                          aria-hidden="true"
                        />
                        No se encontraron usuarios en el padrón con los
                        criterios especificados.
                      </div>
                    )}
                  </div>
                ) : (
                  /* Vista Tabla de Usuarios */
                  <div className="overflow-x-auto rounded-xl border border-[#D8E0E8]">
                    <table className="w-full min-w-[850px] text-left text-xs">
                      <thead className="border-b border-[#D8E0E8] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                        <tr>
                          <th className="px-4 py-3">DNI</th>
                          <th className="px-4 py-3">Nombres y apellidos</th>
                          <th className="px-4 py-3">Correo electrónico</th>
                          <th className="px-4 py-3">
                            {activeTab === "operadores"
                              ? "Entidad asignada"
                              : "Fiabilidad ciudadana"}
                          </th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D8E0E8] bg-white">
                        {isLoading ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-12 text-center text-[#475569]"
                            >
                              <Loader2
                                size={22}
                                className="mx-auto mb-2 animate-spin text-[#081D30]"
                                aria-hidden="true"
                              />
                              Cargando padrón…
                            </td>
                          </tr>
                        ) : paginatedUsers.length ? (
                          paginatedUsers.map((usr) => {
                            const isCitizen = usr.rol === "CIUDADANO";
                            const hasFiabilidad =
                              typeof usr.fiabilidad_pct === "number";
                            const fiab = hasFiabilidad
                              ? usr.fiabilidad_pct
                              : null;

                            return (
                              <tr
                                key={usr.id}
                                className="transition-colors duration-150 hover:bg-[#F8FAFC]"
                              >
                                <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] tabular-nums">
                                  {usr.dni}
                                </td>
                                <td className="px-4 py-3 font-semibold text-[#0F172A]">
                                  {usr.nombres} {usr.apellidos}
                                </td>
                                <td className="px-4 py-3 text-xs text-[#475569]">
                                  {usr.email}
                                </td>
                                <td className="px-4 py-3">
                                  {isCitizen ? (
                                    hasFiabilidad ? (
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`text-xs font-semibold tabular-nums ${
                                            fiab >= 80
                                              ? "text-[#065F46]"
                                              : fiab >= 50
                                                ? "text-[#92400E]"
                                                : "text-[#991B1B]"
                                          }`}
                                        >
                                          {fiab}%
                                        </span>
                                        <span
                                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                            fiab >= 80
                                              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                              : fiab >= 50
                                                ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                                                : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                                          }`}
                                        >
                                          {fiab >= 80
                                            ? "Alta"
                                            : fiab >= 50
                                              ? "Atención"
                                              : "Baja"}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[11px] font-medium text-[#64748B]">
                                        Sin reportes
                                      </span>
                                    )
                                  ) : (
                                    <span className="text-xs font-medium text-[#0F172A]">
                                      {usr.entidad_nombre || "Sin entidad"}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                      usr.activo
                                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                        : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        usr.activo
                                          ? "bg-emerald-600"
                                          : "bg-[#B91C1C]"
                                      }`}
                                      aria-hidden="true"
                                    />
                                    {usr.activo ? "Activo" : "Suspendido"}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {usr.rol === "SUPER_ADMIN" ? (
                                    <span className="text-[11px] font-medium text-[#64748B]">
                                      No mutable
                                    </span>
                                  ) : usr.rol === "OPERADOR_ENTIDAD" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleUserStatus(usr)
                                      }
                                      className={`rounded-lg p-1.5 text-[#475569] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                        usr.activo
                                          ? "hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:ring-[#B91C1C]"
                                          : "hover:bg-[#ECFDF5] hover:text-[#065F46] focus-visible:ring-emerald-700"
                                      }`}
                                      title={
                                        usr.activo
                                          ? "Suspender cuenta"
                                          : "Reactivar cuenta"
                                      }
                                      aria-label={
                                        usr.activo
                                          ? `Suspender a ${usr.nombres}`
                                          : `Reactivar a ${usr.nombres}`
                                      }
                                    >
                                      {usr.activo ? (
                                        <UserX size={15} aria-hidden="true" />
                                      ) : (
                                        <UserCheck
                                          size={15}
                                          aria-hidden="true"
                                        />
                                      )}
                                    </button>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleOpenNotifyUser(usr)
                                        }
                                        className="rounded-lg p-1.5 text-[#475569] transition-colors duration-150 hover:bg-[#EEF2F6] hover:text-[#1E5678] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                                        title="Enviar notificación"
                                        aria-label={`Notificar a ${usr.nombres}`}
                                      >
                                        <Bell size={15} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleToggleUserStatus(usr)
                                        }
                                        className={`rounded-lg p-1.5 text-[#475569] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                                          usr.activo
                                            ? "hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:ring-[#B91C1C]"
                                            : "hover:bg-[#ECFDF5] hover:text-[#065F46] focus-visible:ring-emerald-700"
                                        }`}
                                        title={
                                          usr.activo
                                            ? "Suspender cuenta"
                                            : "Reactivar cuenta"
                                        }
                                        aria-label={
                                          usr.activo
                                            ? `Suspender a ${usr.nombres}`
                                            : `Reactivar a ${usr.nombres}`
                                        }
                                      >
                                        {usr.activo ? (
                                          <UserX size={15} aria-hidden="true" />
                                        ) : (
                                          <UserCheck
                                            size={15}
                                            aria-hidden="true"
                                          />
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-12 text-center text-[#64748B]"
                            >
                              <FileText
                                size={22}
                                className="mx-auto mb-1 text-[#64748B]"
                                aria-hidden="true"
                              />
                              No hay usuarios coincidentes.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Paginación Usuarios */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-[#D8E0E8] pt-3 text-xs text-[#475569] sm:flex-row">
                  <span className="tabular-nums">
                    Mostrando{" "}
                    {filteredUsers.length ? (pageUsers - 1) * PAGE_SIZE + 1 : 0}{" "}
                    a {Math.min(pageUsers * PAGE_SIZE, filteredUsers.length)} de{" "}
                    {filteredUsers.length}{" "}
                    {activeTab === "operadores" ? "operadores" : "ciudadanos"}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">
                      Página {pageUsers} de {totalUserPages}
                    </span>
                    <button
                      type="button"
                      disabled={pageUsers <= 1}
                      onClick={() => setPageUsers((p) => p - 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      disabled={pageUsers >= totalUserPages}
                      onClick={() => setPageUsers((p) => p + 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                    >
                      Siguiente
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ========================================================= */}
      {/* MODAL 1: REGISTRAR / EDITAR ENTIDAD PÚBLICA               */}
      {/* ========================================================= */}
      {entityModalOpen && (
        <EntityFormModal
          isOpen={entityModalOpen}
          initialData={editingEntity}
          onClose={() => setEntityModalOpen(false)}
          onSave={handleSaveEntity}
        />
      )}

      {/* ========================================================= */}
      {/* MODAL 2: NOTIFICACIÓN / ADVERTENCIA A USUARIO             */}
      {/* ========================================================= */}
      {notifyModalOpen && targetUser && (
        <NotificationModal
          isOpen={notifyModalOpen}
          user={targetUser}
          onClose={() => {
            setNotifyModalOpen(false);
            setTargetUser(null);
          }}
          onSend={handleSendNotification}
        />
      )}

      {/* ========================================================= */}
      {/* MODAL 3: SEGURIDAD 2FA (TOTP)                             */}
      {/* ========================================================= */}
      <Security2FAModal
        isOpen={isSecurityModalOpen}
        forceSetup={securityModalForceSetup}
        onClose={() => {
          setIsSecurityModalOpen(false);
          setSecurityModalForceSetup(false);
        }}
        onSuccess={() => {
          showToast("Configuración de seguridad 2FA actualizada correctamente.");
        }}
      />

      {/* ========================================================= */}
      {/* MODAL 4: CREACIÓN DE OPERADOR TÉCNICO                     */}
      {/* ========================================================= */}
      {isCreateOperatorOpen && (
        <CreateOperatorModal
          isOpen={isCreateOperatorOpen}
          entities={entities}
          onClose={() => setIsCreateOperatorOpen(false)}
          onSave={handleCreateOperator}
        />
      )}
    </div>
  );
};

/**
 * Selector de coordenadas interactivo en Leaflet con clic y marcador arrastrable.
 */
const EntityLocationPickerMap = ({ lat, lng, onSelectCoords }) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onSelectRef = useRef(onSelectCoords);

  useEffect(() => {
    onSelectRef.current = onSelectCoords;
  }, [onSelectCoords]);

  const parsedLat = lat !== "" && lat !== null && lat !== undefined ? Number(lat) : NaN;
  const parsedLng = lng !== "" && lng !== null && lng !== undefined ? Number(lng) : NaN;
  const hasValidCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const createDraggableIcon = () =>
    L.divIcon({
      className: "viaalerta-entity-picker-marker",
      html: `
        <div style="
          width: 26px;
          height: 26px;
          border-radius: 9999px;
          background: #081D30;
          border: 3px solid #ffffff;
          box-shadow: 0 0 0 4px rgba(30, 86, 120, 0.30), 0 3px 8px rgba(8, 29, 48, 0.36);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="width: 7px; height: 7px; border-radius: 9999px; background: #BAE6FD;"></div>
        </div>
      `,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

  // Inicializar instancia Leaflet al montar el panel derecho del modal
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = hasValidCoords
      ? [parsedLat, parsedLng]
      : [-12.046374, -77.042793];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: hasValidCoords ? 14 : 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const placeOrMoveMarker = (latVal, lngVal) => {
      if (markerRef.current) {
        markerRef.current.setLatLng([latVal, lngVal]);
      } else {
        const marker = L.marker([latVal, lngVal], {
          draggable: true,
          icon: createDraggableIcon(),
        }).addTo(map);
        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          onSelectRef.current?.(pos.lat, pos.lng);
        });
        markerRef.current = marker;
      }
    };

    if (hasValidCoords) {
      placeOrMoveMarker(parsedLat, parsedLng);
    }

    map.on("click", (e) => {
      if (!e?.latlng) return;
      const clickLat = Number(e.latlng.lat.toFixed(6));
      const clickLng = Number(e.latlng.lng.toFixed(6));
      placeOrMoveMarker(clickLat, clickLng);
      onSelectRef.current?.(clickLat, clickLng);
    });

    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronizar marcador y vista cuando cambian lat/lng desde GPS o edición manual
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasValidCoords) return;

    if (markerRef.current) {
      const current = markerRef.current.getLatLng();
      if (
        Math.abs(current.lat - parsedLat) > 0.000001 ||
        Math.abs(current.lng - parsedLng) > 0.000001
      ) {
        markerRef.current.setLatLng([parsedLat, parsedLng]);
      }
    } else {
      const marker = L.marker([parsedLat, parsedLng], {
        draggable: true,
        icon: createDraggableIcon(),
      }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onSelectRef.current?.(pos.lat, pos.lng);
      });
      markerRef.current = marker;
    }

    map.setView([parsedLat, parsedLng], Math.max(map.getZoom(), 14), {
      animate: true,
    });
  }, [hasValidCoords, parsedLat, parsedLng]);

  return <div ref={containerRef} className="w-full h-full min-h-[340px]" />;
};

/**
 * Modal de Creación / Edición de Entidad Pública con validaciones estrictas,
 * distritos de cobertura editables y mapa Leaflet expandible hacia la derecha.
 */
const EntityFormModal = ({ isOpen, initialData, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    nombre:
      initialData?.nombre_oficial ||
      initialData?.nombre ||
      initialData?.name ||
      "",
    sigla: initialData?.sigla || initialData?.acronym || "",
    ruc: initialData?.ruc || "",
    tipo: String(initialData?.tipo || "MUNICIPALIDAD").toUpperCase(),
    jurisdiccion:
      initialData?.jurisdiccion ||
      initialData?.jurisdiccion_competencia ||
      initialData?.jurisdiction ||
      "",
    email:
      initialData?.email_despacho ||
      initialData?.email ||
      initialData?.correo_despacho ||
      "",
    telefono:
      initialData?.telefono ||
      initialData?.central_telefonica ||
      initialData?.telefono_emergencia ||
      initialData?.phone ||
      "",
    latitud:
      initialData?.latitud !== null && initialData?.latitud !== undefined
        ? String(initialData.latitud)
        : "",
    longitud:
      initialData?.longitud !== null && initialData?.longitud !== undefined
        ? String(initialData.longitud)
        : "",
    distritos_cobertura: normalizeDistritosList(
      initialData?.distritos_cobertura,
    ),
  });

  const [distritoInput, setDistritoInput] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [obteniendoGps, setObteniendoGps] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [detectingDistrict, setDetectingDistrict] = useState(false);
  const [districtFeedback, setDistrictFeedback] = useState("");
  const districtReqSeqRef = useRef(0);

  const appendDistritosToForm = useCallback((rawEntries) => {
    const incoming = Array.isArray(rawEntries)
      ? rawEntries
      : String(rawEntries || "").split(",");
    const cleaned = incoming.map((item) => item.trim()).filter(Boolean);
    if (cleaned.length === 0) return;

    setFormData((prev) => {
      const existingKeys = new Set(
        prev.distritos_cobertura.map((d) => normalizeTextKey(d)),
      );
      const next = [...prev.distritos_cobertura];
      cleaned.forEach((dist) => {
        const key = normalizeTextKey(dist);
        if (key && !existingKeys.has(key)) {
          existingKeys.add(key);
          next.push(dist);
        }
      });
      return { ...prev, distritos_cobertura: next };
    });
  }, []);

  const handleAddDistritoInput = () => {
    if (!distritoInput.trim()) return;
    appendDistritosToForm(distritoInput);
    setDistritoInput("");
  };

  const handleRemoveDistrito = (distToRemove) => {
    setFormData((prev) => ({
      ...prev,
      distritos_cobertura: prev.distritos_cobertura.filter(
        (d) => d !== distToRemove,
      ),
    }));
  };

  // Autocompletado de distrito vía Nominatim (backend) al ubicar en mapa o capturar GPS
  const detectDistrictFromCoords = useCallback(
    async (lat, lng) => {
      const seq = ++districtReqSeqRef.current;
      setDetectingDistrict(true);
      setDistrictFeedback("");

      try {
        const res = await getUbicacionYJurisdiccion(lat, lng);
        if (seq !== districtReqSeqRef.current) return;

        const detectedDistrict = (
          res?.distrito ||
          res?.ubicacion?.distrito ||
          ""
        ).trim();

        if (detectedDistrict) {
          appendDistritosToForm([detectedDistrict]);
          setDistrictFeedback(
            `Distrito detectado y añadido a cobertura: ${detectedDistrict}`,
          );
        } else {
          setDistrictFeedback(
            "Coordenadas registradas. No se identificó un distrito automático; puedes agregarlo manualmente.",
          );
        }
      } catch (err) {
        if (seq !== districtReqSeqRef.current) return;
        console.warn("No se pudo detectar el distrito automáticamente:", err);
        setDistrictFeedback(
          "No se pudo consultar el distrito automáticamente. Puedes ingresarlo manualmente.",
        );
      } finally {
        if (seq === districtReqSeqRef.current) {
          setDetectingDistrict(false);
        }
      }
    },
    [appendDistritosToForm],
  );

  const handleMapSelectCoords = useCallback(
    (lat, lng) => {
      const latStr = Number(lat).toFixed(6);
      const lngStr = Number(lng).toFixed(6);
      setGpsError("");
      setFormData((prev) => ({
        ...prev,
        latitud: latStr,
        longitud: lngStr,
      }));
      detectDistrictFromCoords(Number(latStr), Number(lngStr));
    },
    [detectDistrictFromCoords],
  );

  const handleObtenerUbicacion = () => {
    setGpsError("");
    if (!navigator.geolocation) {
      setGpsError(
        "El navegador no soporta geolocalización. Puedes ingresar las coordenadas manualmente o ubicarlas en el mapa.",
      );
      return;
    }
    setObteniendoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latStr = pos.coords.latitude.toFixed(6);
        const lngStr = pos.coords.longitude.toFixed(6);
        setFormData((prev) => ({
          ...prev,
          latitud: latStr,
          longitud: lngStr,
        }));
        setObteniendoGps(false);
        detectDistrictFromCoords(Number(latStr), Number(lngStr));
      },
      (err) => {
        setObteniendoGps(false);
        const isDenied = err?.code === 1;
        setGpsError(
          isDenied
            ? "Permiso de ubicación denegado. Puedes ingresar las coordenadas manualmente o seleccionarlas en el mapa."
            : "No se pudo obtener la geolocalización: " +
                (err?.message || "tiempo de espera agotado."),
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  // Reglas de validación estrictas
  const errors = useMemo(() => {
    const errs = {};

    // nombre_oficial: Mínimo 5 caracteres
    if (!formData.nombre.trim()) {
      errs.nombre = "La razón social o nombre oficial es obligatoria.";
    } else if (formData.nombre.trim().length < 5) {
      errs.nombre = "El nombre oficial debe contener al menos 5 caracteres.";
    }

    // sigla: Mínimo 2 caracteres
    if (!formData.sigla.trim()) {
      errs.sigla = "La sigla es obligatoria.";
    } else if (formData.sigla.trim().length < 2) {
      errs.sigla = "La sigla debe contener al menos 2 caracteres.";
    }

    // ruc: Exactamente 11 dígitos numéricos
    if (!formData.ruc.trim()) {
      errs.ruc = "El RUC institucional es obligatorio.";
    } else if (!/^\d{11}$/.test(formData.ruc.trim())) {
      errs.ruc = "El RUC debe contar con exactamente 11 dígitos numéricos.";
    }

    // jurisdiccion: Mínimo 3 caracteres
    if (!formData.jurisdiccion.trim()) {
      errs.jurisdiccion = "La jurisdicción o competencia técnica es obligatoria.";
    } else if (formData.jurisdiccion.trim().length < 3) {
      errs.jurisdiccion = "La jurisdicción debe contener al menos 3 caracteres.";
    }

    // email_contacto: Si se ingresa, validar formato de correo electrónico
    if (
      formData.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())
    ) {
      errs.email = "Ingrese un correo electrónico de despacho válido.";
    }

    // latitud y longitud: si se ingresan, deben ser números válidos en rango
    if (String(formData.latitud).trim() !== "") {
      const latNum = Number(formData.latitud);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        errs.latitud = "Latitud inválida (-90 a 90).";
      }
    }
    if (String(formData.longitud).trim() !== "") {
      const lngNum = Number(formData.longitud);
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        errs.longitud = "Longitud inválida (-180 a 180).";
      }
    }

    return errs;
  }, [formData]);

  const isFormValid = Object.keys(errors).length === 0;

  if (!isOpen) return null;

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      nombre: true,
      sigla: true,
      ruc: true,
      jurisdiccion: true,
      email: true,
      telefono: true,
      latitud: true,
      longitud: true,
    });

    if (!isFormValid) {
      setSubmitError("Por favor corrija los campos observados antes de continuar.");
      return;
    }

    // Consolidar cualquier texto pendiente en el input de distritos
    const finalDistritos = [...formData.distritos_cobertura];
    if (distritoInput.trim()) {
      const existingKeys = new Set(finalDistritos.map((d) => normalizeTextKey(d)));
      distritoInput
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean)
        .forEach((d) => {
          const key = normalizeTextKey(d);
          if (key && !existingKeys.has(key)) {
            existingKeys.add(key);
            finalDistritos.push(d);
          }
        });
    }

    try {
      setSubmitting(true);
      setSubmitError("");
      await onSave({
        ...formData,
        tipo: String(formData.tipo || "MUNICIPALIDAD").toUpperCase(),
        latitud:
          String(formData.latitud).trim() !== ""
            ? Number(formData.latitud)
            : null,
        longitud:
          String(formData.longitud).trim() !== ""
            ? Number(formData.longitud)
            : null,
        distritos_cobertura: finalDistritos,
      });
    } catch (err) {
      setSubmitError(err.message || "Error al procesar la entidad pública.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className={`animate-modal-in relative w-full overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)] transition-[max-width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          showMap ? "max-w-5xl" : "max-w-lg"
        }`}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg border border-white/15 bg-white/10 p-2 text-white">
              <Building2 size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="entity-modal-title"
                className="text-sm font-semibold tracking-tight text-white sm:text-base"
              >
                {initialData
                  ? "Editar Entidad Pública"
                  : "Registrar Entidad Pública"}
              </h2>
              <p className="text-[11px] text-slate-300">
                Gobernanza y asignación operativa en Lima Metropolitana
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Cuerpo: 1 columna normal o 2 columnas al expandir mapa a la derecha */}
        <div
          className={
            showMap ? "grid grid-cols-1 lg:grid-cols-12" : "block"
          }
        >
          {/* Columna Izquierda: Formulario */}
          <form
            onSubmit={handleSubmit}
            className={`modal-scroll max-h-[82vh] space-y-4 overflow-y-auto p-6 ${
              showMap ? "lg:col-span-7 lg:border-r lg:border-[#D8E0E8]" : ""
            }`}
          >
            {submitError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] animate-in fade-in"
              >
                <AlertTriangle
                  size={15}
                  className="shrink-0 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            )}

            {/* Nombre Oficial */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Razón social / Nombre oficial{" "}
                <span className="text-[#B91C1C]" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                type="text"
                required
                value={formData.nombre}
                onBlur={() => handleBlur("nombre")}
                onChange={(e) => {
                  setFormData({ ...formData, nombre: e.target.value });
                  if (touched.nombre) setSubmitError("");
                }}
                placeholder="Ej. Municipalidad Metropolitana de Lima"
                className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                  touched.nombre && errors.nombre
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              />
              {touched.nombre && errors.nombre && (
                <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                  {errors.nombre}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Sigla */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  Sigla / Acrónimo{" "}
                  <span className="text-[#B91C1C]" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.sigla}
                  onBlur={() => handleBlur("sigla")}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      sigla: e.target.value.toUpperCase(),
                    });
                    if (touched.sigla) setSubmitError("");
                  }}
                  placeholder="Ej. MML, SEDAPAL"
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-xs font-semibold uppercase text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                    touched.sigla && errors.sigla
                      ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                      : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                  }`}
                />
                {touched.sigla && errors.sigla && (
                  <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                    {errors.sigla}
                  </p>
                )}
              </div>

              {/* RUC (11 dígitos numéricos estrictos) */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  RUC oficial (11 dígitos){" "}
                  <span className="text-[#B91C1C]" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={11}
                  inputMode="numeric"
                  value={formData.ruc}
                  onBlur={() => handleBlur("ruc")}
                  onChange={(e) => {
                    const numOnly = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 11);
                    setFormData({ ...formData, ruc: numOnly });
                    if (touched.ruc) setSubmitError("");
                  }}
                  placeholder="20131380951"
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-xs font-semibold text-[#0F172A] tabular-nums placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                    touched.ruc && errors.ruc
                      ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                      : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                  }`}
                />
                {touched.ruc && errors.ruc && (
                  <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                    {errors.ruc}
                  </p>
                )}
              </div>
            </div>

            {/* Tipo Institucional */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Tipo institucional{" "}
                <span className="text-[#B91C1C]" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                value={formData.tipo}
                onChange={(e) =>
                  setFormData({ ...formData, tipo: e.target.value })
                }
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
              >
                <option value="MUNICIPALIDAD">
                  Municipalidad (Gobierno Local / Distrital)
                </option>
                <option value="EMPRESA_ESTATAL">
                  Empresa Estatal / Servicio de Saneamiento
                </option>
              </select>
            </div>

            {/* Jurisdicción */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Jurisdicción y competencia técnica{" "}
                <span className="text-[#B91C1C]" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                type="text"
                required
                value={formData.jurisdiccion}
                onBlur={() => handleBlur("jurisdiccion")}
                onChange={(e) => {
                  setFormData({ ...formData, jurisdiccion: e.target.value });
                  if (touched.jurisdiccion) setSubmitError("");
                }}
                placeholder="Ej. Vías Metropolitanas, Cercado de Lima…"
                className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                  touched.jurisdiccion && errors.jurisdiccion
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              />
              {touched.jurisdiccion && errors.jurisdiccion && (
                <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                  {errors.jurisdiccion}
                </p>
              )}
            </div>

            {/* Contacto: Email y Teléfono */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  Correo institucional de despacho
                </label>
                <input
                  type="email"
                  spellCheck={false}
                  value={formData.email}
                  onBlur={() => handleBlur("email")}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (touched.email) setSubmitError("");
                  }}
                  placeholder="operaciones@entidad.gob.pe"
                  className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                    touched.email && errors.email
                      ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                      : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                  }`}
                />
                {touched.email && errors.email && (
                  <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  Central de emergencias / Teléfono
                </label>
                <input
                  type="text"
                  value={formData.telefono}
                  onChange={(e) =>
                    setFormData({ ...formData, telefono: e.target.value })
                  }
                  placeholder="(01) 632-1300"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                />
              </div>
            </div>

            {/* Campos de Geolocalización Institucional */}
            <div className="space-y-2.5 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                  <MapPin
                    size={14}
                    className="text-[#1E5678]"
                    aria-hidden="true"
                  />
                  <span>Geolocalización institucional</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleObtenerUbicacion}
                    disabled={obteniendoGps}
                    className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] disabled:opacity-50 cursor-pointer"
                  >
                    {obteniendoGps ? (
                      <Loader2
                        size={13}
                        className="animate-spin text-white"
                        aria-hidden="true"
                      />
                    ) : (
                      <MapPin
                        size={13}
                        className="text-slate-200"
                        aria-hidden="true"
                      />
                    )}
                    <span>Capturar Coordenadas GPS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowMap((prev) => !prev)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                      showMap
                        ? "border-[#1E5678] bg-[#F0F9FF] text-[#1E5678]"
                        : "border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1E5678] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <MapIcon size={13} aria-hidden="true" />
                    <span>{showMap ? "Ocultar Mapa" : "Ubicar en Mapa"}</span>
                  </button>
                </div>
              </div>

              {gpsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11px] text-[#991B1B]"
                >
                  <AlertTriangle
                    size={14}
                    className="mt-0.5 shrink-0 text-[#B91C1C]"
                    aria-hidden="true"
                  />
                  <span>{gpsError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Latitud
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.latitud}
                    onBlur={() => handleBlur("latitud")}
                    onChange={(e) => {
                      setFormData((prev) => ({
                        ...prev,
                        latitud: e.target.value,
                      }));
                      if (gpsError) setGpsError("");
                    }}
                    placeholder="-12.046374"
                    className={`w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A] tabular-nums placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                      touched.latitud && errors.latitud
                        ? "border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                        : "border-[#CBD5E1] focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                    }`}
                  />
                  {touched.latitud && errors.latitud && (
                    <p className="mt-1 text-[10px] font-medium text-[#B91C1C]">
                      {errors.latitud}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Longitud
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.longitud}
                    onBlur={() => handleBlur("longitud")}
                    onChange={(e) => {
                      setFormData((prev) => ({
                        ...prev,
                        longitud: e.target.value,
                      }));
                      if (gpsError) setGpsError("");
                    }}
                    placeholder="-77.042793"
                    className={`w-full rounded-lg border bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A] tabular-nums placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                      touched.longitud && errors.longitud
                        ? "border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                        : "border-[#CBD5E1] focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                    }`}
                  />
                  {touched.longitud && errors.longitud && (
                    <p className="mt-1 text-[10px] font-medium text-[#B91C1C]">
                      {errors.longitud}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Distritos de Cobertura (chips editables + autocompletado Nominatim) */}
            <div className="space-y-2 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#0F172A]">
                  Distritos de cobertura
                </label>
                {detectingDistrict && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5678]">
                    <Loader2
                      size={12}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    <span>Detectando distrito…</span>
                  </span>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={distritoInput}
                  onChange={(e) => setDistritoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      handleAddDistritoInput();
                    }
                  }}
                  placeholder="Escriba distritos (separados por coma) y pulse Enter…"
                  className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddDistritoInput}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors duration-150 hover:border-[#1E5678] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  Añadir
                </button>
              </div>

              {districtFeedback && (
                <p className="text-[11px] text-[#475569]">{districtFeedback}</p>
              )}

              {formData.distritos_cobertura.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {formData.distritos_cobertura.map((distrito) => (
                    <span
                      key={distrito}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#075985]"
                    >
                      <span>{distrito}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDistrito(distrito)}
                        className="rounded p-0.5 text-[#1E5678] transition-colors duration-150 hover:bg-[#BAE6FD]/60 hover:text-[#081D30] cursor-pointer"
                        aria-label={`Quitar ${distrito}`}
                      >
                        <X size={11} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#64748B]">
                  Sin distritos asignados. Haz clic en el mapa, usa GPS o
                  añádelos manualmente.
                </p>
              )}
            </div>

            {/* Botones con bloqueo estricto si el formulario no es válido */}
            <div className="flex items-center justify-end gap-2.5 border-t border-[#D8E0E8] pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!isFormValid || submitting}
                className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2
                      size={14}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    <span>Procesando…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>
                      {initialData ? "Guardar Cambios" : "Registrar Entidad"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Columna Derecha Expandible: Mapa Interactivo Leaflet */}
          {showMap && (
            <div className="flex max-h-[82vh] flex-col bg-[#F8FAFC] lg:col-span-5">
              <div className="border-b border-[#D8E0E8] bg-white px-4 py-3">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Selector geográfico interactivo
                </p>
                <p className="mt-0.5 text-[11px] text-[#475569]">
                  Haz clic en el mapa o arrastra el marcador para fijar
                  coordenadas y detectar el distrito automáticamente.
                </p>
              </div>
              <div className="min-h-[340px] flex-1">
                <EntityLocationPickerMap
                  lat={formData.latitud}
                  lng={formData.longitud}
                  onSelectCoords={handleMapSelectCoords}
                />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#D8E0E8] bg-white px-4 py-2.5 font-mono text-[11px] text-[#475569] tabular-nums">
                <span>
                  {formData.latitud && formData.longitud
                    ? `${formData.latitud}, ${formData.longitud}`
                    : "Sin punto fijado"}
                </span>
                {detectingDistrict && (
                  <span className="font-sans font-semibold text-[#1E5678]">
                    Consultando distrito…
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


/**
 * Modal de Advertencia / Notificación a Usuarios con validaciones estrictas.
 */
const NotificationModal = ({ isOpen, user, onClose, onSend }) => {
  const [selectedTemplate, setSelectedTemplate] = useState("desestimados");
  const [titulo, setTitulo] = useState(NOTIFICATION_TEMPLATES[0].titulo);
  const [mensaje, setMensaje] = useState(NOTIFICATION_TEMPLATES[0].mensaje);
  const [tipo, setTipo] = useState(NOTIFICATION_TEMPLATES[0].tipo);
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Validaciones: titulo >= 4 caracteres y mensaje >= 10 caracteres
  const isTituloValid = titulo.trim().length >= 4;
  const isMensajeValid = mensaje.trim().length >= 10;
  const isNotificationValid = isTituloValid && isMensajeValid;

  if (!isOpen) return null;

  const handleSelectTemplate = (tpl) => {
    setSelectedTemplate(tpl.id);
    setTitulo(tpl.titulo);
    setMensaje(tpl.mensaje);
    setTipo(tpl.tipo);
    setError("");
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setTouched({ titulo: true, mensaje: true });

    if (!isNotificationValid) {
      setError(
        "Complete un título de al menos 4 caracteres y un mensaje explicativo de al menos 10 caracteres.",
      );
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await onSend({ titulo: titulo.trim(), mensaje: mensaje.trim(), tipo });
    } catch (err) {
      setError(err.message || "Error al remitir la notificación.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notify-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="animate-modal-in relative w-full max-w-lg overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)]">
        {/* Cabecera */}
        <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg border border-white/15 bg-white/10 p-2 text-white">
              <Bell size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="notify-modal-title"
                className="text-sm font-semibold tracking-tight text-white sm:text-base"
              >
                Emitir Notificación / Advertencia
              </h2>
              <p className="text-[11px] text-slate-300">
                Fiscalización metropolitana de reportes ciudadanos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Contenido */}
        <form
          onSubmit={handleFormSubmit}
          className="modal-scroll max-h-[84vh] space-y-4 overflow-y-auto p-6"
        >
          {/* Ficha Destinatario */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3 text-xs">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Destinatario
              </span>
              <strong className="block truncate text-xs font-semibold text-[#0F172A]">
                {user.nombres} {user.apellidos}
              </strong>
              <span className="block truncate text-[11px] text-[#475569]">
                <span className="font-mono tabular-nums">DNI {user.dni}</span> ·{" "}
                {user.email}
              </span>
            </div>
            {typeof user.fiabilidad_pct === "number" && (
              <div className="shrink-0 text-right">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Fiabilidad
                </span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    user.fiabilidad_pct >= 80
                      ? "text-[#065F46]"
                      : user.fiabilidad_pct >= 50
                        ? "text-[#92400E]"
                        : "text-[#991B1B]"
                  }`}
                >
                  {user.fiabilidad_pct}%
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] animate-in fade-in"
            >
              <AlertTriangle
                size={15}
                className="shrink-0 text-[#B91C1C]"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {/* Plantillas Rápidas */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
              Plantillas rápidas de fiscalización
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {NOTIFICATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                    selectedTemplate === tpl.id
                      ? "border-[#1E5678] bg-[#F0F9FF] text-[#081D30]"
                      : "border-[#D8E0E8] bg-white text-[#0F172A] hover:border-[#1E5678] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <span className="block truncate font-semibold">
                    {tpl.label}
                  </span>
                  <span className="text-[11px] font-normal text-[#475569]">
                    {tpl.tipo === "URGENTE"
                      ? "Urgente / Preventivo"
                      : tpl.tipo === "ADVERTENCIA"
                        ? "Advertencia formal"
                        : "Informativo"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Tipo de Notificación */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Nivel de severidad
            </label>
            <div className="flex gap-2">
              {[
                [
                  "INFORMATIVO",
                  "Informativo",
                  "border-[#BAE6FD] bg-[#F0F9FF] text-[#075985]",
                ],
                [
                  "ADVERTENCIA",
                  "Advertencia",
                  "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
                ],
                [
                  "URGENTE",
                  "Urgente",
                  "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]",
                ],
              ].map(([val, lbl, style]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTipo(val)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer ${
                    tipo === val
                      ? `${style} ring-2 ring-[#1E5678]/35`
                      : "border-[#D8E0E8] bg-white text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Asunto (Validación mínima 4 caracteres) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Asunto / Título{" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <input
              type="text"
              required
              value={titulo}
              onBlur={() => setTouched((p) => ({ ...p, titulo: true }))}
              onChange={(e) => {
                setTitulo(e.target.value);
                if (error) setError("");
              }}
              placeholder="Asunto de la notificación (mínimo 4 caracteres)"
              className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                touched.titulo && !isTituloValid
                  ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                  : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
              }`}
            />
            {touched.titulo && !isTituloValid && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                El título debe contener al menos 4 caracteres.
              </p>
            )}
          </div>

          {/* Mensaje (Validación mínima 10 caracteres) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Cuerpo del mensaje{" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <textarea
              required
              rows={4}
              value={mensaje}
              onBlur={() => setTouched((p) => ({ ...p, mensaje: true }))}
              onChange={(e) => {
                setMensaje(e.target.value);
                if (error) setError("");
              }}
              placeholder="Escriba los detalles de la notificación institucional (mínimo 10 caracteres)…"
              className={`w-full resize-none rounded-lg border p-3 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                touched.mensaje && !isMensajeValid
                  ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                  : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
              }`}
            />
            {touched.mensaje && !isMensajeValid && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                El mensaje debe contener al menos 10 caracteres explicativos.
              </p>
            )}
          </div>

          {/* Acciones con bloqueo de botón estricto */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#D8E0E8] pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isNotificationValid || submitting}
              className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <>
                  <RefreshCw
                    size={14}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  <span>Enviando…</span>
                </>
              ) : (
                <>
                  <Send size={14} aria-hidden="true" />
                  <span>Emitir Notificación</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/**
 * Modal de Registro de Operador Técnico con validaciones institucionales.
 */
const CreateOperatorModal = ({ isOpen, entities, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    nombres: "",
    apellidos: "",
    dni: "",
    email: "",
    password: "",
    entidad_id: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const resetForm = () => {
    setFormData({
      nombres: "",
      apellidos: "",
      dni: "",
      email: "",
      password: "",
      entidad_id: "",
    });
    setTouched({});
    setSubmitError("");
    setShowPassword(false);
  };

  const handleClose = () => {
    if (!submitting) {
      resetForm();
      onClose();
    }
  };

  const errors = useMemo(() => {
    const errs = {};

    if (!formData.nombres.trim()) {
      errs.nombres = "Los nombres son obligatorios.";
    } else if (formData.nombres.trim().length < 2) {
      errs.nombres = "Debe ingresar al menos 2 caracteres.";
    }

    if (!formData.apellidos.trim()) {
      errs.apellidos = "Los apellidos son obligatorios.";
    } else if (formData.apellidos.trim().length < 2) {
      errs.apellidos = "Debe ingresar al menos 2 caracteres.";
    }

    if (!formData.dni.trim()) {
      errs.dni = "El DNI institucional es obligatorio.";
    } else if (!/^\d{8}$/.test(formData.dni.trim())) {
      errs.dni = "El DNI debe contener exactamente 8 dígitos numéricos.";
    }

    if (!formData.email.trim()) {
      errs.email = "El correo institucional es obligatorio.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = "Ingrese un correo institucional válido.";
    }

    if (!formData.password) {
      errs.password = "La contraseña temporal es obligatoria.";
    } else if (formData.password.length < 6) {
      errs.password = "La contraseña debe tener al menos 6 caracteres.";
    }

    if (!formData.entidad_id) {
      errs.entidad_id = "Debe seleccionar una entidad pública adscrita.";
    }

    return errs;
  }, [formData]);

  const hasEntities = Array.isArray(entities) && entities.length > 0;
  const isFormValid = Object.keys(errors).length === 0 && hasEntities;

  if (!isOpen) return null;

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      nombres: true,
      apellidos: true,
      dni: true,
      email: true,
      password: true,
      entidad_id: true,
    });

    if (!isFormValid || submitting) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const parsedEntidadId = isNaN(Number(formData.entidad_id))
        ? formData.entidad_id
        : Number(formData.entidad_id);

      await onSave({
        nombres: formData.nombres.trim(),
        apellidos: formData.apellidos.trim(),
        dni: formData.dni.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        entidad_id: parsedEntidadId,
      });

      resetForm();
    } catch (err) {
      const msg =
        err?.message ||
        err?.data?.error ||
        err?.data?.mensaje ||
        "Ocurrió un error al intentar registrar el operador técnico.";
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="operator-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) handleClose();
      }}
    >
      <div className="animate-modal-in relative w-full max-w-lg overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)]">
        {/* Cabecera */}
        <div className="flex items-center justify-between bg-[#081D30] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg border border-white/15 bg-white/10 p-2 text-white">
              <UserPlus size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="operator-modal-title"
                className="text-sm font-semibold tracking-tight text-white sm:text-base"
              >
                Registrar Operador Técnico
              </h2>
              <p className="text-[11px] text-slate-300">
                Asigna credenciales de acceso y entidad operativa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Formulario */}
        <form
          onSubmit={handleSubmit}
          className="modal-scroll max-h-[85vh] space-y-4 overflow-y-auto p-6"
        >
          {!hasEntities && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] animate-in fade-in"
            >
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <span>
                No existen entidades públicas registradas en el sistema.
                Registre una entidad adscrita antes de registrar un operador
                técnico.
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] animate-in fade-in"
            >
              <AlertTriangle
                size={15}
                className="mt-0.5 shrink-0 text-[#B91C1C]"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          {/* Nombres y Apellidos */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Nombres{" "}
                <span className="text-[#B91C1C]" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                type="text"
                required
                value={formData.nombres}
                onBlur={() => handleBlur("nombres")}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, nombres: e.target.value }));
                  if (touched.nombres) setSubmitError("");
                }}
                placeholder="Ej. Carlos Alberto"
                className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                  touched.nombres && errors.nombres
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              />
              {touched.nombres && errors.nombres && (
                <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                  {errors.nombres}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                Apellidos{" "}
                <span className="text-[#B91C1C]" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                type="text"
                required
                value={formData.apellidos}
                onBlur={() => handleBlur("apellidos")}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    apellidos: e.target.value,
                  }));
                  if (touched.apellidos) setSubmitError("");
                }}
                placeholder="Ej. Mendoza Ramos"
                className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                  touched.apellidos && errors.apellidos
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              />
              {touched.apellidos && errors.apellidos && (
                <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                  {errors.apellidos}
                </p>
              )}
            </div>
          </div>

          {/* DNI Institucional */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              DNI (8 dígitos){" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <input
              type="text"
              required
              maxLength={8}
              inputMode="numeric"
              value={formData.dni}
              onBlur={() => handleBlur("dni")}
              onChange={(e) => {
                const numOnly = e.target.value.replace(/\D/g, "").slice(0, 8);
                setFormData((prev) => ({ ...prev, dni: numOnly }));
                if (touched.dni) setSubmitError("");
              }}
              placeholder="Ej. 45678901"
              className={`w-full rounded-lg border px-3 py-2 font-mono text-xs font-semibold text-[#0F172A] tabular-nums placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                touched.dni && errors.dni
                  ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                  : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
              }`}
            />
            {touched.dni && errors.dni && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                {errors.dni}
              </p>
            )}
          </div>

          {/* Correo Institucional */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Correo institucional{" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <input
              type="email"
              required
              spellCheck={false}
              value={formData.email}
              onBlur={() => handleBlur("email")}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, email: e.target.value }));
                if (touched.email) setSubmitError("");
              }}
              placeholder="operaciones.miraflores@munimiraflores.gob.pe"
              className={`w-full rounded-lg border px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                touched.email && errors.email
                  ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                  : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
              }`}
            />
            {touched.email && errors.email && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                {errors.email}
              </p>
            )}
          </div>

          {/* Contraseña Temporal */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Contraseña temporal (mínimo 6 caracteres){" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={formData.password}
                onBlur={() => handleBlur("password")}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    password: e.target.value,
                  }));
                  if (touched.password) setSubmitError("");
                }}
                placeholder="••••••••"
                className={`w-full rounded-lg border py-2 pl-3 pr-10 text-xs text-[#0F172A] placeholder:text-[#64748B] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none ${
                  touched.password && errors.password
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                aria-pressed={showPassword}
                title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff size={15} aria-hidden="true" />
                ) : (
                  <Eye size={15} aria-hidden="true" />
                )}
              </button>
            </div>
            {touched.password && errors.password && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                {errors.password}
              </p>
            )}
          </div>

          {/* Entidad Pública Asignada */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Entidad pública asignada{" "}
              <span className="text-[#B91C1C]" aria-hidden="true">
                *
              </span>
            </label>
            <div className="relative">
              <select
                required
                disabled={!hasEntities}
                value={formData.entidad_id}
                onBlur={() => handleBlur("entidad_id")}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    entidad_id: e.target.value,
                  }));
                  if (touched.entidad_id) setSubmitError("");
                }}
                className={`w-full appearance-none rounded-lg border py-2 pl-3 pr-9 text-xs text-[#0F172A] transition-[border-color,box-shadow] duration-150 focus:ring-2 focus:outline-none cursor-pointer disabled:bg-[#F8FAFC] disabled:text-[#64748B] disabled:cursor-not-allowed ${
                  touched.entidad_id && errors.entidad_id
                    ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C] focus:ring-[#B91C1C]/20"
                    : "border-[#CBD5E1] bg-white focus:border-[#1E5678] focus:ring-[#1E5678]/20"
                }`}
              >
                <option value="">-- Seleccione una entidad adscrita --</option>
                {entities.map((ent) => {
                  const idVal = ent.id ?? ent._id;
                  const sigla = ent.sigla || ent.acronym || "ENT";
                  const nombre =
                    ent.nombre_oficial ||
                    ent.nombre ||
                    ent.name ||
                    "Entidad Pública";
                  const isActiva = ent.activa !== false;
                  return (
                    <option key={idVal} value={idVal} disabled={!isActiva}>
                      {sigla} - {nombre} {!isActiva ? "(Inactiva)" : ""}
                    </option>
                  );
                })}
              </select>
              <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]">
                <ChevronDown size={14} aria-hidden="true" />
              </div>
            </div>
            {touched.entidad_id && errors.entidad_id && (
              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                {errors.entidad_id}
              </p>
            )}
          </div>

          {/* Footer de Acciones */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#D8E0E8] pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] disabled:opacity-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !isFormValid}
              className="flex items-center gap-1.5 rounded-lg bg-[#081D30] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2
                    size={14}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  <span>Registrando…</span>
                </>
              ) : (
                <>
                  <UserPlus size={14} aria-hidden="true" />
                  <span>Registrar Operador</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
