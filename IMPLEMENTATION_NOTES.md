# ShortOmatic Implementation Notes

## Architecture Overview

ShortOmatic is built as a local-first monorepo with three main components:

1. **Backend** (Express API): Handles data management, API endpoints, and service orchestration
2. **Frontend** (React + Vite): User interface for managing series, episodes, and queue
3. **Worker** (BullMQ): Background job processor for episode generation pipeline

## Data Flow

### Episode Generation Pipeline

1. **Create Episode** → Episode created in `Draft` state
2. **Queue Job** → Episode moved to `Queued` state, job added to BullMQ
3. **Worker Picks Up Job** → Episode moved to `Generating` state
4. **Script Generation** → Gemini generates script (hook, body, CTA, title, description, hashtags)
5. **Image Generation** → Gemini generates image (placeholder - needs implementation)
6. **Voice Synthesis** → Gemini generates audio (placeholder - needs implementation)
7. **Caption Generation** → Google Speech-to-Text generates word-level timestamps
8. **Video Rendering** → FFmpeg combines image, audio, music, captions
9. **YouTube Upload** → Video uploaded and scheduled (if configured)
10. **Complete** → Episode moved to `Rendered` or `Published` state

## Key Design Decisions

### 1. Content Hierarchy

```
Global Defaults
  ↓
Series (inherits defaults, can override)
  ↓
Playlists (inherits from series, can override)
  ↓
Episodes (inherits from playlist/series)
```

This allows:
- Consistent branding across a series
- Flexibility for special playlists
- Minimal configuration per episode

### 2. State Management

Episodes have explicit states:
- `Draft`: Created but not queued
- `Queued`: Waiting for worker
- `Generating`: Currently being processed
- `Rendered`: Video complete, not uploaded
- `Scheduled`: Uploaded, scheduled for future
- `Published`: Live on YouTube
- `Failed`: Error occurred (recoverable)

### 3. Batch Processing

- Multiple episodes can be generated at once
- Queue handles concurrency (default: 2 simultaneous)
- Failed jobs can be retried individually
- Queue can be paused/resumed

### 4. Local-First Architecture

- All assets stored locally
- SQLite database (no external DB required)
- Redis for queue (can run locally)
- No cloud dependencies except APIs

## Implementation Status

### ✅ Completed

- Project structure and configuration
- Database schema (Prisma + SQLite)
- API routes (Series, Playlists, Episodes, Documents, YouTube, Queue)
- Frontend UI (basic pages and routing)
- Worker setup with BullMQ
- Gemini script generation
- Document processing (PDF, Word, text)
- Caption generation framework
- FFmpeg video rendering
- YouTube OAuth and upload
- Queue management (pause, resume, retry)
- Encryption for sensitive data

### ⚠️ Placeholders (Need Implementation)

1. **Image Generation**
   - File: `app/backend/src/services/gemini.ts`
   - Current: Throws error
   - Needed: Gemini Image API or Imagen integration
   - Action: Implement `generateImage()` method

2. **Voice Synthesis**
   - File: `app/backend/src/services/gemini.ts`
   - Current: Throws error
   - Needed: Gemini Voice API or Google Cloud TTS
   - Action: Implement `generateVoice()` method

3. **Caption Generation**
   - File: `app/backend/src/services/captionGenerator.ts`
   - Current: Requires Google Cloud Speech-to-Text
   - Needed: Service account credentials
   - Action: Set `GOOGLE_APPLICATION_CREDENTIALS` environment variable

### 🔧 Improvements Needed

1. **Frontend**
   - Add forms for creating/editing series
   - Add batch generation UI
   - Add video preview
   - Add progress indicators
   - Add error handling UI

2. **Video Rendering**
   - Improve caption styling (TikTok-style animations)
   - Add more transition effects
   - Optimize Ken Burns effect
   - Add safe-zone indicators

3. **Document Processing**
   - Improve semantic chunking
   - Add chunk preview
   - Add chunk selection UI

