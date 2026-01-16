import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { seriesRouter } from './routes/series.js';
import { playlistRouter } from './routes/playlist.js';
import { episodeRouter } from './routes/episode.js';
import { documentRouter } from './routes/document.js';
import { youtubeRouter } from './routes/youtube.js';
import { queueRouter } from './routes/queue.js';
import { configRouter } from './routes/config.js';
import { videoRouter } from './routes/videos.js';
import { youtubeOAuthRouter } from './routes/youtube-oauth.js';
import { voicesRouter } from './routes/voices.js';
import { creditsRouter } from './routes/credits.js';
import { logger } from './utils/logger.js';
import { playlistScheduler } from './services/scheduler.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/series', seriesRouter);
app.use('/api/playlists', playlistRouter);
app.use('/api/episodes', episodeRouter);
app.use('/api/documents', documentRouter);
app.use('/api/youtube', youtubeRouter);
app.use('/api/queue', queueRouter);
app.use('/api/config', configRouter);
app.use('/api/videos', videoRouter);
app.use('/api/voices', voicesRouter);
app.use('/api/credits', creditsRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  logger.info(`Backend server running on http://localhost:${PORT}`);
  
  // Scheduler disabled - episodes are now created manually
  // const schedulerInterval = parseInt(process.env.SCHEDULER_INTERVAL_MINUTES || '60');
  // playlistScheduler.start(schedulerInterval);
  logger.info('Playlist scheduler disabled - episodes must be created manually');
  
  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully');
    playlistScheduler.stop();
    process.exit(0);
  });
  
  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully');
    playlistScheduler.stop();
    process.exit(0);
  });
});
