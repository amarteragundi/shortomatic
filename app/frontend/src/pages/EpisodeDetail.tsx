import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function EpisodeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [episode, setEpisode] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [scheduledDate, setScheduledDate] = useState('');

  useEffect(() => {
    if (id) {
      loadEpisode(id);
    }
  }, [id]);

  const loadEpisode = async (episodeId: string) => {
    try {
      const response = await api.get(`/episodes/${episodeId}`);
      setEpisode(response.data);
    } catch (error) {
      console.error('Error loading episode:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!id) return;
    
    if (!window.confirm('Approve and upload this episode to YouTube?')) {
      return;
    }

    setApproving(true);
    try {
      const payload: any = {};
      if (scheduledDate) {
        payload.youtubeScheduledAt = scheduledDate;
      }
      
      await api.post(`/episodes/${id}/approve`, payload);
      await loadEpisode(id); // Reload to get updated state
      alert('Episode approved and uploaded to YouTube successfully!');
    } catch (error: any) {
      console.error('Error approving episode:', error);
      alert(`Failed to approve episode: ${error.response?.data?.error || error.message}`);
    } finally {
      setApproving(false);
    }
  };

  const handleRetry = async () => {
    if (!id) return;
    
    if (!window.confirm('Retry generating this episode?')) {
      return;
    }

    setRetrying(true);
    try {
      await api.post(`/episodes/${id}/retry`);
      await loadEpisode(id); // Reload to get updated state
      alert('Episode queued for retry. It will be processed shortly.');
    } catch (error: any) {
      console.error('Error retrying episode:', error);
      alert(`Failed to retry episode: ${error.response?.data?.error || error.message}`);
    } finally {
      setRetrying(false);
    }
  };

  const getStateColor = (state: string) => {
    const colors: Record<string, string> = {
      Draft: '#666',
      Queued: '#007bff',
      Generating: '#ffc107',
      Rendered: '#28a745',
      Scheduled: '#17a2b8',
      Published: '#28a745',
      Failed: '#dc3545'
    };
    return colors[state] || '#666';
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!episode) {
    return <div>Episode not found</div>;
  }

  const canApprove = episode.state === 'Rendered' && episode.videoPath && episode.series?.defaultYoutubeChannel;
  const canRetry = episode.state === 'Failed';

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h2>{episode.title || 'Untitled Episode'}</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span
            style={{
              background: getStateColor(episode.state),
              color: 'white',
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              fontSize: '0.875rem',
              fontWeight: 500
            }}
          >
            {episode.state}
          </span>
          {canRetry && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              style={{
                background: '#007bff',
                color: 'white',
                border: 'none',
                padding: '0.5rem 1.5rem',
                borderRadius: '6px',
                cursor: retrying ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: 500
              }}
            >
              {retrying ? 'Retrying...' : 'Retry'}
            </button>
          )}
          {canApprove && (
            <button
              onClick={handleApprove}
              disabled={approving}
              style={{
                background: '#28a745',
                color: 'white',
                border: 'none',
                padding: '0.5rem 1.5rem',
                borderRadius: '6px',
                cursor: approving ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: 500
              }}
            >
              {approving ? 'Uploading...' : 'Approve & Upload to YouTube'}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginBottom: '2rem' }}>
        <div>
          <h3>Episode Information</h3>
          <p><strong>Series:</strong> {episode.series?.name}</p>
          {episode.playlist && <p><strong>Playlist:</strong> {episode.playlist.name}</p>}
          <p><strong>Created:</strong> {new Date(episode.createdAt).toLocaleString()}</p>
          {episode.renderedAt && (
            <p><strong>Rendered:</strong> {new Date(episode.renderedAt).toLocaleString()}</p>
          )}
          {episode.youtubeVideoId && (
            <p>
              <strong>YouTube Video ID:</strong>{' '}
              <a
                href={`https://www.youtube.com/watch?v=${episode.youtubeVideoId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {episode.youtubeVideoId}
              </a>
            </p>
          )}
        </div>

        {canApprove && (
          <div>
            <h3>Schedule Upload (Optional)</h3>
            <p style={{ fontSize: '0.875rem', color: '#666', marginBottom: '0.5rem' }}>
              Leave empty to publish immediately, or set a future date/time
            </p>
            <input
              type="datetime-local"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '0.875rem'
              }}
            />
          </div>
        )}
      </div>

      {episode.script && (
        <div style={{ marginBottom: '2rem' }}>
          <h3>Script</h3>
          <div style={{ background: '#f5f5f5', padding: '1rem', borderRadius: '6px' }}>
            {episode.hook && (
              <div style={{ marginBottom: '1rem' }}>
                <strong>Hook:</strong>
                <p style={{ marginTop: '0.25rem' }}>{episode.hook}</p>
              </div>
            )}
            {episode.body && (
              <div style={{ marginBottom: '1rem' }}>
                <strong>Body:</strong>
                <p style={{ marginTop: '0.25rem' }}>{episode.body}</p>
              </div>
            )}
            {episode.cta && (
              <div>
                <strong>CTA:</strong>
                <p style={{ marginTop: '0.25rem' }}>{episode.cta}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {episode.imagePrompts && (
        <div style={{ marginBottom: '2rem' }}>
          <h3>Image Generation Prompts</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {JSON.parse(episode.imagePrompts || '[]').map((prompt: string, index: number) => (
              <div key={index} style={{ 
                background: '#f5f5f5', 
                padding: '1rem', 
                borderRadius: '6px',
                border: '1px solid #ddd'
              }}>
                <strong>Image {index + 1} Prompt:</strong>
                <p style={{ marginTop: '0.5rem', margin: 0, fontSize: '0.875rem', color: '#333' }}>{prompt}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {episode.imagePaths && (
        <div style={{ marginBottom: '2rem' }}>
          <h3>Generated Images ({JSON.parse(episode.imagePaths || '[]').length})</h3>
          <p style={{ fontSize: '0.875rem', color: '#666', marginTop: '0.5rem' }}>
            Images are automatically mapped to script segments based on content timing.
          </p>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
            gap: '1rem',
            marginTop: '1rem'
          }}>
            {JSON.parse(episode.imagePaths || '[]').map((imagePath: string, index: number) => {
              const imageUrl = `/api/images/${episode.id}/${index}`;
              
              return (
                <div 
                  key={index}
                  style={{
                    border: '1px solid #ddd',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    background: '#fff'
                  }}
                >
                  <img 
                    src={imageUrl}
                    alt={`Generated image ${index + 1}`}
                    style={{
                      width: '100%',
                      height: 'auto',
                      display: 'block'
                    }}
                    onError={(e) => {
                      console.error(`Failed to load image ${index}:`, imagePath);
                      e.currentTarget.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZGRkIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxNCIgZmlsbD0iIzk5OSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkltYWdlIE5vdCBGb3VuZDwvdGV4dD48L3N2Zz4=';
                    }}
                  />
                  <div style={{ 
                    padding: '0.5rem', 
                    fontSize: '0.75rem', 
                    color: '#666',
                    textAlign: 'center',
                    background: '#f9f9f9'
                  }}>
                    Image {index + 1}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {episode.videoPath && (
        <div style={{ marginBottom: '2rem' }}>
          <h3>Video Preview</h3>
          <video
            controls
            preload="metadata"
            src={`/api/videos/${episode.id}`}
            style={{
              maxWidth: '100%',
              borderRadius: '8px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              backgroundColor: '#000'
            }}
            onError={(e) => {
              console.error('Video load error:', e);
              const video = e.target as HTMLVideoElement;
              console.error('Video error details:', {
                error: video.error,
                networkState: video.networkState,
                readyState: video.readyState,
                src: video.src
              });
            }}
            onLoadStart={() => console.log('Video loading started')}
            onLoadedData={() => console.log('Video data loaded')}
            onCanPlay={() => console.log('Video can play')}
          >
            Your browser does not support the video tag.
          </video>
          <p style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: '#666' }}>
            Video URL: <code>/api/videos/{episode.id}</code>
          </p>
        </div>
      )}

      {episode.errorMessage && (
        <div style={{
          background: '#f8d7da',
          border: '1px solid #dc3545',
          padding: '1rem',
          borderRadius: '6px',
          marginTop: '1rem'
        }}>
          <strong>❌ Error:</strong>
          <pre style={{
            marginTop: '0.5rem',
            marginBottom: 0,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: '0.875rem',
            color: '#721c24'
          }}>
            {episode.errorMessage}
          </pre>
        </div>
      )}

      {!episode.series?.defaultYoutubeChannel && episode.state === 'Rendered' && (
        <div style={{
          background: '#fff3cd',
          border: '1px solid #ffc107',
          padding: '1rem',
          borderRadius: '6px',
          marginTop: '1rem'
        }}>
          <strong>⚠️ No YouTube Channel Configured</strong>
          <p style={{ marginTop: '0.5rem', marginBottom: 0 }}>
            This series doesn't have a default YouTube channel. Please set one in the series settings to enable upload.
          </p>
        </div>
      )}
    </div>
  );
}
