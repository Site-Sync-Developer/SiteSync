import React from 'react';
import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NotificationBell } from '../components/NotificationBell';
import { CompanySwitcher } from '../components/CompanySwitcher';
import { VariationsScreen } from '../screens/variations/VariationsScreen';

const Stack = createNativeStackNavigator();

export function VariationsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
        headerBackTitle: 'Back',
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <CompanySwitcher />
            <NotificationBell />
          </View>
        ),
      }}
    >
      <Stack.Screen name="VariationsList" component={VariationsScreen} options={{ title: 'Variations' }} />
    </Stack.Navigator>
  );
}
