import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TICKET_TYPES, ticketStatusColor, ticketStatusLabel, ticketsService, useAuthContext } from '@sitesync/shared';
import type { StaffTicket } from '@sitesync/shared';

function Badge({ ticket }: { ticket: StaffTicket }) {
  const color = ticketStatusColor(ticket.status);
  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      <Text style={styles.badgeText}>{ticketStatusLabel(ticket)}</Text>
    </View>
  );
}

export function MyTicketsScreen() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<StaffTicket | null>(null);
  const [ticketType, setTicketType] = useState<string>(TICKET_TYPES[0]);
  const [cardNumber, setCardNumber] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issuedAt, setIssuedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['tickets', 'mine', user?.id],
    queryFn: () => ticketsService.list({ user_id: user!.id }),
    enabled: Boolean(user?.id),
  });

  const resetForm = () => {
    setEditing(null);
    setTicketType(TICKET_TYPES[0]);
    setCardNumber('');
    setIssuer('');
    setIssuedAt('');
    setExpiresAt('');
    setNotes('');
    setOpenForm(false);
  };

  const startEdit = (ticket: StaffTicket) => {
    setEditing(ticket);
    setTicketType(ticket.ticket_type);
    setCardNumber(ticket.card_number ?? '');
    setIssuer(ticket.issuer ?? '');
    setIssuedAt(ticket.issued_at ? ticket.issued_at.slice(0, 10) : '');
    setExpiresAt(ticket.expires_at.slice(0, 10));
    setNotes(ticket.notes ?? '');
    setOpenForm(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) throw new Error('Expiry must be YYYY-MM-DD');
      if (issuedAt && !/^\d{4}-\d{2}-\d{2}$/.test(issuedAt)) throw new Error('Issued date must be YYYY-MM-DD');
      const payload = {
        ticket_type: ticketType,
        card_number: cardNumber.trim() || null,
        issuer: issuer.trim() || null,
        issued_at: issuedAt || null,
        expires_at: expiresAt,
        notes: notes.trim() || null,
      };
      if (editing) return ticketsService.update(editing.id, payload);
      return ticketsService.create(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tickets'] });
      resetForm();
    },
    onError: (err: unknown) => {
      Alert.alert('Could not save ticket', err instanceof Error ? err.message : 'Try again');
    },
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>CSCS, CPCS, driving licence and other cards. Green is more than 30 days, amber is due within 30 days, red has expired.</Text>

      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {!isLoading && tickets.length === 0 ? <Text style={styles.empty}>No tickets on file yet.</Text> : null}

      {tickets.map((ticket) => (
        <Pressable key={ticket.id} style={styles.card} onPress={() => startEdit(ticket)}>
          <View style={styles.cardTop}>
            <Text style={styles.cardTitle}>{ticket.ticket_type}</Text>
            <Badge ticket={ticket} />
          </View>
          {ticket.card_number ? <Text style={styles.meta}>No. {ticket.card_number}</Text> : null}
          {ticket.issuer ? <Text style={styles.meta}>{ticket.issuer}</Text> : null}
          <Text style={styles.meta}>Expires {ticket.expires_at.slice(0, 10)}</Text>
        </Pressable>
      ))}

      {!openForm ? (
        <Pressable style={styles.add} onPress={() => setOpenForm(true)}>
          <Text style={styles.addText}>Add ticket or licence</Text>
        </Pressable>
      ) : (
        <View style={styles.form}>
          <Text style={styles.formTitle}>{editing ? 'Edit ticket' : 'New ticket'}</Text>
          <View style={styles.types}>
            {TICKET_TYPES.map((type) => {
              const on = type === ticketType;
              return (
                <Pressable key={type} style={[styles.typeChip, on && styles.typeChipOn]} onPress={() => setTicketType(type)}>
                  <Text style={[styles.typeText, on && styles.typeTextOn]}>{type}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput style={styles.input} placeholder="Card number" placeholderTextColor="#9a8aa6" value={cardNumber} onChangeText={setCardNumber} />
          <TextInput style={styles.input} placeholder="Issuer" placeholderTextColor="#9a8aa6" value={issuer} onChangeText={setIssuer} />
          <TextInput style={styles.input} placeholder="Issued YYYY-MM-DD" placeholderTextColor="#9a8aa6" value={issuedAt} onChangeText={setIssuedAt} autoCapitalize="none" />
          <TextInput style={styles.input} placeholder="Expires YYYY-MM-DD" placeholderTextColor="#9a8aa6" value={expiresAt} onChangeText={setExpiresAt} autoCapitalize="none" />
          <TextInput style={[styles.input, styles.notes]} placeholder="Notes" placeholderTextColor="#9a8aa6" value={notes} onChangeText={setNotes} multiline />
          <View style={styles.formActions}>
            <Pressable onPress={resetForm}><Text style={styles.cancel}>Cancel</Text></Pressable>
            <Pressable style={styles.save} onPress={() => save.mutate()} disabled={save.isPending}>
              <Text style={styles.saveText}>{save.isPending ? 'Saving…' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

/** Compact profile section. */
export function MyTicketsPreview({ onManage }: { onManage: () => void }) {
  const { user } = useAuthContext();
  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['tickets', 'mine', user?.id],
    queryFn: () => ticketsService.list({ user_id: user!.id }),
    enabled: Boolean(user?.id),
  });
  const attention = tickets.filter((t) => t.status !== 'valid').length;

  return (
    <View style={styles.preview}>
      <View style={styles.previewHead}>
        <Text style={styles.previewTitle}>My Tickets & Licences</Text>
        {attention > 0 ? (
          <View style={styles.count}>
            <Text style={styles.countText}>{attention}</Text>
          </View>
        ) : null}
      </View>
      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {!isLoading && tickets.length === 0 ? <Text style={styles.empty}>No CSCS, CPCS or licence cards yet.</Text> : null}
      {tickets.slice(0, 4).map((ticket) => (
        <View key={ticket.id} style={styles.previewRow}>
          <Text style={styles.previewName}>{ticket.ticket_type}</Text>
          <Badge ticket={ticket} />
        </View>
      ))}
      <Pressable onPress={onManage}>
        <Text style={styles.manage}>{tickets.length ? 'View and add tickets' : 'Add a ticket'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  lead: { color: '#5c5368', lineHeight: 20, marginBottom: 16 },
  empty: { color: '#8a8096', marginBottom: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#eadff3',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#4a026f' },
  meta: { color: '#707173', marginTop: 4 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  add: { marginTop: 8, backgroundColor: '#4a026f', borderRadius: 10, padding: 14, alignItems: 'center' },
  addText: { color: '#fff', fontWeight: '700' },
  form: { marginTop: 8, backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#eadff3' },
  formTitle: { fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  typeChip: { borderWidth: 1, borderColor: '#d8c8e4', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  typeChipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  typeText: { color: '#4a026f', fontSize: 12, fontWeight: '600' },
  typeTextOn: { color: '#fff' },
  input: {
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 8,
    color: '#2b1f39',
  },
  notes: { minHeight: 70, textAlignVertical: 'top' },
  formActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  cancel: { color: '#5c5368', fontWeight: '600' },
  save: { backgroundColor: '#4a026f', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  saveText: { color: '#fff', fontWeight: '700' },
  preview: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  previewTitle: { fontSize: 16, fontWeight: '700', color: '#4a026f' },
  count: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#c62828', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  previewName: { color: '#333', fontWeight: '600' },
  manage: { color: '#4a026f', fontWeight: '700', marginTop: 4 },
});
