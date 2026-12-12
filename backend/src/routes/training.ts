import { prisma } from '../db';
import { authMiddleware } from '../middleware/auth';
import { createTrainingRouter, type TrainingStore } from './trainingRouter';

export default createTrainingRouter({
  store: prisma as unknown as TrainingStore,
  authenticate: authMiddleware,
});
