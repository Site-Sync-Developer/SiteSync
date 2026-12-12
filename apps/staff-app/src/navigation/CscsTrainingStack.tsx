import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NotificationBell } from '../components/NotificationBell';
import { CscsHomeScreen } from '../screens/cscs/CscsHomeScreen';
import { CscsTopicListScreen } from '../screens/cscs/CscsTopicListScreen';
import { CscsStudyScreen } from '../screens/cscs/CscsStudyScreen';
import { CscsQuizScreen } from '../screens/cscs/CscsQuizScreen';
import { CscsMockScreen } from '../screens/cscs/CscsMockScreen';
import { CscsProgressScreen } from '../screens/cscs/CscsProgressScreen';

export type CscsTrainingStackParamList = {
  CscsHome: undefined;
  CscsTopicList: { mode: 'study' | 'quiz' };
  CscsStudy: { topicId: string };
  CscsQuiz: { topicId: string };
  CscsMock: undefined;
  CscsProgress: undefined;
};

const Stack = createNativeStackNavigator<CscsTrainingStackParamList>();

export function CscsTrainingStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#4a026f' },
        headerTintColor: '#fff',
        headerBackTitle: 'Back',
        headerRight: () => <NotificationBell />,
      }}
    >
      <Stack.Screen name="CscsHome" component={CscsHomeScreen} options={{ title: 'CSCS training' }} />
      <Stack.Screen name="CscsTopicList" component={CscsTopicListScreen} options={{ title: 'Topics' }} />
      <Stack.Screen name="CscsStudy" component={CscsStudyScreen} options={{ title: 'Study guide' }} />
      <Stack.Screen name="CscsQuiz" component={CscsQuizScreen} options={{ title: 'Topic quiz' }} />
      <Stack.Screen name="CscsMock" component={CscsMockScreen} options={{ title: 'Mock exam' }} />
      <Stack.Screen name="CscsProgress" component={CscsProgressScreen} options={{ title: 'My progress' }} />
    </Stack.Navigator>
  );
}
