import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { LANGUAGES, TONES, ART_STYLES } from '../constants/formOptions';
import './SeriesList.css';

interface Series {
  id: string;
  name: string;
  language: string;
  tone: string;
  defaultVideoFormat: string;
  createdAt: string;
  _count: {
    episodes: number;
  };
}

export default function SeriesList() {
  const [series, setSeries] = useState<Series[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    language: 'en',
    tone: '',
    defaultVideoFormat: '9:16',
    defaultArtStyle: '',
    defaultCaptionStyle: '',
    defaultYoutubeChannel: ''
  });
  const [youtubeChannels, setYoutubeChannels] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    loadSeries();
    loadYoutubeChannels();
  }, []);

  const loadSeries = async () => {
    try {
      const response = await api.get('/series');
      setSeries(response.data);
    } catch (error) {
      console.error('Error loading series:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadYoutubeChannels = async () => {
    try {
      const response = await api.get('/youtube/channels');
      setYoutubeChannels(response.data);
    } catch (error) {
      console.error('Error loading YouTube channels:', error);
    }
  };

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // If no name provided but channel is selected, use channel name
    if (!formData.name.trim() && formData.defaultYoutubeChannel) {
      const selectedChannel = youtubeChannels.find(ch => ch.channelId === formData.defaultYoutubeChannel);
      if (selectedChannel) {
        formData.name = selectedChannel.channelName;
      }
    }
    
    // If still no name, require it
    if (!formData.name.trim()) {
      alert('Please enter a series name or select a YouTube channel');
      return;
    }

    setCreating(true);
    try {
      const response = await api.post('/series', formData);
      setShowCreateForm(false);
      setFormData({
        name: '',
        language: 'en',
        tone: '',
        defaultVideoFormat: '9:16',
        defaultArtStyle: '',
        defaultCaptionStyle: '',
        defaultYoutubeChannel: ''
      });
      // Navigate to the new series detail page
      navigate(`/series/${response.data.id}`);
    } catch (error: any) {
      console.error('Error creating series:', error);
      alert(`Failed to create series: ${error.response?.data?.error || error.message}`);
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return <div className="loading">Loading series...</div>;
  }

  return (
    <div className="series-list">
      <div className="page-header">
        <h2>Series</h2>
        <button 
          className="btn-primary" 
          onClick={() => setShowCreateForm(!showCreateForm)}
        >
          {showCreateForm ? 'Cancel' : 'Create Series'}
        </button>
      </div>

      {showCreateForm && (
        <div className="create-form-container">
          <form onSubmit={handleCreateSeries} className="create-form">
            <h3>Create New Series</h3>
            
            <div className="form-group">
              <label htmlFor="name">Series Name {!formData.defaultYoutubeChannel && '*'}</label>
              <input
                id="name"
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder={formData.defaultYoutubeChannel ? "Will use channel name if empty" : "e.g., Daily Tech Tips"}
                required={!formData.defaultYoutubeChannel}
                disabled={!!formData.defaultYoutubeChannel && formData.name === youtubeChannels.find(ch => ch.channelId === formData.defaultYoutubeChannel)?.channelName}
              />
              {formData.defaultYoutubeChannel && (
                <p className="hint" style={{ fontSize: '0.875rem', color: '#666', marginTop: '0.5rem' }}>
                  Series name will automatically match the selected channel name
                </p>
              )}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="language">Language</label>
                <select
                  id="language"
                  value={formData.language}
                  onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                >
                  {LANGUAGES.map(lang => (
                    <option key={lang.value} value={lang.value}>{lang.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="tone">Tone</label>
                <select
                  id="tone"
                  value={formData.tone}
                  onChange={(e) => setFormData({ ...formData, tone: e.target.value })}
                >
                  {TONES.map(tone => (
                    <option key={tone.value} value={tone.value}>{tone.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="defaultVideoFormat">Video Format</label>
                <select
                  id="defaultVideoFormat"
                  value={formData.defaultVideoFormat}
                  onChange={(e) => setFormData({ ...formData, defaultVideoFormat: e.target.value })}
                >
                  <option value="9:16">9:16 (Vertical)</option>
                  <option value="16:9">16:9 (Horizontal)</option>
                  <option value="1:1">1:1 (Square)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="defaultYoutubeChannel">Default YouTube Channel</label>
                <select
                  id="defaultYoutubeChannel"
                  value={formData.defaultYoutubeChannel}
                  onChange={(e) => {
                    const channelId = e.target.value;
                    const selectedChannel = youtubeChannels.find(ch => ch.channelId === channelId);
                    setFormData({ 
                      ...formData, 
                      defaultYoutubeChannel: channelId,
                      name: selectedChannel ? selectedChannel.channelName : formData.name
                    });
                  }}
                >
                  <option value="">None</option>
                  {youtubeChannels.map(channel => (
                    <option key={channel.channelId} value={channel.channelId}>
                      {channel.channelName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="defaultArtStyle">Art Style</label>
              <select
                id="defaultArtStyle"
                value={formData.defaultArtStyle}
                onChange={(e) => setFormData({ ...formData, defaultArtStyle: e.target.value })}
              >
                {ART_STYLES.map(style => (
                  <option key={style.value} value={style.value}>{style.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="defaultCaptionStyle">Caption Style</label>
              <input
                id="defaultCaptionStyle"
                type="text"
                value={formData.defaultCaptionStyle}
                onChange={(e) => setFormData({ ...formData, defaultCaptionStyle: e.target.value })}
                placeholder="e.g., Bold, Subtle, Animated"
              />
            </div>

            <div className="form-actions">
              <button 
                type="button" 
                className="btn-secondary"
                onClick={() => {
                  setShowCreateForm(false);
                  setFormData({
                    name: '',
                    language: 'en',
                    tone: '',
                    defaultVideoFormat: '9:16',
                    defaultArtStyle: '',
                    defaultCaptionStyle: '',
                    defaultYoutubeChannel: ''
                  });
                }}
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="btn-primary"
                disabled={creating}
              >
                {creating ? 'Creating...' : 'Create Series'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="series-grid">
        {series.map((s) => (
          <Link key={s.id} to={`/series/${s.id}`} className="series-card">
            <h3>{s.name}</h3>
            <div className="series-meta">
              <span>{s.language}</span>
              <span>{s.tone}</span>
              <span>{s.defaultVideoFormat}</span>
            </div>
            <div className="series-stats">
              {s._count.episodes} episodes
            </div>
          </Link>
        ))}
      </div>

      {series.length === 0 && !showCreateForm && (
        <div className="empty-state">
          <p>No series yet. Create your first series to get started.</p>
        </div>
      )}
    </div>
  );
}
