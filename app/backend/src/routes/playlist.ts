import { Router } from 'express';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

export const playlistRouter = Router();

// Helper function to calculate next posting date
function calculateNextPostingDate(frequency: string, days: number[], time: string, fromDate: Date | null = null): Date | null {
  const baseDate = fromDate || new Date();
  const [hours, minutes] = time.split(':').map(Number);
  
  if (frequency === 'weekly') {
    const currentDay = baseDate.getDay();
    const sortedDays = [...days].sort((a, b) => a - b);
    
    // Find next day this week
    for (const day of sortedDays) {
      if (day > currentDay) {
        const nextDate = new Date(baseDate);
        nextDate.setDate(baseDate.getDate() + (day - currentDay));
        nextDate.setHours(hours, minutes, 0, 0);
        return nextDate;
      }
    }
    
    // If no day found this week, use first day next week
    const nextDate = new Date(baseDate);
    nextDate.setDate(baseDate.getDate() + (7 - currentDay + sortedDays[0]));
    nextDate.setHours(hours, minutes, 0, 0);
    return nextDate;
  } else if (frequency === 'monthly') {
    const currentDate = baseDate.getDate();
    const sortedDates = [...days].sort((a, b) => a - b);
    
    // Find next date this month
    for (const date of sortedDates) {
      if (date > currentDate) {
        const nextDate = new Date(baseDate);
        nextDate.setDate(date);
        nextDate.setHours(hours, minutes, 0, 0);
        // Check if date is valid (handles months with fewer days)
        if (nextDate.getDate() === date) {
          return nextDate;
        }
      }
    }
    
    // If no date found this month, use first date next month
    const nextDate = new Date(baseDate);
    nextDate.setMonth(baseDate.getMonth() + 1);
    nextDate.setDate(sortedDates[0]);
    nextDate.setHours(hours, minutes, 0, 0);
    return nextDate;
  }
  
  return null;
}

// Get all playlists for a series
playlistRouter.get('/series/:seriesId', async (req, res) => {
  try {
    const playlists = await prisma.playlist.findMany({
      where: { seriesId: req.params.seriesId },
      include: {
        _count: {
          select: { episodes: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(playlists);
  } catch (error) {
    logger.error('Error fetching playlists:', error);
    res.status(500).json({ error: 'Failed to fetch playlists' });
  }
});

// Get single playlist
playlistRouter.get('/:id', async (req, res) => {
  try {
    const playlist = await prisma.playlist.findUnique({
      where: { id: req.params.id },
      include: {
        series: {
          select: {
            id: true,
            name: true
          }
        },
        episodes: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            state: true,
            createdAt: true,
            youtubeScheduledAt: true
          }
        }
      }
    });
    if (!playlist) {
      return res.status(404).json({ error: 'Playlist not found' });
    }
    res.json(playlist);
  } catch (error) {
    logger.error('Error fetching playlist:', error);
    res.status(500).json({ error: 'Failed to fetch playlist' });
  }
});

// Create playlist
playlistRouter.post('/', async (req, res) => {
  try {
    const {
      seriesId,
      name,
      customPromptOverride,
      artStyleOverride,
      musicOverride,
      languageOverride,
      voiceOverride,
      renderProfileOverride,
      postingFrequency,
      postingDays,
      postingTime,
      isActive = true
    } = req.body;

    // Calculate next posting date if scheduling is enabled
    let nextPostingDate: Date | null = null;
    if (isActive && postingFrequency && postingDays) {
      const days = typeof postingDays === 'string' ? JSON.parse(postingDays) : postingDays;
      if (Array.isArray(days) && days.length > 0) {
        nextPostingDate = calculateNextPostingDate(postingFrequency, days, postingTime || '14:00');
      }
    }

    const playlist = await prisma.playlist.create({
      data: {
        seriesId,
        name,
        customPromptOverride,
        artStyleOverride,
        musicOverride,
        languageOverride,
        voiceOverride: voiceOverride || null,
        renderProfileOverride,
        postingFrequency,
        postingDays: postingDays ? (typeof postingDays === 'string' ? postingDays : JSON.stringify(postingDays)) : null,
        postingTime,
        isActive,
        nextPostingDate
      }
    });

    // Note: Episodes are now created manually, not automatically
    // Users can create episodes through the UI when ready

    res.status(201).json(playlist);
  } catch (error) {
    logger.error('Error creating playlist:', error);
    res.status(500).json({ error: 'Failed to create playlist' });
  }
});


// Update playlist
playlistRouter.put('/:id', async (req, res) => {
  try {
    const {
      name,
      customPromptOverride,
      artStyleOverride,
      musicOverride,
      languageOverride,
      voiceOverride,
      renderProfileOverride,
      postingFrequency,
      postingDays,
      postingTime,
      isActive
    } = req.body;

    // Calculate next posting date if scheduling is enabled
    let nextPostingDate: Date | null = null;
    if (isActive && postingFrequency && postingDays) {
      const days = typeof postingDays === 'string' ? JSON.parse(postingDays) : postingDays;
      if (Array.isArray(days) && days.length > 0) {
        nextPostingDate = calculateNextPostingDate(postingFrequency, days, postingTime || '14:00');
      }
    }

    const updateData: any = {
      name,
      customPromptOverride: customPromptOverride || null,
      artStyleOverride: artStyleOverride || null,
      musicOverride: musicOverride || null,
      languageOverride: languageOverride || null,
      voiceOverride: voiceOverride || null,
      renderProfileOverride: renderProfileOverride || null,
      postingFrequency: isActive && postingFrequency ? postingFrequency : null,
      postingDays: isActive && postingDays && (Array.isArray(postingDays) ? postingDays.length > 0 : postingDays)
        ? (typeof postingDays === 'string' ? postingDays : JSON.stringify(postingDays))
        : null,
      postingTime: isActive && postingTime ? postingTime : null,
      isActive: isActive !== undefined ? isActive : true,
      nextPostingDate
    };

    const playlist = await prisma.playlist.update({
      where: { id: req.params.id },
      data: updateData
    });
    res.json(playlist);
  } catch (error: any) {
    logger.error('Error updating playlist:', error);
    res.status(500).json({ 
      error: 'Failed to update playlist',
      message: error.message || 'Unknown error',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Delete playlist
playlistRouter.delete('/:id', async (req, res) => {
  try {
    await prisma.playlist.delete({
      where: { id: req.params.id }
    });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting playlist:', error);
    res.status(500).json({ error: 'Failed to delete playlist' });
  }
});
