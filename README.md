# ShortOmatic

Local-first AI automation tool for generating and scheduling short-form videos (Shorts-focused).

## Features

- 🎬 Generate short-form videos end-to-end
- 📚 Support for multiple series and playlists
- 🤖 Gemini API integration (scripts, images, voice, translation)
- 📝 TikTok-style captions with word-level timestamps
- 🎵 Background music with auto-ducking
- 📺 YouTube upload & scheduling
- 📄 Educational content from documents (PDF, Word, text)
- ⚙️ Batch processing with queue management
- 💾 Local-first architecture

## Tech Stack

- **Frontend**: React + Vite
- **Backend**: Node.js + Express
- **Queue**: BullMQ + Redis
- **Database**: SQLite + Prisma
- **Rendering**: FFmpeg
- **AI**: Gemini API
- **Auth**: Google OAuth (YouTube)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys
```

3. Initialize database:
```bash
npm run db:generate
npm run db:migrate
```

4. Start Redis (required for queue):
```bash
redis-server
```

5. Run development servers:
```bash
npm run dev
```

## Project Structure

```
/app
  /frontend      - React + Vite frontend
  /backend       - Express API server
  /worker        - BullMQ background worker
/assets
  /music         - Background music files
  /fonts         - Font files for captions
  /styles        - Caption style presets
/output
  /images        - Generated images
  /audio         - Generated audio
  /videos        - Rendered videos
/db              - SQLite database
/logs            - Application logs
```

## Development

- Backend API: http://localhost:3001
- Frontend: http://localhost:5173
- Worker: Runs in background processing jobs

## License

MIT
