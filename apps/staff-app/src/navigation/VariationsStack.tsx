import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NotificationBell } from '../components/NotificationBell';
import { VariationsScreen } from '../screens/variations/VariationsScreen';
import { VariationSubmitScreen } from '../screens/variations/VariationSubmitScreen';

export type StaffVariationsStackParamList = {
  VariationsList: undefined;
  VariationSubmit: { projectId?: string; projectName?: string } | undefined;
};

const Stack = createNativeStackNavigator<StaffVariationsStackParamList>();

export function VariationsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
        headerBackTitle: 'Back',
        headerRight: () => <NotificationBell />,
      }}
    >
      <Stack.Screen name="VariationsList" component={VariationsScreen} options={{ title: 'Variations' }} />
      <Stack.Screen
        name="VariationSubmit"
        component={VariationSubmitScreen}
        options={{ title: 'On-site variation' }}
      />
    </Stack.Navigator>
  );
}
