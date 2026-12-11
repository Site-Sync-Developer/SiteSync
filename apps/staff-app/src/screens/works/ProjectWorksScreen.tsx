import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useAuthContext } from '@sitesync/shared';
import type { StaffDashboardStackParamList } from '../../navigation/DashboardStack';
import { ProjectWorksPanel } from './ProjectWorksPanel';

type ScreenRoute = RouteProp<StaffDashboardStackParamList, 'ProjectWorks'>;

export function ProjectWorksScreen() {
  const route = useRoute<ScreenRoute>();
  const { user } = useAuthContext();
  const role = user?.role;
  const manager = role === 'admin' || role === 'supervisor' || role === 'superadmin';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ProjectWorksPanel
        projectId={route.params.projectId}
        canManage={manager}
        canDelete={role === 'admin' || role === 'superadmin'}
        canUpdateStatus
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 32 },
});
