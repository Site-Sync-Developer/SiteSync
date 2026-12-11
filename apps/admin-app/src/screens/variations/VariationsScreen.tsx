import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Modal,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  projectsService,
  useAuthContext,
  useCompanyContext,
  variationsService,
  type Variation,
  type VariationStatus,
} from '@sitesync/shared';
import { SignaturePreview } from './signatureView';
import { ProjectWorksPanel } from '../works/ProjectWorksPanel';

const STATUSES: Array<VariationStatus | 'all'> = ['all', 'submitted', 'approved', 'priced', 'invoiced', 'rejected'];

const STATUS_LABEL: Record<VariationStatus, string> = {
  submitted: 'Submitted',
  approved: 'Approved',
  priced: 'Priced',
  invoiced: 'Invoiced',
  rejected: 'Rejected',
};

function reviewActions(item: Variation): Array<{ status: VariationStatus; label: string }> {
  const onWorks = Boolean(item.added_to_works);
  return [
    { status: 'approved', label: onWorks ? 'Approved' : 'Agree & Accept (Add to Works)' },
    { status: 'priced', label: onWorks ? 'Mark priced' : 'Mark priced and add to works' },
    { status: 'invoiced', label: onWorks ? 'Mark invoiced' : 'Mark invoiced and add to works' },
    { status: 'rejected', label: 'Reject' },
  ];
}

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

