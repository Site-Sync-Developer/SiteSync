import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  formatDeliverBy,
  materialListPriorityLabel,
  materialListStatusLabel,
  materialListsService,
  projectsService,
  useAuthContext,
  type MaterialList,
} from '@sitesync/shared';
import type { StaffDashboardStackParamList } from '../../navigation/DashboardStack';

type Nav = NativeStackNavigationProp<StaffDashboardStackParamList, 'MaterialLists'>;
type ScreenRoute = RouteProp<StaffDashboardStackParamList, 'MaterialLists'>;

function formatWhen(iso?: string): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusColor(status: MaterialList['status']): string {
  if (status === 'ordered') return '#1565c0';
  if (status === 'delivered') return '#2e7d32';
  if (status === 'cancelled') return '#757575';
  return '#4a026f';
}

export function MaterialListsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<ScreenRoute>();
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [projectFilter, setProjectFilter] = useState<string | undefined>(route.params?.projectId);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: lists = [], isLoading } = useQuery({
    queryKey: ['material-lists'],
    queryFn: () => materialListsService.list(),
  });

  const visible = useMemo(() => {
    if (!projectFilter) return lists;
    return lists.filter((list) => list.project_id === projectFilter);
  }, [lists, projectFilter]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => materialListsService.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['material-lists'] });
    },
    onError: (err: unknown) => Alert.alert('Could not delete', err instanceof Error ? err.message : 'Something went wrong'),
  });

  const selectedProject = projects.find((project) => project.id === projectFilter);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        Lists you send show up with the Contracts Manager immediately. Status updates appear here as they change.
      </Text>
      <TouchableNew
        label={selectedProject ? `New list for ${selectedProject.name}` : 'New material list'}
        onPress={() =>
          navigation.navigate('MaterialListSubmit', {
            projectId: selectedProject?.id,
            projectName: selectedProject?.name,
          })
        }
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        <FilterChip label="All jobs" on={!projectFilter} onPress={() => setProjectFilter(undefined)} />
        {projects.map((project) => (
          <FilterChip
            key={project.id}
            label={project.job_number ? `${project.job_number}` : project.name}
            on={projectFilter === project.id}
            onPress={() => setProjectFilter(project.id)}
          />
        ))}
      </ScrollView>

      {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 24 }} /> : null}
      {!isLoading && visible.length === 0 ? (
        <Text style={styles.empty}>No material lists yet for this view.</Text>
      ) : null}

      {visible.map((list) => {
        const open = openId === list.id;
        const title = list.project_job_number
          ? `${list.project_job_number} — ${list.project_name ?? 'Job'}`
          : list.project_name ?? 'Job';
        const canDelete = list.submitted_by_user_id === user?.id && list.status === 'submitted';
        return (
          <Pressable key={list.id} style={styles.card} onPress={() => setOpenId(open ? null : list.id)}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>{title}</Text>
              <Text style={[styles.badge, { color: statusColor(list.status) }]}>
                {materialListStatusLabel(list.status)}
              </Text>
            </View>
            <Text style={styles.deliverBy}>
              Deliver by {formatDeliverBy(list.deliver_by ?? list.needed_by, list.deliver_by_note, list.deliver_by_label)}
            </Text>
            <Text style={styles.meta}>
              {materialListPriorityLabel(list.priority)} · {list.items.length} item
              {list.items.length === 1 ? '' : 's'}
            </Text>
            <Text style={styles.meta}>Sent {formatWhen(list.created_at)}</Text>
            {list.manager_notes ? <Text style={styles.managerNote}>Office note: {list.manager_notes}</Text> : null}
            {open ? (
              <View style={styles.detail}>
                {list.notes ? <Text style={styles.detailNote}>{list.notes}</Text> : null}
                {list.items.map((item) => (
                  <Text key={item.id} style={styles.line}>
                    {item.quantity} {item.unit} · {item.name}
                    {item.notes ? ` (${item.notes})` : ''}
                  </Text>
                ))}
                {canDelete ? (
                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() =>
                      Alert.alert('Delete material list', 'This removes the list before it is ordered.', [
                        { text: 'Keep', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(list.id) },
                      ])
                    }
                  >
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Text style={styles.tap}>Tap for items and office notes</Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function TouchableNew({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.newBtn} onPress={onPress}>
      <Text style={styles.newBtnText}>{label}</Text>
    </Pressable>
  );
}

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.chip, on && styles.chipOn]} onPress={onPress}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  lead: { color: '#5c5168', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  newBtn: { backgroundColor: '#4a026f', borderRadius: 8, padding: 14, alignItems: 'center' },
  newBtnText: { color: '#fff', fontWeight: '700' },
  filters: { marginTop: 14, marginBottom: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: '#fff' },
  empty: { color: '#707173', marginTop: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#eee',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  cardTitle: { flex: 1, fontWeight: '700', color: '#2b1f39', fontSize: 15 },
  deliverBy: { color: '#4a026f', fontWeight: '800', fontSize: 15, marginTop: 8 },
  badge: { fontWeight: '700', fontSize: 12 },
  meta: { color: '#707173', fontSize: 12, marginTop: 4 },
  managerNote: { color: '#4a026f', fontSize: 13, marginTop: 8 },
  tap: { color: '#897c98', fontSize: 12, marginTop: 8 },
  detail: { marginTop: 10 },
  detailNote: { color: '#333', marginBottom: 8 },
  line: { color: '#333', fontSize: 14, marginBottom: 4 },
  deleteBtn: { marginTop: 8, alignSelf: 'flex-start' },
  deleteText: { color: '#b71c1c', fontWeight: '700' },
});
