import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import SeriesList from './pages/SeriesList';
import SeriesDetail from './pages/SeriesDetail';
import PlaylistDetail from './pages/PlaylistDetail';
import EpisodeList from './pages/EpisodeList';
import EpisodeDetail from './pages/EpisodeDetail';
import QueueStatus from './pages/QueueStatus';
import Settings from './pages/Settings';
import Credits from './pages/Credits';

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<SeriesList />} />
        <Route path="/series/:id" element={<SeriesDetail />} />
        <Route path="/series/:seriesId/playlist/:playlistId" element={<PlaylistDetail />} />
        <Route path="/episodes" element={<EpisodeList />} />
        <Route path="/episodes/:id" element={<EpisodeDetail />} />
        <Route path="/queue" element={<QueueStatus />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/credits" element={<Credits />} />
      </Routes>
    </Layout>
  );
}

export default App;
