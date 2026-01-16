# ShortOmatic Setup Guide

## Prerequisites

1. **Node.js** (v18 or higher)
2. **Redis** (for BullMQ queue)
3. **FFmpeg** (for video rendering)
4. **Google Cloud Account** (for Speech-to-Text API - optional, for captions)

## Installation Steps

### 1. Install Dependencies

```bash
# Install root dependencies
npm install

# Install workspace dependencies
cd app/backend && npm install
cd ../frontend && npm install
cd ../worker && npm install
cd ../..
```

### 2. Set Up Environment Variables

Create `.env` files in `app/backend/`:

```bash
cp app/backend/.env.example app/backend/.env
```

Edit `app/backend/.env` and fill in:

- `GEMINI_API_KEY`: Your Google Gemini API key
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`: For YouTube OAuth
- `ENCRYPTION_KEY`: Generate with `openssl rand -base64 32`
- `DATABASE_URL`: SQLite database path (default: `file:./db/shortomatic.db`)

### 3. Initialize Database

```bash
cd app/backend
npx prisma generate
npx prisma migrate dev --name init
```

### 4. Start Redis

```bash
# macOS (Homebrew)
brew services start redis

# Linux
sudo systemctl start redis

# Or run directly
redis-server
```

### 5. Verify FFmpeg Installation

```bash
ffmpeg -version
```

If not installed:
- **macOS**: `brew install ffmpeg`
- **Linux**: `sudo apt-get install ffmpeg` (Ubuntu/Debian)
- **Windows**: Download from https://ffmpeg.org/

### 6. Set Up Google Cloud (Optional - for captions)

If you want word-level timestamps for captions:

1. Create a Google Cloud project
2. Enable Speech-to-Text API
3. Create a service account and download JSON key
4. Set `GOOGLE_APPLICATION_CREDENTIALS` in `.env` to the path of the JSON file

## Running the Application

### Development Mode

```bash
# From project root
npm run dev
```

This starts:
- Backend API: http://localhost:3001
- Frontend: http://localhost:5173
- Worker: Background process

### Production Build

```bash
npm run build
```

Then start each service:
```bash
cd app/backend && npm start
cd app/frontend && npm run preview
cd app/worker && npm start
```

## Project Structure

```
shortomatic/
├── app/
│   ├── backend/          # Express API server
│   │   ├── src/
│   │   │   ├── routes/   # API routes
│   │   │   ├── services/ # Core services (Gemini, FFmpeg, etc.)
│   │   │   └── utils/    # Utilities (logger, encryption, db)
│   │   └── prisma/       # Database schema
│   ├── frontend/         # React + Vite frontend
│   └── worker/           # BullMQ background worker
├── assets/
│   ├── music/            # Background music files
│   ├── fonts/            # Font files for captions
│   └── styles/           # Caption style presets
└── output/
    ├── images/           # Generated images
    ├── audio/            # Generated audio
    └── videos/           # Rendered videos
```

## Key Features

### Series Management
- Create series with default settings (language, tone, format, art style)
- Configure script templates and posting schedules
- Set default YouTube channel

### Playlists
- Organize episodes within a series
- Override series settings per playlist
- Custom prompts, art styles, music

### Episode Generation
- Prompt-based: Generate from text prompts
- Document-based: Extract from PDF/Word/text files
- Batch generation: Create multiple episodes at once

### Video Pipeline
1. **Script Generation** (Gemini)
2. **Image Generation** (Gemini - placeholder)
3. **Voice Synthesis** (Gemini - placeholder)
4. **Caption Generation** (Google Speech-to-Text)
5. **Video Rendering** (FFmpeg with Ken Burns, captions, music)
6. **YouTube Upload** (if configured)

### Queue Management
- View queue status (waiting, active, completed, failed)
- Pause/resume queue
- Retry failed jobs
- Individual episode retry

## API Endpoints

### Series
- `GET /api/series` - List all series
- `POST /api/series` - Create series
- `GET /api/series/:id` - Get series details
- `PUT /api/series/:id` - Update series
- `DELETE /api/series/:id` - Delete series

### Episodes
- `GET /api/episodes` - List episodes (with filters)
- `POST /api/episodes` - Create episode
- `GET /api/episodes/:id` - Get episode details
- `PUT /api/episodes/:id` - Update episode
- `POST /api/episodes/:id/retry` - Retry failed episode

### Queue
- `GET /api/queue/status` - Get queue status
- `POST /api/queue/pause` - Pause queue
- `POST /api/queue/resume` - Resume queue
- `POST /api/queue/batch-generate` - Batch generate episodes

### YouTube
- `GET /api/youtube/auth/url` - Get OAuth URL
- `GET /api/youtube/auth/callback` - OAuth callback
- `GET /api/youtube/channels` - List connected channels

## Notes

### Placeholder Implementations

The following features have placeholder implementations and need actual API integration:

1. **Image Generation**: Currently a placeholder. Needs Gemini Image API or Imagen integration.
2. **Voice Synthesis**: Currently a placeholder. Needs Gemini Voice API or Google Cloud TTS integration.

### Caption Generation

Requires Google Cloud Speech-to-Text API for word-level timestamps. If not configured, videos will render without captions.

### Music

Place music files in `assets/music/` directory. Supported formats: MP3, WAV, M4A.

## Troubleshooting

### Database Issues
```bash
cd app/backend
npx prisma migrate reset  # Reset database
npx prisma migrate dev    # Re-run migrations
```

### Redis Connection Issues
- Ensure Redis is running: `redis-cli ping` (should return PONG)
- Check `REDIS_HOST` and `REDIS_PORT` in `.env`

### FFmpeg Issues
- Verify installation: `ffmpeg -version`
- Check file permissions on output directory

### Worker Not Processing Jobs
- Ensure worker is running: `npm run dev:worker`
- Check Redis connection
- Check logs in `logs/` directory

## Next Steps

1. Implement actual Gemini image generation API
2. Implement actual Gemini voice synthesis API
3. Add more caption styling options
4. Add video preview before upload
5. Add export options (video only, metadata only)
6. Add storage usage tracking
7. Add cost estimation
