import './Home.css';

export default function Home({ onSelect }) {
  return (
    <div className="home">
      <div className="home-inner">
        <div className="home-logo">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <rect width="48" height="48" rx="14" fill="var(--accent)" />
            <path d="M14 17a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V17Z" fill="white" opacity=".9" />
            <path d="M29 22l7-5v14l-7-5V22Z" fill="white" />
          </svg>
        </div>
        <h1 className="home-title">RTC Stream</h1>
        <p className="home-subtitle">
          Transmite video en tu red local en tiempo real.<br />
          Sin internet. Sin cuentas. Sin límites.
        </p>

        <div className="home-cards">
          <button className="mode-card" onClick={() => onSelect('stream')}>
            <div className="mode-icon stream-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                <path d="M12 2a10 10 0 0 1 0 20" opacity=".3" />
              </svg>
            </div>
            <div className="mode-info">
              <span className="mode-label">Transmitir</span>
              <span className="mode-desc">Comparte tu cámara o pantalla con otros dispositivos</span>
            </div>
            <svg className="mode-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>

          <button className="mode-card" onClick={() => onSelect('view')}>
            <div className="mode-icon view-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <path d="M8 21h8M12 17v4" />
              </svg>
            </div>
            <div className="mode-info">
              <span className="mode-label">Ver transmisión</span>
              <span className="mode-desc">Conéctate a una transmisión activa en la red</span>
            </div>
            <svg className="mode-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        <p className="home-hint">
          Todos los dispositivos deben estar conectados a la misma red Wi-Fi
        </p>
      </div>
    </div>
  );
}
