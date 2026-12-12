import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { useOptionalCompanyContext } from './CompanyContext';
import { getStoredToken, getStoredActiveCompanyId } from '../utils/storage';
import { initSocket, disconnectSocket, setSocketCompany } from '../socket/socketClient';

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
    const refreshMaterialLists = () =>
      void queryClient.invalidateQueries({ queryKey: ['material-lists'] });
    const refreshVehicles = () => void queryClient.invalidateQueries({ queryKey: ['vehicles'] });
    const refreshFleet = () => {
      void queryClient.invalidateQueries({ queryKey: ['fleet-tracking'] });
      void queryClient.invalidateQueries({ queryKey: ['fleet-fuel'] });
      void queryClient.invalidateQueries({ queryKey: ['fleet-integrations'] });
      refreshVehicles();
    };
    const refreshPlantLogs = () => void queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
    const refreshVariations = () => void queryClient.invalidateQueries({ queryKey: ['variations'] });
    const refreshWorks = () => void queryClient.invalidateQueries({ queryKey: ['project-works'] });
    const refreshCompliance = () => {
      void queryClient.invalidateQueries({ queryKey: ['rams'] });
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
    };
    const refreshSnags = () => void queryClient.invalidateQueries({ queryKey: ['snags'] });
    const refreshAll = () => {
      refreshChat();
      refreshNotifications();
      refreshMaterialLists();
      refreshFleet();
      refreshPlantLogs();
      refreshVariations();
      refreshWorks();
      refreshCompliance();
      refreshSnags();
    };
    const joinCompany = () => {
      const id = companyIdRef.current;
      if (id) setSocketCompany(id);
    };

    getStoredToken().then(async (token) => {
      if (!mounted || !token) return;
      const storedCompanyId = (await getStoredActiveCompanyId()) || user.company_id;
      if (!mounted) return;
      setSocketCompany(companyIdRef.current || storedCompanyId);
      const socket = initSocket(token, uid);

      socket.on('new-message', refreshChat);
      socket.on('new-notification', refreshNotifications);
      socket.on('material_list:created', refreshMaterialLists);
      socket.on('material_list:updated', refreshMaterialLists);
      socket.on('vehicle:updated', refreshVehicles);
      socket.on('fleet:location_updated', refreshFleet);
      socket.on('plant_log:updated', refreshPlantLogs);
      socket.on('variation:created', refreshVariations);
      socket.on('variation:updated', refreshVariations);
      socket.on('project_works:updated', refreshWorks);
      socket.on('rams:updated', refreshCompliance);
      socket.on('ticket:updated', refreshCompliance);
      socket.on('snag:created', refreshSnags);
      socket.on('snag:updated', refreshSnags);
      socket.on('snag:fixed', refreshSnags);
      socket.on('snag:signed_off', refreshSnags);
      socket.on('snag:reopened', refreshSnags);
      socket.on('connect', refreshAll);
      socket.on('connect', joinCompany);
      joinCompany();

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
        socket.off('fleet:location_updated', refreshFleet);
        socket.off('plant_log:updated', refreshPlantLogs);
        socket.off('variation:created', refreshVariations);
        socket.off('variation:updated', refreshVariations);
        socket.off('project_works:updated', refreshWorks);
        socket.off('rams:updated', refreshCompliance);
        socket.off('ticket:updated', refreshCompliance);
        socket.off('snag:created', refreshSnags);
        socket.off('snag:updated', refreshSnags);
        socket.off('snag:fixed', refreshSnags);
        socket.off('snag:signed_off', refreshSnags);
        socket.off('snag:reopened', refreshSnags);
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
  }, [isAuthenticated, user?.id, user?.company_id, queryClient]);

  useEffect(() => {
    if (!isAuthenticated || !companyId) return;
    setSocketCompany(companyId);
  }, [isAuthenticated, companyId]);

  return <>{children}</>;
}
