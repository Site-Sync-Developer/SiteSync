import React from 'react';
import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { UsersStack } from './UsersStack';
import { ProjectsStack } from './ProjectsStack';
import { TimesheetsScreen } from '../screens/timesheets/TimesheetsScreen';
import { CompaniesScreen } from '../screens/companies/CompaniesScreen';
import { JobCompletionsScreen } from '../screens/jobCompletions/JobCompletionsScreen';
import { ReportsScreen } from '../screens/reports/ReportsScreen';
import { InvoicesScreen } from '../screens/invoices/InvoicesScreen';
import { IncidentsScreen } from '../screens/incidents/IncidentsScreen';
import { GovernanceScreen } from '../screens/dashboard/GovernanceScreen';
import { PlantLogScreen } from '../screens/plant/PlantLogScreen';
import { ProjectWorksScreen } from '../screens/works/ProjectWorksScreen';
import { TicketsScreen } from '../screens/tickets/TicketsScreen';
import { CscsTrainingScreen } from '../screens/cscs/CscsTrainingScreen';
import { NotificationBell } from '../components/NotificationBell';
import { CompanySwitcher } from '../components/CompanySwitcher';
import { VehiclesScreen } from '../screens/vehicles/VehiclesScreen';
import { FleetLiveScreen } from '../screens/vehicles/FleetLiveScreen';
import { SnagsScreen } from '../screens/snags/SnagsScreen';

export type DashboardStackParamList = {
  DashboardHome: undefined;
  Users: undefined;
  Projects: undefined;
  Timesheets: undefined;
  Companies: undefined;
  Jobs: undefined;
  Reports: undefined;
  Invoices: undefined;
  Incidents: undefined;
  Governance: undefined;
  Vehicles: undefined;
  FleetLive: undefined;
  PlantLog: { projectId?: string } | undefined;
  Snags: { projectId?: string } | undefined;
  ProjectWorks: { projectId: string; projectName?: string };
  Tickets: undefined;
  CscsTraining: undefined;
};

const Stack = createNativeStackNavigator<DashboardStackParamList>();

export function DashboardStack() {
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
      <Stack.Screen name="DashboardHome" component={DashboardScreen} options={{ title: 'Home' }} />
      <Stack.Screen name="Users" component={UsersStack} options={{ headerShown: false }} />
      <Stack.Screen name="Projects" component={ProjectsStack} options={{ headerShown: false }} />
      <Stack.Screen name="Timesheets" component={TimesheetsScreen} options={{ title: 'Timesheets' }} />
      <Stack.Screen name="Companies" component={CompaniesScreen} options={{ title: 'Companies' }} />
      <Stack.Screen name="Jobs" component={JobCompletionsScreen} options={{ title: 'Job completions' }} />
      <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: 'Reports' }} />
      <Stack.Screen name="Invoices" component={InvoicesScreen} options={{ title: 'Invoices' }} />
      <Stack.Screen name="Incidents" component={IncidentsScreen} options={{ title: 'Incident reports' }} />
      <Stack.Screen name="PlantLog" component={PlantLogScreen} options={{ title: 'Plant log' }} />
      <Stack.Screen name="Snags" component={SnagsScreen} options={{ title: 'Snags' }} />
      <Stack.Screen name="Governance" component={GovernanceScreen} options={{ title: 'Governance' }} />
      <Stack.Screen name="Vehicles" component={VehiclesScreen} options={{ title: 'Vehicles' }} />
      <Stack.Screen name="FleetLive" component={FleetLiveScreen} options={{ title: 'Live tracking & fuel' }} />
      <Stack.Screen name="ProjectWorks" component={ProjectWorksScreen} options={{ title: 'Works to be carried out' }} />
      <Stack.Screen name="Tickets" component={TicketsScreen} options={{ title: 'Tickets & Compliance' }} />
      <Stack.Screen name="CscsTraining" component={CscsTrainingScreen} options={{ title: 'CSCS training' }} />
    </Stack.Navigator>
  );
}
