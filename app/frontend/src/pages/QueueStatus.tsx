import { useEffect, useState } from 'react';
import api from '../api/client';

interface QueueStatus {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  total: number;
}

export default function QueueStatus() {
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadStatus = async () => {
    try {
      const response = await api.get('/queue/status');
      setStatus(response.data);
    } catch (error) {
      console.error('Error loading queue status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePause = async () => {
    try {
      await api.post('/queue/pause');
      loadStatus();
    } catch (error) {
      console.error('Error pausing queue:', error);
    }
  };

  const handleResume = async () => {
    try {
      await api.post('/queue/resume');
      loadStatus();
    } catch (error) {
      console.error('Error resuming queue:', error);
    }
  };

  if (loading || !status) {
    return <div>Loading queue status...</div>;
  }

  return (
    <div>
      <h2>Queue Status</h2>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
        <button onClick={handlePause}>Pause</button>
        <button onClick={handleResume}>Resume</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
        <div>
          <h3>Waiting</h3>
          <p style={{ fontSize: '2rem' }}>{status.waiting}</p>
        </div>
        <div>
          <h3>Active</h3>
          <p style={{ fontSize: '2rem' }}>{status.active}</p>
        </div>
        <div>
          <h3>Completed</h3>
          <p style={{ fontSize: '2rem' }}>{status.completed}</p>
        </div>
        <div>
          <h3>Failed</h3>
          <p style={{ fontSize: '2rem' }}>{status.failed}</p>
        </div>
      </div>
    </div>
  );
}
