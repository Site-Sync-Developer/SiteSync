import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { getStoredActiveCompanyId, getStoredToken } from '../utils/storage';
import { getSocket, initSocket, disconnectSocket } from '../socket/socketClient';

/**
 * Owns the app-wide socket connection and keeps React Query caches fresh from socket events,
 * so chat lists, unread badges and notifications update without opening a screen.
 */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuthContext();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      disconnectSocket();
      return;
    }

    let mounted = true;
    let detach: (() => void) | undefined;
    const uid = user.id;

    const refreshChat = () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'unread-count'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    };
    const refreshNotifications = () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    const refreshPlantLogs = () =>
      void queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
    const refreshAll = () => {
      refreshChat();
      refreshNotifications();
      refreshPlantLogs();
    };
    const joinActiveCompany = () => {
      void getStoredActiveCompanyId().then((companyId) => {
        if (companyId) getSocket()?.emit('join-company', companyId);
      });
    };

    getStoredToken().then((token) => {
      if (!mounted || !token) return;
      const socket = initSocket(token, uid);

      socket.on('new-message', refreshChat);
      socket.on('new-notification', refreshNotifications);
      socket.on('plant_log:updated', refreshPlantLogs);
      // After a (re)connect, catch up on anything missed while offline.
      const onConnect = () => {
        refreshAll();
        joinActiveCompany();
      };
      socket.on('connect', onConnect);
      if (socket.connected) onConnect();

      // Mobile OSes drop sockets in the background: reconnect and catch up on resume.
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (!socket.connected) socket.connect();
        refreshAll();
      });

      detach = () => {
        socket.off('new-message', refreshChat);
        socket.off('new-notification', refreshNotifications);
        socket.off('plant_log:updated', refreshPlantLogs);
        socket.off('connect', onConnect);
        sub.remove();
      };
    });

    return () => {
      mounted = false;
      detach?.();
      disconnectSocket();
    };
  }, [isAuthenticated, user?.id, queryClient]);

  return <>{children}</>;
}
