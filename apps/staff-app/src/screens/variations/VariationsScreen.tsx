import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Modal,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  projectsService,
  useAuthContext,
  variationsService,
  type Variation,
  type VariationStatus,
} from '@sitesync/shared';
import type { StaffVariationsStackParamList } from '../../navigation/VariationsStack';
import { SignaturePreview } from './signatureView';
import { ProjectWorksPanel } from '../works/ProjectWorksPanel';

type Nav = NativeStackNavigationProp<StaffVariationsStackParamList, 'VariationsList'>;

const STATUS_LABEL: Record<VariationStatus, string> = {
  submitted: 'Submitted',
  approved: 'Approved',
  priced: 'Priced',
  invoiced: 'Invoiced',
  rejected: 'Rejected',
};

function errorText(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err && 'response' in err) {
    const message = (err as { response?: { data?: { error?: unknown } } }).response?.data?.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function jobLabel(name: string, jobNumber?: string | null): string {
  return jobNumber ? `${jobNumber} · ${name}` : name;
}

function money(value?: number): string {
  if (value == null) return 'Value not set';
  return `£${value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function VariationsScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuthContext();
  const canManageWorks = user?.role === 'admin' || user?.role === 'supervisor' || user?.role === 'superadmin';
  const canDeleteWorks = user?.role === 'admin' || user?.role === 'superadmin';
  const queryClient = useQueryClient();
  const [jobFilter, setJobFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: variations = [], isLoading } = useQuery({
    queryKey: ['variations'],
    queryFn: () => variationsService.getAll(),
  });
  const { data: detail } = useQuery({
    queryKey: ['variations', 'detail', selectedId],
    queryFn: () => variationsService.getById(selectedId!),
    enabled: Boolean(selectedId),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => variationsService.remove(id),
    onSuccess: async () => {
      setSelectedId(null);
      await queryClient.invalidateQueries({ queryKey: ['variations'] });
    },
    onError: (err) => Alert.alert('Could not delete', errorText(err, 'Try again in a moment.')),
  });

  const visible = jobFilter ? variations.filter((item) => item.project_id === jobFilter) : variations;
  const selected = detail ?? variations.find((item) => item.id === selectedId) ?? null;
  const canDelete =
    selected != null &&
    ((selected.status === 'submitted' && selected.submitted_by_user_id === user?.id) ||
      user?.role === 'admin' ||
      user?.role === 'superadmin');

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void queryClient.invalidateQueries({ queryKey: ['variations'] }).finally(() => setRefreshing(false));
            }}
          />
        }
      >
        <Text style={styles.lead}>
          Extra works and daywork, signed on site and sent live to the office.
        </Text>
        <TouchableOpacity style={styles.primary} onPress={() => navigation.navigate('VariationSubmit', { projectId: jobFilter ?? undefined })}>
          <Text style={styles.primaryText}>Log a variation</Text>
        </TouchableOpacity>

        <Text style={styles.section}>By job</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <TouchableOpacity style={[styles.chip, jobFilter == null && styles.chipOn]} onPress={() => setJobFilter(null)}>
            <Text style={[styles.chipText, jobFilter == null && styles.chipTextOn]}>All jobs</Text>
          </TouchableOpacity>
          {projects.map((project) => {
            const count = variations.filter((item) => item.project_id === project.id).length;
            const active = jobFilter === project.id;
            return (
              <TouchableOpacity
                key={project.id}
                style={[styles.chip, active && styles.chipOn]}
                onPress={() => setJobFilter(project.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {jobLabel(project.name, project.job_number)} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {jobFilter ? (
          <ProjectWorksPanel
            projectId={jobFilter}
            canManage={canManageWorks}
            canDelete={canDeleteWorks}
            canUpdateStatus
          />
        ) : null}

        {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 24 }} /> : null}
        {!isLoading && visible.length === 0 ? (
          <Text style={styles.empty}>
            {jobFilter
              ? 'No variations on this job yet. Log extras before you leave site.'
              : 'No variations yet. Log extras before you leave site so the office can price them.'}
          </Text>
        ) : null}
        {visible.map((item) => (
          <TouchableOpacity key={item.id} style={styles.card} onPress={() => setSelectedId(item.id)}>
            <View style={styles.cardTop}>
              <Text style={styles.number}>{item.variation_number}</Text>
              <Text style={[styles.status, statusStyle(item.status)]}>{STATUS_LABEL[item.status]}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>
              {jobLabel(item.project_name ?? 'Job', item.job_number)}
            </Text>
            <Text style={styles.meta}>
              {item.labour_hours != null ? `${item.labour_hours} h` : 'Hours not set'}
              {' · '}
              {money(item.estimated_value)}
              {item.client_signed_at || item.has_client_signature ? ' · Signed' : ''}
            </Text>
            {item.status === 'submitted' && !item.added_to_works ? (
              <Text style={styles.awaiting}>Awaiting office agreement</Text>
            ) : null}
            {item.added_to_works ? <Text style={styles.onWorks}>On the works list</Text> : null}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal visible={!!selectedId} transparent animationType="slide" onRequestClose={() => setSelectedId(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            {selected ? <VariationDetail item={selected} /> : <ActivityIndicator color="#4a026f" />}
            {canDelete ? (
              <TouchableOpacity
                style={styles.deleteBtn}
                disabled={removeMutation.isPending}
                onPress={() =>
                  Alert.alert('Delete variation', 'This removes the sign-off. The office will no longer see it.', [
                    { text: 'Keep', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => selected && removeMutation.mutate(selected.id) },
                  ])
                }
              >
                <Text style={styles.deleteText}>Delete</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedId(null)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function VariationDetail({ item }: { item: Variation }) {
  return (
    <ScrollView>
      <Text style={styles.sheetTitle}>
        {item.variation_number} · {STATUS_LABEL[item.status]}
      </Text>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.body}>{item.description}</Text>
      <Text style={styles.meta}>{jobLabel(item.project_name ?? 'Job', item.job_number)}</Text>
      <Text style={styles.meta}>Instructed by {item.instructed_by || 'not recorded'}</Text>
      <Text style={styles.meta}>
        {item.labour_hours != null ? `${item.labour_hours} hours` : 'Hours not recorded'}
        {item.materials_summary ? ` · ${item.materials_summary}` : ''}
      </Text>
      <Text style={styles.meta}>{money(item.estimated_value)}</Text>
      {item.office_notes ? <Text style={styles.body}>Office: {item.office_notes}</Text> : null}
      {item.status === 'submitted' && !item.added_to_works ? (
        <Text style={styles.awaiting}>Awaiting office agreement. This is not on the job works list yet.</Text>
      ) : null}
      {item.added_to_works ? <Text style={styles.onWorks}>Agreed and added to the works list.</Text> : null}
      <Text style={styles.meta}>
        {item.client_signed_at
          ? `Signed by ${item.client_signer_name || 'client / site manager'} on ${new Date(item.client_signed_at).toLocaleString()}`
          : item.client_signer_name
            ? `Name recorded: ${item.client_signer_name}`
            : 'No client sign-off'}
      </Text>
      {item.client_signature_data ? <SignaturePreview raw={item.client_signature_data} /> : null}
      {item.photo_urls.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photos}>
          {item.photo_urls.map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.photo} />
          ))}
        </ScrollView>
      ) : null}
    </ScrollView>
  );
}

function statusStyle(status: VariationStatus) {
  if (status === 'invoiced') return { color: '#0d6b3d' };
  if (status === 'rejected') return { color: '#8b1e3f' };
  if (status === 'priced' || status === 'approved') return { color: '#1d4f91' };
  return { color: '#8a5a00' };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 32 },
  lead: { color: '#5c4a6e', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  primary: { backgroundColor: '#4a026f', borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  section: { marginTop: 18, marginBottom: 8, color: '#4a026f', fontWeight: '700' },
  chips: { paddingBottom: 8, gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#c6b4d3',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  empty: { color: '#707173', marginTop: 16, lineHeight: 20 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginTop: 10, borderWidth: 1, borderColor: '#eee' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  number: { color: '#4a026f', fontWeight: '800' },
  status: { fontSize: 12, fontWeight: '700' },
  title: { color: '#1c1028', fontSize: 16, fontWeight: '700', marginTop: 6 },
  meta: { color: '#707173', fontSize: 12, marginTop: 4 },
  awaiting: { color: '#8a5a00', fontSize: 12, fontWeight: '800', marginTop: 6 },
  onWorks: { color: '#0d6b3d', fontSize: 12, fontWeight: '800', marginTop: 6 },
  body: { color: '#333', fontSize: 14, marginTop: 8, lineHeight: 20 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '86%' },
  sheetTitle: { color: '#4a026f', fontWeight: '800', fontSize: 16 },
  photos: { marginTop: 12 },
  photo: { width: 140, height: 140, borderRadius: 8, marginRight: 8, backgroundColor: '#eee' },
  deleteBtn: { marginTop: 12, alignItems: 'center', padding: 10 },
  deleteText: { color: '#8b1e3f', fontWeight: '700' },
  closeBtn: { marginTop: 4, borderWidth: 1, borderColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center' },
  closeText: { color: '#4a026f', fontWeight: '700' },
});
