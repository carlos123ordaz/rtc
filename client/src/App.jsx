import { useState } from 'react';
import Home from './components/Home.jsx';
import Streamer from './components/Streamer.jsx';
import Viewer from './components/Viewer.jsx';
import './App.css';

export default function App() {
  const [mode, setMode] = useState(null); // null | 'stream' | 'view'

  if (mode === 'stream') return <Streamer onBack={() => setMode(null)} />;
  if (mode === 'view') return <Viewer onBack={() => setMode(null)} />;
  return <Home onSelect={setMode} />;
}
