import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';
import { getQueue } from './queue.js';

/**
 * Scheduler service that runs periodically to:
 * 1. Check playlists with active scheduling
 * 2. Generate episodes 1 day before scheduled posting dates
 * 3. Update next posting dates
 */
export class PlaylistScheduler {
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;

  /**
   * Start the scheduler to run every hour
   */
  start(intervalMinutes: number = 60) {
    if (this.intervalId) {
      logger.warn('Scheduler already running');
      return;
    }

    logger.info(`Starting playlist scheduler (checking every ${intervalMinutes} minutes)`);
    
    // Run immediately on start
    this.checkAndGenerateEpisodes();

    // Then run on interval
    this.intervalId = setInterval(() => {
      this.checkAndGenerateEpisodes();
    }, intervalMinutes * 60 * 1000);
  }

  /**
   * Stop the scheduler
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('Playlist scheduler stopped');
    }
  }

  /**
   * Check all active playlists and generate episodes if needed
   */
  async checkAndGenerateEpisodes() {
    if (this.isRunning) {
      logger.debug('Scheduler check already running, skipping');
      return;
    }

    this.isRunning = true;
    try {
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);
      const dayAfter = new Date(tomorrow);
      dayAfter.setDate(tomorrow.getDate() + 1);

      // Find playlists that need episodes generated
      const playlists = await prisma.playlist.findMany({
        where: {
          isActive: true,
          postingFrequency: { not: null },
          postingDays: { not: null },
          OR: [
            { nextPostingDate: null },
            {
              nextPostingDate: {
                gte: tomorrow,
                lt: dayAfter
              }
            }
          ]
        },
        include: {
          series: true
        }
      });

      logger.info(`Found ${playlists.length} playlists to check for episode generation`);

      for (const playlist of playlists) {
        try {
          await this.processPlaylist(playlist, now);
        } catch (error) {
          logger.error(`Error processing playlist ${playlist.id}:`, error);
        }
      }
    } catch (error) {
      logger.error('Error in scheduler check:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Process a single playlist
   */
  private async processPlaylist(playlist: any, now: Date) {
    if (!playlist.postingFrequency || !playlist.postingDays) {
      return;
    }

    const postingDays = JSON.parse(playlist.postingDays);
    if (!Array.isArray(postingDays) || postingDays.length === 0) {
      return;
    }

    // Calculate next posting date
    const nextPostingDate = this.calculateNextPostingDate(
      playlist.postingFrequency,
      postingDays,
      playlist.postingTime || '14:00',
      playlist.nextPostingDate ? new Date(playlist.nextPostingDate) : null
    );

    if (!nextPostingDate) {
      return;
    }

    // Check if we need to generate an episode (1 day before posting)
    const generationDate = new Date(nextPostingDate);
    generationDate.setDate(nextPostingDate.getDate() - 1);
    generationDate.setHours(0, 0, 0, 0);

    const today = new Date(now);
    today.setHours(0, 0, 0, 0);

    // If generation date is today or in the past, generate episode
    if (generationDate <= today) {
      // Check if episode already exists for this posting date
      const existingEpisode = await prisma.episode.findFirst({
        where: {
          playlistId: playlist.id,
          youtubeScheduledAt: nextPostingDate
        }
      });

      if (!existingEpisode) {
        // Generate new episode
        const queue = getQueue();
        
        const episode = await prisma.episode.create({
          data: {
            seriesId: playlist.seriesId,
            playlistId: playlist.id,
            sourceType: 'prompt',
            state: 'Queued',
            youtubeScheduledAt: nextPostingDate
          }
        });

        await queue.add('generate-episode', {
          episodeId: episode.id
        });

        logger.info(`Generated episode ${episode.id} for playlist ${playlist.id}, scheduled for ${nextPostingDate.toISOString()}`);
      }

      // Calculate next posting date after this one
      const nextAfterThis = this.calculateNextPostingDate(
        playlist.postingFrequency,
        postingDays,
        playlist.postingTime || '14:00',
        nextPostingDate
      );

      // Update playlist with next posting date
      await prisma.playlist.update({
        where: { id: playlist.id },
        data: {
          nextPostingDate: nextAfterThis,
          lastGeneratedAt: now
        }
      });
    }
  }

  /**
   * Calculate the next posting date based on frequency and days
   */
  private calculateNextPostingDate(
    frequency: string,
    days: number[],
    time: string,
    fromDate: Date | null = null
  ): Date | null {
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
}

export const playlistScheduler = new PlaylistScheduler();
