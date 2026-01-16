import dotenv from 'dotenv';
import { createWorker } from '../../backend/src/services/queue.js';
import { processEpisode } from './processors/episodeProcessor.js';
import { logger } from '../../backend/src/utils/logger.js';

dotenv.config();

const worker = createWorker(async (job) => {
  const { episodeId } = job.data;
  logger.info(`Processing episode ${episodeId}`);
  
  try {
    await job.updateProgress(10);
    await processEpisode(episodeId, (progress) => {
      job.updateProgress(progress);
    });
    logger.info(`Episode ${episodeId} processed successfully`);
  } catch (error: any) {
    logger.error(`Error processing episode ${episodeId}:`, error);
    throw error;
  }
});

worker.on('completed', (job) => {
  logger.info(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  logger.error(`Job ${job?.id} failed:`, err);
});

logger.info('Worker started and listening for jobs');
