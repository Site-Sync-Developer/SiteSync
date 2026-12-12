import axiosInstance from './axiosInstance';
import type {
  MockPaper,
  TeamTrainingOverview,
  TrainingAttempt,
  TrainingAttemptPayload,
  TrainingCatalogue,
  TrainingReadiness,
  TrainingTopicDetail,
} from '../models/training';

export const trainingService = {
  async catalogue(): Promise<TrainingCatalogue> {
    const { data } = await axiosInstance.get<TrainingCatalogue>('/training/topics');
    return data;
  },

  async topic(topicId: string): Promise<TrainingTopicDetail> {
    const { data } = await axiosInstance.get<TrainingTopicDetail>(`/training/topics/${topicId}`);
    return data;
  },

  async startMock(): Promise<MockPaper> {
    const { data } = await axiosInstance.post<MockPaper>('/training/mock/start');
    return data;
  },

  async submitAttempt(payload: TrainingAttemptPayload): Promise<TrainingAttempt> {
    const { data } = await axiosInstance.post<TrainingAttempt>('/training/attempts', payload);
    return data;
  },

  async attempts(): Promise<TrainingAttempt[]> {
    const { data } = await axiosInstance.get<TrainingAttempt[]>('/training/attempts');
    return data;
  },

  async readiness(): Promise<TrainingReadiness> {
    const { data } = await axiosInstance.get<TrainingReadiness>('/training/readiness');
    return data;
  },

  async team(): Promise<TeamTrainingOverview> {
    const { data } = await axiosInstance.get<TeamTrainingOverview>('/training/team');
    return data;
  },
};
