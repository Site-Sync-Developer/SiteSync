import React from 'react';
import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaterialListsScreen } from '../screens/materialLists/MaterialListsScreen';
import { NotificationBell } from '../components/NotificationBell';
import { CompanySwitcher } from '../components/CompanySwitcher';

export type MaterialsStackParamList = {
  MaterialLists: { projectId?: string; materialListId?: string } | undefined;
};

const Stack = createNativeStackNavigator<MaterialsStackParamList>();

export function MaterialsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <CompanySwitcher />
            <NotificationBell />
          </View>
        ),
      }}
    >
      <Stack.Screen name="MaterialLists" component={MaterialListsScreen} options={{ title: 'Material lists' }} />
    </Stack.Navigator>
  );
}
