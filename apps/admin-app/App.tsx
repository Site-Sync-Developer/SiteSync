import React, { useEffect, useCallback } from 'react';
import 'react-native-gesture-handler';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  AuthProvider,
  CompanyProvider,
  useAuthContext,
  useCompanyContext,
  SocketProvider,
  RegisterExpoPush,
  createAppQueryClient,
  setSocketCompany,
} from '@sitesync/shared';
import { RootNavigator } from './src/navigation/RootNavigator';
import { listenForNotificationOpens, navigationRef } from './src/navigation/notificationRouting';
import { ErrorBoundary } from './src/components/ErrorBoundary';

WebBrowser.maybeCompleteAuthSession();

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = createAppQueryClient();

/**
 * Deep links, e.g. https://<admin-web-host>/projects/<projectId> opens that project's edit screen.
 * Requires the user to be signed in; otherwise the link is ignored and they land on the login screen.
 */
const linking: LinkingOptions<ReactNavigation.RootParamList> = {
  prefixes: process.env.EXPO_PUBLIC_WEB_URL ? [process.env.EXPO_PUBLIC_WEB_URL] : [],
  config: {
    screens: {
      Main: {
        screens: {
          Home: {
            screens: {
              Projects: {
                screens: {
                  ProjectsList: 'projects',
                  CreateProject: 'projects/:projectId',
                },
              },
            },
          },
        },
      },
    },
  },
};

function JoinActiveCompanyRoom() {
  const { activeCompanyId } = useCompanyContext();
  useEffect(() => {
    if (activeCompanyId) setSocketCompany(activeCompanyId);
  }, [activeCompanyId]);
  return null;
}

function NotificationOpenListener() {
  useEffect(() => listenForNotificationOpens(), []);
  return null;
}

function AppContent() {
  const { loading } = useAuthContext();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color="#4a026f" />
      </View>
    );
  }

  return (
    <NavigationContainer linking={linking} ref={navigationRef}>
      <SocketProvider>
        <JoinActiveCompanyRoom />
        <NotificationOpenListener />
        <RegisterExpoPush />
        <RootNavigator />
      </SocketProvider>
      <StatusBar style="auto" />
    </NavigationContainer>
  );
}

export default function App() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  const onRootLayout = useCallback(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onRootLayout}>
      <ErrorBoundary>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#fff' }}>
          <SafeAreaProvider>
            <QueryClientProvider client={queryClient}>
              <AuthProvider>
                <CompanyProvider>
                  <AppContent />
                </CompanyProvider>
              </AuthProvider>
            </QueryClientProvider>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </ErrorBoundary>
    </View>
  );
}
