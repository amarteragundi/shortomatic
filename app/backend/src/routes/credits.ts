import { Router } from 'express';
import { logger } from '../utils/logger.js';

export const creditsRouter = Router();

// Get credits/usage information from all services
creditsRouter.get('/', async (req, res) => {
  try {
    const credits: Record<string, any> = {};

    // Fetch ElevenLabs subscription info
    try {
      const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
      if (elevenLabsApiKey) {
        const response = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
          method: 'GET',
          headers: {
            'xi-api-key': elevenLabsApiKey
          }
        });

        if (response.ok) {
          const data = await response.json();
          credits.elevenlabs = {
            service: 'ElevenLabs',
            status: 'connected',
            tier: data.tier || 'unknown',
            characterCount: data.character_count || 0,
            characterLimit: data.character_limit || 0,
            charactersRemaining: (data.character_limit || 0) - (data.character_count || 0),
            charactersUsed: data.character_count || 0,
            nextCharacterCountResetUnix: data.next_character_count_reset_unix || null,
            canExtendCharacterLimit: data.can_extend_character_limit || false,
            currency: data.currency || 'USD',
            availableModels: data.available_models || []
          };
        } else {
          credits.elevenlabs = {
            service: 'ElevenLabs',
            status: 'error',
            error: `API returned ${response.status}`
          };
        }
      } else {
        credits.elevenlabs = {
          service: 'ElevenLabs',
          status: 'not_configured',
          message: 'ELEVENLABS_API_KEY not set'
        };
      }
    } catch (error: any) {
      logger.error('Error fetching ElevenLabs credits:', error);
      credits.elevenlabs = {
        service: 'ElevenLabs',
        status: 'error',
        error: error.message || 'Unknown error'
      };
    }

    // Fetch Gemini API usage (limited - Google doesn't provide direct API for quota)
    try {
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (geminiApiKey) {
        // Note: Google Gemini API doesn't provide a direct endpoint for quota/usage
        // Users need to check Google Cloud Console
        credits.gemini = {
          service: 'Google Gemini',
          status: 'connected',
          message: 'API key is configured. Check Google Cloud Console for detailed usage.',
          note: 'Visit https://console.cloud.google.com/apis/api/generativelanguage.googleapis.com/quotas to view quota usage',
          apiKeyConfigured: true
        };
      } else {
        credits.gemini = {
          service: 'Google Gemini',
          status: 'not_configured',
          message: 'GEMINI_API_KEY not set'
        };
      }
    } catch (error: any) {
      logger.error('Error checking Gemini API:', error);
      credits.gemini = {
        service: 'Google Gemini',
        status: 'error',
        error: error.message || 'Unknown error'
      };
    }

    // Fetch NanoBanana credits (when implemented)
    try {
      const nanobananaApiKey = process.env.NANOBANANA_API_KEY;
      if (nanobananaApiKey) {
        // Note: Check NanoBanana API documentation for credit endpoint
        // This is a placeholder - adjust based on actual API
        credits.nanobanana = {
          service: 'NanoBanana',
          status: 'connected',
          message: 'API key is configured. Check NanoBanana dashboard for credit details.',
          apiKeyConfigured: true
        };
      } else {
        credits.nanobanana = {
          service: 'NanoBanana',
          status: 'not_configured',
          message: 'NANOBANANA_API_KEY not set'
        };
      }
    } catch (error: any) {
      logger.error('Error checking NanoBanana API:', error);
      credits.nanobanana = {
        service: 'NanoBanana',
        status: 'error',
        error: error.message || 'Unknown error'
      };
    }

    // Google Cloud services (Imagen, Text-to-Speech if still used)
    try {
      const googleCloudProject = process.env.GOOGLE_CLOUD_PROJECT;
      if (googleCloudProject) {
        credits.googleCloud = {
          service: 'Google Cloud',
          status: 'configured',
          projectId: googleCloudProject,
          message: 'Check Google Cloud Console for billing and quota details',
          consoleUrl: `https://console.cloud.google.com/billing?project=${googleCloudProject}`
        };
      } else {
        credits.googleCloud = {
          service: 'Google Cloud',
          status: 'not_configured',
          message: 'GOOGLE_CLOUD_PROJECT not set'
        };
      }
    } catch (error: any) {
      logger.error('Error checking Google Cloud:', error);
      credits.googleCloud = {
        service: 'Google Cloud',
        status: 'error',
        error: error.message || 'Unknown error'
      };
    }

    res.json({ credits });
  } catch (error: any) {
    logger.error('Error fetching credits:', error);
    res.status(500).json({
      error: 'Failed to fetch credits',
      message: error.message || 'Unknown error'
    });
  }
});
