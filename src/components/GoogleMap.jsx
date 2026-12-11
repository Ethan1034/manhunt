import { useEffect, useRef, useState } from 'react'
import { importLibrary, setOptions } from '@googlemaps/js-api-loader'

let mapsLibraryPromise

function loadMaps(apiKey) {
  if (!mapsLibraryPromise) {
    setOptions({ key: apiKey, v: 'weekly' })
    mapsLibraryPromise = importLibrary('maps')
  }
  return mapsLibraryPromise
}

function GoogleMap({ apiKey, players, selectedId, onPlacePin, onSelectPlayer }) {
  const mapElement = useRef(null)
  const map = useRef(null)
  const markers = useRef(new Map())
  const onPlacePinRef = useRef(onPlacePin)
  const onSelectPlayerRef = useRef(onSelectPlayer)
  const selectedIdRef = useRef(selectedId)
  const [mapError, setMapError] = useState('')

  useEffect(() => {
    onPlacePinRef.current = onPlacePin
    onSelectPlayerRef.current = onSelectPlayer
    selectedIdRef.current = selectedId
  }, [onPlacePin, onSelectPlayer, selectedId])

  useEffect(() => {
    let active = true
    const markerStore = markers.current

    loadMaps(apiKey)
      .then(({ Map }) => {
        if (!active || !mapElement.current) return

        const loadedMap = new Map(mapElement.current, {
          center: { lat: 20, lng: 0 },
          zoom: 2,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          clickableIcons: false,
        })
        map.current = loadedMap

        loadedMap.addListener('click', (event) => {
          if (!event.latLng) return
          onPlacePinRef.current(selectedIdRef.current, event.latLng.toJSON())
        })
      })
      .catch((error) => {
        if (active) setMapError(`Google Maps could not load: ${error.message}`)
      })

    return () => {
      active = false
      markerStore.forEach((marker) => marker.setMap(null))
      markerStore.clear()
      map.current = null
    }
  }, [apiKey])

  useEffect(() => {
    if (!map.current || !window.google?.maps) return

    const activeIds = new Set()
    players.forEach((player, index) => {
      if (typeof player.lat !== 'number' || typeof player.lng !== 'number') return

      activeIds.add(player.id)
      const marker = markers.current.get(player.id)
      const options = {
        position: { lat: player.lat, lng: player.lng },
        title: `${player.name} · ${player.team}`,
        label: {
          text: String(index + 1),
          color: '#10140c',
          fontWeight: '700',
        },
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          fillColor: player.status === 'captured' ? '#8a9088' : player.team === 'hunter' ? '#f0a36d' : '#c9f26a',
          fillOpacity: 1,
          strokeColor: '#111511',
          strokeWeight: 2,
          scale: player.id === selectedId ? 11 : 9,
        },
        map: map.current,
      }

      if (marker) {
        marker.setOptions(options)
      } else {
        const newMarker = new window.google.maps.Marker(options)
        newMarker.addListener('click', () => onSelectPlayerRef.current(player.id))
        markers.current.set(player.id, newMarker)
      }
    })

    markers.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.setMap(null)
        markers.current.delete(id)
      }
    })
  }, [players, selectedId])

  return (
    <div className="google-map-wrap">
      <div className="google-map-canvas" ref={mapElement} />
      {mapError && <p className="map-error" role="alert">{mapError}</p>}
    </div>
  )
}

export default GoogleMap
