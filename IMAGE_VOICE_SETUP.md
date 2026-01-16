# Image and Voice Generation Setup Guide

## ✅ What's Been Implemented

1. **Image Generation** - Using Google Vertex AI Imagen API
2. **Voice Synthesis** - Using Google Cloud Text-to-Speech API

Both features are now integrated into the episode generation pipeline.

## 🔧 Required Setup

### 1. Google Cloud Project Setup

You need a Google Cloud project with the following APIs enabled:

#### Enable Required APIs:
```bash
# Install Google Cloud CLI if you haven't already
# macOS: brew install google-cloud-sdk
# Then authenticate:
gcloud auth login
gcloud auth application-default login

# Set your project
gcloud config set project YOUR_PROJECT_ID

# Enable required APIs
gcloud services enable aiplatform.googleapis.com
gcloud services enable texttospeech.googleapis.com
```

### 2. Environment Variables

Add these to your `app/backend/.env` file:

```bash
# Required for Image Generation (Vertex AI Imagen)
GOOGLE_CLOUD_PROJECT=your-project-id
GOOGLE_CLOUD_LOCATION=us-central1  # Optional, defaults to us-central1

# Required for Voice Synthesis (Text-to-Speech)
# Option 1: Use service account JSON key file
GOOGLE_APPLICATION_CREDENTIALS=/path/to/your/service-account-key.json

# Option 2: Use default credentials (if you ran gcloud auth application-default login)
# Leave GOOGLE_APPLICATION_CREDENTIALS unset
```

### 3. Service Account Setup (Recommended)

For production use, create a service account:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to **IAM & Admin** > **Service Accounts**
3. Click **Create Service Account**
4. Give it a name (e.g., `shortomatic-service`)
5. Grant these roles:
   - **Vertex AI User** (for Imagen)
   - **Cloud Text-to-Speech API User** (for TTS)
6. Create and download a JSON key
7. Set `GOOGLE_APPLICATION_CREDENTIALS` to the path of this JSON file

### 4. Billing

⚠️ **Important**: Both APIs require billing to be enabled on your Google Cloud project:
- Vertex AI Imagen API has usage-based pricing
- Text-to-Speech API has free tier (0-4 million characters/month) then usage-based pricing

Check pricing:
- [Vertex AI Pricing](https://cloud.google.com/vertex-ai/pricing)
- [Text-to-Speech Pricing](https://cloud.google.com/text-to-speech/pricing)

## 🧪 Testing

### Test Script Generation (Already Working)
1. Create a Series
2. Create a Playlist with a custom prompt
3. Create an Episode - script generation should work with your `GEMINI_API_KEY`

### Test Image Generation
1. Ensure `GOOGLE_CLOUD_PROJECT` is set in `.env`
2. Ensure you're authenticated (`gcloud auth application-default login`)
3. Create an episode - image generation will be attempted
4. Check logs for success/failure messages

### Test Voice Generation
1. Ensure `GOOGLE_APPLICATION_CREDENTIALS` is set OR you've run `gcloud auth application-default login`
2. Create an episode - voice generation will be attempted
3. Check logs for success/failure messages

## 📝 How Episodes Are Auto-Created

Episodes are automatically created in two scenarios:

### 1. When Creating a Playlist
- If you create a playlist with **scheduling enabled** (`isActive=true`)
- And set **posting frequency** (weekly/monthly) and **posting days**
- The system automatically creates the **first episode** immediately
- This episode is queued for generation right away

### 2. Via Scheduler Service
- The scheduler runs **every hour** (configurable via `SCHEDULER_INTERVAL_MINUTES`)
- It checks all active playlists
- If a playlist has a scheduled posting date **1 day away**, it creates a new episode
- The episode is automatically queued for generation

## 🔍 Troubleshooting

### Image Generation Fails
- **Error**: "GOOGLE_CLOUD_PROJECT environment variable is required"
  - **Fix**: Add `GOOGLE_CLOUD_PROJECT=your-project-id` to `.env`
  
- **Error**: "Vertex AI authentication failed"
  - **Fix**: Run `gcloud auth application-default login` or set `GOOGLE_APPLICATION_CREDENTIALS`

- **Error**: "Imagen API error: 403"
  - **Fix**: Enable Vertex AI API: `gcloud services enable aiplatform.googleapis.com`
  - **Fix**: Ensure billing is enabled on your project

### Voice Generation Fails
- **Error**: "Text-to-Speech client not initialized"
  - **Fix**: Set `GOOGLE_APPLICATION_CREDENTIALS` or run `gcloud auth application-default login`

- **Error**: "Text-to-Speech API authentication failed"
  - **Fix**: Enable Text-to-Speech API: `gcloud services enable texttospeech.googleapis.com`
  - **Fix**: Ensure service account has "Cloud Text-to-Speech API User" role

### Check Logs
```bash
# Backend logs
tail -f app/logs/combined.log

# Worker logs (if running separately)
tail -f app/logs/combined.log
```

## 🎯 Next Steps

1. ✅ Set up Google Cloud project
2. ✅ Enable required APIs
3. ✅ Configure environment variables
4. ✅ Test episode generation end-to-end
5. ✅ Monitor usage and costs in Google Cloud Console

## 📚 Resources

- [Vertex AI Imagen Documentation](https://cloud.google.com/vertex-ai/generative-ai/docs/image/overview)
- [Text-to-Speech Documentation](https://cloud.google.com/text-to-speech/docs)
- [Google Cloud Authentication](https://cloud.google.com/docs/authentication)
