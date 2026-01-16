# YouTube Setup Guide (Simplified for Single User)

This guide shows how to configure YouTube uploads using environment variables instead of OAuth flow.

## Quick Setup

### Step 1: Get OAuth Tokens (One-Time)

You need to get OAuth tokens once, then store them in `.env`:

**Option A: Use the Token Extraction Script (Recommended)**

1. Make sure you have Google OAuth credentials set up (see Step 2 below)
2. Run the token extraction script:
   ```bash
   cd app/backend
   npx tsx scripts/get-youtube-tokens.ts
   ```
3. Follow the prompts to authorize and get tokens
4. Copy the tokens to your `.env` file

**Option B: Manual OAuth Flow**

1. Set up Google OAuth credentials (see Step 2)
2. Temporarily enable the OAuth routes in `youtube.ts` (or use a separate script)
3. Go through OAuth flow once
4. Extract tokens from the database or logs
5. Add to `.env`

### Step 2: Google Cloud Setup (If Not Done)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **YouTube Data API v3**:
   - Go to "APIs & Services" > "Library"
   - Search for "YouTube Data API v3"
   - Click "Enable"

4. Create OAuth 2.0 Credentials:
   - Go to [Credentials Page](https://console.cloud.google.com/apis/credentials)
   - Click "Create Credentials" > "OAuth client ID"
   - Configure OAuth consent screen if prompted
   - Application type: **Web application**
   - Name: "ShortOmatic YouTube"
   - Authorized redirect URI: `http://localhost:3001/api/youtube/auth/callback`
   - Copy **Client ID** and **Client Secret**

### Step 3: Configure Environment Variables

Add these to `app/backend/.env`:

```env
# Google OAuth (required for token generation)
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:3001/api/youtube/auth/callback

# YouTube Configuration (from token extraction)
YOUTUBE_CHANNEL_ID=your_channel_id_here
YOUTUBE_CHANNEL_NAME=Your Channel Name
YOUTUBE_ACCESS_TOKEN=your_access_token_here
YOUTUBE_REFRESH_TOKEN=your_refresh_token_here
```

### Step 4: Restart Backend

After adding the credentials, restart the backend:

```bash
# Stop the current backend process
pkill -f "tsx.*index.ts"

# Restart
cd app/backend
npm run dev
```

### Step 5: Verify Configuration

1. Go to Settings page in the app
2. You should see "✅ Configured" status
3. Your channel ID and name should be displayed

## How It Works

- **No OAuth Flow in App**: The app uses hardcoded tokens from environment variables
- **Automatic Token Refresh**: The YouTube uploader automatically refreshes access tokens using the refresh token
- **Single User**: Perfect for single-user local-first applications
- **Secure**: Tokens are stored in `.env` (not in database)

## Token Refresh

Access tokens expire after ~1 hour. The refresh token is used to automatically get new access tokens. The uploader handles this automatically.

If you get "invalid_grant" errors:
- The refresh token may have been revoked
- Re-run the token extraction script to get new tokens
- Make sure you're using the same Google account

## Troubleshooting

### "YouTube tokens not configured" Error
- Check that all three variables are set: `YOUTUBE_CHANNEL_ID`, `YOUTUBE_ACCESS_TOKEN`, `YOUTUBE_REFRESH_TOKEN`
- Restart backend after changing `.env`

### "invalid_grant" Error
- Refresh token may be expired or revoked
- Re-run token extraction script
- Make sure you're using the same Google account that authorized the app

### "Access blocked" Error
- If app is in testing mode, add your Google account as a test user
- Go to OAuth consent screen > Test users > Add users

### Upload Fails
- Check backend logs for detailed error messages
- Verify YouTube Data API v3 is enabled
- Make sure the channel ID matches your authorized channel

## Security Notes

⚠️ **Important**:
- Never commit `.env` file to version control
- Keep tokens secure and private
- If tokens are compromised, revoke them in Google Cloud Console and regenerate
- The refresh token should be kept especially secure as it can generate new access tokens

## Production

For production:
- Use environment variables or a secure secrets manager
- Consider using service accounts if appropriate for your use case
- Update redirect URI to your production domain if using OAuth flow