function money(value?: number | null): string {
  if (value == null) return 'Not priced';
  return `£${value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function VariationsScreen() {
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<VariationStatus | 'all'>('all');
  const [jobFilter, setJobFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [valueText, setValueText] = useState('');
  const [notes, setNotes] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const canReview = user?.role === 'admin' || user?.role === 'supervisor' || user?.role === 'superadmin';
  const canDeleteAny = user?.role === 'admin' || user?.role === 'superadmin';

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', activeCompanyId],
    queryFn: () => projectsService.getAll(),
  });
  const { data: variations = [], isLoading } = useQuery({
    queryKey: ['variations', activeCompanyId],
    queryFn: () => variationsService.getAll(),
  });
  const { data: detail } = useQuery({
    queryKey: ['variations', 'detail', selectedId, activeCompanyId],
    queryFn: () => variationsService.getById(selectedId!),
    enabled: Boolean(selectedId),
  });

  const selected = detail ?? variations.find((item) => item.id === selectedId) ?? null;
  const variationsRef = useRef(variations);
  variationsRef.current = variations;

  useEffect(() => {
    if (!selectedId) return;
    const current = variationsRef.current.find((item) => item.id === selectedId);
    setValueText(current?.estimated_value != null ? String(current.estimated_value) : '');
    setNotes(current?.office_notes ?? '');
  }, [selectedId]);

  const visible = useMemo(() => {
    return variations.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (jobFilter && item.project_id !== jobFilter) return false;
      return true;
    });
  }, [variations, statusFilter, jobFilter]);

  const saveMutation = useMutation({
    mutationFn: (status?: VariationStatus) => {
      const trimmed = valueText.trim();
      let estimated: number | null = null;
      if (trimmed) {
        estimated = Number(trimmed);
        if (!Number.isFinite(estimated) || estimated < 0) {
          throw new Error('Estimated value must be zero or more');
        }
      }
      return variationsService.updateStatus(selectedId!, {
        status,
        estimated_value: estimated,
        office_notes: notes.trim() || null,
      });
    },
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['variations'] });
      Alert.alert('Updated', `${updated.variation_number} is now ${STATUS_LABEL[updated.status]}.`);
    },
    onError: (err) => Alert.alert('Could not update', errorText(err, 'Try again in a moment.')),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => variationsService.remove(id),
    onSuccess: async () => {
      setSelectedId(null);
      await queryClient.invalidateQueries({ queryKey: ['variations'] });
    },
    onError: (err) => Alert.alert('Could not delete', errorText(err, 'Try again in a moment.')),
  });

  const canDelete =
    selected != null &&
    (canDeleteAny || (selected.status === 'submitted' && selected.submitted_by_user_id === user?.id));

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
          Extras signed on site. Price them and move them through to the invoice so nothing is missed.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {STATUSES.map((status) => {
            const active = statusFilter === status;
            const label = status === 'all' ? 'All' : STATUS_LABEL[status];
            return (
              <TouchableOpacity
                key={status}
                style={[styles.chip, active && styles.chipOn]}
                onPress={() => setStatusFilter(status)}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <TouchableOpacity style={[styles.chip, jobFilter == null && styles.chipOn]} onPress={() => setJobFilter(null)}>
            <Text style={[styles.chipText, jobFilter == null && styles.chipTextOn]}>All jobs</Text>
          </TouchableOpacity>
          {projects.map((project) => {
            const active = jobFilter === project.id;
            return (
              <TouchableOpacity
                key={project.id}
                style={[styles.chip, active && styles.chipOn]}
                onPress={() => setJobFilter(project.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {jobLabel(project.name, project.job_number)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {jobFilter ? (
          <ProjectWorksPanel
            projectId={jobFilter}
            canManage={canReview}
            canDelete={canDeleteAny}
            canUpdateStatus={canReview}
          />
        ) : null}

        {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 24 }} /> : null}
        {!isLoading && visible.length === 0 ? (
          <Text style={styles.empty}>No variations match this filter.</Text>
        ) : null}
        {visible.map((item) => (
          <TouchableOpacity key={item.id} style={styles.card} onPress={() => setSelectedId(item.id)}>
            <View style={styles.cardTop}>
              <Text style={styles.number}>{item.variation_number}</Text>
              <Text style={[styles.status, statusColor(item.status)]}>{STATUS_LABEL[item.status]}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>{jobLabel(item.project_name ?? 'Job', item.job_number)}</Text>
            <Text style={styles.meta}>
              {item.submitted_by_name ? `${item.submitted_by_name} · ` : ''}
              {money(item.estimated_value)}
              {item.client_signed_at || item.has_client_signature ? ' · Signed' : ' · Not signed'}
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
            {selected ? (
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={styles.sheetTitle}>
                  {selected.variation_number} · {STATUS_LABEL[selected.status]}
                </Text>
                <Text style={styles.title}>{selected.title}</Text>
                {selected.status === 'submitted' && !selected.added_to_works ? (
                  <Text style={styles.awaiting}>
                    Awaiting office agreement. Agree and accept to add this to the job works list.
                  </Text>
                ) : null}
                {selected.added_to_works ? (
                  <Text style={styles.onWorks}>Agreed and on the works list.</Text>
                ) : null}
                <Text style={styles.body}>{selected.description}</Text>
                <Text style={styles.meta}>{jobLabel(selected.project_name ?? 'Job', selected.job_number)}</Text>
                <Text style={styles.meta}>Instructed by {selected.instructed_by || 'not recorded'}</Text>
                <Text style={styles.meta}>
                  {selected.labour_hours != null ? `${selected.labour_hours} hours` : 'Hours not recorded'}
                </Text>
                {selected.materials_summary ? <Text style={styles.body}>{selected.materials_summary}</Text> : null}
                <Text style={styles.meta}>
                  {selected.client_signed_at
                    ? `Signed by ${selected.client_signer_name || 'client / site manager'} on ${new Date(selected.client_signed_at).toLocaleString()}`
                    : selected.client_signer_name
                      ? `Name recorded: ${selected.client_signer_name}`
                      : 'No client sign-off'}
                </Text>
                {selected.client_signature_data ? (
                  <View style={styles.signature}>
                    <SignaturePreview raw={selected.client_signature_data} />
                  </View>
                ) : null}
                {selected.photo_urls.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photos}>
                    {selected.photo_urls.map((uri) => (
                      <Image key={uri} source={{ uri }} style={styles.photo} />
                    ))}
                  </ScrollView>
                ) : (
                  <Text style={styles.meta}>No site photos</Text>
                )}

                {canReview ? (
                  <>
                    <Text style={styles.label}>Estimated value (£)</Text>
                    <TextInput
                      style={styles.input}
                      value={valueText}
                      onChangeText={setValueText}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor="#897c98"
                    />
                    <Text style={styles.label}>Office notes</Text>
                    <TextInput
                      style={[styles.input, styles.notes]}
                      value={notes}
                      onChangeText={setNotes}
                      multiline
                      placeholder="Pricing notes for the file"
                      placeholderTextColor="#897c98"
                    />
                    <TouchableOpacity
                      style={styles.saveBtn}
                      disabled={saveMutation.isPending}
                      onPress={() => saveMutation.mutate(undefined)}
                    >
                      <Text style={styles.saveText}>Save value and notes</Text>
                    </TouchableOpacity>
                    <View style={styles.actions}>
                      {reviewActions(selected).map((action) => (
                        <TouchableOpacity
                          key={action.status}
                          style={[
                            styles.action,
                            action.status === 'rejected' && styles.actionReject,
                            selected.status === action.status && styles.actionCurrent,
                          ]}
                          disabled={saveMutation.isPending || selected.status === action.status}
                          onPress={() => saveMutation.mutate(action.status)}
                        >
                          <Text
                            style={[
                              styles.actionText,
                              action.status === 'rejected' && styles.actionRejectText,
                            ]}
                          >
                            {action.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : null}
              </ScrollView>
            ) : (
              <ActivityIndicator color="#4a026f" />
            )}
            {canDelete ? (
              <TouchableOpacity
                style={styles.deleteBtn}
                disabled={removeMutation.isPending}
                onPress={() =>
                  Alert.alert('Delete variation', 'This removes the sign-off from the job.', [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => selected && removeMutation.mutate(selected.id),
                    },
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

function statusColor(status: VariationStatus) {
  if (status === 'invoiced') return { color: '#0d6b3d' };
  if (status === 'rejected') return { color: '#8b1e3f' };
  if (status === 'priced' || status === 'approved') return { color: '#1d4f91' };
  return { color: '#8a5a00' };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 32 },
  lead: { color: '#5c4a6e', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  chips: { gap: 8, paddingBottom: 8 },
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
  empty: { color: '#707173', marginTop: 16 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginTop: 10, borderWidth: 1, borderColor: '#eee' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
  number: { color: '#4a026f', fontWeight: '800' },
  status: { fontSize: 12, fontWeight: '700' },
  awaiting: { color: '#8a5a00', fontSize: 12, fontWeight: '800', marginTop: 6 },
  onWorks: { color: '#0d6b3d', fontSize: 12, fontWeight: '800', marginTop: 6 },
  title: { color: '#1c1028', fontSize: 16, fontWeight: '700', marginTop: 6 },
  meta: { color: '#707173', fontSize: 12, marginTop: 4 },
  body: { color: '#333', fontSize: 14, marginTop: 8, lineHeight: 20 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '90%' },
  sheetTitle: { color: '#4a026f', fontWeight: '800', fontSize: 16 },
  signature: { marginTop: 12 },
  photos: { marginTop: 12 },
  photo: { width: 140, height: 140, borderRadius: 8, marginRight: 8, backgroundColor: '#eee' },
  label: { marginTop: 14, marginBottom: 6, color: '#4a026f', fontWeight: '700', fontSize: 13 },
  input: {
    borderWidth: 1,
    borderColor: '#d9d0e3',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#fff',
    color: '#1c1028',
  },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  saveBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  saveText: { color: '#4a026f', fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  action: { backgroundColor: '#4a026f', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  actionCurrent: { opacity: 0.45 },
  actionReject: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#8b1e3f' },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  actionRejectText: { color: '#8b1e3f' },
  deleteBtn: { marginTop: 8, alignItems: 'center', padding: 8 },
  deleteText: { color: '#8b1e3f', fontWeight: '700' },
  closeBtn: { marginTop: 4, borderWidth: 1, borderColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center' },
  closeText: { color: '#4a026f', fontWeight: '700' },
});
