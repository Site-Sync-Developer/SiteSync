import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { WebView } from 'react-native-webview';
import type { WebViewNavigation } from 'react-native-webview';

type Props = {
  url: string;
  onOpenInBrowser: () => void;
};

export function WexErouteFinder({ url, onOpenInBrowser }: Props) {
  const webViewRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    // iOS WKWebView can only share location after the app permission is granted.
    // Android WebView requests ACCESS_FINE_LOCATION itself when the page asks.
    void Location.requestForegroundPermissionsAsync();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      webViewRef.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  const retry = () => {
    setLoadError(null);
    setAttempt((value) => value + 1);
  };

  if (Platform.OS === 'web') {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackTitle}>Search in your browser</Text>
        <Text style={styles.fallbackBody}>
          The WEX finder opens in your browser from the web app.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenInBrowser}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>Open in browser</Text>
        </Pressable>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackTitle}>The finder did not load in the app</Text>
        <Text style={styles.fallbackBody}>{loadError}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenInBrowser}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>Open in browser</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryButtonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      <WebView
        key={attempt}
        ref={webViewRef}
        source={{ uri: url }}
        style={styles.webView}
        javaScriptEnabled
        domStorageEnabled
        geolocationEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        pullToRefreshEnabled
        allowsBackForwardNavigationGestures
        setSupportMultipleWindows
        startInLoadingState
        onNavigationStateChange={(nav: WebViewNavigation) => setCanGoBack(nav.canGoBack)}
        onError={(event) => {
          setLoadError(event.nativeEvent.description || 'The station finder could not be loaded.');
        }}
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#4a026f" />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#fff' },
  webView: { flex: 1, backgroundColor: '#fff' },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  fallbackTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4a026f',
    textAlign: 'center',
    marginBottom: 8,
  },
  fallbackBody: {
    fontSize: 14,
    color: '#707173',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  primaryButton: {
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    minWidth: 180,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  secondaryButton: {
    marginTop: 10,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    minWidth: 180,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#4a026f',
  },
  secondaryButtonText: { color: '#4a026f', fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.88 },
});
