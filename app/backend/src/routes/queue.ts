import { Router } from 'express';
import { getQueue } from '../services/queue.js';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

export const queueRouter = Router();

// Get queue status
queueRouter.get('/status', async (req, res) => {
  try {
    const queue = getQueue();
    
    // Try to get queue counts - if this succeeds, Redis is available
    // Add timeout to prevent hanging
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Timeout')), 2000)
    );

    let redisAvailable = false;
    let waiting = 0, active = 0, completed = 0, failed = 0;

    try {
      const counts = await Promise.race([
        Promise.all([
          queue.getWaitingCount().catch(() => 0),
          queue.getActiveCount().catch(() => 0),
          queue.getCompletedCount().catch(() => 0),
          queue.getFailedCount().catch(() => 0)
        ]),
        timeoutPromise
      ]) as number[];
      
      [waiting, active, completed, failed] = counts;
      redisAvailable = true; // If we got counts, Redis is working
    } catch (error: any) {
      // If we can't get counts, Redis is not available
      redisAvailable = false;
      logger.warn('Could not fetch queue counts, Redis may be unavailable:', error.message);
    }

    res.json({
      waiting,
      active,
      completed,
      failed,
      total: waiting + active + completed + failed,
      redisAvailable
    });
  } catch (error) {
    logger.error('Error fetching queue status:', error);
    // Return default values if Redis is unavailable or timeout
    res.json({
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      total: 0,
      redisAvailable: false,
      message: 'Redis not available. Start Redis for queue functionality.'
    });
  }
});

// Pause queue
queueRouter.post('/pause', async (req, res) => {
  try {
    const queue = getQueue();
    if (queue.client.status !== 'ready') {
      return res.status(503).json({ error: 'Redis not available' });
    }
    await queue.pause();
    res.json({ message: 'Queue paused' });
  } catch (error) {
    logger.error('Error pausing queue:', error);
    res.status(500).json({ error: 'Failed to pause queue' });
  }
});

// Resume queue
queueRouter.post('/resume', async (req, res) => {
  try {
    const queue = getQueue();
    if (queue.client.status !== 'ready') {
      return res.status(503).json({ error: 'Redis not available' });
    }
    await queue.resume();
    res.json({ message: 'Queue resumed' });
  } catch (error) {
    logger.error('Error resuming queue:', error);
    res.status(500).json({ error: 'Failed to resume queue' });
  }
});

// Get jobs
queueRouter.get('/jobs', async (req, res) => {
  try {
    const { state = 'all', limit = '50' } = req.query;
    const queue = getQueue();
    
    let jobs = [];
    if (state === 'waiting' || state === 'all') {
      const waiting = await queue.getWaiting(0, parseInt(limit as string));
      jobs.push(...waiting);
    }
    if (state === 'active' || state === 'all') {
      const active = await queue.getActive(0, parseInt(limit as string));
      jobs.push(...active);
    }
    if (state === 'failed' || state === 'all') {
      const failed = await queue.getFailed(0, parseInt(limit as string));
      jobs.push(...failed);
    }

    const jobsWithState = await Promise.all(
      jobs.map(async (job) => ({
        id: job.id,
        name: job.name,
        data: job.data,
        state: await job.getState(),
        progress: job.progress,
        createdAt: new Date(job.timestamp),
        processedAt: job.processedOn ? new Date(job.processedOn) : null,
        finishedAt: job.finishedOn ? new Date(job.finishedOn) : null
      }))
    );

    res.json(jobsWithState);
  } catch (error) {
    logger.error('Error fetching jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

// Retry failed job
queueRouter.post('/jobs/:id/retry', async (req, res) => {
  try {
    const queue = getQueue();
    const job = await queue.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    await job.retry();
    res.json({ message: 'Job retried' });
  } catch (error) {
    logger.error('Error retrying job:', error);
    res.status(500).json({ error: 'Failed to retry job' });
  }
});

// Batch generate episodes
queueRouter.post('/batch-generate', async (req, res) => {
  try {
    const { seriesId, playlistId, count = 1, sourceDocumentId, sourceChunkIndex } = req.body;
    
    const episodes = [];
    for (let i = 0; i < count; i++) {
      const episode = await prisma.episode.create({
        data: {
          seriesId,
          playlistId: playlistId || null,
          sourceType: sourceDocumentId ? 'document' : 'prompt',
          sourceDocumentId: sourceDocumentId || null,
          sourceChunkIndex: sourceChunkIndex ? sourceChunkIndex + i : null,
          state: 'Queued'
        }
      });
      episodes.push(episode);

      // Queue generation job
      const queue = getQueue();
      await queue.add('generate-episode', {
        episodeId: episode.id
      });
    }

    res.json({ episodes, count: episodes.length });
  } catch (error) {
    logger.error('Error batch generating episodes:', error);
    res.status(500).json({ error: 'Failed to batch generate episodes' });
  }
});
