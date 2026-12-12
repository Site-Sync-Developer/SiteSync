import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { SignInOutScreen } from '../screens/signInOut/SignInOutScreen';
import { TimesheetsScreen } from '../screens/timesheets/TimesheetsScreen';
import { ComplianceHubScreen } from '../screens/compliance/ComplianceHubScreen';
import { FitToWorkScreen } from '../screens/compliance/FitToWorkScreen';
import { RamsScreen } from '../screens/compliance/RamsScreen';
import { ToolboxTalkScreen } from '../screens/compliance/ToolboxTalkScreen';
import { FireRollScreen } from '../screens/compliance/FireRollScreen';
import { JobCompletionsScreen } from '../screens/jobCompletions/JobCompletionsScreen';
import { JobCompletionSubmitScreen } from '../screens/jobCompletions/JobCompletionSubmitScreen';
import { IncidentsScreen } from '../screens/incidents/IncidentsScreen';
import { PlantLogScreen } from '../screens/plant/PlantLogScreen';
import { TimesheetExportScreen } from '../screens/exports/TimesheetExportScreen';
import { FuelStationsScreen } from '../screens/fuelStations/FuelStationsScreen';
import { MaterialListsScreen } from '../screens/materialLists/MaterialListsScreen';
import { MaterialListSubmitScreen } from '../screens/materialLists/MaterialListSubmitScreen';
import { ProjectWorksScreen } from '../screens/works/ProjectWorksScreen';
import { MyTicketsScreen } from '../screens/tickets/MyTicketsScreen';
import { SnagsScreen } from '../screens/snags/SnagsScreen';
import { NotificationBell } from '../components/NotificationBell';
import { CscsTrainingStack } from './CscsTrainingStack';

export type StaffDashboardStackParamList = {
  DashboardHome: undefined;
  SignInOut: undefined;
  Timesheets: undefined;
  ComplianceHub: undefined;
  FitToWork: undefined;
  Rams: undefined;
  ToolboxTalk: undefined;
  FireRoll: undefined;
  Jobs: undefined;
  JobCompletionSubmit: { projectId: string; projectName: string };
  MaterialLists: { projectId?: string } | undefined;
  MaterialListSubmit: { projectId?: string; projectName?: string } | undefined;
  Incidents: undefined;
  TimesheetExport: undefined;
  FuelStations: undefined;
  PlantLog: { projectId?: string } | undefined;
  Snags: { projectId?: string } | undefined;
  ProjectWorks: { projectId: string; projectName?: string };
  MyTickets: undefined;
  CscsTraining: undefined;
};

/** Dashboard screens that can be opened without route params. */
export type StaffDashboardSimpleRoute = {
  [K in keyof StaffDashboardStackParamList]: undefined extends StaffDashboardStackParamList[K]
    ? K
    : never;
}[keyof StaffDashboardStackParamList];

const Stack = createNativeStackNavigator<StaffDashboardStackParamList>();

export function DashboardStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
        headerBackTitle: 'Back',
        headerRight: () => <NotificationBell />,
      }}
    >
      <Stack.Screen name="DashboardHome" component={DashboardScreen} options={{ title: 'Home' }} />
      <Stack.Screen name="SignInOut" component={SignInOutScreen} options={{ title: 'Sign in / out' }} />
      <Stack.Screen name="Timesheets" component={TimesheetsScreen} options={{ title: 'Timesheets' }} />
      <Stack.Screen
        name="ComplianceHub"
        component={ComplianceHubScreen}
        options={{ title: 'Safety & compliance' }}
      />
      <Stack.Screen name="FitToWork" component={FitToWorkScreen} options={{ title: 'Fit to work' }} />
      <Stack.Screen name="Rams" component={RamsScreen} options={{ title: 'RAMS' }} />
      <Stack.Screen name="ToolboxTalk" component={ToolboxTalkScreen} options={{ title: 'Toolbox talks' }} />
      <Stack.Screen name="FireRoll" component={FireRollScreen} options={{ title: 'Fire roll call' }} />
      <Stack.Screen name="Jobs" component={JobCompletionsScreen} options={{ title: 'Job completions' }} />
      <Stack.Screen name="MaterialLists" component={MaterialListsScreen} options={{ title: 'Material lists' }} />
      <Stack.Screen
        name="MaterialListSubmit"
        component={MaterialListSubmitScreen}
        options={{ title: 'Send material list' }}
      />
      <Stack.Screen name="JobCompletionSubmit" component={JobCompletionSubmitScreen} options={{ title: 'Submit job completion' }} />
      <Stack.Screen name="Incidents" component={IncidentsScreen} options={{ title: 'Incidents' }} />
      <Stack.Screen name="PlantLog" component={PlantLogScreen} options={{ title: 'Plant log' }} />
      <Stack.Screen name="Snags" component={SnagsScreen} options={{ title: 'Snags' }} />
      <Stack.Screen name="TimesheetExport" component={TimesheetExportScreen} options={{ title: 'Export timesheets' }} />
      <Stack.Screen name="FuelStations" component={FuelStationsScreen} options={{ title: 'Fuel stations' }} />
      <Stack.Screen name="ProjectWorks" component={ProjectWorksScreen} options={{ title: 'Works to be carried out' }} />
      <Stack.Screen name="MyTickets" component={MyTicketsScreen} options={{ title: 'My Tickets & Licences' }} />
      <Stack.Screen name="CscsTraining" component={CscsTrainingStack} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}
