import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { useOptionalCompanyContext } from './CompanyContext';
import { getStoredToken } from '../utils/storage';
import { initSocket, disconnectSocket, getSocket } from '../socket/socketClient';

/**
 * Owns the app-wide socket connection and keeps React Query caches fresh from socket events,
 * so chat lists, unread badges and notifications update without opening a screen.
 */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuthContext();
  const company = useOptionalCompanyContext();
  const companyId = company?.activeCompanyId ?? null;
  const companyIdRef = useRef<string | null>(companyId);
  companyIdRef.current = companyId;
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
    const refreshVariations = () =>
      void queryClient.invalidateQueries({ queryKey: ['variations'] });
    const refreshWorks = () =>
      void queryClient.invalidateQueries({ queryKey: ['project-works'] });
    const refreshAll = () => {
      refreshChat();
      refreshNotifications();
      refreshVariations();
      refreshWorks();
    };
    const joinCompany = () => {
      const id = companyIdRef.current;
      if (id) getSocket()?.emit('join-company', id);
    };

    getStoredToken().then((token) => {
      if (!mounted || !token) return;
      const socket = initSocket(token, uid);

      socket.on('new-message', refreshChat);
      socket.on('new-notification', refreshNotifications);
      socket.on('variation:created', refreshVariations);
      socket.on('variation:updated', refreshVariations);
      socket.on('project_works:updated', refreshWorks);
      // After a (re)connect, catch up on anything missed while offline.
      socket.on('connect', refreshAll);
      socket.on('connect', joinCompany);
      joinCompany();

      // Mobile OSes drop sockets in the background: reconnect and catch up on resume.
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (!socket.connected) socket.connect();
        refreshAll();
      });

      detach = () => {
        socket.off('new-message', refreshChat);
        socket.off('new-notification', refreshNotifications);
        socket.off('variation:created', refreshVariations);
        socket.off('variation:updated', refreshVariations);
        socket.off('project_works:updated', refreshWorks);
        socket.off('connect', refreshAll);
        socket.off('connect', joinCompany);
        sub.remove();
      };
    });

    return () => {
      mounted = false;
      detach?.();
      disconnectSocket();
    };
  }, [isAuthenticated, user?.id, queryClient]);

  useEffect(() => {
    if (!isAuthenticated || !companyId) return;
    getSocket()?.emit('join-company', companyId);
  }, [isAuthenticated, companyId]);

  return <>{children}</>;
}
