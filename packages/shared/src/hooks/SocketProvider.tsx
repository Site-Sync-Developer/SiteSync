import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { getStoredToken, getStoredActiveCompanyId } from '../utils/storage';
import { initSocket, disconnectSocket, setSocketCompany } from '../socket/socketClient';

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
    const refreshMaterialLists = () =>
      void queryClient.invalidateQueries({ queryKey: ['material-lists'] });
    const refreshVehicles = () => void queryClient.invalidateQueries({ queryKey: ['vehicles'] });
    const refreshPlantLogs = () => void queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
    const refreshAll = () => {
      refreshChat();
      refreshNotifications();
      refreshMaterialLists();
      refreshVehicles();
      refreshPlantLogs();
    };

    getStoredToken().then(async (token) => {
      if (!mounted || !token) return;
      const companyId = (await getStoredActiveCompanyId()) || user.company_id;
      if (!mounted) return;
      if (companyId) setSocketCompany(companyId);
      const socket = initSocket(token, uid);

      socket.on('new-message', refreshChat);
      socket.on('new-notification', refreshNotifications);
      socket.on('material_list:created', refreshMaterialLists);
      socket.on('material_list:updated', refreshMaterialLists);
      socket.on('vehicle:updated', refreshVehicles);
      socket.on('plant_log:updated', refreshPlantLogs);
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
        socket.off('material_list:created', refreshMaterialLists);
        socket.off('material_list:updated', refreshMaterialLists);
        socket.off('vehicle:updated', refreshVehicles);
        socket.off('plant_log:updated', refreshPlantLogs);
        socket.off('connect', refreshAll);
        sub.remove();
      };
    });

    return () => {
      mounted = false;
      detach?.();
      disconnectSocket();
    };
  }, [isAuthenticated, user?.id, user?.company_id, queryClient]);

  return <>{children}</>;
}