4. **YouTube Integration**
   - Add thumbnail upload
   - Add tags from hashtags
   - Add playlist assignment
   - Add scheduling UI

5. **Storage & Cost Tracking**
   - Track disk usage
   - Estimate API costs
   - Cleanup old assets

## API Integration Details

### Gemini API

**Script Generation**
- Model: `gemini-pro`
- Input: Prompt + language + tone
- Output: JSON with hook, body, CTA, title, description, hashtags

**Translation**
- Model: `gemini-pro`
- Input: Text + target language
- Output: Translated text

**Image Generation** (TODO)
- Need to determine actual API endpoint
- May use Imagen or separate Gemini image API

**Voice Synthesis** (TODO)
- May use Google Cloud TTS
- Or Gemini voice API if available

### Google Cloud Speech-to-Text

**Word-Level Timestamps**
- Required for TikTok-style captions
- Returns word-level timing data
- Used to generate SRT/ASS subtitles

### YouTube Data API v3

**OAuth Flow**
1. Get auth URL from `/api/youtube/auth/url`
2. User authorizes
3. Callback receives tokens
4. Tokens encrypted and stored

**Upload**
- Upload as private
- Set `publishAt` for scheduling
- Returns video ID

## File Structure

```
shortomatic/
├── app/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── routes/          # API endpoints
│   │   │   ├── services/        # Core business logic
│   │   │   │   ├── gemini.ts           # AI script/image/voice
│   │   │   │   ├── documentProcessor.ts # PDF/Word processing
│   │   │   │   ├── captionGenerator.ts  # Caption generation
│   │   │   │   ├── videoRenderer.ts     # FFmpeg rendering
│   │   │   │   ├── youtubeUploader.ts   # YouTube integration
│   │   │   │   └── queue.ts             # BullMQ setup
│   │   │   └── utils/           # Utilities
│   │   │       ├── db.ts               # Prisma client
│   │   │       ├── logger.ts            # Winston logger
│   │   │       └── encryption.ts        # AES encryption
│   │   └── prisma/
│   │       └── schema.prisma    # Database schema
│   ├── frontend/
│   │   └── src/
│   │       ├── pages/           # React pages
│   │       ├── components/     # React components
│   │       └── api/            # API client
│   └── worker/
│       └── src/
│           └── processors/
│               └── episodeProcessor.ts  # Episode generation logic
├── assets/
│   ├── music/          # Background music
│   ├── fonts/          # Caption fonts
│   └── styles/         # Caption styles
└── output/
    ├── images/         # Generated images
    ├── audio/          # Generated audio
    └── videos/         # Rendered videos
```

## Security Considerations

1. **API Keys**: Encrypted using AES-256-GCM
2. **OAuth Tokens**: Encrypted before storage
3. **File Uploads**: Validated and stored locally
4. **Database**: SQLite (local only)

## Performance Considerations

1. **Queue Concurrency**: Default 2 simultaneous jobs
2. **Video Rendering**: CPU-intensive, consider limiting
3. **File Storage**: Monitor disk usage
4. **API Rate Limits**: Implement retry logic

## Testing Recommendations

1. **Unit Tests**: Services (Gemini, FFmpeg, etc.)
2. **Integration Tests**: API endpoints
3. **E2E Tests**: Full episode generation pipeline
4. **Load Tests**: Queue with many jobs

## Deployment Considerations

1. **Redis**: Required for queue (can use Redis Cloud)
2. **FFmpeg**: Must be installed on server
3. **Storage**: Ensure sufficient disk space
4. **Environment**: Set all required env vars
5. **Logs**: Monitor `logs/` directory

## Next Steps for Production

1. Implement image generation API
2. Implement voice synthesis API
3. Add comprehensive error handling
4. Add retry logic with exponential backoff
5. Add monitoring and alerting
6. Add automated testing
7. Add CI/CD pipeline
8. Add documentation for users
9. Add video preview before upload
10. Add export options
