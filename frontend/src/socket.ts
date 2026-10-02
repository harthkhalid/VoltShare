import { io, type Socket } from "socket.io-client";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
  }
  return socket;
}

export function joinCharger(id: number) {
  getSocket().emit("join:charger", id);
}

export function joinBooking(id: number) {
  getSocket().emit("join:booking", id);
}
