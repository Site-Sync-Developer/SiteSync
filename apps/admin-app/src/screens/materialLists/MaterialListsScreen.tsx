import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import {
  formatDeliverBy,
  materialListPriorityLabel,
  materialListStatusLabel,
  materialListsService,
  projectsService,
  useCompanyContext,
  type MaterialList,
  type MaterialListStatus,
} from '@sitesync/shared';
import { ContractsManagerCard } from '../../components/ContractsManagerCard';
import type { MaterialsStackParamList } from '../../navigation/MaterialsStack';

type ScreenRoute = RouteProp<MaterialsStackParamList, 'MaterialLists'>;

const STATUS_FILTERS: { id: 'all' | MaterialListStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'ordered', label: 'Ordered' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

function formatWhen(iso?: string): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusColor(status: MaterialList['status']): string {
  if (status === 'ordered') return '#1565c0';
  if (status === 'delivered') return '#2e7d32';
  if (status === 'cancelled') return '#757575';
  return '#4a026f';
}

export function MaterialListsScreen() {
  const route = useRoute<ScreenRoute>();
  const { activeCompanyId } = useCompanyContext();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'all' | MaterialListStatus>('all');
  const [projectId, setProjectId] = useState<string | undefined>(route.params?.projectId);
  const [selected, setSelected] = useState<MaterialList | null>(null);
  const [managerNotes, setManagerNotes] = useState('');

  useEffect(() => {
    if (route.params?.projectId) setProjectId(route.params.projectId);
  }, [route.params?.projectId]);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', activeCompanyId],
    queryFn: () => projectsService.getAll(),
  });
  const { data: lists = [], isLoading } = useQuery({
    queryKey: ['material-lists', activeCompanyId ?? 'none'],
    queryFn: () => materialListsService.list(),
  });

  useEffect(() => {
    const id = route.params?.materialListId;
    if (!id) return;
    const match = lists.find((list) => list.id === id);
    if (match) {
      setSelected(match);
      setManagerNotes(match.manager_notes ?? '');
    }
  }, [route.params?.materialListId, lists]);

  const filtered = useMemo(() => {
    return lists.filter((list) => {
      if (projectId && list.project_id !== projectId) return false;
      if (status !== 'all' && list.status !== status) return false;
      return true;
    });
  }, [lists, projectId, status]);

  const waiting = lists.filter((list) => list.status === 'submitted').length;

  const statusMutation = useMutation({
    mutationFn: (next: MaterialListStatus) => {
      if (!selected) throw new Error('No list selected');
      return materialListsService.updateStatus(selected.id, {
        status: next,
        manager_notes: managerNotes.trim() || null,
      });
    },
    onSuccess: async (updated) => {
      setSelected(updated);
      setManagerNotes(updated.manager_notes ?? '');
      await queryClient.invalidateQueries({ queryKey: ['material-lists'] });
    },
    onError: (err: unknown) => Alert.alert('Could not update', err instanceof Error ? err.message : 'Something went wrong'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => materialListsService.remove(id),
    onSuccess: async () => {
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: ['material-lists'] });
    },
    onError: (err: unknown) => Alert.alert('Could not delete', err instanceof Error ? err.message : 'Something went wrong'),
  });

  return (
    <View style={styles.container}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <ContractsManagerCard />
            <View style={styles.summary}>
              <Text style={styles.summaryValue}>{waiting}</Text>
              <Text style={styles.summaryLabel}>
                {waiting === 1 ? 'list waiting to be ordered' : 'lists waiting to be ordered'}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
              {STATUS_FILTERS.map((filter) => (
                <Pressable
                  key={filter.id}
                  style={[styles.chip, status === filter.id && styles.chipOn]}
                  onPress={() => setStatus(filter.id)}
                >
                  <Text style={[styles.chipText, status === filter.id && styles.chipTextOn]}>{filter.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
              <Pressable
                style={[styles.chip, !projectId && styles.chipOn]}
                onPress={() => setProjectId(undefined)}
              >
                <Text style={[styles.chipText, !projectId && styles.chipTextOn]}>All jobs</Text>
              </Pressable>
              {projects.map((project) => (
                <Pressable
                  key={project.id}
                  style={[styles.chip, projectId === project.id && styles.chipOn]}
                  onPress={() => setProjectId(project.id)}
                >
                  <Text style={[styles.chipText, projectId === project.id && styles.chipTextOn]}>
                    {project.job_number ? `${project.job_number} ${project.name}` : project.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginVertical: 16 }} /> : null}
          </View>
        }
        ListEmptyComponent={
          isLoading ? null : <Text style={styles.empty}>No material lists match this filter.</Text>
        }
        renderItem={({ item }) => {
          const title = item.project_job_number
            ? `${item.project_job_number} — ${item.project_name ?? 'Job'}`
            : item.project_name ?? 'Job';
          return (
            <Pressable
              style={styles.card}
              onPress={() => {
                setSelected(item);
                setManagerNotes(item.manager_notes ?? '');
              }}
            >
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={[styles.badge, { color: statusColor(item.status) }]}>
                  {materialListStatusLabel(item.status)}
                </Text>
              </View>
              <View style={styles.deliverBanner}>
                <Text style={styles.deliverKicker}>Deliver by</Text>
                <Text style={styles.deliverValue}>
                  {formatDeliverBy(item.deliver_by ?? item.needed_by, item.deliver_by_note, item.deliver_by_label)}
                </Text>
              </View>
              <Text style={styles.meta}>
                {materialListPriorityLabel(item.priority)} · {item.submitted_by_name ?? 'Site'} ·{' '}
                {item.items.length} item{item.items.length === 1 ? '' : 's'}
              </Text>
              <Text style={styles.meta}>Sent {formatWhen(item.created_at)}</Text>
              {item.priority === 'urgent' ? <Text style={styles.urgent}>Urgent</Text> : null}
            </Pressable>
          );
        }}
      />

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            {selected ? (
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={styles.sheetTitle}>
                  {selected.project_job_number
                    ? `${selected.project_job_number} — ${selected.project_name ?? 'Job'}`
                    : selected.project_name ?? 'Material list'}
                </Text>
                <Text style={styles.meta}>{selected.project_address || 'No site address'}</Text>
                <Text style={styles.meta}>
                  {materialListStatusLabel(selected.status)} · {materialListPriorityLabel(selected.priority)} ·{' '}
                  {selected.submitted_by_name ?? 'Site'}
                </Text>
                <View style={styles.deliverBanner}>
                  <Text style={styles.deliverKicker}>Deliver by</Text>
                  <Text style={styles.deliverValue}>
                    {formatDeliverBy(
                      selected.deliver_by ?? selected.needed_by,
                      selected.deliver_by_note,
                      selected.deliver_by_label
                    )}
                  </Text>
                </View>
                {selected.emailed_to ? <Text style={styles.meta}>Emailed to {selected.emailed_to}</Text> : null}
                {selected.notes ? <Text style={styles.notes}>{selected.notes}</Text> : null}
                {selected.items.map((item) => (
                  <Text key={item.id} style={styles.line}>
                    {item.quantity} {item.unit} · {item.name}
                    {item.notes ? ` (${item.notes})` : ''}
                  </Text>
                ))}
                <Text style={styles.fieldLabel}>Office notes</Text>
                <TextInput
                  style={styles.notesInput}
                  placeholder="Optional note for the site"
                  placeholderTextColor="#897c98"
                  value={managerNotes}
                  onChangeText={setManagerNotes}
                  multiline
                />
                <View style={styles.actions}>
                  {(['ordered', 'delivered', 'cancelled', 'submitted'] as const).map((next) => (
                    <Pressable
                      key={next}
                      style={[styles.actionBtn, selected.status === next && styles.actionBtnOn]}
                      disabled={statusMutation.isPending}
                      onPress={() => statusMutation.mutate(next)}
                    >
                      <Text style={[styles.actionText, selected.status === next && styles.actionTextOn]}>
                        {materialListStatusLabel(next)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete material list', 'This removes the list for the company.', [
                      { text: 'Keep', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(selected.id) },
                    ])
                  }
                >
                  <Text style={styles.delete}>Delete list</Text>
                </Pressable>
                <Pressable style={styles.close} onPress={() => setSelected(null)}>
                  <Text style={styles.closeText}>Close</Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  listContent: { padding: 16, paddingBottom: 32 },
  summary: {
    backgroundColor: '#4a026f',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  summaryValue: { color: '#fff', fontSize: 32, fontWeight: '800' },
  summaryLabel: { color: '#eadcf5', fontSize: 14, marginTop: 2 },
  filterRow: { marginBottom: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
  },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: '#fff' },
  empty: { color: '#707173', marginTop: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  deliverBanner: {
    marginTop: 10,
    backgroundColor: '#f6f0fa',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  deliverKicker: { color: '#4a026f', fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  deliverValue: { color: '#2b1f39', fontSize: 16, fontWeight: '800', marginTop: 2 },
  cardTitle: { flex: 1, fontWeight: '700', color: '#2b1f39' },
  badge: { fontWeight: '700', fontSize: 12 },
  meta: { color: '#707173', fontSize: 12, marginTop: 4 },
  urgent: { color: '#b71c1c', fontWeight: '700', marginTop: 6, fontSize: 12 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: '#4a026f' },
  notes: { color: '#333', marginTop: 10 },
  line: { color: '#222', marginTop: 6 },
  fieldLabel: { marginTop: 14, fontWeight: '700', color: '#4a026f' },
  notesInput: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 8,
    minHeight: 72,
    padding: 10,
    marginTop: 6,
    textAlignVertical: 'top',
    color: '#222',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  actionBtn: {
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 8,
    marginBottom: 8,
  },
  actionBtnOn: { backgroundColor: '#4a026f' },
  actionText: { color: '#4a026f', fontWeight: '700', fontSize: 12 },
  actionTextOn: { color: '#fff' },
  delete: { color: '#b71c1c', fontWeight: '700', marginTop: 4 },
  close: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  closeText: { color: '#4a026f', fontWeight: '700' },
});
