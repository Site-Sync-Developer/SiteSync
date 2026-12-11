import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { chatService, materialListsService, useAuthContext, useCompanyContext, variationsService } from '@sitesync/shared';
import { DashboardStack } from './DashboardStack';
import { ChatStack } from './ChatStack';
import { SettingsStack } from './SettingsStack';
import { MaterialsStack } from './MaterialsStack';
import { VariationsStack } from './VariationsStack';

const Tab = createBottomTabNavigator();

const tabIcon = (name: keyof typeof Ionicons.glyphMap) => {
  const Icon = ({ color, size }: { color: string; size: number }) => (
    <Ionicons name={name} size={size} color={color} />
  );
  Icon.displayName = 'TabIcon';
  return Icon;
};

export function MainTabs() {
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  const uid = user?.id;
  const { data: unread = 0 } = useQuery({
    queryKey: ['chat', 'unread-count', uid],
    queryFn: () => chatService.getUnreadCount(),
    enabled: Boolean(uid),
    staleTime: 20_000,
  });
  const { data: submittedLists = [] } = useQuery({
    queryKey: ['material-lists', 'submitted-count', activeCompanyId ?? 'none'],
    queryFn: () => materialListsService.list({ status: 'submitted' }),
    enabled: Boolean(uid),
  });
  const pendingMaterials = submittedLists.length;
  const { data: submittedVariations = [] } = useQuery({
    queryKey: ['variations', 'badge', activeCompanyId],
    queryFn: () => variationsService.getAll({ status: 'submitted' }),
    enabled: Boolean(uid),
  });

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#4a026f',
        tabBarInactiveTintColor: '#897c98',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Home"
        component={DashboardStack}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: tabIcon('home-outline'),
        }}
      />
      <Tab.Screen
        name="Materials"
        component={MaterialsStack}
        options={{
          tabBarLabel: 'Materials',
          tabBarIcon: tabIcon('cube-outline'),
          tabBarBadge: pendingMaterials > 0 ? (pendingMaterials > 99 ? '99+' : pendingMaterials) : undefined,
        }}
      />
      <Tab.Screen
        name="Variations"
        component={VariationsStack}
        options={{
          tabBarLabel: 'Variations',
          tabBarIcon: tabIcon('document-text-outline'),
          tabBarBadge:
            submittedVariations.length > 0
              ? submittedVariations.length > 99
                ? '99+'
                : submittedVariations.length
              : undefined,
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatStack}
        options={{
          tabBarLabel: 'Chat',
          tabBarIcon: tabIcon('chatbubbles-outline'),
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsStack}
        options={{
          headerShown: false,
          tabBarLabel: 'Settings',
          tabBarIcon: tabIcon('settings-outline'),
        }}
        listeners={({ navigation }) => ({
          tabPress: () => {
            navigation.navigate('Settings', { screen: 'Settings' });
          },
        })}
      />
    </Tab.Navigator>
  );
}
