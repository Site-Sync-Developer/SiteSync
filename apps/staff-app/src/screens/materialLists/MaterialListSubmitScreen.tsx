import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  Pressable,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import {
  MATERIAL_UNITS,
  materialListsService,
  projectsService,
  type MaterialListPriority,
} from '@sitesync/shared';
import type { StaffDashboardStackParamList } from '../../navigation/DashboardStack';

type ScreenRoute = RouteProp<StaffDashboardStackParamList, 'MaterialListSubmit'>;

interface DraftItem {
  key: string;
  name: string;
  quantity: string;
  unit: string;
  notes: string;
}

function blankItem(): DraftItem {
  return { key: `${Date.now()}-${Math.random()}`, name: '', quantity: '1', unit: 'each', notes: '' };
}

export function MaterialListSubmitScreen() {
  const navigation = useNavigation();
  const route = useRoute<ScreenRoute>();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const openProjects = useMemo(
    () => projects.filter((project) => !project.archived),
    [projects]
  );

  const [projectId, setProjectId] = useState(route.params?.projectId ?? '');
  const [items, setItems] = useState<DraftItem[]>([blankItem()]);
  const [priority, setPriority] = useState<MaterialListPriority>('normal');
  const [deliverChoice, setDeliverChoice] = useState<'today' | 'tomorrow' | 'date' | null>(null);
  const [deliverDate, setDeliverDate] = useState('');
  const [deliverPeriod, setDeliverPeriod] = useState<'AM' | 'PM' | null>(null);
  const [deliverTime, setDeliverTime] = useState('');
  const [notes, setNotes] = useState('');

  const selected = openProjects.find((project) => project.id === projectId) ?? null;

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!projectId) throw new Error('Select a job');
      const parsed = items
        .map((item) => ({
          name: item.name.trim(),
          quantity: Number(item.quantity),
          unit: item.unit.trim(),
          notes: item.notes.trim() || undefined,
        }))
        .filter((item) => item.name || item.notes);
      if (parsed.length === 0) throw new Error('Add at least one material');
      if (parsed.some((item) => !item.name || !item.unit || !Number.isFinite(item.quantity) || item.quantity <= 0)) {
        throw new Error('Each item needs a name, a unit, and a quantity greater than zero');
      }
      const delivery = buildDeliverBy(deliverChoice, deliverDate, deliverPeriod, deliverTime);
      return materialListsService.create({
        project_id: projectId,
        priority,
        needed_by: delivery.deliver_by,
        deliver_by: delivery.deliver_by,
        deliver_by_note: delivery.deliver_by_note,
        notes: notes.trim() || null,
        items: parsed,
      });
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['material-lists'] });
      const when =
        created.deliver_by_label && created.deliver_by_label !== 'Not set'
          ? ` Deliver by ${created.deliver_by_label}.`
          : '';
      Alert.alert(
        'Sent to Contracts Manager',
        `Your material list has been saved and sent.${when} The office can see it in the admin app straight away.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    },
    onError: (err: unknown) => {
      Alert.alert('Could not send', err instanceof Error ? err.message : 'Something went wrong');
    },
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>Send the materials this job needs. The Contracts Manager gets them immediately.</Text>

      <Text style={styles.section}>Job</Text>
      {openProjects.length === 0 ? (
        <Text style={styles.empty}>No jobs are available for you yet.</Text>
      ) : (
        openProjects.map((project) => {
          const on = project.id === projectId;
          const label = project.job_number ? `${project.job_number} — ${project.name}` : project.name;
          return (
            <Pressable
              key={project.id}
              style={[styles.jobChip, on && styles.jobChipOn]}
              onPress={() => setProjectId(project.id)}
            >
              <Text style={[styles.jobChipText, on && styles.jobChipTextOn]}>{label}</Text>
              {project.address ? <Text style={styles.jobAddress}>{project.address}</Text> : null}
            </Pressable>
          );
        })
      )}

      <Text style={styles.section}>Materials</Text>
      {items.map((item, index) => (
        <View key={item.key} style={styles.itemCard}>
          <View style={styles.itemHead}>
            <Text style={styles.itemTitle}>Item {index + 1}</Text>
            {items.length > 1 ? (
              <TouchableOpacity onPress={() => setItems((current) => current.filter((row) => row.key !== item.key))}>
                <Text style={styles.remove}>Remove</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TextInput
            style={styles.input}
            placeholder="Item name"
            placeholderTextColor="#897c98"
            value={item.name}
            onChangeText={(name) =>
              setItems((current) => current.map((row) => (row.key === item.key ? { ...row, name } : row)))
            }
          />
          <TextInput
            style={styles.input}
            placeholder="Quantity"
            placeholderTextColor="#897c98"
            keyboardType="decimal-pad"
            value={item.quantity}
            onChangeText={(quantity) =>
              setItems((current) => current.map((row) => (row.key === item.key ? { ...row, quantity } : row)))
            }
          />
          <View style={styles.units}>
            {MATERIAL_UNITS.map((unit) => {
              const on = item.unit === unit;
              return (
                <Pressable
                  key={unit}
                  style={[styles.unitChip, on && styles.unitChipOn]}
                  onPress={() =>
                    setItems((current) => current.map((row) => (row.key === item.key ? { ...row, unit } : row)))
                  }
                >
                  <Text style={[styles.unitText, on && styles.unitTextOn]}>{unit}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            style={styles.input}
            placeholder="Note (optional)"
            placeholderTextColor="#897c98"
            value={item.notes}
            onChangeText={(itemNotes) =>
              setItems((current) => current.map((row) => (row.key === item.key ? { ...row, notes: itemNotes } : row)))
            }
          />
        </View>
      ))}
      <TouchableOpacity style={styles.secondaryBtn} onPress={() => setItems((current) => [...current, blankItem()])}>
        <Text style={styles.secondaryBtnText}>Add another item</Text>
      </TouchableOpacity>

      <View style={styles.deliverCard}>
        <Text style={styles.deliverTitle}>Deliver by</Text>
        <Text style={styles.deliverHelp}>When should these materials be on site?</Text>
        <View style={styles.priorityRow}>
          <Pressable
            style={[styles.priorityChip, deliverChoice === 'today' && styles.priorityChipOn]}
            onPress={() => setDeliverChoice('today')}
          >
            <Text style={[styles.priorityText, deliverChoice === 'today' && styles.priorityTextOn]}>Today</Text>
          </Pressable>
          <Pressable
            style={[styles.priorityChip, deliverChoice === 'tomorrow' && styles.priorityChipOn]}
            onPress={() => setDeliverChoice('tomorrow')}
          >
            <Text style={[styles.priorityText, deliverChoice === 'tomorrow' && styles.priorityTextOn]}>Tomorrow</Text>
          </Pressable>
          <Pressable
            style={[styles.priorityChip, deliverChoice === 'date' && styles.priorityChipOn]}
            onPress={() => setDeliverChoice('date')}
          >
            <Text style={[styles.priorityText, deliverChoice === 'date' && styles.priorityTextOn]}>Pick date</Text>
          </Pressable>
        </View>
        {deliverChoice === 'date' ? (
          <TextInput
            style={styles.input}
            placeholder="Date YYYY-MM-DD"
            placeholderTextColor="#897c98"
            value={deliverDate}
            onChangeText={setDeliverDate}
            autoCapitalize="none"
          />
        ) : null}
        <Text style={styles.deliverSub}>Time (optional)</Text>
        <View style={styles.priorityRow}>
          <Pressable
            style={[styles.priorityChip, deliverPeriod === 'AM' && !deliverTime.trim() && styles.priorityChipOn]}
            onPress={() => {
              setDeliverPeriod(deliverPeriod === 'AM' ? null : 'AM');
              setDeliverTime('');
            }}
          >
            <Text style={[styles.priorityText, deliverPeriod === 'AM' && !deliverTime.trim() && styles.priorityTextOn]}>
              AM
            </Text>
          </Pressable>
          <Pressable
            style={[styles.priorityChip, deliverPeriod === 'PM' && !deliverTime.trim() && styles.priorityChipOn]}
            onPress={() => {
              setDeliverPeriod(deliverPeriod === 'PM' ? null : 'PM');
              setDeliverTime('');
            }}
          >
            <Text style={[styles.priorityText, deliverPeriod === 'PM' && !deliverTime.trim() && styles.priorityTextOn]}>
              PM
            </Text>
          </Pressable>
        </View>
        <TextInput
          style={styles.input}
          placeholder="Or a time, e.g. 14:30"
          placeholderTextColor="#897c98"
          value={deliverTime}
          onChangeText={(value) => {
            setDeliverTime(value);
            if (value.trim()) setDeliverPeriod(null);
          }}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
        />
        <Text style={styles.deliverPreview}>{deliverPreview(deliverChoice, deliverDate, deliverPeriod, deliverTime)}</Text>
      </View>

      <Text style={styles.section}>Priority</Text>
      <View style={styles.priorityRow}>
        {(['normal', 'urgent'] as const).map((value) => {
          const on = priority === value;
          return (
            <Pressable
              key={value}
              style={[styles.priorityChip, on && styles.priorityChipOn, value === 'urgent' && on && styles.urgentOn]}
              onPress={() => setPriority(value)}
            >
              <Text style={[styles.priorityText, on && styles.priorityTextOn]}>
                {value === 'urgent' ? 'Urgent' : 'Normal'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section}>Notes for the Contracts Manager</Text>
      <TextInput
        style={[styles.input, styles.notes]}
        placeholder="Access, specification, or anything else they should know"
        placeholderTextColor="#897c98"
        value={notes}
        onChangeText={setNotes}
        multiline
      />

      <TouchableOpacity
        style={[styles.button, (submitMutation.isPending || !selected) && styles.buttonDisabled]}
        onPress={() => submitMutation.mutate()}
        disabled={submitMutation.isPending || !selected}
      >
        {submitMutation.isPending ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Send to Contracts Manager</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 48 },
  lead: { fontSize: 14, color: '#5c5168', marginBottom: 8, lineHeight: 20 },
  section: { fontSize: 14, fontWeight: '700', color: '#4a026f', marginTop: 18, marginBottom: 8 },
  empty: { color: '#707173', fontSize: 13 },
  jobChip: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  jobChipOn: { borderColor: '#4a026f', backgroundColor: '#f6f0fa' },
  jobChipText: { color: '#333', fontWeight: '600' },
  jobChipTextOn: { color: '#4a026f' },
  jobAddress: { color: '#707173', fontSize: 12, marginTop: 4 },
  itemCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#eee',
  },
  itemHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  itemTitle: { fontWeight: '700', color: '#4a026f' },
  remove: { color: '#b71c1c', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#fff',
    marginBottom: 8,
    color: '#222',
  },
  notes: { minHeight: 90, textAlignVertical: 'top' },
  units: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  unitChip: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginRight: 6,
    marginBottom: 6,
    backgroundColor: '#fff',
  },
  unitChipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  unitText: { color: '#5c5168', fontSize: 12, fontWeight: '600' },
  unitTextOn: { color: '#fff' },
  secondaryBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryBtnText: { color: '#4a026f', fontWeight: '700' },
  priorityRow: { flexDirection: 'row' },
  priorityChip: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 8,
    backgroundColor: '#fff',
  },
  priorityChipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  urgentOn: { backgroundColor: '#b71c1c', borderColor: '#b71c1c' },
  priorityText: { color: '#4a026f', fontWeight: '700' },
  priorityTextOn: { color: '#fff' },
  button: {
    backgroundColor: '#4a026f',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  deliverCard: {
    marginTop: 18,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4a026f',
    padding: 14,
  },
  deliverTitle: { fontSize: 18, fontWeight: '800', color: '#4a026f' },
  deliverHelp: { color: '#5c5168', fontSize: 13, marginTop: 4, marginBottom: 10 },
  deliverSub: { fontSize: 13, fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  deliverPreview: { color: '#2b1f39', fontWeight: '700', marginTop: 4 },
});

function localISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function chosenDay(
  choice: 'today' | 'tomorrow' | 'date' | null,
  deliverDate: string
): string | null {
  if (choice === 'today') return localISODate(new Date());
  if (choice === 'tomorrow') {
    const next = new Date();
    next.setDate(next.getDate() + 1);
    return localISODate(next);
  }
  if (choice === 'date') {
    const trimmed = deliverDate.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
  }
  return null;
}

function buildDeliverBy(
  choice: 'today' | 'tomorrow' | 'date' | null,
  deliverDate: string,
  period: 'AM' | 'PM' | null,
  time: string
): { deliver_by: string | null; deliver_by_note: string | null } {
  const day = chosenDay(choice, deliverDate);
  const clock = time.trim();
  const note = clock || period;
  if (!day && !note) return { deliver_by: null, deliver_by_note: null };
  if (!day) throw new Error('Choose Today, Tomorrow, or a date like 2026-04-15');
  let hours = 12;
  let minutes = 0;
  if (clock) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
    if (!match) throw new Error('Time must look like 14:30');
    hours = Number(match[1]);
    minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) throw new Error('Time must look like 14:30');
  } else if (period === 'AM') {
    hours = 8;
  } else if (period === 'PM') {
    hours = 13;
  }
  const [year, month, date] = day.split('-').map(Number);
  const when = new Date(year, month - 1, date, hours, minutes, 0, 0);
  if (Number.isNaN(when.getTime())) throw new Error('Deliver by is not a valid date');
  return { deliver_by: when.toISOString(), deliver_by_note: note };
}

function deliverPreview(
  choice: 'today' | 'tomorrow' | 'date' | null,
  deliverDate: string,
  period: 'AM' | 'PM' | null,
  time: string
): string {
  try {
    const delivery = buildDeliverBy(choice, deliverDate, period, time);
    if (!delivery.deliver_by) {
      return choice === 'date' ? 'Pick a date (YYYY-MM-DD)' : 'No deliver-by date yet';
    }
    const when = new Date(delivery.deliver_by);
    const day = when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    return delivery.deliver_by_note ? `Deliver by ${day}, ${delivery.deliver_by_note}` : `Deliver by ${day}`;
  } catch {
    return 'Enter a valid deliver-by date';
  }
}
