import { Router } from 'express';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';
import { encrypt, decrypt } from '../utils/encryption.js';

export const configRouter = Router();

// Get config value
configRouter.get('/:key', async (req, res) => {
  try {
    const config = await prisma.config.findUnique({
      where: { key: req.params.key }
    });
    if (!config) {
      return res.status(404).json({ error: 'Config not found' });
    }
    
    // Decrypt if it's an encrypted value
    let value = config.value;
    try {
      value = decrypt(value);
    } catch {
      // Not encrypted, use as-is
    }
    
    res.json({ key: config.key, value });
  } catch (error) {
    logger.error('Error fetching config:', error);
    res.status(500).json({ error: 'Failed to fetch config' });
  }
});

// Set config value
configRouter.post('/:key', async (req, res) => {
  try {
    const { value, encrypt: shouldEncrypt = false } = req.body;
    
    const finalValue = shouldEncrypt ? encrypt(value) : value;
    
    const config = await prisma.config.upsert({
      where: { key: req.params.key },
      update: { value: finalValue },
      create: { key: req.params.key, value: finalValue }
    });
    
    res.json({ key: config.key, value: shouldEncrypt ? '[encrypted]' : value });
  } catch (error) {
    logger.error('Error setting config:', error);
    res.status(500).json({ error: 'Failed to set config' });
  }
});
