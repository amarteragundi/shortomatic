import { Router } from 'express';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

export const episodeRouter = Router();

// Get all episodes (with filters)
episodeRouter.get('/', async (req, res) => {
  try {
    const { seriesId, playlistId, state, limit = '50', offset = '0' } = req.query;
    
    const where: any = {};
    if (seriesId) where.seriesId = seriesId as string;
    if (playlistId) where.playlistId = playlistId as string;
    if (state) where.state = state as string;

    const episodes = await prisma.episode.findMany({
      where,
      include: {
        series: { select: { id: true, name: true } },
        playlist: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit as string),
      skip: parseInt(offset as string)
    });

    res.json(episodes);
  } catch (error) {
    logger.error('Error fetching episodes:', error);
    res.status(500).json({ error: 'Failed to fetch episodes' });
  }
});

// Get single episode
episodeRouter.get('/:id', async (req, res) => {
  try {
    const episode = await prisma.episode.findUnique({
      where: { id: req.params.id },
      include: {
        series: true,
        playlist: true,
        document: true
      }
    });
    if (!episode) {
      return res.status(404).json({ error: 'Episode not found' });
    }
    res.json(episode);
  } catch (error) {
    logger.error('Error fetching episode:', error);
    res.status(500).json({ error: 'Failed to fetch episode' });
  }
});

// Create episode
episodeRouter.post('/', async (req, res) => {
  try {
    const {
      seriesId,
      playlistId,
      sourceType = 'prompt',
      sourceDocumentId,
      sourceChunkIndex,
      queueImmediately = false // Option to queue immediately
    } = req.body;

    const episode = await prisma.episode.create({
      data: {
        seriesId,
        playlistId: playlistId || null,
        sourceType,
        sourceDocumentId: sourceDocumentId || null,
        sourceChunkIndex: sourceChunkIndex || null,
        state: queueImmediately ? 'Queued' : 'Draft'
      }
    });

    // If queueImmediately is true, add to queue
    if (queueImmediately) {
      try {
        const { getQueue } = await import('../services/queue.js');
        const queue = getQueue();
        await queue.add('generate-episode', { episodeId: episode.id });
        logger.info(`Episode ${episode.id} created and queued for generation`);
      } catch (queueError) {
        logger.error('Error queuing episode:', queueError);
        // Don't fail the request, just log the error
        // Episode is created but not queued
      }
    }

    res.status(201).json(episode);
  } catch (error) {
    logger.error('Error creating episode:', error);
    res.status(500).json({ error: 'Failed to create episode' });
  }
});

// Update episode
episodeRouter.put('/:id', async (req, res) => {
  try {
    const episode = await prisma.episode.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json(episode);
  } catch (error) {
    logger.error('Error updating episode:', error);
    res.status(500).json({ error: 'Failed to update episode' });
  }
});

// Delete episode
episodeRouter.delete('/:id', async (req, res) => {
  try {
    await prisma.episode.delete({
      where: { id: req.params.id }
    });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting episode:', error);
    res.status(500).json({ error: 'Failed to delete episode' });
  }
});

// Retry failed episode
episodeRouter.post('/:id/retry', async (req, res) => {
  try {
    const episode = await prisma.episode.update({
      where: { id: req.params.id },
      data: {
        state: 'Queued',
        errorMessage: null,
        retryCount: { increment: 1 }
      }
    });
    
    // Requeue the episode for processing
    try {
      const { getQueue } = await import('../services/queue.js');
      const queue = getQueue();
      await queue.add('generate-episode', { episodeId: episode.id });
      logger.info(`Episode ${episode.id} requeued for retry`);
    } catch (queueError) {
      logger.error('Error requeuing episode:', queueError);
      // Don't fail the request, just log the error
    }
    
    res.json(episode);
  } catch (error) {
    logger.error('Error retrying episode:', error);
    res.status(500).json({ error: 'Failed to retry episode' });
  }
});

// Approve episode and upload to YouTube
episodeRouter.post('/:id/approve', async (req, res) => {
  try {
    const { youtubeScheduledAt } = req.body; // Optional: schedule for specific date
    
    const episode = await prisma.episode.findUnique({
      where: { id: req.params.id },
      include: {
        series: true
      }
    });

    if (!episode) {
      return res.status(404).json({ error: 'Episode not found' });
    }

    if (episode.state !== 'Rendered') {
      return res.status(400).json({ 
        error: 'Episode must be in Rendered state to approve',
        currentState: episode.state
      });
    }

    if (!episode.videoPath) {
      return res.status(400).json({ error: 'Episode video not found' });
    }

    if (!episode.series.defaultYoutubeChannel) {
      return res.status(400).json({ 
        error: 'No default YouTube channel configured for this series',
        message: 'Please set a default YouTube channel in the series settings'
      });
    }

    // Upload to YouTube
    try {
      const { youtubeUploader } = await import('../services/youtubeUploader.js');
      
      const scheduledDate = youtubeScheduledAt 
        ? new Date(youtubeScheduledAt) 
        : episode.youtubeScheduledAt || undefined;

      const videoId = await youtubeUploader.uploadVideo(
        episode.videoPath,
        episode.title || 'Untitled Video',
        episode.description || '',
        episode.series.defaultYoutubeChannel,
        scheduledDate
      );

      // Update episode state
      const updatedEpisode = await prisma.episode.update({
        where: { id: req.params.id },
        data: {
          youtubeVideoId: videoId,
          state: scheduledDate ? 'Scheduled' : 'Published',
          scheduledAt: scheduledDate || new Date(),
          publishedAt: scheduledDate ? undefined : new Date(),
          youtubeScheduledAt: scheduledDate || null,
          youtubePublishedAt: scheduledDate ? undefined : new Date()
        }
      });

      logger.info(`Episode ${episode.id} approved and uploaded to YouTube: ${videoId}`);
      res.json(updatedEpisode);
    } catch (uploadError: any) {
      logger.error(`YouTube upload failed for episode ${episode.id}:`, uploadError);
      res.status(500).json({ 
        error: 'Failed to upload to YouTube',
        message: uploadError.message || 'Unknown error'
      });
    }
  } catch (error: any) {
    logger.error('Error approving episode:', error);
    res.status(500).json({ error: 'Failed to approve episode', message: error.message });
  }
});
