import React, { useCallback } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  FUEL_CARD_BANNER_BODY,
  FUEL_CARD_BANNER_TITLE,
  WEX_UK_STATION_FINDER_URL,
  getFuelStationSource,
} from '../../features/fuelStations';
import { NearbyFuelStationsPanel } from './NearbyFuelStationsPanel';
import { WexErouteFinder } from './WexErouteFinder';

async function openFinderInBrowser(): Promise<void> {
  try {
    await Linking.openURL(WEX_UK_STATION_FINDER_URL);
  } catch {
    Alert.alert(
      'Unable to open the finder',
      'The WEX station finder could not be opened on this device.'
    );
  }
}

export function FuelStationsScreen() {
  const source = getFuelStationSource();
  const openInBrowser = useCallback(() => {
    void openFinderInBrowser();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <View style={styles.bannerIcon}>
          <Ionicons name="map-outline" size={22} color="#4a026f" />
        </View>
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>{FUEL_CARD_BANNER_TITLE}</Text>
          <Text style={styles.bannerBody}>{FUEL_CARD_BANNER_BODY}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open the WEX station finder in the browser"
            onPress={openInBrowser}
            style={({ pressed }) => [styles.browserButton, pressed && styles.browserButtonPressed]}
          >
            <Ionicons name="open-outline" size={16} color="#fff" />
            <Text style={styles.browserButtonText}>Open in browser</Text>
          </Pressable>
        </View>
      </View>

      {source.mode === 'nearby-api' ? (
        <NearbyFuelStationsPanel />
      ) : (
        <WexErouteFinder url={source.url} onOpenInBrowser={openInBrowser} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e8e8e8',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#f0e6f5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  bannerText: { flex: 1 },
  bannerTitle: { fontSize: 15, fontWeight: '700', color: '#4a026f' },
  bannerBody: { fontSize: 13, color: '#707173', lineHeight: 18, marginTop: 2 },
  browserButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  browserButtonPressed: { opacity: 0.88 },
  browserButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
