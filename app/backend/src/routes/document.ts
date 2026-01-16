import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';
import { processDocument } from '../services/documentProcessor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({
  dest: path.join(__dirname, '../../../output/documents'),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});

export const documentRouter = Router();

// Get all documents for a series
documentRouter.get('/series/:seriesId', async (req, res) => {
  try {
    const documents = await prisma.document.findMany({
      where: { seriesId: req.params.seriesId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(documents);
  } catch (error) {
    logger.error('Error fetching documents:', error);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// Get single document
documentRouter.get('/:id', async (req, res) => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: {
        series: true,
        episodes: true
      }
    });
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(document);
  } catch (error) {
    logger.error('Error fetching document:', error);
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

// Upload document
documentRouter.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { seriesId, chunkingStrategy = 'page' } = req.body;
    if (!seriesId) {
      return res.status(400).json({ error: 'seriesId is required' });
    }

    const fileExt = path.extname(req.file.originalname).toLowerCase();
    let fileType = 'txt';
    if (fileExt === '.pdf') fileType = 'pdf';
    else if (fileExt === '.docx' || fileExt === '.doc') fileType = 'docx';

    const document = await prisma.document.create({
      data: {
        seriesId,
        name: req.file.originalname,
        filePath: req.file.path,
        fileType,
        chunkingStrategy
      }
    });

    // Process document in background
    processDocument(document.id).catch(err => {
      logger.error('Error processing document:', err);
    });

    res.status(201).json(document);
  } catch (error) {
    logger.error('Error uploading document:', error);
    res.status(500).json({ error: 'Failed to upload document' });
  }
});

// Delete document
documentRouter.delete('/:id', async (req, res) => {
  try {
    await prisma.document.delete({
      where: { id: req.params.id }
    });
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting document:', error);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});
