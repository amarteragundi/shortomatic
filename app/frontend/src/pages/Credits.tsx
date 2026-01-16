import { useEffect, useState } from 'react';
import api from '../api/client';
import './Credits.css';

interface ServiceCredits {
  service: string;
  status: 'connected' | 'not_configured' | 'error' | 'configured';
  [key: string]: any;
}

interface CreditsData {
  credits: Record<string, ServiceCredits>;
}

export default function Credits() {
  const [credits, setCredits] = useState<CreditsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCredits();
    // Refresh every 30 seconds
    const interval = setInterval(loadCredits, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadCredits = async () => {
    try {
      setError(null);
      const response = await api.get('/credits');
      setCredits(response.data);
    } catch (err: any) {
      console.error('Error loading credits:', err);
      setError(err.response?.data?.message || 'Failed to load credits');
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const formatDate = (timestamp: number | null) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp * 1000).toLocaleString();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected':
      case 'configured':
        return '#28a745';
      case 'not_configured':
        return '#ffc107';
      case 'error':
        return '#dc3545';
      default:
        return '#666';
    }
  };

  const getStatusBadge = (status: string) => {
    const color = getStatusColor(status);
    return (
      <span
        style={{
          display: 'inline-block',
          padding: '0.25rem 0.75rem',
          borderRadius: '12px',
          fontSize: '0.75rem',
          fontWeight: 600,
          background: color,
          color: 'white',
          textTransform: 'uppercase'
        }}
      >
        {status.replace('_', ' ')}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="credits-page">
        <h2>Credits & Usage</h2>
        <div className="loading">Loading credit information...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="credits-page">
        <h2>Credits & Usage</h2>
        <div className="error-message">{error}</div>
        <button onClick={loadCredits} className="btn-primary">
          Retry
        </button>
      </div>
    );
  }

  if (!credits) {
    return (
      <div className="credits-page">
        <h2>Credits & Usage</h2>
        <div className="error-message">No credit information available</div>
      </div>
    );
  }

  return (
    <div className="credits-page">
      <div className="page-header">
        <div>
          <h2>Credits & Usage</h2>
          <p className="subtitle">Monitor your API usage and remaining credits across all services</p>
        </div>
        <button onClick={loadCredits} className="btn-secondary">
          Refresh
        </button>
      </div>

      <div className="credits-grid">
        {Object.entries(credits.credits).map(([key, service]) => (
          <div key={key} className="credit-card">
            <div className="credit-card-header">
              <h3>{service.service}</h3>
              {getStatusBadge(service.status)}
            </div>

            <div className="credit-card-body">
              {service.status === 'connected' && service.characterLimit !== undefined && (
                <>
                  <div className="usage-section">
                    <div className="usage-header">
                      <span>Character Usage</span>
                      <span className="usage-percentage">
                        {Math.round((service.charactersUsed / service.characterLimit) * 100)}%
                      </span>
                    </div>
                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min((service.charactersUsed / service.characterLimit) * 100, 100)}%`,
                          background: service.charactersRemaining < service.characterLimit * 0.1 
                            ? '#dc3545' 
                            : service.charactersRemaining < service.characterLimit * 0.3 
                            ? '#ffc107' 
                            : '#28a745'
                        }}
                      />
                    </div>
                    <div className="usage-details">
                      <div>
                        <span className="label">Used:</span>
                        <span className="value">{formatNumber(service.charactersUsed)}</span>
                      </div>
                      <div>
                        <span className="label">Remaining:</span>
                        <span className="value">{formatNumber(service.charactersRemaining)}</span>
                      </div>
                      <div>
                        <span className="label">Limit:</span>
                        <span className="value">{formatNumber(service.characterLimit)}</span>
                      </div>
                    </div>
                  </div>

                  {service.tier && (
                    <div className="info-row">
                      <span className="label">Tier:</span>
                      <span className="value">{service.tier}</span>
                    </div>
                  )}

                  {service.nextCharacterCountResetUnix && (
                    <div className="info-row">
                      <span className="label">Resets:</span>
                      <span className="value">{formatDate(service.nextCharacterCountResetUnix)}</span>
                    </div>
                  )}

                  {service.currency && (
                    <div className="info-row">
                      <span className="label">Currency:</span>
                      <span className="value">{service.currency}</span>
                    </div>
                  )}
                </>
              )}

              {service.status === 'connected' && service.apiKeyConfigured && (
                <div className="info-message">
                  <p>{service.message}</p>
                  {service.note && <p className="note">{service.note}</p>}
                </div>
              )}

              {service.status === 'configured' && (
                <div className="info-message">
                  <p>{service.message}</p>
                  {service.consoleUrl && (
                    <a
                      href={service.consoleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="external-link"
                    >
                      Open Google Cloud Console →
                    </a>
                  )}
                </div>
              )}

              {service.status === 'not_configured' && (
                <div className="warning-message">
                  <p>{service.message}</p>
                  <p className="note">Configure the API key in your environment variables to track usage.</p>
                </div>
              )}

              {service.status === 'error' && (
                <div className="error-message">
                  <p>Error: {service.error || 'Unknown error'}</p>
                </div>
              )}

              {service.availableModels && service.availableModels.length > 0 && (
                <div className="models-section">
                  <span className="label">Available Models:</span>
                  <div className="models-list">
                    {service.availableModels.map((model: string, idx: number) => (
                      <span key={idx} className="model-badge">
                        {model}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="info-box">
        <h4>💡 Tips</h4>
        <ul>
          <li>Credits are automatically refreshed every 30 seconds</li>
          <li>Click "Refresh" to manually update credit information</li>
          <li>For detailed billing information, visit each service's dashboard</li>
          <li>Set up API keys in your environment variables to track usage</li>
        </ul>
      </div>
    </div>
  );
}
