import { google } from 'googleapis';
import { promises as fs } from 'fs';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';
import { decrypt } from '../utils/encryption.js';

export class YoutubeUploader {
  async getAuthClient(channelId: string) {
    const channel = await prisma.youtubeChannel.findUnique({
      where: { channelId }
    });

    if (!channel) {
      throw new Error(`Channel ${channelId} not found. Please add it in Settings.`);
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    // Check if token needs refresh
    if (channel.tokenExpiresAt && channel.tokenExpiresAt < new Date()) {
      oauth2Client.setCredentials({
        refresh_token: decrypt(channel.refreshToken)
      });

      try {
        const { credentials } = await oauth2Client.refreshAccessToken();
        
        await prisma.youtubeChannel.update({
          where: { channelId },
          data: {
            accessToken: credentials.access_token ? encrypt(credentials.access_token) : channel.accessToken,
            tokenExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null
          }
        });

        oauth2Client.setCredentials(credentials);
        logger.info(`Refreshed access token for channel ${channelId}`);
      } catch (error) {
        logger.error(`Failed to refresh token for channel ${channelId}:`, error);
        throw new Error('Token refresh failed. Please reconnect the channel in Settings.');
      }
    } else {
      oauth2Client.setCredentials({
        access_token: decrypt(channel.accessToken),
        refresh_token: decrypt(channel.refreshToken)
      });
    }

    return oauth2Client;
  }

  async uploadVideo(
    videoPath: string,
    title: string,
    description: string,
    channelId: string,
    scheduledAt?: Date
  ): Promise<string> {
    try {
      const auth = await this.getAuthClient(channelId);
      const youtube = google.youtube('v3');

      const fileSize = (await fs.stat(videoPath)).size;
      
      const res = await youtube.videos.insert({
        auth,
        part: ['snippet', 'status'],
        requestBody: {
          snippet: {
            title,
            description,
            categoryId: '22', // People & Blogs
            tags: []
          },
          status: {
            privacyStatus: 'private',
            publishAt: scheduledAt?.toISOString()
          }
        },
        media: {
          body: await fs.readFile(videoPath)
        }
      }, {
        onUploadProgress: (event) => {
          if (event.bytesRead && fileSize) {
            const progress = Math.round((event.bytesRead / fileSize) * 100);
            logger.info(`Upload progress: ${progress}%`);
          }
        }
      });

      const videoId = res.data.id;
      if (!videoId) {
        throw new Error('No video ID returned from YouTube');
      }

      logger.info(`Video uploaded: ${videoId}`);
      return videoId;
    } catch (error) {
      logger.error('Error uploading video to YouTube:', error);
      throw error;
    }
  }
}

export const youtubeUploader = new YoutubeUploader();
