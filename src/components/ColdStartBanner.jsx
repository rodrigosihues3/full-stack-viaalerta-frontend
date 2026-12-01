import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

export const ColdStartBanner = () => {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const handleSlowRequest = (event) => {
      setIsSlow(Boolean(event?.detail?.active));
    };

    window.addEventListener("via_alerta:slow_request", handleSlowRequest);
    return () => {
      window.removeEventListener("via_alerta:slow_request", handleSlowRequest);
    };
  }, []);

  if (!isSlow) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 pointer-events-none px-4 w-full max-w-md"
    >
      <div className="flex items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-[#081D30]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-xs animate-in fade-in slide-in-from-bottom-2 duration-200">
        <Loader2 size={15} className="shrink-0 animate-spin text-blue-400" />
        <span>
          Despertando servidor en la nube, por favor espera unos segundos...
        </span>
      </div>
    </div>
  );
};
