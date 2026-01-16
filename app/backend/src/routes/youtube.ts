import { Router } from 'express';
import { google } from 'googleapis';
import prisma from '../utils/db.js';
import { logger } from '../utils/logger.js';
import { encrypt, decrypt } from '../utils/encryption.js';

export const youtubeRouter = Router();

// Get OAuth URL for adding a new channel
youtubeRouter.get('/auth/url', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/youtube/auth/callback';

  if (!clientId || !clientSecret) {
    return res.status(400).json({ 
      error: 'Google OAuth not configured',
      message: 'Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file',
      instructions: 'See YOUTUBE_SETUP.md for setup instructions'
    });
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    redirectUri
  );

  const scopes = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.readonly'
  ];

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent'
  });

  res.json({ url });
});

// OAuth callback - add channel to database
youtubeRouter.get('/auth/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) {
      return res.status(400).send(`
        <html>
          <body>
            <h1>Error: No authorization code provided</h1>
            <p>Please try again from the beginning.</p>
          </body>
        </html>
      `);
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/youtube/auth/callback'
    );

    const { tokens } = await oauth2Client.getToken(code as string);
    oauth2Client.setCredentials(tokens);

    // Get all channels for the user
    const youtube = google.youtube('v3');
    const channelResponse = await youtube.channels.list({
      auth: oauth2Client,
      part: ['snippet'],
      mine: true,
      maxResults: 50
    });

    const channels = channelResponse.data.items || [];
    
    // If multiple channels, show selection page
    if (channels.length > 1) {
      const channelsList = channels.map((ch) => ({
        id: ch.id,
        name: ch.snippet?.title || 'Unknown',
        description: ch.snippet?.description || '',
        thumbnail: ch.snippet?.thumbnails?.default?.url || ''
      }));

      return res.send(`
        <html>
          <head>
            <title>Select YouTube Channel</title>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 20px; background: #f5f5f5; }
              .container { max-width: 800px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
              h1 { color: #1a1a1a; margin-bottom: 10px; }
              .subtitle { color: #666; margin-bottom: 30px; }
              .channels { display: grid; gap: 15px; }
              .channel { 
                display: flex; 
                align-items: center; 
                padding: 20px; 
                border: 2px solid #e0e0e0; 
                border-radius: 8px; 
                cursor: pointer;
                transition: all 0.2s;
              }
              .channel:hover { 
                border-color: #007bff; 
                background: #f0f7ff;
                transform: translateY(-2px);
                box-shadow: 0 4px 8px rgba(0,0,0,0.1);
              }
              .channel.selected { border-color: #007bff; background: #e7f3ff; }
              .channel-thumbnail { 
                width: 60px; 
                height: 60px; 
                border-radius: 50%; 
                margin-right: 20px;
                object-fit: cover;
              }
              .channel-info { flex: 1; }
              .channel-name { font-weight: 600; font-size: 1.1em; margin-bottom: 5px; }
              .channel-id { color: #666; font-size: 0.9em; font-family: monospace; }
              button { background: #007bff; color: white; border: none; padding: 12px 24px; border-radius: 4px; cursor: pointer; font-size: 1em; margin-top: 20px; }
              button:hover { background: #0056b3; }
              button:disabled { background: #ccc; cursor: not-allowed; }
              .success { background: #d4edda; border: 1px solid #28a745; padding: 15px; border-radius: 4px; margin: 20px 0; color: #155724; }
            </style>
          </head>
          <body>
            <div class="container">
              <h1>Select YouTube Channel</h1>
              <p class="subtitle">You have multiple YouTube channels. Please select which one to add:</p>
              
              <div class="channels" id="channels">
                ${channelsList.map((ch) => `
                  <div class="channel" data-channel-id="${ch.id}" data-channel-name="${ch.name}" onclick="selectChannel('${ch.id}', '${ch.name}')">
                    ${ch.thumbnail ? `<img src="${ch.thumbnail}" class="channel-thumbnail" alt="${ch.name}">` : '<div class="channel-thumbnail" style="background: #ddd;"></div>'}
                    <div class="channel-info">
                      <div class="channel-name">${ch.name}</div>
                      <div class="channel-id">${ch.id}</div>
                    </div>
                  </div>
                `).join('')}
              </div>

              <button id="addButton" onclick="addChannel()" disabled>Add Selected Channel</button>
              
              <div id="successMessage" style="display: none;" class="success">
                <strong>✅ Channel added successfully!</strong>
                <p>You can close this window and return to the Settings page.</p>
              </div>
            </div>

            <script>
              let selectedChannelId = null;
              let selectedChannelName = null;
              const tokens = {
                access_token: '${tokens.access_token || ''}',
                refresh_token: '${tokens.refresh_token || ''}',
                expiry_date: ${tokens.expiry_date || 'null'}
              };

              function selectChannel(channelId, channelName) {
                selectedChannelId = channelId;
                selectedChannelName = channelName;
                
                // Remove selected class from all
                document.querySelectorAll('.channel').forEach(el => el.classList.remove('selected'));
                // Add to selected
                event.currentTarget.classList.add('selected');
                
                // Enable button
                document.getElementById('addButton').disabled = false;
              }

              async function addChannel() {
                if (!selectedChannelId) return;
                
                document.getElementById('addButton').disabled = true;
                document.getElementById('addButton').textContent = 'Adding...';
                
                try {
                  const response = await fetch('/api/youtube/channels', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      channelId: selectedChannelId,
                      channelName: selectedChannelName,
                      accessToken: tokens.access_token,
                      refreshToken: tokens.refresh_token,
                      tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null
                    })
                  });
                  
                  if (response.ok) {
                    document.getElementById('successMessage').style.display = 'block';
                    document.getElementById('addButton').style.display = 'none';
                    // Notify parent window and close
                    if (window.opener) {
                      window.opener.postMessage('channel-added', window.location.origin);
                    }
                    setTimeout(() => window.close(), 1500);
                  } else {
                    const error = await response.json();
                    alert('Error: ' + (error.message || 'Failed to add channel'));
                    document.getElementById('addButton').disabled = false;
                    document.getElementById('addButton').textContent = 'Add Selected Channel';
                  }
                } catch (error) {
                  alert('Error: ' + error.message);
                  document.getElementById('addButton').disabled = false;
                  document.getElementById('addButton').textContent = 'Add Selected Channel';
                }
              }
            </script>
          </body>
        </html>
      `);
    }

    // Single channel - add it directly
    const channel = channels[0];
    const channelId = channel?.id;
    const channelName = channel?.snippet?.title || 'Unknown';

    // Check if channel already exists
    const existing = await prisma.youtubeChannel.findUnique({
      where: { channelId: channelId! }
    });

    if (existing) {
      // Update existing channel
      await prisma.youtubeChannel.update({
        where: { channelId: channelId! },
        data: {
          channelName,
          accessToken: encrypt(tokens.access_token || ''),
          refreshToken: encrypt(tokens.refresh_token || ''),
          tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null
        }
      });
    } else {
      // Create new channel
      await prisma.youtubeChannel.create({
        data: {
          channelId: channelId!,
          channelName,
          accessToken: encrypt(tokens.access_token || ''),
          refreshToken: encrypt(tokens.refresh_token || ''),
          tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null
        }
      });
    }

    res.send(`
      <html>
        <head>
          <title>Channel Added</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 20px; background: #f5f5f5; }
            .container { max-width: 600px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); text-align: center; }
            .success { color: #28a745; font-size: 3em; margin-bottom: 20px; }
            h1 { color: #1a1a1a; }
            button { background: #007bff; color: white; border: none; padding: 12px 24px; border-radius: 4px; cursor: pointer; font-size: 1em; margin-top: 20px; }
            button:hover { background: #0056b3; }
          </style>
          <script>
            // Notify parent window and close automatically
            if (window.opener) {
              window.opener.postMessage('channel-added', window.location.origin);
            }
            setTimeout(() => {
              window.close();
            }, 1500);
          </script>
        </head>
        <body>
          <div class="container">
            <div class="success">✅</div>
            <h1>Channel Added Successfully!</h1>
            <p><strong>${channelName}</strong></p>
            <p>Channel ID: <code>${channelId}</code></p>
            <p>This window will close automatically...</p>
            <button onclick="window.close()">Close Now</button>
          </div>
        </body>
      </html>
    `);
  } catch (error: any) {
    logger.error('Error in OAuth callback:', error);
    res.status(500).send(`
      <html>
        <body>
          <h1>Error: ${error.message}</h1>
          <p>Please try again or check the console logs.</p>
        </body>
      </html>
    `);
  }
});

