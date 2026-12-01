import { Component } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error({
      tipo: "REACT_ERROR_BOUNDARY",
      mensaje: error?.message || "Error inesperado de interfaz",
      stack: errorInfo?.componentStack || "",
      timestamp: new Date().toISOString(),
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.assign("/");
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="bg-[#081D30] px-6 py-4 text-white flex items-center gap-3">
              <div className="rounded-lg bg-red-500/20 border border-red-400/30 p-2 text-red-300">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight">
                  Sistema VíaAlerta
                </h1>
                <p className="text-[11px] text-slate-300">
                  Recuperación de interfaz
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Ocurrió un error inesperado en la interfaz
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  La vista actual encontró una anomalía durante el renderizado.
                  Tus datos guardados en el servidor permanecen intactos; puedes
                  recargar la aplicación o volver a la pantalla inicial.
                </p>
              </div>

              {this.state.error?.message && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-600 break-words">
                  {this.state.error.message}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#081D30] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Recargar aplicación</span>
                </button>
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <Home size={14} />
                  <span>Ir al inicio</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
