import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useAuthContext } from '@sitesync/shared';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { ProjectWorksPanel } from './ProjectWorksPanel';

type ScreenRoute = RouteProp<DashboardStackParamList, 'ProjectWorks'>;

export function ProjectWorksScreen() {
  const route = useRoute<ScreenRoute>();
  const { user } = useAuthContext();
  const role = user?.role;
  const manager = role === 'admin' || role === 'supervisor' || role === 'superadmin';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {route.params.projectName ? <Text style={styles.job}>{route.params.projectName}</Text> : null}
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
  job: { color: '#4a026f', fontWeight: '800', fontSize: 18, marginBottom: 4 },
});
