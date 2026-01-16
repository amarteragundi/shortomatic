import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

interface Episode {
  id: string;
  title: string | null;
  state: string;
  series: {
    id: string;
    name: string;
  };
  createdAt: string;
}

export default function EpisodeList() {
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    loadEpisodes();
  }, [filter]);

  const loadEpisodes = async () => {
    try {
      const params = filter !== 'all' ? { state: filter } : {};
      const response = await api.get('/episodes', { params });
      setEpisodes(response.data);
    } catch (error) {
      console.error('Error loading episodes:', error);
    } finally {
      setLoading(false);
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
    return <div>Loading episodes...</div>;
  }

  return (
    <div>
      <div className="page-header">
        <h2>Episodes</h2>
        <div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All States</option>
            <option value="Draft">Draft</option>
            <option value="Queued">Queued</option>
            <option value="Generating">Generating</option>
            <option value="Rendered">Rendered</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Published">Published</option>
            <option value="Failed">Failed</option>
          </select>
        </div>
      </div>

      <div className="episode-list">
        {episodes.map((episode) => (
          <Link key={episode.id} to={`/episodes/${episode.id}`} className="episode-item">
            <div>
              <h3>{episode.title || `Episode ${episode.id.slice(0, 8)}`}</h3>
              <p>{episode.series.name}</p>
            </div>
            <div>
              <span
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
    </div>
  );
}
