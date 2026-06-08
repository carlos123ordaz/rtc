import { useEffect, useRef, useState } from 'react';
import { socket } from '../socket.js';
import '../App.css';
import './Viewer.css';

const ICE_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

const STATUS = {
  CONNECTING: 'connecting',
  WAITING: 'waiting',
  LIVE: 'live',
  DISCONNECTED: 'disconnected',
};

export default function Viewer({ onBack }) {
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);

  const [status, setStatus] = useState(STATUS.CONNECTING);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [volume, setVolume] = useState(1);
  const containerRef = useRef(null);

  const cleanup = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  };

  useEffect(() => {
    socket.connect();

    socket.on('streamer-status', ({ active }) => {
      if (!active) {
        setStatus(STATUS.WAITING);
      }
    });

    socket.on('streamer-available', () => {
      setStatus(STATUS.CONNECTING);
      socket.emit('viewer-join');
    });

    socket.on('no-streamer', () => setStatus(STATUS.WAITING));

    socket.on('offer', async ({ streamerId, offer }) => {
      cleanup();
      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      pc.ontrack = ({ streams }) => {
        if (remoteVideoRef.current && streams[0]) {
          remoteVideoRef.current.srcObject = streams[0];
          setStatus(STATUS.LIVE);
        }
      };

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) socket.emit('ice-candidate', { targetId: streamerId, candidate });
      };

      pc.onconnectionstatechange = () => {
        if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
          setStatus(STATUS.DISCONNECTED);
        }
      };

      await pc.setRemoteDescription(offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { streamerId, answer });
    });

    socket.on('ice-candidate', async ({ fromId, candidate }) => {
      if (pcRef.current) {
        try { await pcRef.current.addIceCandidate(candidate); } catch {}
      }
    });

    socket.on('streamer-disconnected', () => {
      setStatus(STATUS.DISCONNECTED);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    });

    // Ask to join
    socket.emit('viewer-join');

    return () => {
      ['streamer-status', 'streamer-available', 'no-streamer', 'offer',
       'ice-candidate', 'streamer-disconnected'].forEach((e) => socket.off(e));
      socket.disconnect();
      cleanup();
    };
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const handleVolume = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (remoteVideoRef.current) remoteVideoRef.current.volume = val;
  };

  const retry = () => {
    setStatus(STATUS.CONNECTING);
    socket.emit('viewer-join');
  };

  return (
    <div className="page viewer-page">
      <div className="header">
        <button className="back-btn" onClick={() => { cleanup(); onBack(); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Volver
        </button>
        <span className="header-title">Ver transmisión</span>
        <div style={{ marginLeft: 'auto' }}>
          {status === STATUS.LIVE && <span className="badge badge-live"><span className="badge-dot" />EN VIVO</span>}
          {status === STATUS.WAITING && <span className="badge badge-waiting">Esperando...</span>}
          {status === STATUS.CONNECTING && <span className="badge badge-waiting">Conectando...</span>}
          {status === STATUS.DISCONNECTED && <span className="badge" style={{ background: 'rgba(136,136,168,0.15)', color: 'var(--text-dim)' }}>Desconectado</span>}
        </div>
      </div>

      <div className="viewer-body">
        <div className="remote-video-wrapper" ref={containerRef}>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="remote-video"
          />

          {status !== STATUS.LIVE && (
            <div className="viewer-overlay">
              {status === STATUS.CONNECTING && (
                <div className="overlay-message">
                  <div className="spinner" />
                  <p>Conectando a la transmisión...</p>
                </div>
              )}
              {status === STATUS.WAITING && (
                <div className="overlay-message">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                  </svg>
                  <p>No hay transmisión activa</p>
                  <span>El streamer aún no ha iniciado</span>
                </div>
              )}
              {status === STATUS.DISCONNECTED && (
                <div className="overlay-message">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 1l22 22M16.72 11.06A10.94 10.94 0 0 1 19 12.55M5 12.55a10.94 10.94 0 0 1 5.17-2.39M10.71 5.05A16 16 0 0 1 22.56 9M1.42 9a15.91 15.91 0 0 1 4.7-2.88M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" />
                  </svg>
                  <p>Transmisión finalizada</p>
                  <button className="btn btn-primary" onClick={retry} style={{ marginTop: 8 }}>
                    Reintentar conexión
                  </button>
                </div>
              )}
            </div>
          )}

          {status === STATUS.LIVE && (
            <div className="viewer-controls-overlay">
              <div className="volume-control">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  {volume === 0
                    ? <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                    : <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
                  }
                </svg>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={handleVolume}
                  className="volume-slider"
                />
              </div>
              <button className="overlay-btn" onClick={toggleFullscreen} title="Pantalla completa">
                {isFullscreen ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                  </svg>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
