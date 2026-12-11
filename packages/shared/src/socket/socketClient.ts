import { io, Socket } from 'socket.io-client';
import { config } from '../config/apiConfig';

let socket: Socket | null = null;
let companyRoomId: string | null = null;

/** Join the company room that receives `vehicle:updated`. Safe to call before the socket connects. */
export function joinCompanyRoom(companyId: string | null | undefined): void {
  companyRoomId = companyId?.trim() || null;
  if (companyRoomId && socket?.connected) {
    socket.emit('join-company', companyRoomId);
  }
}

export function initSocket(token: string, userId: string): Socket {
  if (socket?.connected) {
    if (companyRoomId) socket.emit('join-company', companyRoomId);
    return socket;
  }

  socket = io(config.socketUrl, {
    auth: { token },
    // Web often blocks raw WS; polling keeps new-message + unread invalidation working.
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    socket?.emit('join-user-room', userId);
    if (companyRoomId) socket?.emit('join-company', companyRoomId);
  });

  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  companyRoomId = null;
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
