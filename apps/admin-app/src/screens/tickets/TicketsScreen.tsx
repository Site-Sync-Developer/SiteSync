import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TICKET_TYPES,
  ticketStatusColor,
  ticketStatusLabel,
  ticketsService,
  useAuthContext,
  usersService,
} from '@sitesync/shared';
import type { StaffTicket, TicketStatus } from '@sitesync/shared';

const FILTERS: { id: 'all' | TicketStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'expiring', label: 'Due in 30 days' },
  { id: 'expired', label: 'Expired' },
  { id: 'valid', label: 'Valid' },
];

function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const data = (err as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export function TicketsScreen() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [editing, setEditing] = useState<StaffTicket | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [userId, setUserId] = useState('');
  const [ticketType, setTicketType] = useState<string>(TICKET_TYPES[0]);
  const [cardNumber, setCardNumber] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issuedAt, setIssuedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');

  const canRunCheck = user?.role === 'admin' || user?.role === 'superadmin';

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => ticketsService.list(),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersService.getAll(),
  });
  const staff = useMemo(
    () => users.filter((u) => u.role === 'staff' || u.role === 'supervisor'),
    [users]
  );

  const attention = tickets.filter((t) => t.status !== 'valid').length;
  const visible = filter === 'all' ? tickets : tickets.filter((t) => t.status === filter);

  const reset = () => {
    setEditing(null);
    setOpenForm(false);
    setUserId('');
    setTicketType(TICKET_TYPES[0]);
    setCardNumber('');
    setIssuer('');
    setIssuedAt('');
    setExpiresAt('');
    setNotes('');
  };

  const startEdit = (ticket: StaffTicket) => {
    setEditing(ticket);
    setOpenForm(true);
    setUserId(ticket.user_id);
    setTicketType(ticket.ticket_type);
    setCardNumber(ticket.card_number ?? '');
    setIssuer(ticket.issuer ?? '');
    setIssuedAt(ticket.issued_at ? ticket.issued_at.slice(0, 10) : '');
    setExpiresAt(ticket.expires_at.slice(0, 10));
    setNotes(ticket.notes ?? '');
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) throw new Error('Expiry must be YYYY-MM-DD');
      if (issuedAt && !/^\d{4}-\d{2}-\d{2}$/.test(issuedAt)) throw new Error('Issued date must be YYYY-MM-DD');
      const payload = {
        user_id: userId || undefined,
        ticket_type: ticketType,
        card_number: cardNumber.trim() || null,
        issuer: issuer.trim() || null,
        issued_at: issuedAt || null,
        expires_at: expiresAt,
        notes: notes.trim() || null,
      };
      if (editing) return ticketsService.update(editing.id, payload);
      if (!userId) throw new Error('Choose a person');
      return ticketsService.create(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tickets'] });
      reset();
    },
    onError: (err) => Alert.alert('Could not save ticket', errorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => ticketsService.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tickets'] }),
    onError: (err) => Alert.alert('Could not delete ticket', errorMessage(err)),
  });

  const check = useMutation({
    mutationFn: () => ticketsService.checkExpiry(),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['tickets'] });
      Alert.alert('Expiry check', `Checked ${result.checked} ticket(s). Sent ${result.alerts} alert(s).`);
    },
    onError: (err) => Alert.alert('Expiry check failed', errorMessage(err)),
  });

  const confirmDelete = (ticket: StaffTicket) => {
    const run = () => remove.mutate(ticket.id);
    const message = `Remove ${ticket.user_name ?? 'this'} ${ticket.ticket_type}?`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(message)) run();
      return;
    }
    Alert.alert('Delete ticket', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <Text style={styles.lead}>Soonest expiry first. Amber is within 30 days, red has already expired.</Text>
        <View style={[styles.count, attention === 0 && styles.countClear]}>
          <Text style={[styles.countText, attention === 0 && styles.countClearText]}>
            {attention} expiring or expired
          </Text>
        </View>
      </View>
      <View style={styles.filters}>
        {FILTERS.map((item) => {
          const on = item.id === filter;
          return (
            <Pressable key={item.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setFilter(item.id)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {canRunCheck ? (
        <Pressable style={styles.secondary} onPress={() => check.mutate()} disabled={check.isPending}>
          <Text style={styles.secondaryText}>{check.isPending ? 'Checking…' : 'Run expiry alerts now'}</Text>
        </Pressable>
      ) : null}

      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {!isLoading && visible.length === 0 ? <Text style={styles.empty}>No tickets in this view.</Text> : null}

      {visible.map((ticket) => (
        <View key={ticket.id} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{ticket.ticket_type}</Text>
              <Text style={styles.meta}>{ticket.user_name}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: ticketStatusColor(ticket.status) }]}>
              <Text style={styles.badgeText}>{ticketStatusLabel(ticket)}</Text>
            </View>
          </View>
          {ticket.card_number ? <Text style={styles.meta}>No. {ticket.card_number}</Text> : null}
          <Text style={styles.meta}>Expires {ticket.expires_at.slice(0, 10)}</Text>
          <View style={styles.row}>
            <Pressable onPress={() => startEdit(ticket)}><Text style={styles.link}>Edit</Text></Pressable>
            <Pressable onPress={() => confirmDelete(ticket)}><Text style={styles.danger}>Delete</Text></Pressable>
          </View>
        </View>
      ))}

      {!openForm ? (
        <Pressable style={styles.primary} onPress={() => setOpenForm(true)}>
          <Text style={styles.primaryText}>Add ticket or licence</Text>
        </Pressable>
      ) : (
        <View style={styles.form}>
          <Text style={styles.formTitle}>{editing ? 'Edit ticket' : 'New ticket'}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {staff.map((person) => {
              const on = person.id === userId;
              return (
                <Pressable key={person.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setUserId(person.id)}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{person.first_name} {person.last_name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.filters}>
            {TICKET_TYPES.map((type) => {
              const on = type === ticketType;
              return (
                <Pressable key={type} style={[styles.chip, on && styles.chipOn]} onPress={() => setTicketType(type)}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{type}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput style={styles.input} placeholder="Card number" placeholderTextColor="#9a8aa6" value={cardNumber} onChangeText={setCardNumber} />
          <TextInput style={styles.input} placeholder="Issuer" placeholderTextColor="#9a8aa6" value={issuer} onChangeText={setIssuer} />
          <TextInput style={styles.input} placeholder="Issued YYYY-MM-DD" placeholderTextColor="#9a8aa6" value={issuedAt} onChangeText={setIssuedAt} autoCapitalize="none" />
          <TextInput style={styles.input} placeholder="Expires YYYY-MM-DD" placeholderTextColor="#9a8aa6" value={expiresAt} onChangeText={setExpiresAt} autoCapitalize="none" />
          <TextInput style={[styles.input, styles.notes]} placeholder="Notes" placeholderTextColor="#9a8aa6" value={notes} onChangeText={setNotes} multiline />
          <View style={styles.row}>
            <Pressable onPress={reset}><Text style={styles.link}>Cancel</Text></Pressable>
            <Pressable style={styles.primaryInline} onPress={() => save.mutate()} disabled={save.isPending}>
              <Text style={styles.primaryText}>{save.isPending ? 'Saving…' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 48 },
  head: { marginBottom: 10 },
  lead: { color: '#5c5368', lineHeight: 20 },
  count: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#c62828', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  countClear: { backgroundColor: '#e8f5e9' },
  countText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  countClearText: { color: '#2e7d32' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderColor: '#d8c8e4', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#fff', marginRight: 8 },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: '#fff' },
  secondary: { borderWidth: 1, borderColor: '#4a026f', borderRadius: 8, padding: 10, alignItems: 'center', marginBottom: 12 },
  secondaryText: { color: '#4a026f', fontWeight: '700' },
  empty: { color: '#8a8096', marginBottom: 12 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#eadff3' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#4a026f' },
  meta: { color: '#707173', marginTop: 2 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  link: { color: '#4a026f', fontWeight: '700' },
  danger: { color: '#c62828', fontWeight: '700' },
  primary: { backgroundColor: '#4a026f', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 8 },
  primaryInline: { backgroundColor: '#4a026f', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  primaryText: { color: '#fff', fontWeight: '700' },
  form: { marginTop: 12, backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#eadff3' },
  formTitle: { fontWeight: '700', color: '#4a026f', marginBottom: 8, fontSize: 16 },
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
});
