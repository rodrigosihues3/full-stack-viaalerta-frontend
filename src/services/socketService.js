import { io } from "socket.io-client";
import { API_URL } from "./api";

let socketInstance = null;

/**
 * Obtiene o inicializa la instancia de Socket.IO con autenticación dinámica
 * desde localStorage y configuración resiliente para reconexiones y cold starts.
 * @param {string} [tokenOverride] Token opcional para forzar reconexión tras login.
 * @returns {import("socket.io-client").Socket}
 */
export const getSocket = (tokenOverride) => {
  if (socketInstance) {
    if (tokenOverride && socketInstance.disconnected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(API_URL, {
    auth: (cb) => {
      cb({ token: localStorage.getItem("via_alerta_token") });
    },
    transports: ["polling", "websocket"],
    timeout: 30000,
    reconnectionAttempts: 10,
    autoConnect: true,
  });

  socketInstance.on("connect", () => {
    console.log("Conectado a Socket.IO de VíaAlerta:", socketInstance.id);
  });

  socketInstance.on("connect_error", (error) => {
    const msg = String(error?.message || "");
    console.warn("Advertencia de conexión Socket.IO:", msg);

    const isAuthOrStatusError =
      /token|jwt|expirad|invalid|inválid|no autorizado|unauthorized|inactiv|suspendid|desactivad|inhabilitad/i.test(
        msg,
      );

    if (isAuthOrStatusError) {
      if (socketInstance) {
        socketInstance.disconnect();
      }
      if (localStorage.getItem("via_alerta_token")) {
        const isDisabledAccount = /inactiv|suspendid|desactivad|inhabilitad/i.test(
          msg,
        );
        localStorage.removeItem("via_alerta_token");
        localStorage.removeItem("via_alerta_user");
        window.dispatchEvent(
          new CustomEvent("via_alerta:unauthorized", {
            detail: {
              reason: isDisabledAccount
                ? msg
                : "Tu sesión ha expirado. Inicia sesión nuevamente.",
              status: isDisabledAccount ? 403 : 401,
            },
          }),
        );
      }
    }
  });

  return socketInstance;
};

/**
 * Desconecta la instancia actual de Socket.IO (ej. al cerrar sesión).
 */
export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};
