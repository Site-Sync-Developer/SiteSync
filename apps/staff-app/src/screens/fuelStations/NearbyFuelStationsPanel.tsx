import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { fetchNearbyFuelStations, type FuelStation } from '../../features/fuelStations';

type PanelState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; stations: FuelStation[] };

function messageFrom(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Could not load nearby fuel stations.';
}

/**
 * Renders `GET /api/fuel-stations/nearby` once `getFuelStationSource()` returns
 * `nearby-api`. Kept beside the e-route finder so the feed can replace it
 * without a new screen.
 */
export function NearbyFuelStationsPanel() {
  const [state, setState] = useState<PanelState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') {
          throw new Error('Location permission is needed to list nearby stations.');
        }
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const stations = await fetchNearbyFuelStations({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        if (!cancelled) setState({ status: 'ready', stations });
      } catch (error) {
        if (!cancelled) setState({ status: 'error', message: messageFrom(error) });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#4a026f" />
        <Text style={styles.hint}>Looking for nearby stations...</Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Nearby stations are unavailable</Text>
        <Text style={styles.hint}>{state.message}</Text>
      </View>
    );
  }

  if (state.stations.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>No stations nearby</Text>
        <Text style={styles.hint}>Try the WEX finder in the browser if you are between sites.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
      {state.stations.map((station) => (
        <View key={station.id} style={styles.card}>
          <Text style={styles.name}>{station.name}</Text>
          {station.brand ? <Text style={styles.brand}>{station.brand}</Text> : null}
          <Text style={styles.address}>{station.address}</Text>
          {station.network ? <Text style={styles.network}>{station.network}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  hint: { marginTop: 8, fontSize: 14, color: '#707173', textAlign: 'center', lineHeight: 20 },
  errorTitle: { fontSize: 16, fontWeight: '700', color: '#4a026f', textAlign: 'center' },
  list: { flex: 1, backgroundColor: '#f5f5f5' },
  listContent: { padding: 16, paddingBottom: 28 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 14,
    marginBottom: 10,
  },
  name: { fontSize: 16, fontWeight: '700', color: '#333' },
  brand: { fontSize: 13, color: '#4a026f', marginTop: 2, fontWeight: '600' },
  address: { fontSize: 14, color: '#707173', marginTop: 4, lineHeight: 20 },
  network: { fontSize: 12, color: '#897c98', marginTop: 6 },
});