// List all connected channels
youtubeRouter.get('/channels', async (req, res) => {
  try {
    const channels = await prisma.youtubeChannel.findMany({
      select: {
        id: true,
        channelId: true,
        channelName: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(channels);
  } catch (error) {
    logger.error('Error fetching channels:', error);
    res.status(500).json({ error: 'Failed to fetch channels' });
  }
});

// Add channel (called from OAuth callback page)
youtubeRouter.post('/channels', async (req, res) => {
  try {
    const { channelId, channelName, accessToken, refreshToken, tokenExpiresAt } = req.body;

    if (!channelId || !channelName || !accessToken || !refreshToken) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Check if channel already exists
    const existing = await prisma.youtubeChannel.findUnique({
      where: { channelId }
    });

    if (existing) {
      // Update existing channel
      const channel = await prisma.youtubeChannel.update({
        where: { channelId },
        data: {
          channelName,
          accessToken: encrypt(accessToken),
          refreshToken: encrypt(refreshToken),
          tokenExpiresAt: tokenExpiresAt ? new Date(tokenExpiresAt) : null
        }
      });
      res.json({ message: 'Channel updated', channel: { id: channel.id, channelId: channel.channelId, channelName: channel.channelName } });
    } else {
      // Create new channel
      const channel = await prisma.youtubeChannel.create({
        data: {
          channelId,
          channelName,
          accessToken: encrypt(accessToken),
          refreshToken: encrypt(refreshToken),
          tokenExpiresAt: tokenExpiresAt ? new Date(tokenExpiresAt) : null
        }
      });
      res.json({ message: 'Channel added', channel: { id: channel.id, channelId: channel.channelId, channelName: channel.channelName } });
    }
  } catch (error: any) {
    logger.error('Error adding channel:', error);
    res.status(500).json({ error: 'Failed to add channel', message: error.message });
  }
});

// Delete channel
youtubeRouter.delete('/channels/:id', async (req, res) => {
  try {
    await prisma.youtubeChannel.delete({
      where: { id: req.params.id }
    });
    res.json({ message: 'Channel deleted' });
  } catch (error) {
    logger.error('Error deleting channel:', error);
    res.status(500).json({ error: 'Failed to delete channel' });
  }
});

// Check if YouTube is configured
youtubeRouter.get('/status', (req, res) => {
  res.json({
    configured: true,
    message: 'YouTube channels are managed through the database'
  });
});
