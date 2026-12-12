import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fleetService, useAuthContext, useCompanyContext, vehiclesService } from '@sitesync/shared';
import type { FleetIntegration, FleetLiveVehicle, FleetMovement, Vehicle } from '@sitesync/shared';

type Tab = 'live' | 'fuel';

function errorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { error?: string } }; message?: string };
  return err.response?.data?.error || err.message || fallback;
}

function personName(person?: { first_name: string; last_name: string } | null): string {
  if (!person) return 'No driver logged';
  const name = `${person.first_name} ${person.last_name}`.trim();
  return name || 'No driver logged';
}

function formatWhen(iso?: string): string {
  if (!iso) return 'No fix yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No fix yet';
  return date.toLocaleString();
}

function gbp(pence: number): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
}

function movementLabel(movement: FleetMovement): string {
  if (movement === 'moving') return 'Online · Moving';
  if (movement === 'parked') return 'Online · Parked';
  return 'Offline';
}

function providerLabel(provider: string): string {
  if (provider === 'quartix') return 'Quartix';
  if (provider === 'ram_tracking') return 'RAM Tracking';
  if (provider === 'generic_webhook') return 'GPS feed';
  return 'No tracker';
}

function poundsToPence(value: string): number | null {
  const cleaned = value.trim().replace(/£/g, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

function openMaps(latitude: number, longitude: number) {
  const url = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  void Linking.openURL(url);
}

export function FleetLiveScreen() {
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const companyReady = user?.role !== 'superadmin' || Boolean(activeCompanyId);
  const [tab, setTab] = useState<Tab>('live');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [csv, setCsv] = useState('');
  const [importNote, setImportNote] = useState('');
  const [manual, setManual] = useState({
    vehicleId: '',
    card: '',
    station: '',
    litres: '',
    gross: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const liveKey = ['fleet-tracking', 'live', activeCompanyId ?? 'active'] as const;
  const fuelKey = ['fleet-fuel', activeCompanyId ?? 'active'] as const;
  const integrationKey = ['fleet-integrations', activeCompanyId ?? 'active'] as const;

  const live = useQuery({
    queryKey: liveKey,
    queryFn: () => fleetService.live(),
    enabled: companyReady,
    refetchInterval: 20_000,
  });
  const directory = useQuery({
    queryKey: ['vehicles', activeCompanyId ?? 'active'],
    queryFn: () => vehiclesService.list(),
    enabled: companyReady,
  });
  const fuel = useQuery({
    queryKey: fuelKey,
    queryFn: () => fleetService.fuelTransactions(),
    enabled: companyReady && tab === 'fuel',
  });
  const integrations = useQuery({
    queryKey: integrationKey,
    queryFn: () => fleetService.integrations(),
    enabled: companyReady && isAdmin,
  });

  const selected = live.data?.vehicles.find((vehicle) => vehicle.id === selectedId) ?? null;
  const history = useQuery({
    queryKey: ['fleet-tracking', 'history', selectedId],
    queryFn: () => fleetService.history(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['fleet-tracking'] });
    await queryClient.invalidateQueries({ queryKey: ['fleet-fuel'] });
    await queryClient.invalidateQueries({ queryKey: ['fleet-integrations'] });
  };

  const sync = useMutation({
    mutationFn: () => fleetService.sync(),
    onSuccess: async (result) => {
      await refresh();
      const lines = result.results.map((item) => `${item.provider}: ${item.message}`).join('\n\n');
      Alert.alert('Tracker sync', lines || 'Sync finished.');
    },
    onError: (error: unknown) => Alert.alert('Sync failed', errorMessage(error, 'Could not sync trackers')),
  });

  const importCsv = useMutation({
    mutationFn: (text: string) => fleetService.importFuelCsv(text),
    onSuccess: async (result) => {
      setImportNote(`Imported ${result.imported}, skipped ${result.skipped}, unmatched ${result.unmatched}.`);
      setCsv('');
      await queryClient.invalidateQueries({ queryKey: ['fleet-fuel'] });
    },
    onError: (error: unknown) => Alert.alert('Import failed', errorMessage(error, 'Could not import the CSV')),
  });

  const addFuel = useMutation({
    mutationFn: () => {
      const gross = poundsToPence(manual.gross);
      if (!manual.vehicleId) throw new Error('Choose a vehicle');
      if (!manual.card.trim()) throw new Error('Enter the fuel card ref');
      if (gross == null) throw new Error('Enter the gross amount in pounds');
      const litres = manual.litres.trim() ? Number(manual.litres) : null;
      if (litres != null && (!Number.isFinite(litres) || litres < 0)) throw new Error('Litres must be a number');
      return fleetService.createFuelTransaction({
        vehicle_id: manual.vehicleId,
        card_number: manual.card.trim(),
        transaction_date: `${manual.date}T12:00:00.000Z`,
        station_name: manual.station.trim() || null,
        litres,
        net_amount_pence: gross,
        gross_amount_pence: gross,
        provider: 'manual',
      });
    },
    onSuccess: async () => {
      setManual((current) => ({ ...current, station: '', litres: '', gross: '' }));
      await queryClient.invalidateQueries({ queryKey: ['fleet-fuel'] });
    },
    onError: (error: unknown) => Alert.alert('Could not save fuel', errorMessage(error, 'Could not save the transaction')),
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={live.isRefetching} onRefresh={() => void refresh()} />}
    >
      <Text style={styles.header}>Live tracking & fuel</Text>
      <Text style={styles.subheader}>
        Where the vans are, and what the Esso cards have spent. Tracker feeds stay ready until the provider credentials arrive.
      </Text>
      <View style={styles.tabs}>
        <Pressable style={[styles.tab, tab === 'live' && styles.tabOn]} onPress={() => setTab('live')}>
          <Text style={[styles.tabText, tab === 'live' && styles.tabTextOn]}>Live tracking</Text>
        </Pressable>
        <Pressable style={[styles.tab, tab === 'fuel' && styles.tabOn]} onPress={() => setTab('fuel')}>
          <Text style={[styles.tabText, tab === 'fuel' && styles.tabTextOn]}>Fuel spend</Text>
        </Pressable>
      </View>

      {tab === 'live' && selected ? (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>{selected.registration}</Text>
          <Text style={styles.meta}>
            {movementLabel(selected.movement)} · {personName(selected.assigned_user)}
          </Text>
          <Text style={styles.meta}>
            {selected.last_location_label ||
              (selected.last_latitude != null && selected.last_longitude != null
                ? `${selected.last_latitude.toFixed(5)}, ${selected.last_longitude.toFixed(5)}`
                : 'No coordinates yet')}
          </Text>
          <Text style={styles.meta}>{formatWhen(selected.last_location_at)}</Text>
          {selected.last_latitude != null && selected.last_longitude != null ? (
            <Pressable
              style={styles.linkBtn}
              onPress={() => openMaps(selected.last_latitude as number, selected.last_longitude as number)}
            >
              <Text style={styles.linkText}>Open in maps</Text>
            </Pressable>
          ) : null}
          <Text style={styles.section}>Recent trail</Text>
          {history.isLoading ? <ActivityIndicator color="#4a026f" /> : null}
          {(history.data?.pings ?? [])
            .slice(-12)
            .reverse()
            .map((ping) => (
              <Pressable key={ping.id} onPress={() => openMaps(ping.latitude, ping.longitude)}>
                <Text style={styles.trail}>
                  {formatWhen(ping.recorded_at)} · {ping.latitude.toFixed(5)}, {ping.longitude.toFixed(5)}
                  {ping.speed_mph != null ? ` · ${ping.speed_mph} mph` : ''}
                </Text>
              </Pressable>
            ))}
          {history.data && history.data.pings.length === 0 ? (
            <Text style={styles.meta}>No GPS pings in the last 7 days.</Text>
          ) : null}
          <Pressable onPress={() => setSelectedId(null)}>
            <Text style={styles.linkText}>Close</Text>
          </Pressable>
        </View>
      ) : null}

      {tab === 'live' ? (
        <LiveTab
          loading={live.isLoading}
          error={live.isError ? errorMessage(live.error, 'Could not load the fleet') : ''}
          vehicles={live.data?.vehicles ?? []}
          asOf={live.data?.as_of}
          isAdmin={isAdmin}
          syncing={sync.isPending}
          onSync={() => sync.mutate()}
          onSelect={setSelectedId}
        />
      ) : (
        <FuelTab
          loading={fuel.isLoading}
          error={fuel.isError ? errorMessage(fuel.error, 'Could not load fuel transactions') : ''}
          totals={fuel.data?.totals}
          transactions={fuel.data?.transactions ?? []}
          integrations={integrations.data ?? []}
          showIntegrations={isAdmin}
          directory={directory.data ?? []}
          isAdmin={isAdmin}
          csv={csv}
          importNote={importNote}
          importing={importCsv.isPending}
          manual={manual}
          saving={addFuel.isPending}
          onCsv={setCsv}
          onImport={() => importCsv.mutate(csv)}
          onManual={setManual}
          onSave={() => addFuel.mutate()}
          onPickVehicle={(vehicle) =>
            setManual((current) => ({
              ...current,
              vehicleId: vehicle.id,
              card: current.card || vehicle.fuel_card_number || '',
            }))
          }
        />
      )}

    </ScrollView>
  );
}

function LiveTab(props: {
  loading: boolean;
  error: string;
  vehicles: FleetLiveVehicle[];
  asOf?: string;
  isAdmin: boolean;
  syncing: boolean;
  onSync: () => void;
  onSelect: (id: string) => void;
}) {
  if (props.loading) return <ActivityIndicator color="#4a026f" style={{ marginTop: 24 }} />;
  if (props.error) return <Text style={styles.error}>{props.error}</Text>;
  return (
    <View>
      <Text style={styles.meta}>Updated {formatWhen(props.asOf)}</Text>
      {props.isAdmin ? (
        <Pressable style={styles.secondary} disabled={props.syncing} onPress={props.onSync}>
          <Text style={styles.secondaryText}>{props.syncing ? 'Syncing…' : 'Sync trackers'}</Text>
        </Pressable>
      ) : null}
      {props.vehicles.length === 0 ? <Text style={styles.empty}>No active vehicles yet.</Text> : null}
      {props.vehicles.map((vehicle) => (
        <Pressable key={vehicle.id} style={styles.card} onPress={() => props.onSelect(vehicle.id)}>
          <View style={styles.cardTop}>
            <Text style={styles.reg}>{vehicle.registration}</Text>
            <View style={[styles.pill, pillStyle(vehicle.movement)]}>
              <Text style={styles.pillText}>{movementLabel(vehicle.movement)}</Text>
            </View>
          </View>
          <Text style={styles.meta}>{personName(vehicle.assigned_user)}</Text>
          <Text style={styles.meta}>
            {vehicle.last_location_label ||
              (vehicle.last_latitude != null && vehicle.last_longitude != null
                ? `${vehicle.last_latitude.toFixed(5)}, ${vehicle.last_longitude.toFixed(5)}`
                : 'Waiting for a first fix')}
          </Text>
          <Text style={styles.meta}>{formatWhen(vehicle.last_location_at)}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{providerLabel(vehicle.tracker_provider)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function FuelTab(props: {
  loading: boolean;
  error: string;
  totals?: { count: number; litres: number; net_amount_pence: number; vat_amount_pence: number; gross_amount_pence: number };
  transactions: {
    id: string;
    registration?: string;
    card_number: string;
    station_name?: string;
    fuel_type?: string;
    litres?: number;
    gross_amount_pence: number;
    transaction_date: string;
    provider: string;
  }[];
  integrations: FleetIntegration[];
  showIntegrations: boolean;
  directory: Vehicle[];
  isAdmin: boolean;
  csv: string;
  importNote: string;
  importing: boolean;
  manual: { vehicleId: string; card: string; station: string; litres: string; gross: string; date: string };
  saving: boolean;
  onCsv: (value: string) => void;
  onImport: () => void;
  onManual: React.Dispatch<React.SetStateAction<FuelTabPropsManual>>;
  onSave: () => void;
  onPickVehicle: (vehicle: Vehicle) => void;
}) {
  return (
    <View>
      {props.showIntegrations
        ? props.integrations.map((item) => (
            <View
              key={item.provider}
              style={[styles.banner, item.status_label === 'Ready to connect' ? styles.bannerWait : styles.bannerOk]}
            >
              <Text style={styles.bannerTitle}>
                {item.label} · {item.status_label}
              </Text>
              <Text style={styles.bannerBody}>{item.message}</Text>
              {item.last_sync_at ? (
                <Text style={styles.meta}>
                  Last sync {formatWhen(item.last_sync_at)}
                  {item.last_sync_status ? ` · ${item.last_sync_status}` : ''}
                </Text>
              ) : null}
              {item.last_sync_error ? <Text style={styles.error}>{item.last_sync_error}</Text> : null}
            </View>
          ))
        : null}
      {props.loading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 12 }} /> : null}
      {props.error ? <Text style={styles.error}>{props.error}</Text> : null}
      {props.totals ? (
        <View style={styles.card}>
          <Text style={styles.section}>Total fuel spend</Text>
          <Text style={styles.spend}>{gbp(props.totals.gross_amount_pence)}</Text>
          <Text style={styles.meta}>
            Net {gbp(props.totals.net_amount_pence)} · VAT {gbp(props.totals.vat_amount_pence)} ·{' '}
            {props.totals.litres.toFixed(1)} litres · {props.totals.count} transactions
          </Text>
        </View>
      ) : null}
      {props.transactions.map((row) => (
        <View key={row.id} style={styles.card}>
          <Text style={styles.reg}>{row.registration || 'Unmatched vehicle'}</Text>
          <Text style={styles.meta}>
            {formatWhen(row.transaction_date)} · {row.station_name || 'Station not named'}
          </Text>
          <Text style={styles.meta}>
            {gbp(row.gross_amount_pence)}
            {row.litres != null ? ` · ${row.litres} L` : ''}
            {row.fuel_type ? ` · ${row.fuel_type}` : ''}
          </Text>
          <Text style={styles.meta}>Card {row.card_number}</Text>
        </View>
      ))}
      {props.isAdmin ? (
        <View style={styles.card}>
          <Text style={styles.section}>Import WEX / Esso CSV</Text>
          <TextInput
            style={[styles.input, styles.inputMulti]}
            value={props.csv}
            onChangeText={props.onCsv}
            placeholder="Paste the card statement CSV"
            placeholderTextColor="#8c8c8c"
            multiline
          />
          <Pressable style={styles.primary} disabled={props.importing || !props.csv.trim()} onPress={props.onImport}>
            <Text style={styles.primaryText}>{props.importing ? 'Importing…' : 'Import CSV'}</Text>
          </Pressable>
          {props.importNote ? <Text style={styles.meta}>{props.importNote}</Text> : null}
          <Text style={styles.section}>Add one transaction</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.picks}>
            {props.directory.map((vehicle) => (
              <Pressable
                key={vehicle.id}
                style={[styles.pick, props.manual.vehicleId === vehicle.id && styles.pickOn]}
                onPress={() => props.onPickVehicle(vehicle)}
              >
                <Text style={styles.pickText}>{vehicle.registration}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <TextInput style={styles.input} value={props.manual.card} onChangeText={(card) => props.onManual((current) => ({ ...current, card }))} placeholder="Fuel card ref" placeholderTextColor="#8c8c8c" />
          <TextInput style={styles.input} value={props.manual.station} onChangeText={(station) => props.onManual((current) => ({ ...current, station }))} placeholder="Station" placeholderTextColor="#8c8c8c" />
          <TextInput style={styles.input} value={props.manual.litres} onChangeText={(litres) => props.onManual((current) => ({ ...current, litres }))} placeholder="Litres" placeholderTextColor="#8c8c8c" keyboardType="decimal-pad" />
          <TextInput style={styles.input} value={props.manual.gross} onChangeText={(gross) => props.onManual((current) => ({ ...current, gross }))} placeholder="Gross pounds" placeholderTextColor="#8c8c8c" keyboardType="decimal-pad" />
          <TextInput style={styles.input} value={props.manual.date} onChangeText={(date) => props.onManual((current) => ({ ...current, date }))} placeholder="YYYY-MM-DD" placeholderTextColor="#8c8c8c" />
          <Pressable style={styles.primary} disabled={props.saving} onPress={props.onSave}>
            <Text style={styles.primaryText}>{props.saving ? 'Saving…' : 'Save transaction'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

type FuelTabPropsManual = {
  vehicleId: string;
  card: string;
  station: string;
  litres: string;
  gross: string;
  date: string;
};

function pillStyle(movement: FleetMovement) {
  if (movement === 'moving') return styles.pillMoving;
  if (movement === 'parked') return styles.pillParked;
  return styles.pillOffline;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#d8cfe5' },
  content: { padding: 16, paddingBottom: 40 },
  header: { fontSize: 28, fontWeight: '700', color: '#161616' },
  subheader: { fontSize: 14, color: '#6f6f78', marginTop: 4, marginBottom: 14 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { borderRadius: 10, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8 },
  tabOn: { backgroundColor: '#4a026f' },
  tabText: { color: '#4a026f', fontWeight: '700' },
  tabTextOn: { color: '#fff' },
  card: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' },
  reg: { fontSize: 20, fontWeight: '800', color: '#3d0a5c' },
  meta: { fontSize: 13, color: '#5c4a6e', marginTop: 4 },
  section: { marginTop: 8, fontSize: 13, fontWeight: '800', color: '#4a026f', textTransform: 'uppercase' },
  spend: { fontSize: 28, fontWeight: '800', color: '#3d0a5c', marginTop: 4 },
  pill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: '700', color: '#1a1a1a' },
  pillMoving: { backgroundColor: '#c8e6c9' },
  pillParked: { backgroundColor: '#ffe0b2' },
  pillOffline: { backgroundColor: '#ececf2' },
  badge: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#f3e8f8', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: '#4a026f', fontWeight: '700', fontSize: 12 },
  banner: { borderRadius: 12, padding: 12, marginBottom: 10 },
  bannerWait: { backgroundColor: '#fff4e5' },
  bannerOk: { backgroundColor: '#e8f5e9' },
  bannerTitle: { fontWeight: '800', color: '#3d0a5c' },
  bannerBody: { marginTop: 4, color: '#3d3148', lineHeight: 20 },
  error: { color: '#c62828', marginTop: 6 },
  empty: { textAlign: 'center', color: '#7a7a84', marginTop: 24 },
  secondary: {
    alignSelf: 'flex-start',
    marginTop: 8,
    marginBottom: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#4a026f',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryText: { color: '#4a026f', fontWeight: '700' },
  primary: { marginTop: 10, backgroundColor: '#4a026f', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  input: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#1f1f25',
  },
  inputMulti: { minHeight: 90, textAlignVertical: 'top' },
  picks: { marginTop: 8 },
  pick: { borderRadius: 8, borderWidth: 1, borderColor: '#c6b4d3', backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 8, marginRight: 8 },
  pickOn: { backgroundColor: '#f3e8f8', borderColor: '#4a026f' },
  pickText: { color: '#4a026f', fontWeight: '700' },
  detail: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginTop: 4 },
  detailTitle: { fontSize: 22, fontWeight: '800', color: '#3d0a5c' },
  linkBtn: { marginTop: 8 },
  linkText: { color: '#4a026f', fontWeight: '800', marginTop: 8 },
  trail: { fontSize: 13, color: '#3d3148', marginTop: 6 },
});
