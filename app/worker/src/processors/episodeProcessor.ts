import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../../../backend/src/utils/db.js';
import { geminiService } from '../../../backend/src/services/gemini.js';
import { captionGenerator } from '../../../backend/src/services/captionGenerator.js';
import { videoRenderer } from '../../../backend/src/services/videoRenderer.js';
import { youtubeUploader } from '../../../backend/src/services/youtubeUploader.js';
import { getDocumentChunk } from '../../../backend/src/services/documentProcessor.js';
import { logger } from '../../../backend/src/utils/logger.js';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processEpisode(
  episodeId: string,
  onProgress: (progress: number) => Promise<void>
): Promise<void> {
  const episode = await prisma.episode.findUnique({
    where: { id: episodeId },
    include: {
      series: true,
      playlist: true,
      document: true
    }
  });

  if (!episode) {
    throw new Error(`Episode ${episodeId} not found`);
  }

  try {
    await prisma.episode.update({
      where: { id: episodeId },
      data: { state: 'Generating' }
    });

    logger.info(`[Episode ${episodeId}] Starting episode processing...`);
    await onProgress(10);

    // Step 1: Generate script
    logger.info(`[Episode ${episodeId}] Generating script...`);
    let script;
    if (episode.sourceType === 'document' && episode.sourceDocumentId && episode.sourceChunkIndex !== null) {
      const chunk = await getDocumentChunk(episode.sourceDocumentId, episode.sourceChunkIndex);
      if (!chunk) {
        throw new Error(`Document chunk not found for episode ${episodeId}`);
      }
      script = await geminiService.generateScriptFromDocument(
        chunk,
        episode.playlist?.languageOverride || episode.series.language,
        episode.series.tone
      );
    } else {
      // Prompt-based generation
      const prompt = episode.playlist?.customPromptOverride || episode.series.scriptPromptTemplate;
      script = await geminiService.generateScript(
        prompt,
        episode.playlist?.languageOverride || episode.series.language,
        episode.series.tone
      );
    }

    await prisma.episode.update({
      where: { id: episodeId },
      data: {
        script: `${script.hook}\n\n${script.body}\n\n${script.cta}`,
        hook: script.hook,
        body: script.body,
        cta: script.cta,
        title: script.title,
        description: script.description,
        hashtags: Array.isArray(script.hashtags) 
          ? script.hashtags.join(' ') 
          : (script.hashtags || '')
      }
    });

    await onProgress(30);

    // Step 2: Generate multiple images
    const artStyle = episode.playlist?.artStyleOverride || episode.series.defaultArtStyle || 'autoshorts';
    const videoFormat = episode.series.defaultVideoFormat || '9:16';
    const { width, height } = videoRenderer.getRenderProfile(
      videoFormat as '9:16' | '16:9' | '1:1'
    );

    let imagePaths: string[] = [];
    let imagePrompts: string[] = [];
    try {
      logger.info(`Generating images for episode ${episodeId} with art style: ${artStyle}`);
      const imageResult = await geminiService.generateImages(
        script.body || script.script || '',
        artStyle,
        videoFormat,
        3 // Generate 3 images
      );
      imagePaths = imageResult.paths;
      imagePrompts = imageResult.prompts;
      logger.info(`Generated ${imagePaths.length} images successfully`);
    } catch (error: any) {
      logger.error(`Image generation failed for episode ${episodeId}:`, error);
      // Fallback: create placeholder image
      const placeholderPath = path.join(__dirname, '../../../../output/images', `${episodeId}.jpg`);
      await fs.mkdir(path.dirname(placeholderPath), { recursive: true });
      
      // Create a proper placeholder image using sharp with text overlay
      try {
        const sharp = await import('sharp');
        // Create a gradient background instead of solid black
        const svg = `
          <svg width="${width}" height="${height}">
            <defs>
              <linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:#1a1a2e;stop-opacity:1" />
                <stop offset="100%" style="stop-color:#16213e;stop-opacity:1" />
              </linearGradient>
            </defs>
            <rect width="100%" height="100%" fill="url(#grad)"/>
            <text x="50%" y="50%" font-family="Arial, sans-serif" font-size="48" fill="white" text-anchor="middle" dominant-baseline="middle" opacity="0.5">${episode.series?.name || 'Shortomatic'}</text>
          </svg>
        `;
        await sharp.default(Buffer.from(svg))
          .resize(width, height)
          .jpeg({ quality: 85 })
          .toFile(placeholderPath);
        imagePaths = [placeholderPath];
        imagePrompts = ['Placeholder image'];
        logger.info(`Created gradient placeholder image at ${placeholderPath}`);
      } catch (sharpError: any) {
        logger.error(`Failed to create placeholder image with sharp:`, sharpError);
        // Last resort: try using ffmpeg to create a solid color image
        try {
          const { exec } = await import('child_process');
          const { promisify } = await import('util');
          const execAsync = promisify(exec);
          await execAsync(`ffmpeg -f lavfi -i color=c=0x1e1e1e:s=${width}x${height}:d=1 -frames:v 1 -y "${placeholderPath}"`);
          imagePaths = [placeholderPath];
          imagePrompts = ['Placeholder image'];
          logger.info(`Created placeholder image using ffmpeg at ${placeholderPath}`);
        } catch (ffmpegError) {
          logger.error(`Failed to create placeholder image:`, ffmpegError);
          throw new Error(`Could not create placeholder image for episode ${episodeId}`);
        }
      }
    }

    // Update episode with multiple images
    await prisma.episode.update({
      where: { id: episodeId },
      data: {
        imagePaths: JSON.stringify(imagePaths),
        imagePrompts: JSON.stringify(imagePrompts),
        imagePath: imagePaths[0] // Keep for backward compatibility
      }
    });

    await onProgress(50);

    // Step 3: Generate voice
    logger.info(`[Episode ${episodeId}] Generating voice...`);
    const language = episode.playlist?.languageOverride || episode.series.language;
    const fullScript = `${script.hook}\n\n${script.body}\n\n${script.cta}`;
    
    // Get voice preferences (playlist override > series default)
    let voiceGender: string | null = null;
    let voiceStyle: string | null = null;
    let voiceId: string | null = null;
    
    if (episode.playlist?.voiceOverride) {
      try {
        const voiceOverride = JSON.parse(episode.playlist.voiceOverride);
        voiceGender = voiceOverride.gender || null;
        voiceStyle = voiceOverride.style || null;
        voiceId = voiceOverride.voice_id || null; // Support voice_id from playlist
      } catch (e) {
        logger.warn(`Failed to parse voiceOverride for episode ${episodeId}:`, e);
      }
    }
    
    // Fall back to series defaults if not set in playlist
    if (!voiceGender) {
      voiceGender = episode.series.defaultVoiceGender || null;
    }
    if (!voiceStyle) {
      voiceStyle = episode.series.defaultVoiceStyle || null;
    }
    
    const audioPath = path.join(__dirname, '../../../../output/audio', `${episodeId}.mp3`);
    await fs.mkdir(path.dirname(audioPath), { recursive: true });
    
    try {
      logger.info(`Generating voice for episode ${episodeId} in language: ${language}, gender: ${voiceGender || 'default'}, style: ${voiceStyle || 'default'}, voice_id: ${voiceId || 'auto'}`);
      const audioBuffer = await geminiService.generateVoice(fullScript, language, voiceGender, voiceStyle, voiceId);
      await fs.writeFile(audioPath, audioBuffer);
      logger.info(`Voice generated successfully: ${audioPath}`);
    } catch (error: any) {
      logger.error(`Voice generation failed for episode ${episodeId}:`, error);
      // Create silent MP3 placeholder using ffmpeg if available
      try {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        const scriptDuration = Math.max(10, Math.ceil(fullScript.length / 10)); // Estimate duration
        await execAsync(`ffmpeg -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -t ${scriptDuration} -q:a 9 -acodec libmp3lame -y "${audioPath}"`);
        logger.info(`Created silent MP3 placeholder: ${audioPath}`);
      } catch (ffmpegError) {
        logger.warn(`Could not create silent MP3, using empty file: ${ffmpegError}`);
        // Last resort: empty file (will cause video rendering to fail, but episode will complete)
        await fs.writeFile(audioPath, Buffer.alloc(0));
      }
    }

    await prisma.episode.update({
      where: { id: episodeId },
      data: { audioPath }
    });

    await onProgress(70);

    // Step 4: Generate captions (only if audio file exists and is valid)
    logger.info(`[Episode ${episodeId}] Generating captions...`);
    try {
      const audioStats = await fs.stat(audioPath);
      if (audioStats.size > 0) {
        // Pass script text for fallback caption generation if Google Cloud is not available
        const words = await captionGenerator.generateWordLevelTimestamps(audioPath, language, fullScript);
        const captionStyle = {
          font: episode.series.defaultCaptionStyle || 'Titan One',
          case: 'upper' as const,
          strokeThickness: 2,
          shadow: true,
          highlightCurrent: true,
          highlightKeywords: [],
          position: 'bottom' as const,
          safeZone: true
        };
        const captionData = captionGenerator.generateCaptionData(words, captionStyle, fullScript);
        
        await prisma.episode.update({
          where: { id: episodeId },
          data: { captionData: JSON.stringify(captionData) }
        });
        logger.info(`Captions generated successfully for episode ${episodeId}`);
      } else {
        logger.warn(`Audio file is empty for episode ${episodeId}, skipping caption generation`);
      }
    } catch (error) {
      logger.warn(`Caption generation failed for episode ${episodeId}, continuing without captions:`, error);
    }

    await onProgress(80);

    // Step 5: Render video
    logger.info(`[Episode ${episodeId}] Starting video rendering...`);
    const videoPath = path.join(__dirname, '../../../../output/videos', `${episodeId}.mp4`);
    await fs.mkdir(path.dirname(videoPath), { recursive: true });

    // Re-fetch episode to get updated captionData
    const updatedEpisode = await prisma.episode.findUnique({
      where: { id: episodeId },
      include: {
        series: true,
        playlist: true
      }
    });

    if (!updatedEpisode) {
      throw new Error(`Episode ${episodeId} not found`);
    }

    const musicPath = updatedEpisode.playlist?.musicOverride 
      ? path.join(__dirname, '../../../../assets/music', updatedEpisode.playlist.musicOverride)
      : undefined;

    const captionData = updatedEpisode.captionData ? JSON.parse(updatedEpisode.captionData) : undefined;
    logger.info(`[Episode ${episodeId}] Caption data for rendering: ${captionData ? `exists, words: ${captionData.words?.length || 0}` : 'null'}`);

    logger.info(`[Episode ${episodeId}] Rendering video with ${imagePaths.length} images, audio: ${audioPath}`);
    try {
      await videoRenderer.render({
        width,
        height,
        aspectRatio: videoFormat as '9:16' | '16:9' | '1:1',
        imagePaths: imagePaths, // Pass all images for sequential display
        audioPath,
        musicPath,
        captionData,
        outputPath: videoPath,
        kenBurns: true,
        transitions: true
      });
      logger.info(`[Episode ${episodeId}] Video rendering completed: ${videoPath}`);
    } catch (error: any) {
      logger.error(`[Episode ${episodeId}] Video rendering failed:`, error);
      throw error;
    }

    await prisma.episode.update({
      where: { id: episodeId },
      data: {
        videoPath,
        state: 'Rendered',
        renderedAt: new Date()
      }
    });

    await onProgress(90);

    // Step 6: Video rendering complete
    // Note: YouTube upload now happens only after approval
    // See /api/episodes/:id/approve endpoint

    await onProgress(100);
    logger.info(`[Episode ${episodeId}] Episode processing completed successfully`);
    await prisma.episode.update({
      where: { id: episodeId },
      data: {
        state: 'Rendered', // Video is ready, waiting for approval
        generatedAt: new Date(),
        renderedAt: new Date()
      }
    });

  } catch (error: any) {
    await prisma.episode.update({
      where: { id: episodeId },
      data: {
        state: 'Failed',
        errorMessage: error.message || 'Unknown error'
      }
    });
    throw error;
  }
}
