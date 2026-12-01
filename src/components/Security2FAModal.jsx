import { useState, useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { setup2FA, activate2FA } from "../services/authServices";
import {
  ShieldCheck,
  ShieldOff,
  QrCode,
  Key,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  ArrowLeft,
  ArrowRight,
  Smartphone,
  RefreshCw,
} from "lucide-react";

/**
 * Entrada OTP de 6 casillas individuales con avance automático,
 * retroceso con Backspace, navegación con flechas y pegado completo.
 */
const OtpInput = ({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  tone = "default", // "default" | "danger"
  ariaLabelPrefix = "Dígito",
}) => {
  const inputsRef = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputsRef.current[0]?.focus();
    }
  }, [autoFocus, disabled]);

  const focusIndex = (index) => {
    const clamped = Math.max(0, Math.min(5, index));
    inputsRef.current[clamped]?.focus();
    inputsRef.current[clamped]?.select();
  };

  const handleChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    const next = [...digits];
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6 - index).split("");
      chars.forEach((char, offset) => {
        next[index + offset] = char;
      });
      onChange(next.join(""));
      focusIndex(Math.min(5, index + chars.length));
      return;
    }

    next[index] = cleaned;
    onChange(next.join(""));
    if (index < 5) {
      focusIndex(index + 1);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
      } else if (index > 0) {
        e.preventDefault();
        const next = [...digits];
        next[index - 1] = "";
        onChange(next.join(""));
        focusIndex(index - 1);
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      focusIndex(index - 1);
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      focusIndex(index + 1);
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focusIndex(Math.min(5, pasted.length - 1));
  };

  const toneClasses =
    tone === "danger"
      ? "border-[#CBD5E1] focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20"
      : "border-[#CBD5E1] focus:border-[#1E5678] focus:ring-2 focus:ring-[#1E5678]/25";

  return (
    <div
      className="flex items-center justify-center gap-2"
      role="group"
      aria-label="Código de verificación de 6 dígitos"
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          spellCheck={false}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          aria-label={`${ariaLabelPrefix} ${idx + 1} de 6`}
          className={`h-12 w-10 sm:h-13 sm:w-11 rounded-lg border bg-white text-center font-mono text-xl font-semibold text-[#0F172A] tabular-nums transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${toneClasses}`}
        />
      ))}
    </div>
  );
};

/**
 * Modal de Seguridad y Configuración 2FA.
 * Implementa el flujo de tres estados:
 * - Estado 1: Botón "Activar protección en dos pasos (2FA)" e información de seguridad.
 * - Estado 2: Petición a setup2FA(), renderizado de QR en Base64 y secreto Base32.
 * - Estado 3: Entrada OTP de 6 dígitos con botón "Confirmar y activar".
 * Al recibir HTTP 200 consolida el segundo factor y refleja el distintivo "2FA Activo".
 */
