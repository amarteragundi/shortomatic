import { useEffect, useState } from 'react';
import api from '../api/client';
import './Settings.css';

export default function Settings() {
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    loadChannels();
  }, []);

  const loadChannels = async () => {
    try {
      const response = await api.get('/youtube/channels');
      setChannels(response.data);
    } catch (error) {
      console.error('Error loading channels:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddChannel = async () => {
    try {
      setAdding(true);
      const response = await api.get('/youtube/auth/url');
      if (response.data.url) {
        // Open OAuth URL in new window
        const width = 600;
        const height = 700;
        const left = (window.screen.width - width) / 2;
        const top = (window.screen.height - height) / 2;
        
        const popup = window.open(
          response.data.url,
          'YouTube OAuth',
          `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
        );

        if (!popup) {
          alert('Popup blocked! Please allow popups for this site and try again.');
          setAdding(false);
          return;
        }

        // Listen for messages from popup (if channel is added)
        const messageHandler = (event: MessageEvent) => {
          // Accept messages from same origin (popup is on backend server but sends to parent)
          if (event.data === 'channel-added') {
            loadChannels();
            setAdding(false);
            window.removeEventListener('message', messageHandler);
          }
        };
        window.addEventListener('message', messageHandler);

        // Poll for popup closure and reload channels
        const checkClosed = setInterval(() => {
          if (popup.closed) {
            clearInterval(checkClosed);
            window.removeEventListener('message', messageHandler);
            // Small delay to allow callback to complete
            setTimeout(() => {
              loadChannels();
              setAdding(false);
            }, 1000);
          }
        }, 500);

        // Timeout after 5 minutes to reset state
        setTimeout(() => {
          if (!popup.closed) {
            popup.close();
          }
          clearInterval(checkClosed);
          window.removeEventListener('message', messageHandler);
          setAdding(false);
        }, 5 * 60 * 1000);
      } else {
        alert('Failed to get OAuth URL');
        setAdding(false);
      }
    } catch (error: any) {
      console.error('Error getting OAuth URL:', error);
      if (error.response?.data?.error === 'Google OAuth not configured') {
        alert(
          'Google OAuth not configured!\n\n' +
          'Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in app/backend/.env\n\n' +
          'See YOUTUBE_SETUP.md for instructions.'
        );
      } else {
        alert('Error connecting to YouTube. Please check the console for details.');
      }
      setAdding(false);
    }
  };

  const handleDeleteChannel = async (channelId: string) => {
    if (!confirm('Are you sure you want to delete this channel?')) {
      return;
    }

    try {
      await api.delete(`/youtube/channels/${channelId}`);
      loadChannels();
    } catch (error) {
      console.error('Error deleting channel:', error);
      alert('Failed to delete channel');
    }
  };

  if (loading) {
    return <div className="settings-loading">Loading settings...</div>;
  }

  return (
    <div className="settings">
      <div className="page-header">
        <h2>Settings</h2>
      </div>

      <div className="settings-section">
        <div className="section-header">
          <h3>YouTube Channels</h3>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button 
              className="btn-primary" 
              onClick={handleAddChannel}
              disabled={adding}
            >
              {adding ? 'Connecting...' : '+ Add Channel'}
            </button>
            {adding && (
              <button 
                className="btn-secondary"
                onClick={() => {
                  setAdding(false);
                  window.location.reload();
                }}
                style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {channels.length === 0 ? (
          <div className="empty-state">
            <p>No YouTube channels connected.</p>
            <p className="hint">Click "Add Channel" to connect your YouTube account.</p>
          </div>
        ) : (
          <div className="channels-list">
            {channels.map((channel) => (
              <div key={channel.id} className="channel-card">
                <div className="channel-info">
                  <h4>{channel.channelName}</h4>
                  <p className="channel-id">ID: {channel.channelId}</p>
                  <p className="channel-date">
                    Added: {new Date(channel.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  className="btn-danger"
                  onClick={() => handleDeleteChannel(channel.id)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
