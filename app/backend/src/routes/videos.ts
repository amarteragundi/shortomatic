import { Router } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import { createReadStream, statSync } from 'fs';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const videoRouter = Router();

// Serve image by episode ID and index
videoRouter.get('/images/:episodeId/:index', async (req, res) => {
  try {
    const { episodeId, index } = req.params;
    const episode = await prisma.episode.findUnique({
      where: { id: episodeId },
      select: { imagePaths: true }
    });

    if (!episode || !episode.imagePaths) {
      return res.status(404).json({ error: 'Episode or images not found' });
    }

    const imagePaths = JSON.parse(episode.imagePaths);
    const imageIndex = parseInt(index, 10);

    if (imageIndex < 0 || imageIndex >= imagePaths.length) {
      return res.status(404).json({ error: 'Image index out of range' });
    }

    const imagePath = imagePaths[imageIndex];
    
    // Check if file exists
    const resolvedPath = path.resolve(imagePath);
    try {
      await fs.access(resolvedPath);
    } catch {
      return res.status(404).json({ error: 'Image file not found on disk' });
    }

    // Determine content type based on file extension
    const ext = path.extname(imagePath).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';

    res.setHeader('Content-Type', contentType);
    res.sendFile(resolvedPath);
  } catch (error: any) {
    logger.error('Error serving image:', error);
    res.status(500).json({ error: 'Failed to serve image' });
  }
});

// Serve video file
videoRouter.get('/:episodeId', async (req, res) => {
  try {
    const episode = await prisma.episode.findUnique({
      where: { id: req.params.episodeId },
      select: { videoPath: true }
    });

    if (!episode || !episode.videoPath) {
      return res.status(404).json({ error: 'Video not found' });
    }

    // Check if file exists
    const videoPath = path.resolve(episode.videoPath);
    try {
      await fs.access(videoPath);
    } catch {
      return res.status(404).json({ error: 'Video file not found on disk' });
    }

    // Set proper headers for video streaming
    const stat = statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      // Handle range requests for video seeking
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = (end - start) + 1;
      const stream = createReadStream(videoPath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': 'video/mp4',
      };
      res.writeHead(206, head);
      stream.pipe(res);
    } else {
      // Send full video
      const head = {
        'Content-Length': fileSize,
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'bytes',
      };
      res.writeHead(200, head);
      createReadStream(videoPath).pipe(res);
    }
  } catch (error) {
    logger.error('Error serving video:', error);
    res.status(500).json({ error: 'Failed to serve video' });
  }
});