const Security2FAModalDialog = ({
  onClose,
  onSuccess,
  forceSetup = false,
  initialStep = null,
}) => {
  const { user, marcar2FAActivo, desactivar2FA } = useAuth();

  // Estados del flujo: 'initial' | 'qr' | 'confirm' | 'success' | 'active'
  const [step, setStep] = useState(() => {
    if (forceSetup || initialStep === "qr") return "qr";
    return user?.dos_pasos_activo ? "active" : "initial";
  });
  const [isLoadingQR, setIsLoadingQR] = useState(() =>
    Boolean(forceSetup || initialStep === "qr")
  );
  const [qrData, setQrData] = useState(null);
  const [qrError, setQrError] = useState(null);

  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [copied, setCopied] = useState(false);
  const [copiadoToken, setCopiadoToken] = useState(false);

  // Estados para Desactivar 2FA
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [isDisabling, setIsDisabling] = useState(false);
  const [disableError, setDisableError] = useState(null);

  // Iniciar configuración (Estado 1 -> Estado 2) desde acción de usuario
  const handleStartSetup = async () => {
    setIsLoadingQR(true);
    setQrError(null);
    setSubmitError(null);
    setCode("");
    setStep("qr");

    try {
      const data = await setup2FA();
      setQrData(data);
    } catch (err) {
      if (err.status === 409 || err.message?.includes("ya está activo")) {
        marcar2FAActivo();
        setStep("active");
        setIsLoadingQR(false);
        return;
      }
      console.error("Error al obtener credenciales 2FA:", err);
      setQrError(
        err.message ||
          "No fue posible generar el código QR. Verifique su conexión e intente nuevamente."
      );
    } finally {
      setIsLoadingQR(false);
    }
  };

  // Cerrar con la tecla Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting && !isDisabling) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, isDisabling, onClose]);

  // Si se solicita forzar configuración (re-sincronizar), consultar credenciales de inmediato
  useEffect(() => {
    if (!forceSetup && initialStep !== "qr") return;
    let isMounted = true;
    setup2FA()
      .then((data) => {
        if (isMounted) setQrData(data);
      })
      .catch((err) => {
        if (!isMounted) return;
        if (err.status === 409 || err.message?.includes("ya está activo")) {
          marcar2FAActivo();
          setStep("active");
        } else {
          setQrError(
            err.message ||
              "No fue posible generar el código QR. Verifique su conexión e intente nuevamente."
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingQR(false);
      });

    return () => {
      isMounted = false;
    };
  }, [forceSetup, initialStep, marcar2FAActivo]);

  const tokenActivo =
    typeof window !== "undefined"
      ? localStorage.getItem("via_alerta_token") || ""
      : "";

  const handleCopiarToken = async () => {
    if (!tokenActivo) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(tokenActivo);
      }
      setCopiadoToken(true);
      setTimeout(() => setCopiadoToken(false), 2200);
    } catch (err) {
      console.error("Error al copiar token JWT:", err);
    }
  };

  // Desactivar protección en dos pasos exigiendo código TOTP
  const handleDisable2FA = async (e) => {
    if (e) e.preventDefault();
    const cleanCode = disableCode.trim();
    if (cleanCode.length !== 6) {
      setDisableError("Debe ingresar el código TOTP de 6 dígitos.");
      return;
    }

    try {
      setIsDisabling(true);
      setDisableError(null);
      await desactivar2FA(cleanCode);
      setQrData(null);
      setConfirmDisable(false);
      setDisableCode("");
      setStep("initial");
      onSuccess?.({ deactivated: true });
    } catch (err) {
      console.error("Error al desactivar 2FA:", err);
      setDisableError(
        err.message || "Código de verificación incorrecto. Intente nuevamente."
      );
    } finally {
      setIsDisabling(false);
    }
  };

  // Copiar clave manual Base32 al portapapeles (paso QR)
  const handleCopySecret = async () => {
    if (!qrData?.secreto) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(qrData.secreto);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = qrData.secreto;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (err) {
      console.error("Error al copiar clave manual:", err);
    }
  };

  // Enviar código para consolidar activación (Estado 3)
  const handleActivate = async (e) => {
    if (e) e.preventDefault();
    const cleanCode = code.trim();

    if (cleanCode.length !== 6) {
      setSubmitError("Debe ingresar el código TOTP completo de 6 dígitos.");
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const res = await activate2FA(cleanCode);

      marcar2FAActivo();
      setStep("success");
      onSuccess?.(res);
    } catch (err) {
      console.error("Error al activar 2FA:", err);
      setSubmitError(
        err.message ||
          "Código inválido o expirado. Verifique la hora de su dispositivo e intente de nuevo."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const qrImageSrc = qrData?.qr
    ? qrData.qr.startsWith("data:") || qrData.qr.startsWith("http")
      ? qrData.qr
      : `data:image/png;base64,${qrData.qr}`
    : null;

  const is2FAActiveHeader =
    step === "active" || step === "success" || user?.dos_pasos_activo;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081D30]/60 p-4 backdrop-blur-[2px] animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting && !isDisabling) {
          onClose?.();
        }
      }}
    >
      <div className="animate-modal-in relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#D8E0E8] bg-white shadow-[var(--shadow-modal)]">
        {/* Cabecera del Modal */}
        <div className="flex shrink-0 items-center justify-between bg-[#081D30] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-lg p-2 transition-colors duration-150 ${
                is2FAActiveHeader
                  ? "bg-emerald-700/90 text-white"
                  : "bg-[#1E5678] text-white"
              }`}
            >
              <ShieldCheck size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="security-modal-title"
                className="text-sm font-semibold tracking-tight text-white"
              >
                Seguridad de la cuenta
              </h2>
              <p className="text-[11px] text-slate-300">
                Autenticación en dos pasos (2FA · TOTP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting || isDisabling}
            className="rounded-lg p-1.5 text-slate-300 transition-colors duration-150 hover:bg-[#102A43] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Contenido scrollable con overscroll-behavior: contain */}
        <div className="modal-scroll overflow-y-auto p-5 sm:p-6">
          {/* ========================================================= */}
          {/* ESTADO 1: INICIAL (SIN 2FA ACTIVO)                        */}
          {/* ========================================================= */}
          {step === "initial" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Protección en dos pasos
                </h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-600"
                    aria-hidden="true"
                  />
                  Inactivo
                </span>
              </div>

              <p className="text-xs text-[#475569]">
                Solicite un código temporal de 6 dígitos en cada inicio de
                sesión.
              </p>

              <div className="space-y-2.5 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Smartphone
                    size={15}
                    className="mt-0.5 shrink-0 text-[#1E5678]"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="block font-semibold text-[#0F172A]">
                      Aplicaciones compatibles
                    </span>
                    <span className="text-[11px] text-[#475569]">
                      Google Authenticator, Microsoft Authenticator, Authy o
                      1Password.
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Key
                    size={15}
                    className="mt-0.5 shrink-0 text-[#065F46]"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="block font-semibold text-[#0F172A]">
                      Estándar criptográfico
                    </span>
                    <span className="text-[11px] text-[#475569]">
                      TOTP de 6 dígitos bajo RFC 6238 (HMAC-SHA1).
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartSetup}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
              >
                <QrCode size={16} aria-hidden="true" />
                <span>Activar protección en dos pasos (2FA)</span>
              </button>
            </div>
          )}

          {/* ========================================================= */}
          {/* ESTADO: YA ACTIVO (VISTA INFORMATIVA / GESTIÓN)           */}
          {/* ========================================================= */}
          {step === "active" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Cuenta protegida
                </h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                    aria-hidden="true"
                  />
                  2FA Activo
                </span>
              </div>

              <p className="text-xs text-[#475569]">
                Cada inicio de sesión requerirá la validación de su código TOTP
                de 6 dígitos.
              </p>

              {/* Ficha Técnica de Auditoría Criptográfica */}
              <div className="space-y-3 rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 border-b border-[#D8E0E8] pb-2 font-semibold text-[#0F172A]">
                  <Key
                    size={14}
                    className="text-[#1E5678]"
                    aria-hidden="true"
                  />
                  <span>Auditoría criptográfica</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <div>
                    <span className="block text-[10px] font-medium text-[#64748B]">
                      Estándar
                    </span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      RFC 6238 (TOTP)
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-medium text-[#64748B]">
                      Algoritmo
                    </span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      HMAC-SHA1
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] font-medium text-[#64748B]">
                      Intervalo dinámico
                    </span>
                    <span className="font-mono text-[#0F172A] tabular-nums">
                      30 segundos (tolerancia ±30s)
                    </span>
                  </div>

                  {/* Token de Sesión JWT (Completo) */}
                  <div className="col-span-2 border-t border-[#D8E0E8] pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#0F172A]">
                        Token de sesión JWT (Completo)
                      </span>
                      <span className="rounded border border-[#BAE6FD] bg-[#F0F9FF] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#075985]">
                        HS256
                      </span>
                    </div>
                    <div className="relative">
                      <div
                        className="max-h-24 overflow-y-auto break-all rounded-lg border border-[#D8E0E8] bg-white p-2 pr-9 font-mono text-[11px] leading-relaxed text-[#0F172A] select-all"
                        translate="no"
                      >
                        {tokenActivo || "No disponible"}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopiarToken}
                        className="absolute top-1.5 right-1.5 rounded-md border border-[#CBD5E1] bg-white p-1.5 text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                        title="Copiar token JWT"
                        aria-label={
                          copiadoToken
                            ? "Token JWT copiado"
                            : "Copiar token JWT"
                        }
                      >
                        {copiadoToken ? (
                          <Check
                            size={14}
                            className="text-[#065F46]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {confirmDisable ? (
                <form
                  onSubmit={handleDisable2FA}
                  className="space-y-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 animate-in fade-in"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      size={16}
                      className="mt-0.5 shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <div>
                      <h4 className="text-xs font-semibold text-[#991B1B]">
                        Confirmar desactivación de 2FA
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[#991B1B]">
                        Ingrese el código de 6 dígitos de su aplicación
                        autenticadora.
                      </p>
                    </div>
                  </div>

                  <div className="py-1">
                    <OtpInput
                      value={disableCode}
                      onChange={(val) => {
                        setDisableCode(val);
                        if (disableError) setDisableError(null);
                      }}
                      disabled={isDisabling}
                      autoFocus
                      tone="danger"
                      ariaLabelPrefix="Dígito de desactivación"
                    />
                  </div>

                  {disableError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#FECACA] bg-white px-2.5 py-2 text-[11px] font-medium text-[#B91C1C]"
                    >
                      {disableError}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={disableCode.length !== 6 || isDisabling}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#B91C1C] px-3 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#991B1B] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isDisabling ? (
                        <>
                          <Loader2
                            size={14}
                            className="animate-spin"
                            aria-hidden="true"
                          />
                          <span>Validando código…</span>
                        </>
                      ) : (
                        <>
                          <ShieldOff size={14} aria-hidden="true" />
                          <span>Confirmar desactivación</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isDisabling}
                      onClick={() => {
                        setConfirmDisable(false);
                        setDisableCode("");
                        setDisableError(null);
                      }}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleStartSetup}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-[background-color,transform] duration-150 hover:bg-[#F8FAFC] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Volver a sincronizar / Nuevo QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDisable(true);
                      setDisableCode("");
                      setDisableError(null);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] py-2.5 text-xs font-semibold text-[#B91C1C] transition-[background-color,border-color,transform] duration-150 hover:border-[#B91C1C]/40 hover:bg-red-100/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] cursor-pointer"
                  >
                    <ShieldOff size={14} aria-hidden="true" />
                    <span>Desactivar protección 2FA</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* ESTADO 2: CARGANDO QR / VISUALIZACIÓN QR & SECRETO        */}
          {/* ========================================================= */}
          {step === "qr" && (
            <div className="space-y-4">
              {isLoadingQR ? (
                <div className="flex flex-col items-center justify-center space-y-2.5 py-10 text-center">
                  <Loader2
                    size={30}
                    className="animate-spin text-[#081D30]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Generando credencial TOTP…
                  </p>
                  <p className="text-xs text-[#475569]">
                    Preparando semilla criptográfica y código QR.
                  </p>
                </div>
              ) : qrError ? (
                <div className="space-y-4 py-4 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
                    <AlertTriangle size={22} aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Error al generar código 2FA
                    </h3>
                    <p className="mt-1 text-xs text-[#B91C1C]">{qrError}</p>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setQrData(null);
                        setStep(user?.dos_pasos_activo ? "active" : "initial");
                      }}
                      className="flex-1 rounded-lg border border-[#CBD5E1] py-2.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      onClick={handleStartSetup}
                      className="flex-1 rounded-lg bg-[#081D30] py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                    >
                      Reintentar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Indicador de pasos */}
                  <div className="flex items-center justify-between border-b border-[#D8E0E8] pb-2.5 text-xs font-medium text-[#64748B]">
                    <span className="flex items-center gap-1.5 font-semibold text-[#081D30]">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#081D30] text-[11px] font-semibold text-white tabular-nums">
                        1
                      </span>
                      Escanear QR
                    </span>
                    <span className="flex items-center gap-1.5 text-[#64748B]">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EEF2F6] text-[11px] font-semibold text-[#475569] tabular-nums">
                        2
                      </span>
                      Confirmar código
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Escanee el código QR
                    </h3>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Use Google Authenticator, Microsoft Authenticator o Authy.
                    </p>
                  </div>

                  {/* Imagen del código QR */}
                  <div className="flex justify-center">
                    <div className="rounded-xl border border-[#D8E0E8] bg-white p-3">
                      {qrImageSrc ? (
                        <img
                          src={qrImageSrc}
                          alt="Código QR para configuración 2FA"
                          width={192}
                          height={192}
                          className="h-44 w-44 sm:h-48 sm:w-48 object-contain"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center text-xs text-[#64748B]">
                          Código QR no disponible
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clave Manual Base32 */}
                  {qrData?.secreto && (
                    <div className="rounded-xl border border-[#D8E0E8] bg-[#F8FAFC] p-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#475569]">
                        <span>Clave manual (Base32)</span>
                        {copied && (
                          <span className="font-semibold text-[#065F46]">
                            Copiada
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D8E0E8] bg-white px-3 py-1.5">
                        <code
                          className="break-all font-mono text-xs font-semibold tracking-wider text-[#0F172A] select-all"
                          translate="no"
                        >
                          {qrData.secreto}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopySecret}
                          className="shrink-0 rounded-md p-1 text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#1E5678] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                          title="Copiar clave manual"
                          aria-label={
                            copied
                              ? "Clave manual copiada"
                              : "Copiar clave manual"
                          }
                        >
                          {copied ? (
                            <Check
                              size={15}
                              className="text-[#065F46]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy size={15} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Botones de navegación */}
                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setQrData(null);
                        setStep(user?.dos_pasos_activo ? "active" : "initial");
                      }}
                      className="rounded-lg border border-[#CBD5E1] px-4 py-2.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep("confirm")}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
                    >
                      <span>Continuar</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* ESTADO 3: CONFIRMACIÓN DEL PRIMER CÓDIGO TOTP (6 DÍGITOS) */}
          {/* ========================================================= */}
          {step === "confirm" && (
            <form onSubmit={handleActivate} className="space-y-4">
              {/* Indicador de pasos */}
              <div className="flex items-center justify-between border-b border-[#D8E0E8] pb-2.5 text-xs font-medium text-[#64748B]">
                <button
                  type="button"
                  onClick={() => setStep("qr")}
                  className="flex items-center gap-1 rounded text-[#1E5678] transition-colors duration-150 hover:text-[#16425E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Volver al QR</span>
                </button>
                <span className="flex items-center gap-1.5 font-semibold text-[#081D30]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#081D30] text-[11px] font-semibold text-white tabular-nums">
                    2
                  </span>
                  Confirmar código
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Ingrese el código de 6 dígitos
                </h3>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Escriba o pegue el código temporal que muestra su aplicación
                  autenticadora.
                </p>
              </div>

              {/* 6 casillas OTP individuales */}
              <div className="py-2">
                <OtpInput
                  value={code}
                  onChange={(val) => {
                    setCode(val);
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={isSubmitting}
                  autoFocus
                  ariaLabelPrefix="Dígito OTP"
                />
                <p className="mt-2 text-center text-[11px] text-[#64748B] tabular-nums">
                  {code.length}/6 dígitos ingresados
                </p>
              </div>

              {/* Mensaje de error si la validación falla */}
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
                  <span className="leading-snug">{submitError}</span>
                </div>
              )}

              {/* Botón de Confirmación y Activación */}
              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setStep("qr")}
                  disabled={isSubmitting}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2.5 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] cursor-pointer"
                >
                  Ver QR
                </button>
                <button
                  type="submit"
                  disabled={code.length !== 6 || isSubmitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#081D30] px-4 py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        size={15}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      <span>Validando código…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>Confirmar y activar</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ========================================================= */}
          {/* ESTADO: ÉXITO (HTTP 200 CONSOLIDADO)                      */}
          {/* ========================================================= */}
          {step === "success" && (
            <div className="space-y-4 text-center animate-in fade-in">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]">
                <CheckCircle2 size={26} aria-hidden="true" />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                      aria-hidden="true"
                    />
                    2FA Activo
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Protección 2FA activada
                </h3>
                <p className="mt-1 text-xs text-[#475569]">
                  Sus próximos inicios de sesión requerirán el código TOTP de 6
                  dígitos.
                </p>
              </div>

              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-left text-xs text-[#065F46]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Verificación completada ante el servidor.</span>
                </p>
                <p className="mt-1 pl-5 text-[11px]">
                  Conserve la cuenta registrada en su aplicación autenticadora.
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-lg bg-[#081D30] py-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#102A43] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5678] focus-visible:ring-offset-2 cursor-pointer"
              >
                Finalizar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const Security2FAModal = ({
  isOpen,
  onClose,
  onSuccess,
  forceSetup = false,
  initialStep = null,
}) => {
  if (!isOpen) return null;
  return (
    <Security2FAModalDialog
      onClose={onClose}
      onSuccess={onSuccess}
      forceSetup={forceSetup}
      initialStep={initialStep}
    />
  );
};
