import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { LANGUAGES, ART_STYLES, VOICE_GENDERS, VOICE_STYLES } from '../constants/formOptions';
import './SeriesDetail.css'; // Reuse styles

const WEEK_DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' }
];

interface Playlist {
  id: string;
  name: string;
  seriesId: string;
  customPromptOverride: string | null;
  artStyleOverride: string | null;
  musicOverride: string | null;
  languageOverride: string | null;
  voiceOverride: string | null;
  renderProfileOverride: string | null;
  series: {
    id: string;
    name: string;
  };
  episodes: Array<{
    id: string;
    title: string | null;
    state: string;
    createdAt: string;
  }>;
}

interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
  description: string;
  preview_url: string | null;
  gender: string | null;
  accent: string | null;
  age: string | null;
  use_case: string | null;
}

export default function PlaylistDetail() {
  const { seriesId, playlistId } = useParams<{ seriesId: string; playlistId: string }>();
  const navigate = useNavigate();
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [voices, setVoices] = useState<ElevenLabsVoice[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [formData, setFormData] = useState<any>({
    postingDays: []
  });

  useEffect(() => {
    if (playlistId) {
      loadPlaylist(playlistId);
    }
    loadVoices();
  }, [playlistId]);

  const loadVoices = async () => {
    setLoadingVoices(true);
    try {
      const response = await api.get('/voices/elevenlabs');
      setVoices(response.data.voices || []);
    } catch (error: any) {
      console.error('Error loading voices:', error);
      // Don't show error to user, just log it
    } finally {
      setLoadingVoices(false);
    }
  };

  const loadPlaylist = async (id: string) => {
    try {
      const response = await api.get(`/playlists/${id}`);
      setPlaylist(response.data);
      const postingDays = response.data.postingDays 
        ? (typeof response.data.postingDays === 'string' 
            ? JSON.parse(response.data.postingDays) 
            : response.data.postingDays)
        : [];
      
      // Parse voiceOverride if it exists
      let voiceOverride = null;
      if (response.data.voiceOverride) {
        try {
          voiceOverride = typeof response.data.voiceOverride === 'string' 
            ? JSON.parse(response.data.voiceOverride) 
            : response.data.voiceOverride;
        } catch (e) {
          console.error('Failed to parse voiceOverride:', e);
        }
      }
      
      setFormData({
        name: response.data.name,
        customPromptOverride: response.data.customPromptOverride || '',
        artStyleOverride: response.data.artStyleOverride || '',
        musicOverride: response.data.musicOverride || '',
        languageOverride: response.data.languageOverride || '',
        voiceOverride: voiceOverride || { gender: '', style: '', voice_id: '' },
        renderProfileOverride: response.data.renderProfileOverride || '',
        postingFrequency: response.data.postingFrequency || '',
        postingDays: postingDays,
        postingTime: response.data.postingTime || '14:00',
        isActive: response.data.isActive !== undefined ? response.data.isActive : true
      });
    } catch (error) {
      console.error('Error loading playlist:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!playlistId) return;
    
    try {
      // Prepare voiceOverride - include voice_id if selected
      const voiceOverride = (formData.voiceOverride?.voice_id || formData.voiceOverride?.gender || formData.voiceOverride?.style)
        ? JSON.stringify({
            voice_id: formData.voiceOverride.voice_id || null,
            gender: formData.voiceOverride.gender || null,
            style: formData.voiceOverride.style || null
          })
        : null;
      
      await api.put(`/playlists/${playlistId}`, {
        name: formData.name,
        customPromptOverride: formData.customPromptOverride || null,
        artStyleOverride: formData.artStyleOverride || null,
        musicOverride: formData.musicOverride || null,
        languageOverride: formData.languageOverride || null,
        voiceOverride: voiceOverride,
        renderProfileOverride: formData.renderProfileOverride || null,
        postingFrequency: formData.postingFrequency || null,
        postingDays: formData.isActive && formData.postingDays && formData.postingDays.length > 0 
          ? JSON.stringify(formData.postingDays) 
          : null,
        postingTime: formData.postingTime || null,
        isActive: formData.isActive !== undefined ? formData.isActive : true
      });
      await loadPlaylist(playlistId);
      setEditing(false);
    } catch (error) {
      console.error('Error updating playlist:', error);
      alert('Failed to update playlist');
    }
  };

  const handleDelete = async () => {
    if (!playlistId || !playlist) return;
    
    if (!confirm(`Are you sure you want to delete "${playlist.name}"? This will not delete the episodes, but they will no longer be associated with this playlist.`)) {
      return;
    }

    try {
      await api.delete(`/playlists/${playlistId}`);
      // Navigate back to series detail
      window.location.href = `/series/${seriesId}`;
    } catch (error) {
      console.error('Error deleting playlist:', error);
      alert('Failed to delete playlist');
    }
  };

  const handleGenerateEpisode = async () => {
    if (!seriesId || !playlistId) return;

    setGenerating(true);
    try {
      const response = await api.post('/episodes', {
        seriesId,
        playlistId,
        sourceType: 'prompt',
        queueImmediately: true // Create and queue immediately
      });
      
      // Reload playlist to show new episode
      await loadPlaylist(playlistId);
      
      // Navigate to the new episode
      navigate(`/episodes/${response.data.id}`);
    } catch (error: any) {
      console.error('Error generating episode:', error);
      alert(`Failed to generate episode: ${error.response?.data?.error || error.message}`);
    } finally {
      setGenerating(false);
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

  if (!playlist) {
    return <div>Playlist not found</div>;
  }

  return (
    <div className="series-detail">
      <div className="page-header">
        <div>
          <Link 
            to={`/series/${seriesId}`} 
            style={{ 
              fontSize: '0.875rem', 
              color: '#666', 
              textDecoration: 'none',
              marginBottom: '0.5rem',
              display: 'block'
            }}
          >
            ← Back to {playlist.series.name}
          </Link>
          <h2>{playlist.name}</h2>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button 
            className="btn-secondary"
            onClick={() => editing ? handleSave() : setEditing(true)}
          >
            {editing ? 'Save' : 'Edit'}
          </button>
          <button 
            className="btn-danger"
            onClick={handleDelete}
            style={{ background: '#dc3545' }}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="series-info two-columns">
        <div className="info-section">
          <h3>Playlist Information</h3>
          {editing ? (
            <>
              <div className="form-group">
                <label>Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Custom Prompt Override</label>
                <textarea
                  value={formData.customPromptOverride}
                  onChange={(e) => setFormData({ ...formData, customPromptOverride: e.target.value })}
                  placeholder="Override series prompt template"
                  rows={4}
                />
              </div>
              <div className="form-group">
                <label>Art Style Override</label>
                <select
                  value={formData.artStyleOverride || ''}
                  onChange={(e) => setFormData({ ...formData, artStyleOverride: e.target.value || null })}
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
                  value={formData.languageOverride || ''}
                  onChange={(e) => setFormData({ ...formData, languageOverride: e.target.value || null })}
                >
                  <option value="">Use Series Default</option>
                  {LANGUAGES.map(lang => (
                    <option key={lang.value} value={lang.value}>{lang.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Voice Selection (ElevenLabs)</label>
                {loadingVoices ? (
                  <p style={{ color: '#666', fontSize: '0.875rem' }}>Loading voices...</p>
                ) : voices.length === 0 ? (
                  <p style={{ color: '#dc3545', fontSize: '0.875rem' }}>
                    No voices available. Please check your ELEVENLABS_API_KEY configuration.
                  </p>
                ) : (
                  <select
                    value={formData.voiceOverride?.voice_id || ''}
                    onChange={(e) => {
                      const selectedVoice = voices.find(v => v.voice_id === e.target.value);
                      setFormData({ 
                        ...formData, 
                        voiceOverride: { 
                          ...formData.voiceOverride,
                          voice_id: e.target.value || null,
                          gender: selectedVoice?.gender || formData.voiceOverride?.gender || null
                        } 
                      });
                    }}
                    style={{ marginBottom: '0.5rem' }}
                  >
                    <option value="">Use Series Default (Auto-select by gender)</option>
                    {voices.map(voice => (
                      <option key={voice.voice_id} value={voice.voice_id}>
                        {voice.name} {voice.gender ? `(${voice.gender})` : ''} {voice.accent ? `- ${voice.accent}` : ''}
                      </option>
                    ))}
                  </select>
                )}
                {formData.voiceOverride?.voice_id && (() => {
                  const selectedVoice = voices.find(v => v.voice_id === formData.voiceOverride.voice_id);
                  return selectedVoice ? (
                    <div style={{ 
                      marginTop: '0.5rem', 
                      padding: '0.75rem', 
                      background: '#f8f9fa', 
                      borderRadius: '4px',
                      fontSize: '0.875rem'
                    }}>
                      <div style={{ marginBottom: '0.5rem' }}>
                        <strong>{selectedVoice.name}</strong>
                        {selectedVoice.category && (
                          <span style={{ marginLeft: '0.5rem', color: '#666' }}>
                            ({selectedVoice.category})
                          </span>
                        )}
                      </div>
                      {selectedVoice.description && (
                        <div style={{ marginBottom: '0.5rem', color: '#666' }}>
                          {selectedVoice.description}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#666' }}>
                        {selectedVoice.gender && <span>Gender: {selectedVoice.gender}</span>}
                        {selectedVoice.accent && <span>Accent: {selectedVoice.accent}</span>}
                        {selectedVoice.age && <span>Age: {selectedVoice.age}</span>}
                        {selectedVoice.use_case && <span>Use: {selectedVoice.use_case}</span>}
                      </div>
                      {selectedVoice.preview_url && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <audio 
                            controls 
                            src={selectedVoice.preview_url}
                            style={{ width: '100%', height: '32px' }}
                          >
                            Your browser does not support audio playback.
                          </audio>
                        </div>
                      )}
                    </div>
                  ) : null;
                })()}
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Voice Gender Override</label>
                  <select
                    value={formData.voiceOverride?.gender || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      voiceOverride: { 
                        ...formData.voiceOverride, 
                        gender: e.target.value || null 
                      } 
                    })}
                    disabled={!!formData.voiceOverride?.voice_id}
                    title={formData.voiceOverride?.voice_id ? "Gender is determined by selected voice" : ""}
                  >
                    <option value="">Use Series Default</option>
                    {VOICE_GENDERS.map(gender => (
                      <option key={gender.value} value={gender.value}>{gender.label}</option>
                    ))}
                  </select>
                  {formData.voiceOverride?.voice_id && (
                    <p style={{ fontSize: '0.75rem', color: '#666', marginTop: '0.25rem' }}>
                      Gender is auto-detected from selected voice
                    </p>
                  )}
                </div>
                <div className="form-group">
                  <label>Voice Style Override</label>
                  <select
                    value={formData.voiceOverride?.style || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      voiceOverride: { 
                        ...formData.voiceOverride, 
                        style: e.target.value || null 
                      } 
                    })}
                  >
                    <option value="">Use Series Default</option>
                    {VOICE_STYLES.map(style => (
                      <option key={style.value} value={style.value}>{style.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Music Override</label>
                <input
                  type="text"
                  value={formData.musicOverride}
                  onChange={(e) => setFormData({ ...formData, musicOverride: e.target.value })}
                  placeholder="Override series music category"
                />
              </div>
            </>
          ) : (
            <>
              <p><strong>Name:</strong> {playlist.name}</p>
              <p><strong>Series:</strong> {playlist.series.name}</p>
              {playlist.customPromptOverride && (
                <p><strong>Custom Prompt:</strong> {playlist.customPromptOverride}</p>
              )}
              {playlist.artStyleOverride && (
                <p><strong>Art Style Override:</strong> {playlist.artStyleOverride}</p>
              )}
              {playlist.languageOverride && (
                <p><strong>Language Override:</strong> {playlist.languageOverride}</p>
              )}
              {playlist.musicOverride && (
                <p><strong>Music Override:</strong> {playlist.musicOverride}</p>
              )}
              {playlist.voiceOverride && (() => {
                try {
                  const voiceOverride = typeof playlist.voiceOverride === 'string' 
                    ? JSON.parse(playlist.voiceOverride) 
                    : playlist.voiceOverride;
                  const selectedVoice = voices.find(v => v.voice_id === voiceOverride.voice_id);
                  return (
                    <div>
                      <p><strong>Voice Override:</strong></p>
                      {selectedVoice ? (
                        <div style={{ marginLeft: '1rem', marginTop: '0.5rem' }}>
                          <p><strong>{selectedVoice.name}</strong> {selectedVoice.gender && `(${selectedVoice.gender})`}</p>
                          {selectedVoice.description && (
                            <p style={{ fontSize: '0.875rem', color: '#666' }}>{selectedVoice.description}</p>
                          )}
                        </div>
                      ) : voiceOverride.voice_id ? (
                        <p style={{ marginLeft: '1rem', fontSize: '0.875rem', color: '#666' }}>
                          Voice ID: {voiceOverride.voice_id}
                        </p>
                      ) : null}
                      {voiceOverride.gender && (
                        <p style={{ marginLeft: '1rem', fontSize: '0.875rem' }}>
                          Gender: {voiceOverride.gender}
                        </p>
                      )}
                      {voiceOverride.style && (
                        <p style={{ marginLeft: '1rem', fontSize: '0.875rem' }}>
                          Style: {voiceOverride.style}
                        </p>
                      )}
                    </div>
                  );
                } catch (e) {
                  return <p><strong>Voice Override:</strong> {playlist.voiceOverride}</p>;
                }
              })()}
              {!playlist.customPromptOverride && !playlist.artStyleOverride && 
               !playlist.languageOverride && !playlist.musicOverride && !playlist.voiceOverride && (
                <p className="empty">No overrides set. Using series defaults.</p>
              )}
            </>
          )}
        </div>

        <div className="info-section">
          <h3>Posting Schedule</h3>
          {editing ? (
            <>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    style={{ marginRight: '0.5rem' }}
                  />
                  Enable automatic episode generation
                </label>
                <p className="hint">Episodes will be generated 1 day before scheduled posting date</p>
              </div>

              {formData.isActive && (
                <>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Posting Frequency</label>
                      <select
                        value={formData.postingFrequency || ''}
                        onChange={(e) => setFormData({ 
                          ...formData, 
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
                        value={formData.postingTime || '14:00'}
                        onChange={(e) => setFormData({ ...formData, postingTime: e.target.value })}
                      />
                    </div>
                  </div>

                  {formData.postingFrequency === 'weekly' && (
                    <div className="form-group">
                      <label>Post on Days</label>
                      <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: 'repeat(7, 1fr)', 
                        gap: '0.75rem', 
                        marginTop: '0.5rem' 
                      }}>
                        {WEEK_DAYS.map(day => (
                          <label 
                            key={day.value} 
                            style={{ 
                              display: 'flex', 
                              flexDirection: 'column',
                              alignItems: 'center', 
                              cursor: 'pointer',
                              padding: '0.5rem',
                              borderRadius: '4px',
                              border: formData.postingDays?.includes(day.value) 
                                ? '2px solid #007bff' 
                                : '2px solid #e0e0e0',
                              background: formData.postingDays?.includes(day.value) 
                                ? '#f0f7ff' 
                                : 'white',
                              transition: 'all 0.2s'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={formData.postingDays?.includes(day.value)}
                              onChange={(e) => {
                                const currentDays = formData.postingDays || [];
                                if (e.target.checked) {
                                  setFormData({
                                    ...formData,
                                    postingDays: [...currentDays, day.value]
                                  });
                                } else {
                                  setFormData({
                                    ...formData,
                                    postingDays: currentDays.filter((d: number) => d !== day.value)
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

                  {formData.postingFrequency === 'monthly' && (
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
                              border: formData.postingDays?.includes(date) 
                                ? '2px solid #007bff' 
                                : '2px solid #e0e0e0',
                              background: formData.postingDays?.includes(date) 
                                ? '#f0f7ff' 
                                : 'white',
                              transition: 'all 0.2s',
                              minHeight: '40px'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={formData.postingDays?.includes(date)}
                              onChange={(e) => {
                                const currentDays = formData.postingDays || [];
                                if (e.target.checked) {
                                  setFormData({
                                    ...formData,
                                    postingDays: [...currentDays, date]
                                  });
                                } else {
                                  setFormData({
                                    ...formData,
                                    postingDays: currentDays.filter((d: number) => d !== date)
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
            </>
          ) : (
            <>
              {playlist.isActive ? (
                <>
                  <p><strong>Status:</strong> <span style={{ color: '#28a745' }}>Active</span></p>
                  {playlist.postingFrequency && (
                    <>
                      <p><strong>Frequency:</strong> {playlist.postingFrequency.charAt(0).toUpperCase() + playlist.postingFrequency.slice(1)}</p>
                      {playlist.postingTime && (
                        <p><strong>Posting Time:</strong> {playlist.postingTime}</p>
                      )}
                      {playlist.postingDays && (
                        <p><strong>Posting Days:</strong> {
                          playlist.postingFrequency === 'weekly' 
                            ? JSON.parse(playlist.postingDays).map((d: number) => WEEK_DAYS.find(w => w.value === d)?.label).join(', ')
                            : JSON.parse(playlist.postingDays).join(', ')
                        }</p>
                      )}
                      {playlist.nextPostingDate && (
                        <p><strong>Next Posting:</strong> {new Date(playlist.nextPostingDate).toLocaleString()}</p>
                      )}
                    </>
                  )}
                </>
              ) : (
                <p><strong>Status:</strong> <span style={{ color: '#666' }}>Inactive</span></p>
              )}
            </>
          )}
        </div>
      </div>

      <div style={{ marginTop: '2rem' }}>
        <div className="info-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3>Episodes ({playlist.episodes.length})</h3>
            <button
              onClick={handleGenerateEpisode}
              disabled={generating}
              className="btn-primary"
              style={{
                fontSize: '0.875rem',
                padding: '0.5rem 1rem'
              }}
            >
              {generating ? 'Generating...' : '+ Generate Episode'}
            </button>
          </div>
          {playlist.episodes.length === 0 ? (
            <p className="empty">No episodes in this playlist yet. Click "Generate Episode" to create one.</p>
          ) : (
            <div className="list">
              {playlist.episodes.map((episode) => (
                <Link
                  key={episode.id}
                  to={`/episodes/${episode.id}`}
                  className="list-item"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <div>
                      <strong>{episode.title || `Episode ${episode.id.slice(0, 8)}`}</strong>
                      <span style={{ marginLeft: '0.5rem', color: '#666', fontSize: '0.875rem' }}>
                        {new Date(episode.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <span
                      className="badge"
                      style={{
                        background: getStateColor(episode.state),
                        color: 'white',
                        padding: '0.25rem 0.75rem',
                        borderRadius: '12px',
                        fontSize: '0.875rem'
                      }}
                    >
                      {episode.state}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
