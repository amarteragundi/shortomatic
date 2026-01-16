import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

const connection = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  maxRetriesPerRequest: null,
  retryStrategy: (times) => {
    // Retry with exponential backoff, max 2 seconds
    const delay = Math.min(times * 50, 2000);
    logger.info(`Redis reconnecting (attempt ${times})...`);
    return delay;
  },
  enableOfflineQueue: false,
  reconnectOnError: (err) => {
    const targetError = 'READONLY';
    if (err.message.includes(targetError)) {
      return true; // Reconnect on READONLY errors
    }
    // Also reconnect on connection refused errors
    if (err.message.includes('ECONNREFUSED') || err.message.includes('ENOTFOUND')) {
      return true;
    }
    return false;
  }
});

// Handle Redis connection events
connection.on('connect', () => {
  logger.info('Redis connected successfully');
});

connection.on('ready', () => {
  logger.info('Redis ready and available');
});

connection.on('error', (err) => {
  if (err.message.includes('ECONNREFUSED')) {
    logger.warn('Redis connection refused - will retry. Make sure Redis is running.');
  } else {
    logger.error('Redis connection error:', err);
  }
});

connection.on('close', () => {
  logger.warn('Redis connection closed');
});

connection.on('reconnecting', (delay) => {
  logger.info(`Redis reconnecting in ${delay}ms...`);
});

let episodeQueue: Queue | null = null;

export function getQueue(): Queue {
  if (!episodeQueue) {
    episodeQueue = new Queue('episode-generation', { connection });
  }
  return episodeQueue;
}

export function createWorker(processor: (job: any) => Promise<void>): Worker {
  return new Worker('episode-generation', processor, {
    connection,
    concurrency: 2, // Process 2 episodes at a time
    removeOnComplete: {
      count: 100, // Keep last 100 completed jobs
      age: 24 * 3600 // 24 hours
    },
    removeOnFail: {
      count: 1000 // Keep last 1000 failed jobs
    }
  });
}
