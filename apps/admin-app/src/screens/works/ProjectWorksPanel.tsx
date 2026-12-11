import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectWorksService, type ProjectWorkItem, type ProjectWorkItemStatus } from '@sitesync/shared';

const STATUS_LABEL: Record<ProjectWorkItemStatus, string> = {
  pending: 'To do',
  in_progress: 'In progress',
  completed: 'Completed',
};

function errorText(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err && 'response' in err) {
    const message = (err as { response?: { data?: { error?: unknown } } }).response?.data?.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ProjectWorksPanel({
  projectId,
  canManage,
  canDelete,
  canUpdateStatus,
}: {
  projectId: string;
  canManage: boolean;
  canDelete: boolean;
  canUpdateStatus: boolean;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['project-works', projectId],
    queryFn: () => projectWorksService.getAll(projectId),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['project-works', projectId] });

  const createMutation = useMutation({
    mutationFn: () => projectWorksService.create(projectId, { title: title.trim(), description: description.trim() || null }),
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      await invalidate();
    },
    onError: (err) => Alert.alert('Could not add work', errorText(err, 'Try again in a moment.')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: string; patch: Parameters<typeof projectWorksService.update>[2] }) =>
      projectWorksService.update(projectId, payload.id, payload.patch),
    onSuccess: async () => {
      setEditingId(null);
      await invalidate();
    },
    onError: (err) => Alert.alert('Could not update work', errorText(err, 'Try again in a moment.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => projectWorksService.remove(projectId, id),
    onSuccess: invalidate,
    onError: (err) => Alert.alert('Could not delete work', errorText(err, 'Try again in a moment.')),
  });

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Works to be carried out</Text>
      <Text style={styles.lead}>Agreed work for this job. Accepted variations are added here and keep their VAR number.</Text>
      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {!isLoading && items.length === 0 ? (
        <Text style={styles.empty}>No agreed works yet. Agree a variation to add it to this list.</Text>
      ) : null}
      {items.map((item) => (
        <WorkRow
          key={item.id}
          item={item}
          editing={editingId === item.id}
          editTitle={editTitle}
          editDescription={editDescription}
          onEditTitle={setEditTitle}
          onEditDescription={setEditDescription}
          canManage={canManage}
          canDelete={canDelete}
          canUpdateStatus={canUpdateStatus}
          busy={updateMutation.isPending || deleteMutation.isPending}
          onStartEdit={() => {
            setEditingId(item.id);
            setEditTitle(item.title);
            setEditDescription(item.description ?? '');
          }}
          onCancelEdit={() => setEditingId(null)}
          onSaveEdit={() =>
            updateMutation.mutate({
              id: item.id,
              patch: { title: editTitle.trim(), description: editDescription.trim() || null },
            })
          }
          onStatus={(status) => updateMutation.mutate({ id: item.id, patch: { status } })}
          onDelete={() =>
            Alert.alert('Remove this work item?', item.title, [
              { text: 'Keep', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(item.id) },
            ])
          }
        />
      ))}
      {canManage ? (
        <View style={styles.addBox}>
          <TextInput
            style={styles.input}
            placeholder="Add a work item"
            placeholderTextColor="#897c98"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[styles.input, styles.notes]}
            placeholder="Details (optional)"
            placeholderTextColor="#897c98"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <TouchableOpacity
            style={[styles.addBtn, (!title.trim() || createMutation.isPending) && styles.disabled]}
            disabled={!title.trim() || createMutation.isPending}
            onPress={() => createMutation.mutate()}
          >
            <Text style={styles.addBtnText}>Add to works list</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

function WorkRow({
  item,
  editing,
  editTitle,
  editDescription,
  onEditTitle,
  onEditDescription,
  canManage,
  canDelete,
  canUpdateStatus,
  busy,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onStatus,
  onDelete,
}: {
  item: ProjectWorkItem;
  editing: boolean;
  editTitle: string;
  editDescription: string;
  onEditTitle: (value: string) => void;
  onEditDescription: (value: string) => void;
  canManage: boolean;
  canDelete: boolean;
  canUpdateStatus: boolean;
  busy: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onStatus: (status: ProjectWorkItemStatus) => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.item}>
      <View style={styles.itemTop}>
        <Text style={[styles.itemTitle, item.status === 'completed' && styles.done]}>{item.title}</Text>
        {item.variation_number ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.variation_number}</Text>
          </View>
        ) : null}
      </View>
      {item.description ? <Text style={styles.itemBody}>{item.description}</Text> : null}
      <Text style={styles.status}>{STATUS_LABEL[item.status]}</Text>
      {editing ? (
        <>
          <TextInput style={styles.input} value={editTitle} onChangeText={onEditTitle} />
          <TextInput style={[styles.input, styles.notes]} value={editDescription} onChangeText={onEditDescription} multiline />
          <View style={styles.row}>
            <TouchableOpacity style={styles.small} onPress={onSaveEdit} disabled={busy || !editTitle.trim()}>
              <Text style={styles.smallText}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ghost} onPress={onCancelEdit}>
              <Text style={styles.ghostText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : null}
      {canUpdateStatus ? (
        <View style={styles.row}>
          {(['pending', 'in_progress', 'completed'] as ProjectWorkItemStatus[]).map((status) => (
            <TouchableOpacity
              key={status}
              style={[styles.small, item.status === status && styles.smallOn]}
              disabled={busy || item.status === status}
              onPress={() => onStatus(status)}
            >
              <Text style={[styles.smallText, item.status === status && styles.smallTextOn]}>{STATUS_LABEL[status]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
      <View style={styles.row}>
        {canManage && !editing ? (
          <TouchableOpacity onPress={onStartEdit}>
            <Text style={styles.link}>Edit</Text>
          </TouchableOpacity>
        ) : null}
        {canDelete ? (
          <TouchableOpacity onPress={onDelete}>
            <Text style={styles.danger}>Delete</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e0d4ee',
    padding: 12,
  },
  heading: { color: '#4a026f', fontWeight: '800', fontSize: 16 },
  lead: { color: '#5c4a6e', fontSize: 12, marginTop: 4, marginBottom: 8, lineHeight: 17 },
  empty: { color: '#707173', fontSize: 13, lineHeight: 18 },
  item: { borderTopWidth: 1, borderTopColor: '#f0e8f6', paddingTop: 10, marginTop: 10 },
  itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemTitle: { flex: 1, color: '#1c1028', fontWeight: '700', fontSize: 14 },
  done: { textDecorationLine: 'line-through', color: '#707173' },
  itemBody: { color: '#444', fontSize: 13, marginTop: 4, lineHeight: 18 },
  status: { color: '#4a026f', fontSize: 12, fontWeight: '700', marginTop: 4 },
  badge: { backgroundColor: '#4a026f', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  small: { borderWidth: 1, borderColor: '#4a026f', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 8 },
  smallOn: { backgroundColor: '#4a026f' },
  smallText: { color: '#4a026f', fontSize: 12, fontWeight: '700' },
  smallTextOn: { color: '#fff' },
  input: {
    borderWidth: 1,
    borderColor: '#d9d0e3',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    backgroundColor: '#fff',
    color: '#1c1028',
  },
  notes: { minHeight: 64, textAlignVertical: 'top' },
  addBox: { marginTop: 12 },
  addBtn: { marginTop: 8, backgroundColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center' },
  addBtnText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.5 },
  link: { color: '#4a026f', fontWeight: '700', fontSize: 12 },
  danger: { color: '#8b1e3f', fontWeight: '700', fontSize: 12 },
  ghost: { paddingVertical: 6, paddingHorizontal: 8 },
  ghostText: { color: '#4a026f', fontWeight: '700' },
});
