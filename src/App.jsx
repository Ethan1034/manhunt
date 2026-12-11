import { useCallback, useEffect, useMemo, useState } from 'react'
import GoogleMap from './components/GoogleMap.jsx'
import { firebaseConfigured, mapsApiKey } from './lib/config.js'
import './App.css'

const MAX_PLAYERS = 200
const GAME_ID_PATTERN = /^[a-f0-9]{32}$/

function getGameIdFromHash() {
  return window.location.hash.slice(1).toLowerCase()
}

function getGameIdFromInput(value) {
  const trimmed = value.trim()
  const match = trimmed.match(/[a-f0-9]{32}/i)
  return match?.[0].toLowerCase() ?? ''
}

function makeGameId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

function elapsedTime(game, now) {
  if (!game) return 0
  if (game.paused) return game.elapsedSeconds || 0
  return (game.elapsedSeconds || 0) + Math.max(0, Math.floor((now - game.startedAt) / 1000))
}

function App() {
  const [firebaseSdk, setFirebaseSdk] = useState(null)
  const [user, setUser] = useState(null)
  const [gameId, setGameId] = useState(getGameIdFromHash)
  const [game, setGame] = useState(null)
  const [players, setPlayers] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [gameName, setGameName] = useState('Friday Night Manhunt')
  const [joinInput, setJoinInput] = useState('')
  const [bulkNames, setBulkNames] = useState('')
  const [now, setNow] = useState(0)
  const [loadingGame, setLoadingGame] = useState(false)
  const [gameMissing, setGameMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedPlayer = players.find((player) => player.id === selectedId) ?? null
  const activePlayers = useMemo(() => players.filter((player) => player.status === 'active').length, [players])
  const hunters = useMemo(() => players.filter((player) => player.team === 'hunter').length, [players])
  const runners = useMemo(() => players.filter((player) => player.team === 'runner').length, [players])
  const securedPlayers = useMemo(() => players.filter((player) => player.status === 'captured').length, [players])
  const elapsed = elapsedTime(game, now)
  const db = firebaseSdk?.db

  useEffect(() => {
    const handleHashChange = () => setGameId(getGameIdFromHash())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (!firebaseConfigured) return undefined
    let active = true
    let unsubscribe

    import('./lib/firebase.js')
      .then((sdk) => {
        if (!active) return
        setFirebaseSdk(sdk)
        unsubscribe = sdk.onAuthStateChanged(sdk.auth, (currentUser) => {
          setUser(currentUser)
          if (currentUser && getGameIdFromHash()) setLoadingGame(true)
          if (!currentUser) {
            sdk.signInAnonymously(sdk.auth).catch((authError) => {
              setError(`Could not connect to the game service: ${authError.message}`)
            })
          }
        })
      })
      .catch((loadError) => setError(`Could not load the game service: ${loadError.message}`))

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    if (!firebaseSdk || !user || !GAME_ID_PATTERN.test(gameId)) return undefined

    const gameReference = firebaseSdk.doc(db, 'games', gameId)
    const playersReference = firebaseSdk.collection(db, 'games', gameId, 'players')
    const stopGame = firebaseSdk.onSnapshot(
      gameReference,
      (snapshot) => {
        setGame(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null)
        setGameMissing(!snapshot.exists())
        setLoadingGame(false)
      },
      (syncError) => {
        setError(`Game sync failed: ${syncError.message}`)
        setLoadingGame(false)
      },
    )
    const stopPlayers = firebaseSdk.onSnapshot(
      firebaseSdk.query(playersReference, firebaseSdk.orderBy('createdAt', 'asc')),
      (snapshot) => {
        setPlayers(snapshot.docs.map((player) => ({ id: player.id, ...player.data() })))
      },
      (syncError) => setError(`Roster sync failed: ${syncError.message}`),
    )

    return () => {
      stopGame()
      stopPlayers()
    }
  }, [db, firebaseSdk, gameId, user])

  useEffect(() => {
    if (!game || game.paused) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [game])

  const handleMapPin = useCallback(async (playerId, location) => {
    if (!playerId || !db || !gameId || !firebaseSdk) {
      setNotice('Select a player before placing a map pin.')
      return
    }
    try {
      await firebaseSdk.updateDoc(firebaseSdk.doc(db, 'games', gameId, 'players', playerId), {
        lat: location.lat,
        lng: location.lng,
        locationUpdatedAt: Date.now(),
      })
      setNotice('Manual map pin updated for the selected player.')
      setError('')
    } catch (updateError) {
      setError(`Could not save this map pin: ${updateError.message}`)
    }
  }, [db, firebaseSdk, gameId])

  async function createGame(event) {
    event.preventDefault()
    if (!db || !user || !firebaseSdk) return
    setBusy(true)
    setError('')
    try {
      const id = makeGameId()
      const timestamp = Date.now()
      await firebaseSdk.setDoc(firebaseSdk.doc(db, 'games', id), {
        ownerId: user.uid,
        name: gameName.trim() || 'Manhunt game',
        createdAt: timestamp,
        startedAt: timestamp,
        elapsedSeconds: 0,
        paused: false,
      })
      setLoadingGame(true)
      window.location.hash = id
      setGameId(id)
    } catch (createError) {
      setError(`Could not create the game: ${createError.message}`)
    } finally {
      setBusy(false)
    }
  }

  function joinGame(event) {
    event.preventDefault()
    const id = getGameIdFromInput(joinInput)
    if (!GAME_ID_PATTERN.test(id)) {
      setError('Paste a valid Manhunt invite link or 32-character game code.')
      return
    }
    setError('')
    setGame(null)
    setPlayers([])
    setGameMissing(false)
    setLoadingGame(true)
    window.location.hash = id
    setGameId(id)
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setNotice('Invite link copied. Share it only with people in this game.')
      setError('')
    } catch (copyError) {
      setError(`Could not copy the invite link: ${copyError.message}`)
    }
  }

  async function addPlayers(event) {
    event.preventDefault()
    if (!db || !gameId || !firebaseSdk) return
    const names = [...new Set(bulkNames.split(/[\n,]/).map((name) => name.trim()).filter(Boolean))]
    if (!names.length) {
      setError('Enter at least one player name.')
      return
    }
    if (names.some((name) => name.length > 80)) {
      setError('Player names must be 80 characters or fewer.')
      return
    }
    if (players.length + names.length > MAX_PLAYERS) {
      setError(`A game supports up to ${MAX_PLAYERS} players. Remove some players or split the list.`)
      return
    }

    setBusy(true)
    setError('')
    try {
      const batch = firebaseSdk.writeBatch(db)
      const playersReference = firebaseSdk.collection(db, 'games', gameId, 'players')
      names.forEach((name) => {
        batch.set(firebaseSdk.doc(playersReference), {
          name,
          team: 'runner',
          status: 'active',
          lat: null,
          lng: null,
          createdAt: Date.now(),
        })
      })
      await batch.commit()
      setBulkNames('')
      setNotice(`${names.length} player${names.length === 1 ? '' : 's'} added to the shared roster.`)
    } catch (addError) {
      setError(`Could not add players: ${addError.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function updatePlayer(playerId, changes) {
    if (!db || !gameId || !firebaseSdk) return
    try {
      await firebaseSdk.updateDoc(firebaseSdk.doc(db, 'games', gameId, 'players', playerId), changes)
      setError('')
    } catch (updateError) {
      setError(`Could not update the player: ${updateError.message}`)
    }
  }

  async function removePlayer(player) {
    if (!db || !gameId || !firebaseSdk || !window.confirm(`Remove ${player.name} from this game?`)) return
    try {
      await firebaseSdk.deleteDoc(firebaseSdk.doc(db, 'games', gameId, 'players', player.id))
      if (selectedId === player.id) setSelectedId('')
      setNotice(`${player.name} was removed from the roster.`)
      setError('')
    } catch (removeError) {
      setError(`Could not remove the player: ${removeError.message}`)
    }
  }

  async function togglePause() {
    if (!db || !gameId || !firebaseSdk) return
    const gameReference = firebaseSdk.doc(db, 'games', gameId)
    try {
      await firebaseSdk.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(gameReference)
        if (!snapshot.exists()) throw new Error('This game no longer exists.')
        const currentGame = snapshot.data()
        if (currentGame.paused) {
          transaction.update(gameReference, { paused: false, startedAt: Date.now() })
        } else {
          transaction.update(gameReference, {
            paused: true,
            elapsedSeconds: elapsedTime(currentGame, Date.now()),
          })
        }
      })
      setError('')
    } catch (pauseError) {
      setError(`Could not update the game timer: ${pauseError.message}`)
    }
  }

  function leaveGame() {
    window.location.hash = ''
    setGameId('')
    setGame(null)
    setPlayers([])
    setGameMissing(false)
    setLoadingGame(false)
    setError('')
    setNotice('')
  }

  if (!firebaseConfigured) {
    return <SetupScreen error={error} />
  }

  if (!user) {
    return (
      <main className="setup-screen">
        <Brand />
        <section className="setup-card">
          <p className="eyebrow"><span /> CONNECTING</p>
          <h1>Joining the game network</h1>
          <p className="setup-description">Connecting securely to the shared game service…</p>
          {error && <p className="error-message" role="alert">{error}</p>}
        </section>
      </main>
    )
  }

  if (!gameId) {
    return (
      <main className="setup-screen">
        <Brand />
        <section className="lobby-card">
          <p className="eyebrow"><span /> MANHUNT / GAME LOBBY</p>
          <h1>Build your game.</h1>
          <p className="setup-description">Create a shared operation for up to {MAX_PLAYERS} players, or join one with an invite link.</p>

          <div className="lobby-actions">
            <form className="lobby-form" onSubmit={createGame}>
              <label htmlFor="game-name">New game name</label>
              <input
                id="game-name"
                maxLength={60}
                onChange={(event) => setGameName(event.target.value)}
                placeholder="Friday Night Manhunt"
                value={gameName}
              />
              <button className="primary-button" disabled={busy} type="submit">
                {busy ? 'Creating…' : 'Create a game'}
              </button>
            </form>

            <form className="lobby-form" onSubmit={joinGame}>
              <label htmlFor="join-game">Join an existing game</label>
              <input
                id="join-game"
                onChange={(event) => setJoinInput(event.target.value)}
                placeholder="Paste an invite link or game code"
                value={joinInput}
              />
              <button className="secondary-button" type="submit">Join game</button>
            </form>
          </div>

          <div className="privacy-note">
            <strong>Location privacy</strong>
            <p>Map pins are placed manually by the organizer. This game does not request or track live GPS location. Use aliases and share the invite link only with players.</p>
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
          <SetupChecklist />
        </section>
      </main>
    )
  }

  if (loadingGame) {
    return (
      <main className="setup-screen">
        <Brand />
        <section className="setup-card">
          <p className="eyebrow"><span /> SYNCING GAME</p>
          <h1>Loading operation…</h1>
          {error && <p className="error-message" role="alert">{error}</p>}
        </section>
      </main>
    )
  }

  if (!GAME_ID_PATTERN.test(gameId) || gameMissing || !game) {
    return (
      <main className="setup-screen">
        <Brand />
        <section className="setup-card">
          <p className="eyebrow"><span /> GAME LINK</p>
          <h1>{GAME_ID_PATTERN.test(gameId) ? 'Could not find that game.' : 'That invite link is invalid.'}</h1>
          <p className="setup-description">Check the invite link with the organizer. Game codes are private and are not listed publicly.</p>
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="secondary-button" onClick={leaveGame} type="button">Back to lobby</button>
        </section>
      </main>
    )
  }

  return (
    <main className="game-shell">
      <header className="topbar">
        <Brand />
        <div className="operator">
          <div className="operator-copy">
            <small>SHARED GAME</small>
            <strong>{players.length} / {MAX_PLAYERS} PLAYERS</strong>
          </div>
          <div className="avatar">MH</div>
        </div>
      </header>

      <section className="mission-header">
        <div>
          <p className="eyebrow"><span /> {game.paused ? 'OPERATION PAUSED' : 'LIVE OPERATION'} / {gameId.slice(0, 4).toUpperCase()}</p>
          <h1>{game.name || 'Manhunt game'}</h1>
        </div>
        <div className="mission-actions">
          <button className="secondary-button invite-button" onClick={copyInvite} type="button">Copy invite link</button>
          <button className="pause-button" onClick={togglePause} type="button">
            <span className={game.paused ? 'play-icon' : 'pause-icon'} />
            {game.paused ? 'Resume game' : 'Pause game'}
          </button>
        </div>
      </section>

      <section className="dashboard">
        <aside className="target-panel roster-panel">
          <div className="panel-heading">
            <div>
              <p>PLAYER ROSTER</p>
              <strong>{players.length} players · {MAX_PLAYERS} max</strong>
            </div>
            <span className="roster-count">{activePlayers} active</span>
          </div>

          <form className="bulk-add-form" onSubmit={addPlayers}>
            <label htmlFor="bulk-names">Add players in bulk</label>
            <textarea
              id="bulk-names"
              onChange={(event) => setBulkNames(event.target.value)}
              placeholder={'One name per line, e.g.\nRaven\nVanguard\nGhost'}
              rows={3}
              value={bulkNames}
            />
            <button className="capture-button" disabled={busy} type="submit">
              {busy ? 'Adding…' : '＋ Add players'}
            </button>
            <small>Paste names on separate lines or comma-separated.</small>
          </form>

          <div className="target-list">
            {players.map((player, index) => (
              <article
                className={`target-card ${selectedId === player.id ? 'selected' : ''} ${player.status !== 'active' ? 'captured' : ''}`}
                key={player.id}
              >
                <button
                  aria-label={`Select ${player.name} on the map`}
                  className="roster-select"
                  onClick={() => setSelectedId(player.id)}
                  type="button"
                >
                  <span className="target-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="target-info">
                    <strong>{player.name}</strong>
                    <span className={`team-label ${player.team}`}>{player.team}</span>
                  </span>
                </button>
                <div className="player-controls">
                  <select
                    aria-label={`${player.name} team`}
                    onChange={(event) => updatePlayer(player.id, { team: event.target.value })}
                    value={player.team}
                  >
                    <option value="runner">Runner</option>
                    <option value="hunter">Hunter</option>
                  </select>
                  <select
                    aria-label={`${player.name} status`}
                    onChange={(event) => updatePlayer(player.id, { status: event.target.value })}
                    value={player.status}
                  >
                    <option value="active">Active</option>
                    <option value="captured">Captured</option>
                    <option value="escaped">Escaped</option>
                  </select>
                  <button
                    aria-label={`Remove ${player.name}`}
                    className="remove-player"
                    onClick={() => removePlayer(player)}
                    type="button"
                  >
                    ×
                  </button>
                </div>
              </article>
            ))}
            {!players.length && <p className="empty-roster">Add your players above to start building the roster.</p>}
          </div>
        </aside>

        <section className="map-panel" aria-label="Google Maps game locations">
          <div className="map-toolbar">
            <div className="map-coordinates">
              <span>GOOGLE MAPS / MANUAL PINS</span>
              <strong>{selectedPlayer ? `Selected: ${selectedPlayer.name}` : 'Select a player to place a pin'}</strong>
            </div>
            <span className="map-safety-label">NO LIVE GPS</span>
          </div>
          {mapsApiKey ? (
            <GoogleMap
              apiKey={mapsApiKey}
              onPlacePin={handleMapPin}
              onSelectPlayer={setSelectedId}
              players={players}
              selectedId={selectedId}
            />
          ) : (
            <div className="map-unavailable">
              <div className="map-unavailable-icon">⌖</div>
              <strong>Google Maps needs an API key</strong>
              <p>Add <code>VITE_GOOGLE_MAPS_API_KEY</code> as a GitHub Actions secret after enabling Maps JavaScript API in Google Cloud.</p>
              <a href="https://console.cloud.google.com/google/maps-apis/credentials" rel="noreferrer" target="_blank">Open Google Maps credentials ↗</a>
            </div>
          )}
          <div className="map-instructions">
            {selectedPlayer ? `Select a point on the map to place ${selectedPlayer.name}'s pin.` : 'Select a player, then tap a point on the map to place their pin.'}
          </div>
        </section>

        <aside className="status-panel">
          <div className="timer-card">
            <p>GAME TIME</p>
            <strong>{formatTime(elapsed)}</strong>
            <span><i className={game.paused ? 'paused-indicator' : ''} /> {game.paused ? 'PAUSED' : 'LIVE'}</span>
          </div>

          <div className="objective-card">
            <p>LIVE SCOREBOARD</p>
            <div className="score-row">
              <span className="score-dot hunter-dot" />
              <strong>Hunters</strong>
              <b>{hunters}</b>
            </div>
            <div className="score-row">
              <span className="score-dot runner-dot" />
              <strong>Runners</strong>
              <b>{runners}</b>
            </div>
            <div className="score-row">
              <span className="score-dot captured-dot" />
              <strong>Captured</strong>
              <b>{securedPlayers}</b>
            </div>
          </div>

          <div className="radio-card">
            <div className="radio-heading">
              <p>GAME STATUS</p>
              <span>{game.paused ? 'PAUSED' : 'LIVE'}</span>
            </div>
            <p className="status-copy">
              {players.length
                ? `${activePlayers} active players across ${hunters} hunters and ${runners} runners.`
                : 'The roster is empty. Add players to set up your teams.'}
            </p>
            <button className="text-button" onClick={leaveGame} type="button">Leave game</button>
          </div>
        </aside>
      </section>

      {(error || notice) && (
        <div className={`toast ${error ? 'toast-error' : ''}`} role={error ? 'alert' : 'status'}>
          <span>{error || notice}</span>
          <button aria-label="Dismiss message" onClick={() => { setError(''); setNotice('') }} type="button">×</button>
        </div>
      )}
    </main>
  )
}

function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden="true"><span /><span /></div>
      <div>
        <strong>MANHUNT</strong>
        <small>TACTICAL NETWORK</small>
      </div>
    </div>
  )
}

function SetupScreen({ error }) {
  return (
    <main className="setup-screen">
      <Brand />
      <section className="setup-card">
        <p className="eyebrow"><span /> SETUP REQUIRED</p>
        <h1>Connect the game services.</h1>
        <p className="setup-description">Shared rosters and Google Maps need your Firebase and Google Maps project settings before players can create a game.</p>
        {error && <p className="error-message" role="alert">{error}</p>}
        <SetupChecklist />
      </section>
    </main>
  )
}

function SetupChecklist() {
  return (
    <div className="setup-checklist">
      <strong>Required configuration</strong>
      <ol>
        <li>Create a Firebase project, enable Anonymous sign-in, and create a Firestore database.</li>
        <li>Publish the provided <code>firestore.rules</code> in Firestore → Rules.</li>
        <li>Enable the Google Maps JavaScript API and create a referrer-restricted browser key.</li>
        <li>Add the values in <code>.env.example</code> as GitHub Actions secrets for this repository.</li>
      </ol>
      <p>Detailed setup instructions are in the repository README. Use player aliases and approximate, manually placed pins; share game invites only with participants.</p>
    </div>
  )
}

export default App
