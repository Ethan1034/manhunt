import { useEffect, useState } from 'react'
import './App.css'

const targets = [
  { id: 'A01', name: 'M. Vale', sector: 'Old Station', status: 'hunted', distance: '0.8 km' },
  { id: 'A02', name: 'Jon Bell', sector: 'North Wharf', status: 'unknown', distance: '1.4 km' },
  { id: 'A03', name: 'S. Mercer', sector: 'Glass Quarter', status: 'unknown', distance: '2.1 km' },
]

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

function App() {
  const [started, setStarted] = useState(true)
  const [seconds, setSeconds] = useState(244)
  const [selected, setSelected] = useState(0)
  const [captured, setCaptured] = useState([])
  const [signal, setSignal] = useState(71)

  useEffect(() => {
    if (!started) return
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [started])

  useEffect(() => {
    if (!started) return
    const timer = window.setInterval(() => {
      setSignal((value) => Math.max(42, Math.min(96, value + (Math.random() > 0.5 ? 2 : -2))))
    }, 1800)
    return () => window.clearInterval(timer)
  }, [started])

  function captureTarget() {
    const target = targets[selected]
    if (!captured.includes(target.id)) {
      setCaptured((items) => [...items, target.id])
    }
  }

  return (
    <main className="game-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
          </div>
          <div>
            <strong>MANHUNT</strong>
            <small>TACTICAL NETWORK</small>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary">
          <button className="active">Operation</button>
          <button>Intel <span>3</span></button>
          <button>Roster</button>
        </nav>

        <div className="operator">
          <div className="operator-copy">
            <small>OPERATOR</small>
            <strong>RAVEN-07</strong>
          </div>
          <div className="avatar">R7</div>
        </div>
      </header>

      <section className="mission-header">
        <div>
          <p className="eyebrow"><span /> LIVE OPERATION / 04</p>
          <h1>Hunt in progress</h1>
        </div>
        <div className="mission-actions">
          <button className="icon-button" aria-label="Map settings">⌘</button>
          <button className="pause-button" onClick={() => setStarted((value) => !value)}>
            <span className={started ? 'pause-icon' : 'play-icon'} />
            {started ? 'Pause hunt' : 'Resume hunt'}
          </button>
        </div>
      </section>

      <section className="dashboard">
        <aside className="target-panel">
          <div className="panel-heading">
            <div>
              <p>ACTIVE TARGETS</p>
              <strong>{3 - captured.length} remaining</strong>
            </div>
            <button aria-label="Filter targets">≡</button>
          </div>

          <div className="target-list">
            {targets.map((target, index) => {
              const isCaptured = captured.includes(target.id)
              return (
                <button
                  className={`target-card ${selected === index ? 'selected' : ''} ${isCaptured ? 'captured' : ''}`}
                  key={target.id}
                  onClick={() => setSelected(index)}
                >
                  <div className="target-index">{isCaptured ? '✓' : target.id.slice(1)}</div>
                  <div className="target-info">
                    <strong>{target.name}</strong>
                    <span>{target.sector}</span>
                  </div>
                  <div className="target-distance">
                    <strong>{isCaptured ? 'CAPTURED' : target.distance}</strong>
                    <span className={target.status}>{target.status}</span>
                  </div>
                </button>
              )
            })}
          </div>

          <button className="capture-button" onClick={captureTarget} disabled={captured.includes(targets[selected].id)}>
            <span>{captured.includes(targets[selected].id) ? '✓' : '◎'}</span>
            {captured.includes(targets[selected].id) ? 'Target secured' : 'Mark target captured'}
          </button>
        </aside>

        <section className="map-panel" aria-label="Operation map">
          <div className="map-toolbar">
            <div className="map-coordinates">
              <span>SECTOR 7G</span>
              <strong>51.5074° N / 0.1278° W</strong>
            </div>
            <div className="zoom-controls">
              <button aria-label="Zoom in">+</button>
              <button aria-label="Zoom out">−</button>
            </div>
          </div>

          <div className="city-map">
            <div className="map-grid" />
            <svg className="streets" viewBox="0 0 1000 660" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-40 520 C180 450 240 420 390 470 S700 510 1040 320" />
              <path d="M120 -20 C180 170 310 250 260 680" />
              <path d="M520 -30 C480 150 590 240 540 690" />
              <path d="M760 -30 C700 130 820 250 850 690" />
              <path d="M-20 190 C250 220 430 130 1020 150" />
              <path d="M-30 335 C220 300 460 340 1040 260" />
              <path d="M360 -20 C410 160 350 390 430 680" />
            </svg>
            <div className="district district-one">OLD STATION</div>
            <div className="district district-two">NORTH WHARF</div>
            <div className="district district-three">GLASS QUARTER</div>

            {targets.map((target, index) => (
              <button
                key={target.id}
                className={`map-pin pin-${index + 1} ${selected === index ? 'active' : ''} ${captured.includes(target.id) ? 'secured' : ''}`}
                onClick={() => setSelected(index)}
                aria-label={`Select ${target.name}`}
              >
                <span />
                <b>{captured.includes(target.id) ? '✓' : target.id}</b>
              </button>
            ))}

            <div className="operator-ping">
              <div className="ping-radar"><span /></div>
              <b>YOU</b>
            </div>

            <div className="signal-card">
              <div className="signal-icon"><i /><i /><i /></div>
              <div>
                <span>SIGNAL STRENGTH</span>
                <strong>{signal}%</strong>
              </div>
              <div className="signal-bars">
                {[1, 2, 3, 4, 5].map((bar) => (
                  <span key={bar} className={bar <= Math.ceil(signal / 20) ? 'lit' : ''} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="status-panel">
          <div className="timer-card">
            <p>MISSION ELAPSED</p>
            <strong>{formatTime(seconds)}</strong>
            <span><i /> OPERATION LIVE</span>
          </div>

          <div className="objective-card">
            <p>PRIMARY OBJECTIVE</p>
            <div className="objective-row">
              <span>{captured.length}/3</span>
              <div>
                <strong>Locate and secure targets</strong>
                <div className="progress"><i style={{ width: `${(captured.length / 3) * 100}%` }} /></div>
              </div>
            </div>
          </div>

          <div className="radio-card">
            <div className="radio-heading">
              <p>RADIO FEED</p>
              <span>LIVE</span>
            </div>
            <div className="radio-message">
              <div className="radio-avatar">V</div>
              <div>
                <strong>VANGUARD <time>Now</time></strong>
                <p>{captured.length === 3 ? 'All targets secured. Extraction is clear.' : 'Sweep the northern grid. Stay off the main road.'}</p>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </main>
  )
}

export default App
