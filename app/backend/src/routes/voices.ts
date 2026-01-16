import { Router } from 'express';
import { logger } from '../utils/logger.js';

export const voicesRouter = Router();

// Get all available ElevenLabs voices
voicesRouter.get('/elevenlabs', async (req, res) => {
  try {
    const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
    if (!elevenLabsApiKey) {
      return res.status(400).json({ 
        error: 'ELEVENLABS_API_KEY not configured',
        message: 'Please set ELEVENLABS_API_KEY in your environment variables'
      });
    }

    const response = await fetch('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: {
        'xi-api-key': elevenLabsApiKey
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error(`ElevenLabs API error: ${response.status} ${response.statusText} - ${errorText}`);
      return res.status(response.status).json({ 
        error: 'Failed to fetch voices from ElevenLabs',
        message: errorText
      });
    }

    const data = await response.json();
    
    // Transform the response to include useful metadata
    const voices = (data.voices || []).map((voice: any) => ({
      voice_id: voice.voice_id,
      name: voice.name,
      category: voice.category || 'premade',
      description: voice.description || '',
      preview_url: voice.preview_url || null,
      labels: voice.labels || {},
      settings: voice.settings || null,
      // Extract gender from labels if available
      gender: voice.labels?.gender || (voice.name?.toLowerCase().includes('male') || voice.name?.toLowerCase().includes('adam') ? 'male' : 
              voice.name?.toLowerCase().includes('female') || voice.name?.toLowerCase().includes('rachel') || voice.name?.toLowerCase().includes('bella') ? 'female' : null),
      // Extract accent/language info
      accent: voice.labels?.accent || null,
      age: voice.labels?.age || null,
      use_case: voice.labels?.use_case || null
    }));

    res.json({ voices });
  } catch (error: any) {
    logger.error('Error fetching ElevenLabs voices:', error);
    res.status(500).json({ 
      error: 'Failed to fetch voices',
      message: error.message || 'Unknown error'
    });
  }
});

// Get a specific voice by ID
voicesRouter.get('/elevenlabs/:voiceId', async (req, res) => {
  try {
    const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
    if (!elevenLabsApiKey) {
      return res.status(400).json({ 
        error: 'ELEVENLABS_API_KEY not configured'
      });
    }

    const { voiceId } = req.params;
    const response = await fetch(`https://api.elevenlabs.io/v1/voices/${voiceId}`, {
      method: 'GET',
      headers: {
        'xi-api-key': elevenLabsApiKey
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      return res.status(response.status).json({ 
        error: 'Failed to fetch voice from ElevenLabs',
        message: errorText
      });
    }

    const voice = await response.json();
    res.json(voice);
  } catch (error: any) {
    logger.error('Error fetching ElevenLabs voice:', error);
    res.status(500).json({ 
      error: 'Failed to fetch voice',
      message: error.message || 'Unknown error'
    });
  }
});
