import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from '../utils/logger.js';
import { CaptionWord } from './captionGenerator.js';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface RenderConfig {
  width: number;
  height: number;
  aspectRatio: '9:16' | '16:9' | '1:1';
  imagePath?: string; // @deprecated - use imagePaths instead
  imagePaths?: string[]; // Array of image paths to use in sequence
  audioPath: string;
  musicPath?: string;
  captionData?: any;
  outputPath: string;
  kenBurns?: boolean;
  transitions?: boolean;
}

interface ImageSegment {
  imagePath: string;
  startTime: number;
  endTime: number;
  duration: number;
}

export class VideoRenderer {
  async render(config: RenderConfig): Promise<string> {
    try {
      const { width, height, imagePath, imagePaths, audioPath, musicPath, captionData, outputPath, kenBurns = true } = config;

      // Resolve to absolute path and normalize it
      const resolvedOutputPath = path.resolve(path.normalize(outputPath));
      const outputDir = path.dirname(resolvedOutputPath);
      
      // Ensure output directory exists and is writable
      await fs.mkdir(outputDir, { recursive: true });
      
      // Verify directory was created and is accessible
      try {
        await fs.access(outputDir);
      } catch (err) {
        throw new Error(`Cannot access output directory: ${outputDir}. Error: ${err}`);
      }
      
      // Remove existing output file if it exists (to avoid conflicts)
      try {
        await fs.unlink(resolvedOutputPath);
        logger.info(`Removed existing output file: ${resolvedOutputPath}`);
      } catch (err: any) {
        // File doesn't exist, which is fine
        if (err.code !== 'ENOENT') {
          logger.warn(`Could not remove existing output file: ${err.message}`);
        }
      }
      
      logger.info(`Output path: ${resolvedOutputPath}`);
      logger.info(`Output directory: ${outputDir}`);

      // Use imagePaths if provided, otherwise fall back to imagePath
      const images = imagePaths && imagePaths.length > 0 ? imagePaths : (imagePath ? [imagePath] : []);
      if (images.length === 0) {
        throw new Error('No images provided for video rendering');
      }

      // Get audio duration
      const audioDuration = await this.getAudioDuration(audioPath);
      logger.info(`Audio duration: ${audioDuration.toFixed(2)}s, Images: ${images.length}`);

      // Create temporary directory for intermediate files
      const tempDir = path.join(outputDir, 'temp_' + Date.now());
      await fs.mkdir(tempDir, { recursive: true });
      
      // Verify temp directory was created and is writable
      try {
        await fs.access(tempDir);
        // Test write access by creating a test file
        const testFile = path.join(tempDir, '.test_write');
        await fs.writeFile(testFile, 'test');
        await fs.unlink(testFile);
        logger.info(`Temp directory verified and writable: ${tempDir}`);
      } catch (err: any) {
        throw new Error(`Temp directory not accessible or not writable: ${tempDir}. Error: ${err.message}`);
      }

      try {
        // Map images to script segments based on caption timestamps (content-based timing)
        let imageSegments: ImageSegment[] = [];
        
        // Debug caption data
        logger.info(`Caption data check: ${captionData ? 'exists' : 'null'}, words: ${captionData?.words ? captionData.words.length : 'none'}`);
        if (captionData) {
          logger.info(`Caption data keys: ${Object.keys(captionData).join(', ')}`);
          if (captionData.words) {
            logger.info(`First few words: ${JSON.stringify(captionData.words.slice(0, 3))}`);
          }
        }
        
        if (captionData && captionData.words && captionData.words.length > 0) {
          // Group words into segments (sentences/phrases)
          const scriptSegments = this.groupWordsIntoSegments(captionData.words);
          logger.info(`Found ${scriptSegments.length} script segments from captions`);
          
          // Map images to segments
          imageSegments = this.mapImagesToSegments(images, scriptSegments);
          logger.info(`Mapped ${images.length} images to ${imageSegments.length} segments`);
        } else {
          // Fallback: equal time division if no captions
          const imageDuration = audioDuration / images.length;
          logger.info(`No captions available, using equal division: ${imageDuration.toFixed(2)}s per image`);
          images.forEach((imgPath, index) => {
            imageSegments.push({
              imagePath: imgPath,
              startTime: index * imageDuration,
              endTime: (index + 1) * imageDuration,
              duration: imageDuration
            });
          });
        }

        // Create video segments for each image with proper timing
        const videoSegments: string[] = [];
        for (let i = 0; i < imageSegments.length; i++) {
          const segment = imageSegments[i];
          const segmentPath = path.join(tempDir, `segment_${i}.mp4`);
          logger.info(`Creating segment ${i + 1}/${imageSegments.length}: ${segment.duration.toFixed(2)}s (${segment.startTime.toFixed(2)}s - ${segment.endTime.toFixed(2)}s)`);
          await this.createImageSegment(segment.imagePath, width, height, segment.duration, kenBurns, segmentPath);
          videoSegments.push(segmentPath);
        }

        // Concatenate video segments
        const concatListPath = path.join(tempDir, 'concat.txt');
        const concatList = videoSegments.map(seg => `file '${seg.replace(/'/g, "\\'")}'`).join('\n');
        await fs.writeFile(concatListPath, concatList, 'utf-8');

        logger.info('Concatenating video segments...');
        const concatenatedVideo = path.join(tempDir, 'concatenated.mp4');
        await execAsync(`ffmpeg -f concat -safe 0 -i "${concatListPath}" -c copy -y "${concatenatedVideo}"`);

        // Verify concatenated video exists and is valid
        try {
          const concatStats = await fs.stat(concatenatedVideo);
          if (concatStats.size === 0) {
            throw new Error('Concatenated video file is empty');
          }
          logger.info(`Concatenated video created: ${concatStats.size} bytes`);
        } catch (err: any) {
          throw new Error(`Concatenated video file not found or invalid: ${err.message}`);
        }

        // Verify audio file exists
        try {
          const audioStats = await fs.stat(audioPath);
          if (audioStats.size === 0) {
            throw new Error('Audio file is empty');
          }
          logger.info(`Audio file verified: ${audioStats.size} bytes`);
        } catch (err: any) {
          throw new Error(`Audio file not found or invalid: ${audioPath}. Error: ${err.message}`);
        }

        // Verify output directory is still accessible
        try {
          await fs.access(outputDir);
        } catch (err: any) {
          throw new Error(`Output directory no longer accessible: ${outputDir}. Error: ${err.message}`);
        }

        // Add audio and captions
        logger.info('Adding audio and captions...');
        
        // Use absolute paths for all inputs (resolve before Promise)
        const absConcatenatedVideo = path.resolve(concatenatedVideo);
        const absAudioPath = path.resolve(audioPath);
        const absMusicPath = musicPath ? path.resolve(musicPath) : null;
        
        // Write to temporary file first, then move to final location
        // Use a simple filename to avoid any path issues
        const tempOutputPath = path.resolve(tempDir, 'output.mp4');
        
        // Remove temp output file if it exists (from previous failed run)
        try {
          await fs.unlink(tempOutputPath);
          logger.info(`Removed existing temp output file: ${tempOutputPath}`);
        } catch (err: any) {
          if (err.code !== 'ENOENT') {
            logger.warn(`Could not remove existing temp output file: ${err.message}`);
          }
        }
        
        // Verify temp output directory is writable
        try {
          const testFile = path.join(tempDir, '.write_test');
          await fs.writeFile(testFile, 'test');
          await fs.unlink(testFile);
        } catch (err: any) {
          throw new Error(`Cannot write to temp directory: ${tempDir}. Error: ${err.message}`);
        }
        
        logger.info(`Using concatenated video: ${absConcatenatedVideo}`);
        logger.info(`Using audio: ${absAudioPath}`);
        if (absMusicPath) {
          logger.info(`Using music: ${absMusicPath}`);
        }
        logger.info(`Temporary output: ${tempOutputPath}`);
        logger.info(`Final output: ${resolvedOutputPath}`);
        logger.info(`Temp directory: ${tempDir}`);
        logger.info(`Temp directory exists: ${await fs.access(tempDir).then(() => true).catch(() => false)}`);
        
        // Build FFmpeg command directly to avoid fluent-ffmpeg path issues
        const buildFFmpegCommand = (subtitlePath?: string, useAss: boolean = false): string => {
          let cmd = `ffmpeg -i "${absConcatenatedVideo}" -i "${absAudioPath}"`;
          
          // Add music if provided
          if (absMusicPath) {
            cmd += ` -i "${absMusicPath}"`;
            cmd += ` -filter_complex "[1:a]volume=1.0[voice];[2:a]volume=0.1,afade=t=in:ss=0:d=0.3,afade=t=out:st=${audioDuration - 0.3}:d=0.3[music];[voice][music]amix=inputs=2:duration=first:dropout_transition=2[mixed]" -map "[mixed]"`;
          } else {
            cmd += ` -map 1:a`;
          }
          
          // Add video filters (subtitles if provided) - TikTok style word-by-word captions
          if (subtitlePath) {
            // Use ASS format for TikTok-style word-by-word animated captions (preferred)
            const subtitleFile = useAss ? subtitlePath.replace('.srt', '.ass') : subtitlePath;
            
            // Escape path properly for FFmpeg subtitles filter
            // FFmpeg subtitles filter: escape colons with backslash, use forward slashes
            const escapedSubtitlePath = subtitleFile.replace(/\\/g, '/').replace(/:/g, '\\:');
            
            if (useAss) {
              // ASS format supports better styling - use it directly
              const subtitleFilter = `subtitles='${escapedSubtitlePath}'`;
              const escapedFilter = subtitleFilter.replace(/'/g, "'\\''");
              cmd += ` -vf "${escapedFilter}"`;
            } else {
              // Fallback to SRT with styling
              const fontName = captionData.style?.font || 'Arial';
              const fontSize = captionData.style?.fontSize || 28; // Smaller, bottom-aligned, wrapped
              const subtitleFilter = `subtitles='${escapedSubtitlePath}':force_style='FontName=${fontName},FontSize=${fontSize},PrimaryColour=&HFFFFFF,OutlineColour=&H000000,Outline=2,Shadow=1,MarginV=30,MarginL=40,MarginR=40,Alignment=2,Bold=1'`;
              const escapedFilter = subtitleFilter.replace(/'/g, "'\\''");
              cmd += ` -vf "${escapedFilter}"`;
            }
          }
          
          cmd += ` -map 0:v -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac -shortest -y "${tempOutputPath}"`;
          
          return cmd;
        };
        
        return new Promise((resolve, reject) => {

          // Add captions if provided - TikTok style word-by-word
          logger.info(`Checking captions for rendering: captionData=${!!captionData}, words=${captionData?.words?.length || 0}`);
          if (captionData && captionData.words && captionData.words.length > 0) {
            logger.info(`Generating subtitles with ${captionData.words.length} words`);
            const subtitlePath = path.resolve(resolvedOutputPath.replace('.mp4', '.srt'));
            this.generateSRT(captionData.words, subtitlePath).then(async () => {
              try {
                // Check for ASS file (TikTok-style word-by-word) or SRT (fallback)
                const assPath = subtitlePath.replace('.srt', '.ass');
                let useAss = false;
                
                try {
                  await fs.access(assPath);
                  const assStats = await fs.stat(assPath);
                  useAss = true;
                  logger.info(`Using ASS subtitle file for TikTok-style captions: ${assPath} (${assStats.size} bytes)`);
                } catch {
                  // Fallback to SRT
                  try {
                    await fs.access(subtitlePath);
                    const srtStats = await fs.stat(subtitlePath);
                    logger.info(`Using SRT subtitle file: ${subtitlePath} (${srtStats.size} bytes)`);
                  } catch (err) {
                    logger.warn(`Subtitle file not found: ${subtitlePath}, skipping captions`);
                    throw new Error('Subtitle file not found');
                  }
                }
                
                const cmd = buildFFmpegCommand(subtitlePath, useAss);
                logger.info('FFmpeg command with subtitles:', cmd);
                logger.info('Subtitle path:', subtitlePath);
                logger.info('Using ASS format (TikTok-style):', useAss);
                logger.info('Temp output path:', tempOutputPath);
                
                await execAsync(cmd);
                
                // Move temp file to final location
                await fs.rename(tempOutputPath, resolvedOutputPath);
                logger.info(`Video moved to final location: ${resolvedOutputPath}`);
                
                // Clean up temp files
                await fs.rm(tempDir, { recursive: true, force: true });
                
                logger.info(`Video rendered with captions: ${resolvedOutputPath}`);
                resolve(resolvedOutputPath);
              } catch (err: any) {
                logger.error('FFmpeg error:', err);
                logger.error('Temp output path:', tempOutputPath);
                logger.error('Final output path:', resolvedOutputPath);
                logger.error('Error message:', err.message);
                logger.error('Error code:', err.code);
                reject(new Error(`FFmpeg failed: ${err.message}. Temp path: ${tempOutputPath}`));
              }
            }).catch(async (err) => {
              logger.error('Error generating subtitles:', err);
              // Continue without captions
              try {
                const cmd = buildFFmpegCommand();
                logger.info('FFmpeg command (no captions):', cmd);
                logger.info('Temp output path:', tempOutputPath);
                
                await execAsync(cmd);
                
                // Move temp file to final location
                await fs.rename(tempOutputPath, resolvedOutputPath);
                logger.info(`Video moved to final location: ${resolvedOutputPath}`);
                
                // Clean up temp files
                await fs.rm(tempDir, { recursive: true, force: true });
                
                logger.info(`Video rendered without captions: ${resolvedOutputPath}`);
                resolve(resolvedOutputPath);
              } catch (ffmpegErr: any) {
                logger.error('FFmpeg error:', ffmpegErr);
                logger.error('Temp output path:', tempOutputPath);
                logger.error('Final output path:', resolvedOutputPath);
                logger.error('Error message:', ffmpegErr.message);
                logger.error('Error code:', ffmpegErr.code);
                reject(new Error(`FFmpeg failed: ${ffmpegErr.message}. Temp path: ${tempOutputPath}`));
              }
            });
          } else {
            // No captions
            (async () => {
              try {
                const cmd = buildFFmpegCommand();
                logger.info('FFmpeg command:', cmd);
                logger.info('Temp output file path:', tempOutputPath);
                logger.info('Final output file path:', resolvedOutputPath);
                logger.info('Output directory:', outputDir);
                logger.info('Concatenated video:', absConcatenatedVideo);
                logger.info('Audio path:', absAudioPath);
                
                await execAsync(cmd);
                
                // Move temp file to final location
                await fs.rename(tempOutputPath, resolvedOutputPath);
                logger.info(`Video moved to final location: ${resolvedOutputPath}`);
                
                // Clean up temp files
                await fs.rm(tempDir, { recursive: true, force: true });
                
                logger.info(`Video rendered: ${resolvedOutputPath}`);
                resolve(resolvedOutputPath);
              } catch (err: any) {
                logger.error('FFmpeg error:', err);
                logger.error('Temp output path:', tempOutputPath);
                logger.error('Final output path:', resolvedOutputPath);
                logger.error('Error message:', err.message);
                logger.error('Error code:', err.code);
                reject(new Error(`FFmpeg failed: ${err.message}. Temp path: ${tempOutputPath}`));
              }
            })();
          }
        });
      } catch (error) {
        // Clean up temp directory on error
        try {
          await fs.rm(tempDir, { recursive: true, force: true });
        } catch (e) {
          // Ignore cleanup errors
        }
        throw error;
      }
    } catch (error) {
      logger.error('Error rendering video:', error);
      throw error;
    }
  }

  /**
   * Group caption words into script segments (sentences/phrases)
   * This identifies natural breaks in the script for image switching
   */
  private groupWordsIntoSegments(words: CaptionWord[]): Array<{startTime: number, endTime: number, text: string}> {
    const segments: Array<{startTime: number, endTime: number, text: string}> = [];
    let currentSegment: {startTime: number, endTime: number, words: string[]} | null = null;
    
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const isSentenceEnd = /[.!?]$/.test(word.word.trim());
      const isLastWord = i === words.length - 1;
      
      if (!currentSegment) {
        currentSegment = { 
          startTime: word.startTime, 
          endTime: word.endTime, 
          words: [word.word] 
        };
      } else {
        currentSegment.words.push(word.word);
        currentSegment.endTime = word.endTime;
      }
      
      // End segment at sentence boundary or last word
      if (isSentenceEnd || isLastWord) {
        segments.push({
          startTime: currentSegment.startTime,
          endTime: currentSegment.endTime,
          text: currentSegment.words.join(' ')
        });
        currentSegment = null;
      }
    }
    
    // Ensure minimum segment duration (at least 1 second)
    return segments.map(seg => {
      const duration = seg.endTime - seg.startTime;
      if (duration < 1.0) {
        // Extend short segments to minimum 1 second
        return {
          ...seg,
          endTime: seg.startTime + 1.0
        };
      }
      return seg;
    });
  }

  /**
   * Map images to script segments
   * Each image corresponds to one or more script segments
   * Ensures all images are used, even if there are fewer segments than images
   */
  private mapImagesToSegments(
    images: string[], 
    segments: Array<{startTime: number, endTime: number, text: string}>
  ): ImageSegment[] {
    const imageSegments: ImageSegment[] = [];
    
    if (segments.length === 0) {
      return [];
    }
    
    // Calculate total video duration from segments
    const totalDuration = segments[segments.length - 1].endTime - segments[0].startTime;
    const videoStartTime = segments[0].startTime;
    
    // If we have more images than segments, distribute all images evenly across the video
    if (images.length > segments.length) {
      const imageDuration = totalDuration / images.length;
      images.forEach((imagePath, index) => {
        imageSegments.push({
          imagePath: imagePath,
          startTime: videoStartTime + (index * imageDuration),
          endTime: videoStartTime + ((index + 1) * imageDuration),
          duration: imageDuration
        });
      });
      logger.info(`Distributed ${images.length} images evenly across ${totalDuration.toFixed(2)}s video (${segments.length} segments)`);
      return imageSegments;
    }
    
    // If we have equal or fewer images than segments, use existing logic
    if (images.length === segments.length) {
      // One image per segment (ideal case)
      segments.forEach((segment, index) => {
        imageSegments.push({
          imagePath: images[index],
          startTime: segment.startTime,
          endTime: segment.endTime,
          duration: segment.endTime - segment.startTime
        });
      });
    } else {
      // Multiple segments per image (distribute segments across images)
      const segmentsPerImage = Math.ceil(segments.length / images.length);
      
      segments.forEach((segment, index) => {
        const imageIndex = Math.min(Math.floor(index / segmentsPerImage), images.length - 1);
        
        // Check if this is the first segment for this image
        const previousSegment = imageSegments[imageSegments.length - 1];
        if (previousSegment && previousSegment.imagePath === images[imageIndex]) {
          // Extend previous segment to include this one
          previousSegment.endTime = segment.endTime;
          previousSegment.duration = previousSegment.endTime - previousSegment.startTime;
        } else {
          // Create new segment
          imageSegments.push({
            imagePath: images[imageIndex],
            startTime: segment.startTime,
            endTime: segment.endTime,
            duration: segment.endTime - segment.startTime
          });
        }
      });
    }
    
    return imageSegments;
  }

  private async createImageSegment(
    imagePath: string,
    width: number,
    height: number,
    duration: number,
    kenBurns: boolean,
    outputPath: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      // More generous timeout: minimum 60s, or 4x duration (whichever is larger)
      // This accounts for slower systems and longer segments
      const timeoutMs = Math.max(60000, Math.ceil(duration * 4) * 1000);
      const timeout = setTimeout(() => {
        reject(new Error(`Image segment creation timeout after ${Math.ceil(timeoutMs / 1000)}s`));
      }, timeoutMs);

      let command = ffmpeg(imagePath)
        .inputOptions(['-loop', '1', '-t', duration.toString()])
        .size(`${width}x${height}`)
        .videoCodec('libx264')
        .outputOptions([
          '-pix_fmt yuv420p',
          '-r 30',
          '-preset ultrafast', // Fastest encoding (was 'fast')
          '-crf 25', // Slightly lower quality for faster encoding (was 23)
          '-threads 0' // Use all available CPU threads
        ]);

      if (kenBurns) {
        // Ken Burns: very simplified zoom (minimal computation)
        // Use scale and crop only, skip complex zoompan for better performance
        const frames = Math.floor(duration * 30);
        // Simple static zoom effect using scale only (much faster)
        // Scale to cover entire frame, then crop to exact dimensions
        command = command.videoFilters([
          `scale=${width * 1.1}:${height * 1.1}:force_original_aspect_ratio=increase`, // Scale up maintaining aspect ratio
          `crop=${width}:${height}:${Math.floor(width * 0.05)}:${Math.floor(height * 0.05)}` // Center crop
        ]);
      } else {
        // Scale to cover entire frame (fill completely, no black bars)
        // Use 'force_original_aspect_ratio=increase' to scale up to cover, then crop to exact dimensions
        command = command.videoFilters([
          `scale=${width}:${height}:force_original_aspect_ratio=increase`, // Scale up to cover entire frame
          `crop=${width}:${height}:(iw-ow)/2:(ih-oh)/2` // Center crop to exact dimensions (no black bars)
        ]);
      }

      command
        .output(outputPath)
        .on('start', (cmdLine) => {
          logger.info(`Creating image segment: ${path.basename(imagePath)} -> ${path.basename(outputPath)} (${duration.toFixed(2)}s, timeout: ${Math.ceil(timeoutMs / 1000)}s)`);
        })
        .on('progress', (progress) => {
          if (progress.percent) {
            logger.info(`Segment progress: ${Math.round(progress.percent)}%`);
          }
        })
        .on('end', () => {
          clearTimeout(timeout);
          logger.info(`Image segment created successfully: ${path.basename(outputPath)}`);
          resolve();
        })
        .on('error', (err) => {
          clearTimeout(timeout);
          logger.error(`Image segment creation failed: ${err.message}`);
          reject(err);
        })
        .run();
    });
  }

  private async getAudioDuration(audioPath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(audioPath, (err, metadata) => {
        if (err) {
          logger.warn(`Could not get audio duration, using default: ${err.message}`);
          resolve(30); // Default 30 seconds
          return;
        }
        const duration = metadata.format.duration || 30;
        resolve(duration);
      });
    });
  }

  private async generateSRT(words: CaptionWord[], outputPath: string): Promise<void> {
    // Generate ASS (Advanced SubStation Alpha) format for TikTok-style word-by-word captions
    // ASS format supports better styling and word-by-word animation
    const assPath = outputPath.replace('.srt', '.ass');
    
    let ass = `[Script Info]
Title: Shortomatic Captions
ScriptType: v4.00+
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: TikTok, Arial, 28, &H00FFFFFF, &H000000FF, &H00000000, &H80000000, 1, 0, 0, 0, 100, 100, 0, 0, 1, 2, 1, 2, 40, 40, 30, 1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    // Generate word-by-word captions (TikTok style)
    // Each word appears individually at its startTime and disappears at its endTime
    // Words are wrapped to fit within screen bounds
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const startTime = this.formatASSTime(word.startTime);
      const endTime = this.formatASSTime(word.endTime);
      
      // TikTok style: Small, bold, bottom-aligned text with outline and wrapping
      const text = word.word.trim();
      if (text.length === 0) continue;
      
      // Escape special ASS characters
      const escapedText = text
        .replace(/\\/g, '\\\\')
        .replace(/\{/g, '\\{')
        .replace(/\}/g, '\\}');
      
      // For very long words, add line break hints (ASS will auto-wrap with WrapStyle: 2)
      // WrapStyle: 2 = wrap at word boundaries, 0 = no wrapping, 1 = wrap at word boundaries (smart)
      // We use WrapStyle: 2 which wraps at word boundaries and respects margins
      ass += `Dialogue: 0,${startTime},${endTime},TikTok,,0,0,0,,${escapedText}\n`;
    }
    
    await fs.writeFile(assPath, ass, 'utf-8');
    logger.info(`Generated ASS subtitle file: ${assPath} with ${words.length} word-by-word captions`);
    
    // Also generate SRT for backward compatibility (fallback)
    let srt = '';
    let index = 1;
    const phraseSize = 4;
    for (let i = 0; i < words.length; i += phraseSize) {
      const phrase = words.slice(i, i + phraseSize);
      if (phrase.length === 0) continue;
      
      const startTime = phrase[0].startTime;
      const endTime = phrase[phrase.length - 1].endTime;
      const text = phrase.map(w => w.word).join(' ');
      
      srt += `${index}\n`;
      srt += `${this.formatSRTTime(startTime)} --> ${this.formatSRTTime(endTime)}\n`;
      srt += `${text}\n\n`;
      index++;
    }
    
    await fs.writeFile(outputPath, srt, 'utf-8');
  }

  private formatASSTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const centiseconds = Math.floor((seconds % 1) * 100);
    
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`;
  }

  private formatSRTTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const milliseconds = Math.floor((seconds % 1) * 1000);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
  }

  getRenderProfile(aspectRatio: '9:16' | '16:9' | '1:1'): { width: number; height: number } {
    switch (aspectRatio) {
      case '9:16':
        // 1080x1920 for YouTube Shorts, TikTok, and Instagram Reels (standard mobile shorts format)
        return { width: 1080, height: 1920 };
      case '16:9':
        // 2560x1440 for better quality (YouTube, etc.)
        return { width: 2560, height: 1440 };
      case '1:1':
        // 1440x1440 for better quality (Instagram posts, etc.)
        return { width: 1440, height: 1440 };
      default:
        return { width: 1080, height: 1920 };
    }
  }
}

export const videoRenderer = new VideoRenderer();
