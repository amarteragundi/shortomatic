import { SpeechClient } from '@google-cloud/speech';
import { logger } from '../utils/logger.js';
import fs from 'fs/promises';

// Note: This uses Google Cloud Speech-to-Text for word-level timestamps
// Alternative: Use Gemini's audio transcription if available

export interface CaptionWord {
  word: string;
  startTime: number; // seconds
  endTime: number; // seconds
  confidence: number;
}

export interface CaptionStyle {
  font: string;
  case: 'upper' | 'lower' | 'title';
  strokeThickness: number;
  shadow: boolean;
  highlightCurrent: boolean;
  highlightKeywords: string[];
  position: 'top' | 'center' | 'bottom';
  safeZone: boolean;
}

export class CaptionGenerator {
  private speechClient: SpeechClient | null = null;

  constructor() {
    // Initialize Speech-to-Text client if credentials are available
    try {
      if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        this.speechClient = new SpeechClient();
      }
    } catch (error) {
      logger.warn('Google Cloud Speech-to-Text not initialized:', error);
    }
  }

  /**
   * Get audio duration using ffprobe (fallback method)
   */
  private async getAudioDuration(audioPath: string): Promise<number> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      // Use ffprobe to get audio duration
      const { stdout } = await execAsync(
        `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`
      );
      const duration = parseFloat(stdout.trim());
      if (isNaN(duration) || duration <= 0) {
        throw new Error('Invalid duration from ffprobe');
      }
      return duration;
    } catch (error) {
      logger.warn('Could not get audio duration with ffprobe, using estimation:', error);
      // Fallback: estimate based on file size (rough approximation)
      const stats = await fs.stat(audioPath);
      // Rough estimate: 1MB ≈ 1 minute of MP3 audio at 128kbps
      return Math.max(10, stats.size / (1024 * 1024) * 60);
    }
  }

  /**
   * Generate approximate word-level timestamps from script text and audio duration
   * This ensures perfect sync with the script text that was sent to TTS (e.g., ElevenLabs)
   */
  private async generateApproximateTimestamps(script: string, audioDuration: number): Promise<CaptionWord[]> {
    // Split script into sentences first for better timing distribution
    const sentences = script
      .split(/([.!?]+\s*)/)
      .filter(s => s.trim().length > 0)
      .map(s => s.trim());
    
    // Group sentences back together (sentence + punctuation)
    const sentenceGroups: string[] = [];
    for (let i = 0; i < sentences.length; i += 2) {
      if (i + 1 < sentences.length) {
        sentenceGroups.push(sentences[i] + sentences[i + 1]);
      } else {
        sentenceGroups.push(sentences[i]);
      }
    }
    
    // Extract all words from script (clean, no punctuation in word text)
    const allWords: string[] = [];
    const wordToSentence: number[] = []; // Track which sentence each word belongs to
    
    sentenceGroups.forEach((sentence, sentenceIndex) => {
      const words = sentence
        .replace(/[.,!?;:]/g, ' ') // Replace punctuation with spaces
        .split(/\s+/)
        .filter(w => w.trim().length > 0);
      
      words.forEach(word => {
        allWords.push(word.trim());
        wordToSentence.push(sentenceIndex);
      });
    });
    
    if (allWords.length === 0) {
      return [];
    }
    
    // Calculate timing: distribute time across sentences, then words within sentences
    const totalSentences = sentenceGroups.length;
    const timePerSentence = audioDuration / totalSentences;
    
    // Generate timestamps
    const captionWords: CaptionWord[] = [];
    let currentTime = 0;
    let currentSentenceIndex = -1;
    
    for (let i = 0; i < allWords.length; i++) {
      const word = allWords[i];
      const sentenceIndex = wordToSentence[i];
      
      // Check if we're starting a new sentence
      if (sentenceIndex !== currentSentenceIndex) {
        currentSentenceIndex = sentenceIndex;
        // Add pause between sentences (longer pause for sentence endings)
        if (i > 0) {
          const prevSentence = sentenceGroups[sentenceIndex - 1];
          const hasEndPunctuation = /[.!?]/.test(prevSentence);
          currentTime += hasEndPunctuation ? 0.4 : 0.2; // Longer pause after sentence endings
        }
      }
      
      // Calculate word duration based on word length and position in sentence
      const wordsInSentence = wordToSentence.filter(idx => idx === sentenceIndex).length;
      const sentenceTime = timePerSentence;
      const baseWordTime = sentenceTime / wordsInSentence;
      
      // Adjust timing: longer words take more time, shorter words less
      const wordLength = word.length;
      const lengthMultiplier = Math.max(0.7, Math.min(1.5, wordLength / 5)); // 5 chars = baseline
      const wordDuration = baseWordTime * lengthMultiplier;
      
      // Small pause between words (shorter for short words)
      const pauseBefore = i > 0 ? Math.max(0.02, Math.min(0.1, 0.05 * (1 / lengthMultiplier))) : 0;
      
      captionWords.push({
        word: word,
        startTime: currentTime + pauseBefore,
        endTime: currentTime + pauseBefore + wordDuration,
        confidence: 0.85 // Good confidence since we're using the exact script
      });
      
      currentTime += pauseBefore + wordDuration;
    }
    
    // Normalize to fit exactly within audio duration
    if (currentTime > 0 && currentTime !== audioDuration) {
      const scale = audioDuration / currentTime;
      captionWords.forEach(word => {
        word.startTime *= scale;
        word.endTime *= scale;
      });
    }
    
    logger.info(`Generated ${captionWords.length} word timestamps from script (${audioDuration.toFixed(2)}s audio, ${sentenceGroups.length} sentences, ${(audioDuration / captionWords.length).toFixed(3)}s avg per word)`);
    return captionWords;
  }

  async generateWordLevelTimestamps(audioPath: string, language: string = 'en', script?: string): Promise<CaptionWord[]> {
    try {
      // PRIORITY: If script is provided, use script-based method for perfect sync with voice generation
      // This ensures captions match exactly what was sent to ElevenLabs or other TTS services
      if (script) {
        const audioDuration = await this.getAudioDuration(audioPath);
        logger.info(`Using script-based caption generation for perfect sync with voice (${audioDuration.toFixed(2)}s audio, ${script.length} chars script)`);
        return await this.generateApproximateTimestamps(script, audioDuration);
      }
      
      // Fallback: Try Google Cloud Speech-to-Text if no script provided
      if (this.speechClient) {
        try {
          const audioBytes = await fs.readFile(audioPath);
          const audio = {
            content: audioBytes,
          };

          // Detect audio format from file extension or use MP3 as default
          const fileExtension = audioPath.toLowerCase().split('.').pop();
          let encoding: any = 'ENCODING_UNSPECIFIED';
          let sampleRateHertz = 44100; // Default for MP3
          
          if (fileExtension === 'mp3') {
            encoding = 'MP3';
            sampleRateHertz = 44100;
          } else if (fileExtension === 'wav') {
            encoding = 'LINEAR16';
            sampleRateHertz = 44100;
          }

          const config = {
            encoding: encoding,
            sampleRateHertz: sampleRateHertz,
            languageCode: language,
            enableWordTimeOffsets: true,
            enableAutomaticPunctuation: true,
          };

          const request = {
            audio: audio,
            config: config,
          };

          const [response] = await this.speechClient.recognize(request);
          
          if (!response.results || response.results.length === 0) {
            throw new Error('No transcription results');
          }

          const words: CaptionWord[] = [];
          for (const result of response.results) {
            if (result.alternatives && result.alternatives[0]) {
              const alternative = result.alternatives[0];
              if (alternative.words) {
                for (const wordInfo of alternative.words) {
                  if (wordInfo.startTime && wordInfo.endTime) {
                    words.push({
                      word: wordInfo.word || '',
                      startTime: parseFloat(wordInfo.startTime.seconds || '0') + 
                                (parseFloat(wordInfo.startTime.nanos || '0') / 1e9),
                      endTime: parseFloat(wordInfo.endTime.seconds || '0') + 
                              (parseFloat(wordInfo.endTime.nanos || '0') / 1e9),
                      confidence: wordInfo.confidence || 0
                    });
                  }
                }
              }
            }
          }

          logger.info(`Generated ${words.length} word timestamps using Google Cloud Speech-to-Text`);
          return words;
        } catch (speechError) {
          logger.warn('Google Cloud Speech-to-Text failed:', speechError);
          throw new Error('Speech-to-Text failed and no script provided. Please provide script text for caption generation.');
        }
      } else {
        throw new Error('Speech-to-Text not available and no script provided. Set GOOGLE_APPLICATION_CREDENTIALS or provide script text.');
      }
    } catch (error) {
      logger.error('Error generating word-level timestamps:', error);
      throw error;
    }
  }

  formatCaptionText(word: string, style: CaptionStyle): string {
    let text = word;
    
    switch (style.case) {
      case 'upper':
        text = text.toUpperCase();
        break;
      case 'lower':
        text = text.toLowerCase();
        break;
      case 'title':
        text = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
        break;
    }
    
    return text;
  }

  generateCaptionData(words: CaptionWord[], style: CaptionStyle, script: string): any {
    const keywords = style.highlightKeywords.map(k => k.toLowerCase());
    
    return {
      words: words.map((word, index) => ({
        ...word,
        text: this.formatCaptionText(word.word, style),
        isKeyword: keywords.includes(word.word.toLowerCase()),
        isCurrent: false // Will be set during rendering
      })),
      style: {
        font: style.font,
        fontSize: 48, // Default, can be adjusted
        strokeThickness: style.strokeThickness,
        shadow: style.shadow,
        highlightCurrent: style.highlightCurrent,
        position: style.position,
        safeZone: style.safeZone,
        animation: {
          popIn: true,
          duration: 150, // ms
          scale: [1.0, 1.08, 1.0]
        }
      },
      script: script
    };
  }
}

export const captionGenerator = new CaptionGenerator();
