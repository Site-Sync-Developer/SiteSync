import { useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';

/** Opens the Variations tab when a variation push notification is tapped. */
export function useVariationPushLink() {
  const navigation = useNavigation();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handled.current === id) return;
      const data = response.notification.request.content.data as { action_route?: string } | undefined;
      if (data?.action_route !== 'Variations') return;
      handled.current = id;
      void Notifications.clearLastNotificationResponseAsync();
      const parent = navigation.getParent() as { navigate?: (name: string) => void } | undefined;
      const navigate =
        parent?.navigate ?? (navigation as { navigate: (name: string) => void }).navigate.bind(navigation);
      navigate('Variations');
    };

    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [navigation]);
}
