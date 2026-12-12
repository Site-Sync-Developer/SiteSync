import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ProjectsScreen } from '../screens/projects/ProjectsScreen';
import { CreateProjectScreen } from '../screens/projects/CreateProjectScreen';
import { PlantLogScreen } from '../screens/plant/PlantLogScreen';
import { ProjectRamsScreen } from '../screens/rams/ProjectRamsScreen';
import { SnagsScreen } from '../screens/snags/SnagsScreen';

export type ProjectsStackParamList = {
  ProjectsList: undefined;
  CreateProject: { projectId?: string } | undefined;
  PlantLog: { projectId?: string } | undefined;
  Snags: { projectId?: string } | undefined;
  ProjectRams: { projectId: string; projectName: string };
};

const Stack = createNativeStackNavigator<ProjectsStackParamList>();

export function ProjectsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
      }}
    >
      <Stack.Screen
        name="ProjectsList"
        component={ProjectsScreen}
        options={{ title: 'Projects' }}
      />
      <Stack.Screen name="PlantLog" component={PlantLogScreen} options={{ title: 'Plant log' }} />
      <Stack.Screen name="Snags" component={SnagsScreen} options={{ title: 'Snags' }} />
      <Stack.Screen
        name="CreateProject"
        component={CreateProjectScreen}
        options={({ route }) => ({
          title: route.params?.projectId ? 'Edit project' : 'New project',
          headerRight: () => null,
        })}
      />
      <Stack.Screen name="ProjectRams" component={ProjectRamsScreen} options={{ title: 'RAMS' }} />
    </Stack.Navigator>
  );
}
