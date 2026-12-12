import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { fleetService, useAuthContext, vehiclesService } from '@sitesync/shared';
import type { Vehicle } from '@sitesync/shared';

function errorMessage(e: unknown): string {
  const err = e as { response?: { data?: { error?: string } }; message?: string };
  return err.response?.data?.error || err.message || 'Could not acknowledge responsibility';
}

function formatWhen(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
}

function trackerBadge(provider?: Vehicle['tracker_provider']): string {
  if (provider === 'quartix') return 'Quartix tracker';
  if (provider === 'ram_tracking') return 'RAM Tracking';
  if (provider === 'generic_webhook') return 'GPS tracker';
  return 'No hardware tracker';
}

function describeVehicle(vehicle: Vehicle): string {
  const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(' ');
  return [makeModel, vehicle.nickname].filter(Boolean).join(' · ');
}

export function AssignedVehicleCard() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data: vehicles = [], isLoading, isError } = useQuery({
    queryKey: ['vehicles', 'mine', user?.id],
    queryFn: () => vehiclesService.list({ user_id: user!.id }),
    enabled: Boolean(user?.id),
  });

  const shareLocation = useMutation({
    mutationFn: async (vehicleId: string) => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Location permission is needed to log this van.');
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const speed = position.coords.speed;
      const heading = position.coords.heading;
      return fleetService.ping(vehicleId, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        speed_mph: speed != null && speed >= 0 ? Math.round(speed * 2.23694 * 10) / 10 : undefined,
        heading: heading != null && heading >= 0 ? heading : undefined,
        recorded_at: new Date(position.timestamp).toISOString(),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      Alert.alert('Location shared', 'This van check-in has been logged.');
    },
    onError: (e: unknown) => Alert.alert('Could not share location', errorMessage(e)),
  });

  const acknowledge = useMutation({
    mutationFn: ({ id, condition_notes }: { id: string; condition_notes?: string }) =>
      vehiclesService.acknowledge(id, condition_notes ? { condition_notes } : {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['vehicles'] });
    },
    onError: (e: unknown) => Alert.alert('Could not acknowledge', errorMessage(e)),
  });

  if (isLoading) return null;
  if (isError) {
    return (
      <View style={styles.card}>
        <Text style={styles.body}>Your assigned vehicle could not be loaded. Pull to refresh or reopen the app.</Text>
      </View>
    );
  }
  if (vehicles.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.kicker}>Vehicle</Text>
        <Text style={styles.body}>No vehicle is logged to you right now.</Text>
      </View>
    );
  }

  return (
    <View>
      {vehicles.map((vehicle) => {
        const pending = acknowledge.isPending && acknowledge.variables?.id === vehicle.id;
        return (
          <View key={vehicle.id} style={styles.card}>
            <Text style={styles.responsibility}>
              Your assigned vehicle — you are responsible for this vehicle
            </Text>
            <Text style={styles.registration}>{vehicle.registration}</Text>
            {describeVehicle(vehicle) ? <Text style={styles.detail}>{describeVehicle(vehicle)}</Text> : null}
            <View style={styles.badgeRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{trackerBadge(vehicle.tracker_provider)}</Text>
              </View>
              {vehicle.fuel_card_number ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>Fuel card {vehicle.fuel_card_number}</Text>
                </View>
              ) : null}
            </View>
            {vehicle.last_location_at ? (
              <Text style={styles.detail}>
                Last location {formatWhen(vehicle.last_location_at)}
                {vehicle.last_location_label ? ` · ${vehicle.last_location_label}` : ''}
              </Text>
            ) : null}
            {vehicle.responsibility_acknowledged ? (
              <View style={styles.confirmed}>
                <Text style={styles.confirmedTitle}>Responsibility acknowledged</Text>
                <Text style={styles.confirmedWhen}>{formatWhen(vehicle.acknowledged_at)}</Text>
                {vehicle.condition_notes ? (
                  <Text style={styles.detail}>Condition: {vehicle.condition_notes}</Text>
                ) : null}
              </View>
            ) : (
              <View>
                <Text style={styles.prompt}>
                  Sign off to confirm this van is logged to you and that you are responsible for it.
                </Text>
                <TextInput
                  style={styles.input}
                  value={notes[vehicle.id] ?? ''}
                  onChangeText={(value) => setNotes((prev) => ({ ...prev, [vehicle.id]: value }))}
                  placeholder="Condition or mileage note (optional)"
                  placeholderTextColor="#8d8198"
                  multiline
                />
                <Pressable
                  style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, pending && styles.buttonPressed]}
                  disabled={pending}
                  onPress={() =>
                    acknowledge.mutate({
                      id: vehicle.id,
                      condition_notes: (notes[vehicle.id] ?? '').trim() || undefined,
                    })
                  }
                >
                  {pending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>Acknowledge responsibility</Text>
                  )}
                </Pressable>
              </View>
            )}
            <Pressable
              style={({ pressed }) => [styles.secondary, pressed && styles.buttonPressed]}
              disabled={shareLocation.isPending && shareLocation.variables === vehicle.id}
              onPress={() => shareLocation.mutate(vehicle.id)}
            >
              <Text style={styles.secondaryText}>
                {shareLocation.isPending && shareLocation.variables === vehicle.id
                  ? 'Sharing location…'
                  : 'Share current location'}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e4d7ef',
    padding: 16,
    marginBottom: 16,
  },
  kicker: { fontSize: 12, fontWeight: '700', color: '#4a026f', textTransform: 'uppercase', marginBottom: 6 },
  responsibility: { fontSize: 16, fontWeight: '800', color: '#3d0a5c', lineHeight: 22, marginBottom: 10 },
  registration: { fontSize: 28, fontWeight: '800', color: '#4a026f', letterSpacing: 0.6 },
  detail: { fontSize: 14, color: '#5c4a6e', marginTop: 4 },
  body: { fontSize: 14, color: '#5c4a6e', lineHeight: 20 },
  prompt: { fontSize: 14, color: '#3d3148', marginTop: 12, lineHeight: 20 },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 10,
    backgroundColor: '#faf7fc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 64,
    textAlignVertical: 'top',
    color: '#1f1f25',
  },
  button: {
    marginTop: 12,
    backgroundColor: '#4a026f',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  badge: { backgroundColor: '#f3e8f8', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: '#4a026f', fontWeight: '700', fontSize: 12 },
  secondary: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4a026f',
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  secondaryText: { color: '#4a026f', fontSize: 15, fontWeight: '800' },
  confirmed: {
    marginTop: 12,
    backgroundColor: '#e8f5e9',
    borderRadius: 10,
    padding: 12,
  },
  confirmedTitle: { color: '#1b5e20', fontWeight: '800', fontSize: 15 },
  confirmedWhen: { color: '#2e7d32', marginTop: 4, fontSize: 14 },
});
