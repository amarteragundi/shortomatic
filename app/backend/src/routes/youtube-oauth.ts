import { Router } from 'express';
import { google } from 'googleapis';
import { logger } from '../utils/logger.js';

/**
 * Temporary OAuth routes for one-time token extraction
 * Use these routes to get tokens, then add them to .env and remove these routes
 */
export const youtubeOAuthRouter = Router();

// Get OAuth URL
youtubeOAuthRouter.get('/auth/url', (req, res) => {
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

// OAuth callback - returns tokens to copy
youtubeOAuthRouter.get('/auth/callback', async (req, res) => {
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
      const channelsList = channels.map((ch, idx) => ({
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
                text-decoration: none;
                color: inherit;
              }
              .channel:hover { 
                border-color: #007bff; 
                background: #f0f7ff;
                transform: translateY(-2px);
                box-shadow: 0 4px 8px rgba(0,0,0,0.1);
              }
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
              .selected { border-color: #007bff; background: #e7f3ff; }
              .token-display { display: none; margin-top: 30px; padding: 20px; background: #f8f9fa; border-radius: 8px; }
              .token-display.show { display: block; }
              .token { margin: 10px 0; padding: 10px; background: white; border-left: 3px solid #007bff; }
              button { background: #007bff; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; margin: 5px; }
              button:hover { background: #0056b3; }
              .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 4px; margin: 20px 0; }
            </style>
          </head>
          <body>
            <div class="container">
              <h1>Select YouTube Channel</h1>
              <p class="subtitle">You have multiple YouTube channels. Please select which one to use:</p>
              
              <div class="channels" id="channels">
                ${channelsList.map((ch, idx) => `
                  <div class="channel" data-channel-id="${ch.id}" data-channel-name="${ch.name}" onclick="selectChannel('${ch.id}', '${ch.name}', ${idx})">
                    ${ch.thumbnail ? `<img src="${ch.thumbnail}" class="channel-thumbnail" alt="${ch.name}">` : '<div class="channel-thumbnail" style="background: #ddd;"></div>'}
                    <div class="channel-info">
                      <div class="channel-name">${ch.name}</div>
                      <div class="channel-id">${ch.id}</div>
                    </div>
                  </div>
                `).join('')}
              </div>

              <div class="token-display" id="tokenDisplay">
                <h2>✅ Channel Selected!</h2>
                <div class="warning">
                  <strong>⚠️ Important:</strong> Copy these tokens and add them to your <code>app/backend/.env</code> file.
                  Keep them secure and never commit them to version control.
                </div>

                <h3>Add These to app/backend/.env:</h3>
                <div class="token">
                  <strong>YOUTUBE_CHANNEL_ID</strong><br>
                  <code id="token-channel-id"></code>
                  <button onclick="copyToClipboard('token-channel-id')">Copy</button>
                </div>
                
                <div class="token">
                  <strong>YOUTUBE_CHANNEL_NAME</strong><br>
                  <code id="token-channel-name"></code>
                  <button onclick="copyToClipboard('token-channel-name')">Copy</button>
                </div>
                
                <div class="token">
                  <strong>YOUTUBE_ACCESS_TOKEN</strong><br>
                  <code style="word-break: break-all;" id="token-access"></code>
                  <button onclick="copyToClipboard('token-access')">Copy</button>
                </div>
                
                <div class="token">
                  <strong>YOUTUBE_REFRESH_TOKEN</strong><br>
                  <code style="word-break: break-all;" id="token-refresh"></code>
                  <button onclick="copyToClipboard('token-refresh')">Copy</button>
                </div>
              </div>
            </div>

            <script>
              const tokens = {
                access_token: '${tokens.access_token || ''}',
                refresh_token: '${tokens.refresh_token || ''}'
              };

              function selectChannel(channelId, channelName, index) {
                // Remove selected class from all
                document.querySelectorAll('.channel').forEach(el => el.classList.remove('selected'));
                // Add to selected
                event.currentTarget.classList.add('selected');
                
                // Show tokens
                document.getElementById('token-channel-id').textContent = channelId;
                document.getElementById('token-channel-name').textContent = channelName;
                document.getElementById('token-access').textContent = tokens.access_token;
                document.getElementById('token-refresh').textContent = tokens.refresh_token;
                
                document.getElementById('tokenDisplay').classList.add('show');
                
                // Scroll to tokens
                document.getElementById('tokenDisplay').scrollIntoView({ behavior: 'smooth' });
              }

              function copyToClipboard(elementId) {
                const text = document.getElementById(elementId).textContent;
                navigator.clipboard.writeText(text).then(() => {
                  alert('Copied to clipboard!');
                });
              }
            </script>
          </body>
        </html>
      `);
    }

    // Single channel - use the first one
    const channel = channels[0];
    const channelId = channel?.id;
    const channelName = channel?.snippet?.title;

    // Display tokens in HTML for easy copying
    res.send(`
      <html>
        <head>
          <title>YouTube Tokens</title>
          <style>
            body { font-family: monospace; padding: 20px; background: #f5f5f5; }
            .container { max-width: 800px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; }
            h1 { color: #28a745; }
            .tokens { background: #f8f9fa; padding: 15px; border-radius: 4px; margin: 20px 0; }
            .token { margin: 10px 0; padding: 10px; background: white; border-left: 3px solid #007bff; }
            .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 4px; margin: 20px 0; }
            button { background: #007bff; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; }
            button:hover { background: #0056b3; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>✅ YouTube Tokens Retrieved Successfully!</h1>
            
            <div class="warning">
              <strong>⚠️ Important:</strong> Copy these tokens and add them to your <code>app/backend/.env</code> file.
              Keep them secure and never commit them to version control.
            </div>

            <h2>Channel Information</h2>
            <div class="tokens">
              <p><strong>Channel ID:</strong> ${channelId || 'Not found'}</p>
              <p><strong>Channel Name:</strong> ${channelName || 'Not found'}</p>
            </div>

            <h2>Add These to app/backend/.env:</h2>
            <div class="tokens">
              <div class="token">
                <strong>YOUTUBE_CHANNEL_ID</strong><br>
                <code>${channelId || 'YOUR_CHANNEL_ID'}</code>
                <button onclick="navigator.clipboard.writeText('${channelId || ''}')">Copy</button>
              </div>
              
              <div class="token">
                <strong>YOUTUBE_CHANNEL_NAME</strong><br>
                <code>${channelName || 'Your Channel Name'}</code>
                <button onclick="navigator.clipboard.writeText('${channelName || ''}')">Copy</button>
              </div>
              
              <div class="token">
                <strong>YOUTUBE_ACCESS_TOKEN</strong><br>
                <code style="word-break: break-all;">${tokens.access_token || 'NOT_PROVIDED'}</code>
                <button onclick="navigator.clipboard.writeText('${tokens.access_token || ''}')">Copy</button>
              </div>
              
              <div class="token">
                <strong>YOUTUBE_REFRESH_TOKEN</strong><br>
                <code style="word-break: break-all;">${tokens.refresh_token || 'NOT_PROVIDED'}</code>
                <button onclick="navigator.clipboard.writeText('${tokens.refresh_token || ''}')">Copy</button>
              </div>
            </div>

            <div class="warning">
              <strong>Next Steps:</strong>
              <ol>
                <li>Copy all four values above</li>
                <li>Add them to <code>app/backend/.env</code></li>
                <li>Restart the backend server</li>
                <li>Remove the OAuth routes from <code>youtube.ts</code> (they're temporary)</li>
              </ol>
            </div>

            <p><em>Token expires: ${tokens.expiry_date ? new Date(tokens.expiry_date).toLocaleString() : 'Unknown'}</em></p>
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
