import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { getStoredToken } from '../utils/storage';
import { initSocket, disconnectSocket } from '../socket/socketClient';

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
    const refreshCompliance = () => {
      void queryClient.invalidateQueries({ queryKey: ['rams'] });
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
    };
    const refreshAll = () => {
      refreshChat();
      refreshNotifications();
      refreshCompliance();
    };

    getStoredToken().then((token) => {
      if (!mounted || !token) return;
      const socket = initSocket(token, uid);

      socket.on('new-message', refreshChat);
      socket.on('new-notification', refreshNotifications);
      socket.on('rams:updated', refreshCompliance);
      socket.on('ticket:updated', refreshCompliance);
      // After a (re)connect, catch up on anything missed while offline.
      socket.on('connect', refreshAll);

      // Mobile OSes drop sockets in the background: reconnect and catch up on resume.
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (!socket.connected) socket.connect();
        refreshAll();
      });

      detach = () => {
        socket.off('new-message', refreshChat);
        socket.off('new-notification', refreshNotifications);
        socket.off('rams:updated', refreshCompliance);
        socket.off('ticket:updated', refreshCompliance);
        socket.off('connect', refreshAll);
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
