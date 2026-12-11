import { CommonActions, createNavigationContainerRef } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const navigationRef = createNavigationContainerRef();

function readPayload(data: unknown): { actionRoute?: string; actionParams?: object } {
  if (!data || typeof data !== 'object') return {};
  const record = data as Record<string, unknown>;
  const actionRoute = typeof record.action_route === 'string' ? record.action_route : undefined;
  let actionParams = record.action_params;
  if (typeof actionParams === 'string') {
    try {
      actionParams = JSON.parse(actionParams) as object;
    } catch {
      actionParams = undefined;
    }
  }
  return {
    actionRoute,
    actionParams: actionParams && typeof actionParams === 'object' ? (actionParams as object) : undefined,
  };
}

/** Open the screen a notification points at. Material lists land on the Materials tab. */
export function navigateFromNotification(actionRoute?: string, actionParams?: object): boolean {
  if (!actionRoute || !navigationRef.isReady()) return false;
  const root = navigationRef.getRootState();
  const hasMain = root?.routes?.some((route) => route.name === 'Main');
  if (!hasMain) return false;

  if (actionRoute === 'MaterialLists' || actionRoute === 'Materials') {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: 'Main',
        params: {
          screen: 'Materials',
          params: { screen: 'MaterialLists', params: actionParams },
        },
      })
    );
    return true;
  }

  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'Home',
        params: { screen: actionRoute, params: actionParams },
      },
    })
  );
  return true;
}

function openWhenReady(actionRoute?: string, actionParams?: object) {
  if (!actionRoute) return;
  if (navigateFromNotification(actionRoute, actionParams)) return;
  const started = Date.now();
  const timer = setInterval(() => {
    if (navigateFromNotification(actionRoute, actionParams) || Date.now() - started > 8000) {
      clearInterval(timer);
    }
  }, 300);
}

/** Routes a tapped push notification, including when the tap launched the app. */
export function listenForNotificationOpens(): () => void {
  if (Platform.OS === 'web') return () => undefined;

  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const { actionRoute, actionParams } = readPayload(response.notification.request.content.data);
    openWhenReady(actionRoute, actionParams);
  });

  void Notifications.getLastNotificationResponseAsync().then((response) => {
    if (!response) return;
    const { actionRoute, actionParams } = readPayload(response.notification.request.content.data);
    openWhenReady(actionRoute, actionParams);
  });

  return () => subscription.remove();
}
