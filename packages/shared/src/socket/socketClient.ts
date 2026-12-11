import { io, Socket } from 'socket.io-client';
import { config } from '../config/apiConfig';

let socket: Socket | null = null;
let desiredCompanyId: string | null = null;

function joinRooms(userId: string) {
  socket?.emit('join-user-room', userId);
  if (desiredCompanyId) socket?.emit('join-company', desiredCompanyId);
}

/** Join the company room so material-list events arrive after a company switch or reconnect. */
export function setSocketCompany(companyId: string | null) {
  desiredCompanyId = companyId;
  if (companyId && socket?.connected) {
    socket.emit('join-company', companyId);
  }
}

export function initSocket(token: string, userId: string): Socket {
  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    else joinRooms(userId);
    return socket;
  }

  socket = io(config.socketUrl, {
    auth: { token },
    // Web often blocks raw WS; polling keeps new-message + unread invalidation working.
    transports: ['websocket', 'polling'],
    upgrade: true,
    rememberUpgrade: true,
    reconnection: true,
    timeout: 10_000,
  });

  socket.on('connect', () => {
    joinRooms(userId);
  });

  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  desiredCompanyId = null;
}
