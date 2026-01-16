import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api/client';
import { LANGUAGES, TONES, ART_STYLES, VOICE_GENDERS, VOICE_STYLES } from '../constants/formOptions';
import './SeriesDetail.css';

interface Series {
  id: string;
  name: string;
  language: string;
  tone: string;
  defaultVideoFormat: string;
  defaultArtStyle: string;
  defaultCaptionStyle: string;
  defaultYoutubeChannel?: string;
  playlists: Array<{
    id: string;
    name: string;
    _count?: { episodes: number };
  }>;
  episodes: any[];
  availableChannels?: Array<{
    id: string;
    channelId: string;
    channelName: string;
  }>;
}

export default function SeriesDetail() {
  const { id } = useParams<{ id: string }>();
  const [series, setSeries] = useState<Series | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState<any>({});
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [playlistFormData, setPlaylistFormData] = useState({
    name: '',
    customPromptOverride: '',
    artStyleOverride: '',
    musicOverride: '',
    languageOverride: '',
    renderProfileOverride: '',
    postingFrequency: '',
    postingDays: [] as number[],
    postingTime: '14:00',
    isActive: true
  });

  useEffect(() => {
    if (id) {
      loadSeries(id);
    }
  }, [id]);

  const loadSeries = async (seriesId: string) => {
    try {
      const response = await api.get(`/series/${seriesId}`);
      setSeries(response.data);
      setFormData({
        name: response.data.name,
        language: response.data.language,
        tone: response.data.tone,
        defaultVideoFormat: response.data.defaultVideoFormat,
        defaultArtStyle: response.data.defaultArtStyle,
        defaultCaptionStyle: response.data.defaultCaptionStyle,
        defaultVoiceGender: response.data.defaultVoiceGender || '',
        defaultVoiceStyle: response.data.defaultVoiceStyle || '',
        defaultYoutubeChannel: response.data.defaultYoutubeChannel || ''
      });
    } catch (error) {
      console.error('Error loading series:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!id) return;
    
    // If no name provided but channel is selected, use channel name
    if (!formData.name.trim() && formData.defaultYoutubeChannel) {
      const selectedChannel = series.availableChannels?.find(ch => ch.channelId === formData.defaultYoutubeChannel);
      if (selectedChannel) {
        formData.name = selectedChannel.channelName;
      }
    }
    
    // If still no name, require it
    if (!formData.name.trim()) {
      alert('Please enter a series name or select a YouTube channel');
      return;
    }
    
    try {
      await api.put(`/series/${id}`, formData);
      await loadSeries(id);
      setEditing(false);
    } catch (error) {
      console.error('Error updating series:', error);
      alert('Failed to update series');
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !playlistFormData.name.trim()) {
      alert('Please enter a playlist name');
      return;
    }

    setCreatingPlaylist(true);
    try {
      await api.post('/playlists', {
        seriesId: id,
        name: playlistFormData.name,
        customPromptOverride: playlistFormData.customPromptOverride || null,
        artStyleOverride: playlistFormData.artStyleOverride || null,
        musicOverride: playlistFormData.musicOverride || null,
        languageOverride: playlistFormData.languageOverride || null,
        renderProfileOverride: playlistFormData.renderProfileOverride || null,
        postingFrequency: playlistFormData.isActive ? playlistFormData.postingFrequency || null : null,
        postingDays: playlistFormData.isActive && playlistFormData.postingDays.length > 0 
          ? JSON.stringify(playlistFormData.postingDays) 
          : null,
        postingTime: playlistFormData.isActive ? playlistFormData.postingTime || null : null,
        isActive: playlistFormData.isActive
      });
      setShowCreatePlaylist(false);
      setPlaylistFormData({
        name: '',
        customPromptOverride: '',
        artStyleOverride: '',
        musicOverride: '',
        languageOverride: '',
        renderProfileOverride: '',
        postingFrequency: '',
        postingDays: [],
        postingTime: '14:00',
        isActive: true
      });
      await loadSeries(id);
    } catch (error: any) {
      console.error('Error creating playlist:', error);
      alert(`Failed to create playlist: ${error.response?.data?.error || error.message}`);
    } finally {
      setCreatingPlaylist(false);
    }
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!series) {
    return <div>Series not found</div>;
  }

  const selectedChannel = series.availableChannels?.find(
    ch => ch.channelId === series.defaultYoutubeChannel
  );

  return (
    <div className="series-detail">
      <div className="page-header">
        <h2>{series.name}</h2>
        <button 
          className="btn-secondary"
          onClick={() => editing ? handleSave() : setEditing(true)}
        >
          {editing ? 'Save' : 'Edit'}
        </button>
      </div>

      <div className="series-info">
        <div className="info-section">
          <h3>Basic Information</h3>
          {editing ? (
            <div className="form-group">
              <label>Name {!formData.defaultYoutubeChannel && '*'}</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder={formData.defaultYoutubeChannel ? "Will use channel name if empty" : "Series name"}
                required={!formData.defaultYoutubeChannel}
                disabled={!!formData.defaultYoutubeChannel && formData.name === series.availableChannels?.find(ch => ch.channelId === formData.defaultYoutubeChannel)?.channelName}
              />
              {formData.defaultYoutubeChannel && (
                <p className="hint">
                  Series name will automatically match the selected channel name
                </p>
              )}
            </div>
          ) : (
            <p><strong>Name:</strong> {series.name}</p>
          )}
          
          {editing ? (
            <div className="form-group">
              <label>Language</label>
              <select
                value={formData.language}
                onChange={(e) => setFormData({ ...formData, language: e.target.value })}
              >
                {LANGUAGES.map(lang => (
                  <option key={lang.value} value={lang.value}>{lang.label}</option>
                ))}
              </select>
            </div>
          ) : (
            <p><strong>Language:</strong> {LANGUAGES.find(l => l.value === series.language)?.label || series.language}</p>
          )}
          
          {editing ? (
            <div className="form-group">
              <label>Tone</label>
              <select
                value={formData.tone}
                onChange={(e) => setFormData({ ...formData, tone: e.target.value })}
              >
                {TONES.map(tone => (
                  <option key={tone.value} value={tone.value}>{tone.label}</option>
                ))}
              </select>
            </div>
          ) : (
            <p><strong>Tone:</strong> {TONES.find(t => t.value === series.tone)?.label || series.tone}</p>
          )}
          
          {editing ? (
            <div className="form-row">
              <div className="form-group">
                <label>Voice Gender</label>
                <select
                  value={formData.defaultVoiceGender || ''}
                  onChange={(e) => setFormData({ ...formData, defaultVoiceGender: e.target.value || null })}
                >
                  <option value="">Default</option>
                  {VOICE_GENDERS.map(gender => (
                    <option key={gender.value} value={gender.value}>{gender.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Voice Style</label>
                <select
                  value={formData.defaultVoiceStyle || ''}
                  onChange={(e) => setFormData({ ...formData, defaultVoiceStyle: e.target.value || null })}
                >
                  <option value="">Default</option>
                  {VOICE_STYLES.map(style => (
                    <option key={style.value} value={style.value}>{style.label}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <p><strong>Voice:</strong> {
                (series.defaultVoiceGender || series.defaultVoiceStyle) 
                  ? `${series.defaultVoiceGender || 'Default'} - ${series.defaultVoiceStyle || 'Default'}`
                  : 'Default'
              }</p>
            </div>
          )}
          
          {editing ? (
            <div className="form-group">
              <label>Video Format</label>
              <select
                value={formData.defaultVideoFormat}
                onChange={(e) => setFormData({ ...formData, defaultVideoFormat: e.target.value })}
              >
                <option value="9:16">9:16 (Shorts)</option>
                <option value="16:9">16:9 (Widescreen)</option>
                <option value="1:1">1:1 (Square)</option>
              </select>
            </div>
          ) : (
            <p><strong>Format:</strong> {series.defaultVideoFormat}</p>
          )}
        </div>

        <div className="info-section">
          <h3>YouTube Channel</h3>
          {editing ? (
            <div className="form-group">
              <label>Default YouTube Channel</label>
              <select
                value={formData.defaultYoutubeChannel || ''}
                onChange={(e) => {
                  const channelId = e.target.value || null;
                  const selectedChannel = series.availableChannels?.find(ch => ch.channelId === channelId);
                  setFormData({ 
                    ...formData, 
                    defaultYoutubeChannel: channelId,
                    name: selectedChannel ? selectedChannel.channelName : formData.name
                  });
                }}
              >
                <option value="">None (No auto-upload)</option>
                {series.availableChannels?.map((channel) => (
                  <option key={channel.id} value={channel.channelId}>
                    {channel.channelName}
                  </option>
                ))}
              </select>
              {(!series.availableChannels || series.availableChannels.length === 0) && (
                <p className="hint">
                  No channels available. <a href="/settings">Add a channel in Settings</a>
                </p>
              )}
            </div>
          ) : (
            <div>
              {selectedChannel ? (
                <div>
                  <p><strong>Channel:</strong> {selectedChannel.channelName}</p>
                  <p className="channel-id">ID: {selectedChannel.channelId}</p>
                </div>
              ) : (
                <p><em>No default channel set</em></p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="series-sections">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3>Playlists ({series.playlists.length})</h3>
            <button 
              className="btn-primary"
              onClick={() => setShowCreatePlaylist(!showCreatePlaylist)}
              style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
            >
              {showCreatePlaylist ? 'Cancel' : '+ Create Playlist'}
            </button>
          </div>

          {showCreatePlaylist && (
            <div className="create-playlist-form" style={{ 
              background: 'white', 
              padding: '1.5rem', 
              borderRadius: '8px', 
              marginBottom: '1rem',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <h4 style={{ marginBottom: '1rem' }}>Create New Playlist</h4>
              <form onSubmit={handleCreatePlaylist}>
                <div className="form-group">
                  <label>Playlist Name *</label>
                  <input
                    type="text"
                    value={playlistFormData.name}
                    onChange={(e) => setPlaylistFormData({ ...playlistFormData, name: e.target.value })}
                    placeholder="e.g., Weekly Highlights"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Custom Prompt Override</label>
                  <textarea
                    value={playlistFormData.customPromptOverride}
                    onChange={(e) => setPlaylistFormData({ ...playlistFormData, customPromptOverride: e.target.value })}
                    placeholder="Override series prompt template"
                    rows={4}
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Art Style Override</label>
                    <select
                      value={playlistFormData.artStyleOverride}
                      onChange={(e) => setPlaylistFormData({ ...playlistFormData, artStyleOverride: e.target.value })}
                    >
                      <option value="">Use Series Default</option>
                      {ART_STYLES.map(style => (
                        <option key={style.value} value={style.value}>{style.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Language Override</label>
                    <select
                      value={playlistFormData.languageOverride}
                      onChange={(e) => setPlaylistFormData({ ...playlistFormData, languageOverride: e.target.value })}
                    >
                      <option value="">Use Series Default</option>
                      {LANGUAGES.map(lang => (
                        <option key={lang.value} value={lang.value}>{lang.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group" style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid #e0e0e0' }}>
                  <h4 style={{ fontSize: '1rem', marginBottom: '1rem', fontWeight: 600 }}>Posting Schedule</h4>
                  
                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={playlistFormData.isActive}
                        onChange={(e) => setPlaylistFormData({ ...playlistFormData, isActive: e.target.checked })}
                        style={{ marginRight: '0.5rem' }}
                      />
                      Enable automatic episode generation
                    </label>
                    <p className="hint">Episodes will be generated 1 day before scheduled posting date</p>
                  </div>

                  {playlistFormData.isActive && (
                    <>
                      <div className="form-row">
                        <div className="form-group">
                          <label>Posting Frequency</label>
                          <select
                            value={playlistFormData.postingFrequency}
                            onChange={(e) => setPlaylistFormData({ 
                              ...playlistFormData, 
                              postingFrequency: e.target.value,
                              postingDays: [] // Reset days when frequency changes
                            })}
                          >
                            <option value="">Select frequency</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                        <div className="form-group">
                          <label>Posting Time</label>
                          <input
                            type="time"
                            value={playlistFormData.postingTime}
                            onChange={(e) => setPlaylistFormData({ ...playlistFormData, postingTime: e.target.value })}
                          />
                        </div>
                      </div>

                      {playlistFormData.postingFrequency === 'weekly' && (
                        <div className="form-group">
                          <label>Post on Days</label>
                          <div className="day-selection" style={{ 
                            display: 'grid', 
                            gridTemplateColumns: 'repeat(7, 1fr)', 
                            gap: '0.75rem', 
                            marginTop: '0.5rem' 
                          }}>
                            {[
                              { value: 0, label: 'Sun' },
                              { value: 1, label: 'Mon' },
                              { value: 2, label: 'Tue' },
                              { value: 3, label: 'Wed' },
                              { value: 4, label: 'Thu' },
                              { value: 5, label: 'Fri' },
                              { value: 6, label: 'Sat' }
                            ].map(day => (
                              <label 
                                key={day.value} 
                                style={{ 
                                  display: 'flex', 
                                  flexDirection: 'column',
                                  alignItems: 'center', 
                                  cursor: 'pointer',
                                  padding: '0.5rem',
                                  borderRadius: '4px',
                                  border: playlistFormData.postingDays.includes(day.value) 
                                    ? '2px solid #007bff' 
                                    : '2px solid #e0e0e0',
                                  background: playlistFormData.postingDays.includes(day.value) 
                                    ? '#f0f7ff' 
                                    : 'white',
                                  transition: 'all 0.2s'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={playlistFormData.postingDays.includes(day.value)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setPlaylistFormData({
                                        ...playlistFormData,
                                        postingDays: [...playlistFormData.postingDays, day.value]
                                      });
                                    } else {
                                      setPlaylistFormData({
                                        ...playlistFormData,
                                        postingDays: playlistFormData.postingDays.filter(d => d !== day.value)
                                      });
                                    }
                                  }}
                                  style={{ marginBottom: '0.25rem' }}
                                />
                                <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{day.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      {playlistFormData.postingFrequency === 'monthly' && (
                        <div className="form-group">
                          <label>Post on Dates (1-31)</label>
                          <div style={{ 
                            display: 'grid', 
                            gridTemplateColumns: 'repeat(8, 1fr)', 
                            gap: '0.5rem', 
                            marginTop: '0.5rem',
                            maxHeight: '300px',
                            overflowY: 'auto',
                            padding: '0.5rem',
                            border: '1px solid #e0e0e0',
                            borderRadius: '4px'
                          }}>
                            {Array.from({ length: 31 }, (_, i) => i + 1).map(date => (
                              <label 
                                key={date} 
                                style={{ 
                                  display: 'flex', 
                                  alignItems: 'center', 
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  padding: '0.5rem',
                                  borderRadius: '4px',
                                  border: playlistFormData.postingDays.includes(date) 
                                    ? '2px solid #007bff' 
                                    : '2px solid #e0e0e0',
                                  background: playlistFormData.postingDays.includes(date) 
                                    ? '#f0f7ff' 
                                    : 'white',
                                  transition: 'all 0.2s',
                                  minHeight: '40px'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={playlistFormData.postingDays.includes(date)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setPlaylistFormData({
                                        ...playlistFormData,
                                        postingDays: [...playlistFormData.postingDays, date]
                                      });
                                    } else {
                                      setPlaylistFormData({
                                        ...playlistFormData,
                                        postingDays: playlistFormData.postingDays.filter(d => d !== date)
                                      });
                                    }
                                  }}
                                  style={{ marginRight: '0.25rem' }}
                                />
                                <span style={{ fontWeight: 500 }}>{date}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="form-actions">
                  <button 
                    type="button" 
                    className="btn-secondary"
                    onClick={() => {
                      setShowCreatePlaylist(false);
                      setPlaylistFormData({
                        name: '',
                        customPromptOverride: '',
                        artStyleOverride: '',
                        musicOverride: '',
                        languageOverride: '',
                        renderProfileOverride: ''
                      });
                    }}
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="btn-primary"
                    disabled={creatingPlaylist}
                  >
                    {creatingPlaylist ? 'Creating...' : 'Create Playlist'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {series.playlists.length === 0 && !showCreatePlaylist ? (
            <p className="empty">No playlists yet</p>
          ) : (
            <div className="list">
              {series.playlists.map((p) => (
                <Link 
                  key={p.id} 
                  to={`/series/${id}/playlist/${p.id}`} 
                  className="list-item"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <div>
                      <strong>{p.name}</strong>
                      {p._count && (
                        <span style={{ marginLeft: '0.5rem', color: '#666', fontSize: '0.875rem' }}>
                          ({p._count.episodes} episodes)
                        </span>
                      )}
                    </div>
                    <span style={{ color: '#666' }}>→</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3>Recent Episodes</h3>
          {series.episodes.length === 0 ? (
            <p className="empty">No episodes yet</p>
          ) : (
            <div className="list">
              {series.episodes.map((e) => (
                <div key={e.id} className="list-item">
                  {e.title || `Episode ${e.id.slice(0, 8)}`}
                  <span className="badge">{e.state}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
