import { Router } from 'express';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

export const seriesRouter = Router();

// Get all series
seriesRouter.get('/', async (req, res) => {
  try {
    const series = await prisma.series.findMany({
      include: {
        playlists: true,
        _count: {
          select: { episodes: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(series);
  } catch (error) {
    logger.error('Error fetching series:', error);
    res.status(500).json({ error: 'Failed to fetch series' });
  }
});

// Get single series
seriesRouter.get('/:id', async (req, res) => {
  try {
    const series = await prisma.series.findUnique({
      where: { id: req.params.id },
      include: {
        playlists: {
          include: {
            _count: {
              select: { episodes: true }
            }
          },
          orderBy: { createdAt: 'desc' }
        },
        episodes: {
          take: 10,
          orderBy: { createdAt: 'desc' }
        }
      }
    });
    if (!series) {
      return res.status(404).json({ error: 'Series not found' });
    }
    
    // Get available YouTube channels for selection
    const channels = await prisma.youtubeChannel.findMany({
      select: {
        id: true,
        channelId: true,
        channelName: true
      },
      orderBy: { channelName: 'asc' }
    });
    
    res.json({ ...series, availableChannels: channels });
  } catch (error) {
    logger.error('Error fetching series:', error);
    res.status(500).json({ error: 'Failed to fetch series' });
  }
});

// Create series
seriesRouter.post('/', async (req, res) => {
  try {
    let {
      name,
      language = 'en',
      tone,
      defaultVideoFormat = '9:16',
      defaultArtStyle,
      defaultCaptionStyle,
      defaultMusicCategory,
      defaultVoiceGender,
      defaultVoiceStyle,
      scriptPromptTemplate = '',
      hookRules,
      ctaRules,
      postingSchedule,
      defaultYoutubeChannel
    } = req.body;

    // If no name provided but channel is selected, use channel name
    if (!name?.trim() && defaultYoutubeChannel) {
      const channel = await prisma.youtubeChannel.findUnique({
        where: { channelId: defaultYoutubeChannel },
        select: { channelName: true }
      });
      if (channel) {
        name = channel.channelName;
      }
    }

    // Validate that we have a name
    if (!name?.trim()) {
      return res.status(400).json({ error: 'Series name is required. Please provide a name or select a YouTube channel.' });
    }

    const series = await prisma.series.create({
      data: {
        name,
        language,
        tone,
        defaultVideoFormat,
        defaultArtStyle,
        defaultCaptionStyle,
        defaultMusicCategory,
        defaultVoiceGender: defaultVoiceGender || null,
        defaultVoiceStyle: defaultVoiceStyle || null,
        scriptPromptTemplate,
        hookRules: hookRules ? JSON.stringify(hookRules) : null,
        ctaRules: ctaRules ? JSON.stringify(ctaRules) : null,
        postingSchedule: postingSchedule ? JSON.stringify(postingSchedule) : null,
        defaultYoutubeChannel
      }
    });

    res.status(201).json(series);
  } catch (error) {
    logger.error('Error creating series:', error);
    res.status(500).json({ error: 'Failed to create series' });
  }
});

// Update series
seriesRouter.put('/:id', async (req, res) => {
  try {
    const updateData: any = { ...req.body };
    
    // If no name provided but channel is selected, use channel name
    if (!updateData.name?.trim() && updateData.defaultYoutubeChannel) {
      const channel = await prisma.youtubeChannel.findUnique({
        where: { channelId: updateData.defaultYoutubeChannel },
        select: { channelName: true }
      });
      if (channel) {
        updateData.name = channel.channelName;
      }
    }

    // Validate that we have a name
    if (!updateData.name?.trim()) {
      return res.status(400).json({ error: 'Series name is required. Please provide a name or select a YouTube channel.' });
    }
    
    // Convert JSON objects to strings for storage
    if (updateData.hookRules && typeof updateData.hookRules === 'object') {
      updateData.hookRules = JSON.stringify(updateData.hookRules);
    }
    if (updateData.ctaRules && typeof updateData.ctaRules === 'object') {
      updateData.ctaRules = JSON.stringify(updateData.ctaRules);
    }
    if (updateData.postingSchedule && typeof updateData.postingSchedule === 'object') {
      updateData.postingSchedule = JSON.stringify(updateData.postingSchedule);
    }

    const series = await prisma.series.update({
      where: { id: req.params.id },
      data: updateData
    });

    res.json(series);
  } catch (error) {
    logger.error('Error updating series:', error);
    res.status(500).json({ error: 'Failed to update series' });
  }
});

// Delete series
seriesRouter.delete('/:id', async (req, res) => {
  try {
    await prisma.series.delete({
      where: { id: req.params.id }
    });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting series:', error);
    res.status(500).json({ error: 'Failed to delete series' });
  }
});
