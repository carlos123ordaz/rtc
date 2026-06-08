import { useEffect, useRef, useState, useCallback } from 'react';
import { socket } from '../socket.js';
import '../App.css';
import './Streamer.css';

const ICE_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export default function Streamer({ onBack }) {
  const localVideoRef = useRef(null);
  const streamRef = useRef(null);
  const peersRef = useRef({});

  const [isLive, setIsLive] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [sourceMode, setSourceMode] = useState('camera');
  const [error, setError] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [serverInfo, setServerInfo] = useState('');
  const [facingMode, setFacingMode] = useState('user');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);

  // Add viewer's peer connection
  const addViewer = useCallback(async (viewerId) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peersRef.current[viewerId] = pc;

    // Send all local tracks to this viewer
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, streamRef.current);
      });
    }

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('ice-candidate', { targetId: viewerId, candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
        pc.close();
        delete peersRef.current[viewerId];
        setViewerCount((c) => Math.max(0, c - 1));
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('offer', { viewerId, offer });
    setViewerCount((c) => c + 1);
  }, []);

  useEffect(() => {
    socket.connect();

    socket.on('new-viewer', ({ viewerId }) => addViewer(viewerId));

    socket.on('answer', async ({ viewerId, answer }) => {
      const pc = peersRef.current[viewerId];
      if (pc) await pc.setRemoteDescription(answer);
    });

    socket.on('ice-candidate', async ({ fromId, candidate }) => {
      const pc = peersRef.current[fromId];
      if (pc) {
        try { await pc.addIceCandidate(candidate); } catch {}
      }
    });

    // Get local IP hint for the UI
    fetch('/api/server-info').catch(() => {});
    const host = window.location.hostname;
    setServerInfo(host === 'localhost' ? 'localhost' : host);

    return () => {
      socket.off('new-viewer');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.disconnect();
      stopStream();
    };
  }, [addViewer]);

  const switchCamera = async () => {
    if (isSwitchingCamera || !streamRef.current) return;
    setIsSwitchingCamera(true);
    setError(null);

    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    const oldVideoTrack = streamRef.current.getVideoTracks()[0];

    try {
      // Stop old track first — mobiles can't run two cameras simultaneously
      if (oldVideoTrack) {
        streamRef.current.removeTrack(oldVideoTrack);
        oldVideoTrack.stop();
      }

      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newVideoTrack = newStream.getVideoTracks()[0];

      streamRef.current.addTrack(newVideoTrack);

      await Promise.all(
        Object.values(peersRef.current).map((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          return sender ? sender.replaceTrack(newVideoTrack) : Promise.resolve();
        })
      );

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
        localVideoRef.current.srcObject = streamRef.current;
      }

      setFacingMode(nextFacing);
    } catch (err) {
      // Restore previous camera if switch failed
      try {
        const restored = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        const restoredTrack = restored.getVideoTracks()[0];
        streamRef.current.addTrack(restoredTrack);
        if (localVideoRef.current) localVideoRef.current.srcObject = streamRef.current;
      } catch {}
      setError(`No se pudo cambiar de cámara (${err.name}).`);
    } finally {
      setIsSwitchingCamera(false);
    }
  };

  const startStream = async () => {
    setError(null);
    try {
      let stream;
      if (sourceMode === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode },
          audio: true,
        });
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: true,
        });
      }
      streamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      stream.getVideoTracks()[0].addEventListener('ended', () => stopStream());
      setIsLive(true);
      socket.emit('streamer-ready');
    } catch (err) {
      setError(err.message.includes('denied')
        ? 'Permiso denegado. Permite el acceso a la cámara/micrófono.'
        : err.message);
    }
  };

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    Object.values(peersRef.current).forEach((pc) => pc.close());
    peersRef.current = {};
    setIsLive(false);
    setViewerCount(0);
  };

  const toggleMute = () => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => { t.enabled = isMuted; });
      setIsMuted(!isMuted);
    }
  };

  return (
    <div className="page streamer-page">
      <div className="header">
        <button className="back-btn" onClick={() => { stopStream(); onBack(); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Volver
        </button>
        <span className="header-title">Transmitir</span>
        {isLive && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="badge badge-live"><span className="badge-dot" />EN VIVO</span>
            <span className="badge badge-connected">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>
              {viewerCount} {viewerCount === 1 ? 'espectador' : 'espectadores'}
            </span>
          </div>
        )}
      </div>

      <div className="streamer-body">
        <div className="video-wrapper">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="local-video"
            style={{ transform: sourceMode === 'camera' && facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
          />
          {!isLive && (
            <div className="video-placeholder">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 7l-7 5 7 5V7z" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
              <p>La vista previa aparecerá aquí</p>
            </div>
          )}
          {isLive && (
            <div className="video-controls-overlay">
              {sourceMode === 'camera' && (
                <button
                  className={`overlay-btn ${isSwitchingCamera ? 'overlay-btn-loading' : ''}`}
                  onClick={switchCamera}
                  disabled={isSwitchingCamera}
                  title="Cambiar cámara"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <path d="M12 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
                    <path d="M7 12H5M19 12h-2" opacity=".5" />
                    <path d="M9.5 9.5L8 8M14.5 9.5L16 8" opacity=".5" />
                  </svg>
                </button>
              )}
              <button className="overlay-btn" onClick={toggleMute} title={isMuted ? 'Activar micrófono' : 'Silenciar'}>
                {isMuted ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="1" y1="1" x2="23" y2="23" /><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" /><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v3M8 23h8" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" />
                  </svg>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="streamer-controls">
          {!isLive && (
            <div className="source-selector">
              <button
                className={`source-btn ${sourceMode === 'camera' ? 'active' : ''}`}
                onClick={() => setSourceMode('camera')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
                Cámara
              </button>
              <button
                className={`source-btn ${sourceMode === 'screen' ? 'active' : ''}`}
                onClick={() => setSourceMode('screen')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" />
                </svg>
                Pantalla
              </button>
            </div>
          )}

          {error && <p className="error-msg">{error}</p>}

          {!isLive ? (
            <button className="btn btn-primary start-btn" onClick={startStream}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              Iniciar transmisión
            </button>
          ) : (
            <button className="btn btn-danger start-btn" onClick={stopStream}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1" /></svg>
              Detener transmisión
            </button>
          )}

          {isLive && (
            <div className="share-info">
              <p className="share-label">Otros dispositivos deben abrir:</p>
              <div className="share-url">
                <code>http://[IP-del-servidor]:5173</code>
              </div>
              <p className="share-hint">Asegúrate que el servidor esté accesible en la red</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
