import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { trainingService } from '@sitesync/shared';
import type { CscsTrainingStackParamList } from '../../navigation/CscsTrainingStack';
import { cscsStyles, errorMessage, TrainingDisclaimer } from './ui';

type ScreenRoute = RouteProp<CscsTrainingStackParamList, 'CscsStudy'>;

export function CscsStudyScreen() {
  const route = useRoute<ScreenRoute>();
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const { data, isLoading, error } = useQuery({
    queryKey: ['training', 'topic', route.params.topicId],
    queryFn: () => trainingService.topic(route.params.topicId),
  });

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {error ? <Text style={cscsStyles.error}>{errorMessage(error)}</Text> : null}
      {data ? (
        <>
          <Text style={cscsStyles.title}>{data.title}</Text>
          <Text style={[cscsStyles.body, { marginBottom: 16 }]}>{data.summary}</Text>
          <Text style={styles.section}>Study notes</Text>
          {data.notes.map((note) => (
            <View key={note} style={cscsStyles.card}>
              <Text style={cscsStyles.body}>{note}</Text>
            </View>
          ))}
          <Text style={styles.section}>Flashcards</Text>
          <Text style={[cscsStyles.muted, { marginBottom: 8 }]}>Tap a card to turn it over.</Text>
          {data.flashcards.map((card, index) => {
            const showBack = flipped[index] === true;
            return (
              <Pressable
                key={card.front}
                style={[cscsStyles.card, showBack ? styles.back : styles.front]}
                onPress={() => setFlipped((current) => ({ ...current, [index]: !current[index] }))}
              >
                <Text style={styles.kicker}>{showBack ? 'Answer' : 'Question'}</Text>
                <Text style={cscsStyles.body}>{showBack ? card.back : card.front}</Text>
              </Pressable>
            );
          })}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '700', color: '#4a026f', marginBottom: 8, marginTop: 8 },
  kicker: { fontSize: 12, fontWeight: '700', color: '#4a026f', marginBottom: 6, textTransform: 'uppercase' },
  front: { backgroundColor: '#fff' },
  back: { backgroundColor: '#f4eef8' },
});
