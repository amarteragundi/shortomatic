#!/usr/bin/env tsx
/**
 * One-time script to get YouTube OAuth tokens
 * Run this once to get tokens, then add them to .env
 * 
 * Usage: npx tsx scripts/get-youtube-tokens.ts
 */

import { google } from 'googleapis';
import readline from 'readline';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query: string): Promise<string> {
  return new Promise(resolve => rl.question(query, resolve));
}

async function main() {
  console.log('\n=== YouTube OAuth Token Extractor ===\n');

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/youtube/auth/callback';

  if (!clientId || !clientSecret) {
    console.error('❌ Error: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in .env');
    console.log('\nPlease set up Google OAuth credentials first. See YOUTUBE_SETUP.md');
    process.exit(1);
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

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent'
  });

  console.log('1. Open this URL in your browser:');
  console.log(`\n   ${authUrl}\n`);
  console.log('2. Authorize the application');
  console.log('3. Copy the authorization code from the redirect URL');
  console.log('   (It will look like: http://localhost:3001/api/youtube/auth/callback?code=...)');
  console.log('   Extract the "code" parameter value\n');

  const code = await question('Enter the authorization code: ');

  try {
    const { tokens } = await oauth2Client.getToken(code.trim());
    oauth2Client.setCredentials(tokens);

    // Get channel info
    const youtube = google.youtube('v3');
    const channelResponse = await youtube.channels.list({
      auth: oauth2Client,
      part: ['snippet'],
      mine: true
    });

    const channel = channelResponse.data.items?.[0];
    const channelId = channel?.id;
    const channelName = channel?.snippet?.title;

    console.log('\n✅ Success! Here are your tokens:\n');
    console.log('Add these to your app/backend/.env file:\n');
    console.log(`YOUTUBE_CHANNEL_ID=${channelId || 'YOUR_CHANNEL_ID'}`);
    console.log(`YOUTUBE_CHANNEL_NAME=${channelName || 'Your Channel Name'}`);
    console.log(`YOUTUBE_ACCESS_TOKEN=${tokens.access_token}`);
    console.log(`YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token || 'YOUR_REFRESH_TOKEN'}`);
    
    if (tokens.expiry_date) {
      console.log(`\n# Token expires at: ${new Date(tokens.expiry_date).toISOString()}`);
    }

    console.log('\n⚠️  Note: Keep these tokens secure! Do not commit them to version control.');
    console.log('⚠️  The refresh token will be used to get new access tokens automatically.\n');

  } catch (error: any) {
    console.error('\n❌ Error getting tokens:', error.message);
    if (error.message.includes('invalid_grant')) {
      console.log('\nThe authorization code may have expired. Please try again.');
    }
    process.exit(1);
  } finally {
    rl.close();
  }
}

main();
