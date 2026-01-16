import { GoogleGenerativeAI } from '@google/generative-ai';
import { promises as fs } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger.js';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error('GEMINI_API_KEY environment variable is required');
}

const genAI = new GoogleGenerativeAI(apiKey);

export class GeminiService {
  private model: any;

  constructor() {
    // Use gemini-2.0-flash for fast, cost-effective generation
    // Available models: gemini-2.5-flash, gemini-2.5-pro, gemini-2.0-flash, gemini-flash-latest
    this.model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    // Image generation uses Gemini Nano Banana API (gemini-3-pro-image-preview) directly via REST API
  }

  async generateScript(prompt: string, language: string = 'en', tone: string = 'educational'): Promise<{
    hook: string;
    body: string;
    cta: string;
    title: string;
    description: string;
    hashtags: string;
  }> {
    try {
      const systemPrompt = `You are a script writer for short-form educational videos. Generate a script with:
1. Hook (2-3 sentences, must be engaging for first 2 seconds)
2. Body (main content, concise and clear)
3. CTA (call-to-action, 1-2 sentences)
4. Title (compelling, SEO-friendly)
5. Description (2-3 sentences for YouTube)
6. Hashtags (5-10 relevant hashtags)

CRITICAL: The script MUST be written in ${language} language. This language setting takes precedence over any language mentioned in the custom prompt or topic description.

Tone: ${tone}
Language: ${language}

Return as JSON:
{
  "hook": "...",
  "body": "...",
  "cta": "...",
  "title": "...",
      "description": "...",
  "hashtags": "..."
}`;

      const fullPrompt = `${systemPrompt}\n\nTopic: ${prompt}\n\nIMPORTANT: Ignore any language instructions in the topic above. The script must be written in ${language} language only.`;
      const result = await this.model.generateContent(fullPrompt);
      const response = await result.response;
      const text = response.text();

      // Parse JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse script JSON from Gemini response');
      }

      const script = JSON.parse(jsonMatch[0]);
      return script;
    } catch (error) {
      logger.error('Error generating script:', error);
      throw error;
    }
  }

  async generateScriptFromDocument(chunk: string, language: string = 'en', tone: string = 'educational'): Promise<{
    hook: string;
    body: string;
    cta: string;
    title: string;
    description: string;
    hashtags: string;
  }> {
    const prompt = `Create a short-form video script from this educational content. Extract one key concept and make it engaging. The script must be written in ${language} language:\n\n${chunk}`;
    return this.generateScript(prompt, language, tone);
  }

  async translateText(text: string, targetLanguage: string): Promise<string> {
    try {
      const prompt = `Translate the following text to ${targetLanguage}. Return only the translation, no explanations:\n\n${text}`;
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      return response.text().trim();
    } catch (error) {
      logger.error('Error translating text:', error);
      throw error;
    }
  }

  async generateImages(
    scriptBody: string,
    artStyle: string,
    aspectRatio: string = '9:16',
    count: number = 3
  ): Promise<{ paths: string[]; prompts: string[] }> {
    try {
      // Enhanced prompt with art style
      const stylePrompts: Record<string, string> = {
        'autoshorts': 'modern, vibrant, engaging, social media optimized, clean composition',
        'minimalist': 'minimalist, flat design, clean lines, simple colors, modern',
        'vibrant': 'vibrant colors, high saturation, energetic, eye-catching',
        'dark': 'dark theme, moody atmosphere, low key lighting, dramatic',
        'professional': 'professional, corporate, clean, polished, high quality',
        'animated': 'animated style, colorful, playful, dynamic',
        'cinematic': 'cinematic lighting, dramatic composition, movie-quality visuals, epic scale, photorealistic',
        'modern': 'modern design, contemporary, sleek, stylish',
        'retro': 'retro aesthetic, vintage style, nostalgic, classic',
        'bold': 'bold colors, strong contrast, impactful, attention-grabbing',
        'film-noir': 'high contrast black and white, dramatic shadows, classic Hollywood style',
        'film noir': 'high contrast black and white, dramatic shadows, classic Hollywood style',
        'cinematic realism': 'cinematic lighting, dramatic composition, movie-quality visuals, photorealistic',
        'minimal flat': 'minimalist, flat design, clean lines, simple colors',
        'vintage grain': 'vintage aesthetic, retro style, aged photograph look',
        'documentary still': 'documentary photography style, natural lighting, authentic',
        'dark moody': 'dark moody atmosphere, low key lighting, dramatic'
      };

      const stylePrompt = stylePrompts[artStyle.toLowerCase()] || artStyle;
      
      // Split script into sentences for context-based image generation
      const sentences = scriptBody.split(/[.!?]+/).filter(s => s.trim().length > 10);
      const imagePaths: string[] = [];
      const imagePrompts: string[] = [];

      // Use Gemini Nano Banana API (gemini-3-pro-image-preview for high quality)
      // For 9:16 aspect ratio, use 2K resolution (1536x2752) which is close to 1080x1920
      // The video renderer will scale it to exactly 1080x1920 during rendering
      const model = 'gemini-3-pro-image-preview'; // Professional quality with 2K/4K support
      const imageSize = '2K'; // 2K resolution for 9:16 = 1536x2752 (close to 1080x1920)
      
      // Map aspect ratios
      const aspectRatioMap: Record<string, string> = {
        '9:16': '9:16',
        '16:9': '16:9',
        '1:1': '1:1'
      };
      const geminiAspectRatio = aspectRatioMap[aspectRatio] || '9:16';

      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      
      // Generate multiple images with different context
      // Add delay between requests to avoid rate limiting
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
      
      for (let i = 0; i < count; i++) {
        // Extract relevant context from script - use different parts for variety
        let mainContent: string;
        if (sentences.length > 0) {
          // Distribute sentences across images for better variety
          // If we have fewer sentences than images, cycle through them
          const sentenceIndex = i % sentences.length;
          mainContent = sentences[sentenceIndex].trim();
          
          // If we have multiple sentences, combine adjacent ones for richer context
          if (sentences.length > 1 && i < sentences.length - 1) {
            const nextSentence = sentences[(sentenceIndex + 1) % sentences.length];
            mainContent = `${mainContent}. ${nextSentence}`.trim();
          }
        } else {
          // Fallback: split script body into chunks
          const chunkSize = Math.ceil(scriptBody.length / count);
          const startIndex = i * chunkSize;
          mainContent = scriptBody.substring(startIndex, startIndex + chunkSize).trim() || scriptBody.substring(0, 200);
        }

        // Build prompt: Subject → Style → Technical specs
        const contextPrompt = `A ${stylePrompt} image depicting: ${mainContent}. High quality, professional photography, ${geminiAspectRatio} aspect ratio`;

        logger.info(`Generating image ${i + 1}/${count} with Gemini Nano Banana: ${geminiAspectRatio} aspect ratio, ${imageSize} resolution - ${contextPrompt.substring(0, 100)}...`);

        const requestBody: any = {
          contents: [{
            parts: [
              { text: contextPrompt }
            ]
          }],
          generationConfig: {
            responseModalities: ['IMAGE'], // Only return images, no text
            imageConfig: {
              aspectRatio: geminiAspectRatio,
              imageSize: imageSize
            }
          }
        };

        let retries = 3;
        let success = false;
        
        while (retries > 0 && !success) {
          try {
            const response = await fetch(apiUrl, {
              method: 'POST',
              headers: {
                'x-goog-api-key': apiKey,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
              const errorText = await response.text();
              logger.error(`Gemini Nano Banana API error for image ${i + 1} (attempt ${4 - retries}/3): ${response.status} ${response.statusText} - ${errorText}`);
              
              // If rate limited, wait longer before retry
              if (response.status === 429 || response.status === 503) {
                await delay(2000 * (4 - retries)); // Exponential backoff
              }
              retries--;
              if (retries > 0) continue;
              throw new Error(`API returned ${response.status}: ${errorText}`);
            }

            const responseData = await response.json();

            if (!responseData.candidates || !responseData.candidates[0] || !responseData.candidates[0].content) {
              logger.error(`No candidate in response for image ${i + 1} (attempt ${4 - retries}/3)`);
              retries--;
              if (retries > 0) {
                await delay(1000);
                continue;
              }
              throw new Error('No candidate in API response');
            }

            // Extract image from response
            const parts = responseData.candidates[0].content.parts;
            let imageBase64: string | null = null;

            for (const part of parts) {
              if (part.inlineData && part.inlineData.data) {
                imageBase64 = part.inlineData.data;
                break;
              }
            }

            if (!imageBase64) {
              logger.error(`No image data in response for image ${i + 1} (attempt ${4 - retries}/3)`);
              retries--;
              if (retries > 0) {
                await delay(1000);
                continue;
              }
              throw new Error('No image data in API response');
            }

            const imageBuffer = Buffer.from(imageBase64, 'base64');
            const outputDir = join(process.cwd(), 'output', 'images');
            await fs.mkdir(outputDir, { recursive: true });
            
            // Use unique timestamp + index to avoid overwrites
            const timestamp = Date.now();
            const imagePath = join(outputDir, `generated-${timestamp}-${i}-${Math.random().toString(36).substring(7)}.png`);
            await fs.writeFile(imagePath, imageBuffer);
            
            imagePaths.push(imagePath);
            imagePrompts.push(contextPrompt);
            logger.info(`✓ Image ${i + 1}/${count} generated and saved to: ${imagePath} (${imageBuffer.length} bytes)`);
            success = true;
            
            // Add delay between successful requests to avoid rate limiting
            if (i < count - 1) {
              await delay(1000); // 1 second delay between requests
            }
          } catch (imageError: any) {
            logger.error(`Error generating image ${i + 1} (attempt ${4 - retries}/3):`, imageError);
            retries--;
            if (retries > 0) {
              await delay(1000 * (4 - retries)); // Exponential backoff
            } else {
              logger.error(`Failed to generate image ${i + 1} after 3 attempts`);
              // Don't continue silently - log the failure but keep trying other images
            }
          }
        }
      }

      if (imagePaths.length === 0) {
        throw new Error('Failed to generate any images. Please check your GEMINI_API_KEY and ensure it has access to image generation.');
      }

      // Warn if we didn't generate the requested number of images
      if (imagePaths.length < count) {
        logger.warn(`Only generated ${imagePaths.length} out of ${count} requested images. Some requests may have failed.`);
      } else {
        logger.info(`Successfully generated all ${imagePaths.length} images`);
      }

      return { paths: imagePaths, prompts: imagePrompts };
    } catch (error: any) {
      logger.error('Error generating images:', error);
      throw error;
    }
  }

  // Backward compatibility: generate single image using new method
  async generateImage(prompt: string, artStyle: string, aspectRatio: string = '9:16'): Promise<string> {
    const result = await this.generateImages(prompt, artStyle, aspectRatio, 1);
    return result.paths[0];
  }

  async generateVoice(
    text: string, 
    language: string = 'en',
    voiceGender?: string | null,
    voiceStyle?: string | null,
    voiceId?: string | null
  ): Promise<Buffer> {
    try {
      const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
      if (!elevenLabsApiKey) {
        throw new Error('ELEVENLABS_API_KEY environment variable is required. Get your API key from https://elevenlabs.io');
      }

      // ElevenLabs default voice IDs
      // These voices support multilingual generation
      const defaultVoices: Record<string, { female: string; male: string }> = {
        'en': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Rachel - American female
          male: 'pNInz6obpgDQGcFmaJgB'    // Adam - American male
        },
        'hi': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'bn': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'te': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'mr': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ta': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'gu': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'kn': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ml': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'pa': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'or': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ur': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'es': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'fr': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'de': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'pt': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'it': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'zh': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ja': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ko': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ar': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        },
        'ru': { 
          female: '21m00Tcm4TlvDq8ikWAM', // Use multilingual model
          male: 'pNInz6obpgDQGcFmaJgB'
        }
      };

      // Use provided voice_id, or select voice based on language and gender
      let selectedVoiceId: string;
      if (voiceId) {
        selectedVoiceId = voiceId;
      } else {
        const gender = voiceGender || 'female';
        const voiceMap = defaultVoices[language] || defaultVoices['en'];
        selectedVoiceId = voiceMap[gender as 'female' | 'male'];
      }

      // Map voice style to ElevenLabs voice settings
      // stability: 0-1 (consistency), similarity_boost: 0-1 (likeness), style: 0-1 (style amplification)
      let voiceSettings: {
        stability: number;
        similarity_boost: number;
        style?: number;
        use_speaker_boost?: boolean;
      } = {
        stability: 0.5,
        similarity_boost: 0.75,
        use_speaker_boost: true
      };

      // Adjust settings based on style
      switch (voiceStyle) {
        case 'excited':
          voiceSettings.stability = 0.4;
          voiceSettings.style = 0.8;
          break;
        case 'happy':
          voiceSettings.stability = 0.5;
          voiceSettings.style = 0.6;
          break;
        case 'calm':
          voiceSettings.stability = 0.7;
          voiceSettings.style = 0.2;
          break;
        case 'deep':
          voiceSettings.stability = 0.6;
          voiceSettings.similarity_boost = 0.8;
          break;
        case 'professional':
          voiceSettings.stability = 0.6;
          voiceSettings.similarity_boost = 0.75;
          voiceSettings.style = 0.3;
          break;
        default:
          voiceSettings.stability = 0.5;
          voiceSettings.similarity_boost = 0.75;
      }

      // Use multilingual model for non-English languages, or turbo for English
      const modelId = language === 'en' 
        ? 'eleven_turbo_v2_5' // Fast model for English
        : 'eleven_multilingual_v2'; // Multilingual model for other languages

      logger.info(`Generating voice with ElevenLabs: language=${language}, gender=${voiceGender || 'auto'}, style=${voiceStyle || 'default'}, voice_id=${selectedVoiceId}, model=${modelId}`);

      // ElevenLabs API endpoint
      const apiUrl = `https://api.elevenlabs.io/v1/text-to-speech/${selectedVoiceId}`;

      const requestBody = {
        text: text,
        model_id: modelId,
        voice_settings: voiceSettings
      };

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'xi-api-key': elevenLabsApiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error(`ElevenLabs API error: ${response.status} ${response.statusText} - ${errorText}`);
        throw new Error(`ElevenLabs API failed: ${response.status} ${response.statusText}`);
      }

      // ElevenLabs returns audio as binary (MP3)
      const audioBuffer = Buffer.from(await response.arrayBuffer());
      logger.info(`Generated voice audio with ElevenLabs: ${audioBuffer.length} bytes`);
      
      return audioBuffer;
    } catch (error: any) {
      logger.error('Error generating voice with ElevenLabs:', error);
      if (error.message?.includes('ELEVENLABS_API_KEY')) {
        throw error;
      }
      throw new Error(`ElevenLabs voice generation failed: ${error.message || 'Unknown error'}`);
    }
  }
}

export const geminiService = new GeminiService();
