import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
  useMapEvents,
  Popup,
} from "react-leaflet";
import L from "leaflet";
import { BOUNDS, CAMPUS_CENTER, inBounds } from "../logic";
import type { Point, RoundResult } from "../types";
import "leaflet/dist/leaflet.css";
import VectorBasemap from "./VectorBasemap";
const icon = (correct = false) =>
  L.divIcon({
    className: "custom-pin",
    html: `<div class="pin ${correct ? "pin-correct" : ""}"><span>${correct ? "✓" : ""}</span></div>`,
    iconSize: [30, 40],
    iconAnchor: [15, 38],
  });
const guessIcon = icon(),
  correctIcon = icon(true);
function Events({ onPlace }: { onPlace?: (p: Point) => void }) {
  useMapEvents({
    click: (e) => {
      if (inBounds(e.latlng))
        onPlace?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}
function Camera({
  results,
  resizeKey,
}: {
  results: RoundResult[];
  resizeKey: unknown;
}) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ pan: false });
      if (!results.length || map.getSize().y < 40) return;
      const points = results.flatMap((r) =>
        r.guess
          ? [
              [r.guess.lat, r.guess.lng],
              [r.location.lat, r.location.lng],
            ]
          : [[r.location.lat, r.location.lng]],
      ) as [number, number][];
      map.fitBounds(points, { padding: [30, 30], maxZoom: 18, animate: false });
    };
    fit();
    // Refit after the map drawer finishes changing its dimensions.
    const timer = setTimeout(fit, 240);
    return () => clearTimeout(timer);
  }, [map, results, resizeKey]);
  return null;
}
const EMPTY: RoundResult[] = [];
export default function CampusMap({
  guess,
  onPlace,
  results = EMPTY,
  resizeKey,
  keyboard = true,
  onReadyChange,
}: {
  guess?: Point | null;
  onPlace?: (p: Point) => void;
  results?: RoundResult[];
  resizeKey?: unknown;
  keyboard?: boolean;
  onReadyChange?: (ready: boolean) => void;
}) {
  const [tileError, setTileError] = useState(false);
  const [simple, setSimple] = useState(false);
  const [vectorFailed, setVectorFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const ready = useCallback(() => setMapReady(true), []);
  const fallback = useCallback(() => {
    setVectorFailed(true);
    setMapReady(false);
  }, []);
  const useSimple = simple || vectorFailed;
  useEffect(() => {
    onReadyChange?.(mapReady);
  }, [mapReady, onReadyChange]);
  const mapRef = useRef<L.Map | null>(null);
  return (
    <div
      className="map-host"
      data-testid="campus-map"
      data-basemap={useSimple ? "openstreetmap" : "openfreemap"}
      data-map-ready={mapReady}
    >
      <MapContainer
        ref={mapRef}
        center={CAMPUS_CENTER}
        zoom={16}
        minZoom={13}
        maxZoom={19}
        maxBounds={BOUNDS}
        maxBoundsViscosity={1}
        attributionControl
        keyboard={keyboard}
        aria-label="Interactive College Park campus map"
      >
        {!useSimple ? (
          <VectorBasemap onReady={ready} onFailure={fallback} />
        ) : (
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
            eventHandlers={{
              tileerror: () => setTileError(true),
              tileload: () => {
                setTileError(false);
                ready();
              },
            }}
          />
        )}
        <Events onPlace={results.length ? undefined : onPlace} />
        <Camera results={results} resizeKey={resizeKey} />
        {guess && !results.length && (
          <Marker
            position={[guess.lat, guess.lng]}
            icon={guessIcon}
            title="Your guess — drag to adjust"
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = e.target.getLatLng();
                if (inBounds(p)) onPlace?.({ lat: p.lat, lng: p.lng });
                else e.target.setLatLng([guess.lat, guess.lng]);
              },
            }}
          />
        )}
        {results.map((r, i) => (
          <Fragment key={i}>
            {r.guess && (
              <>
                <Marker
                  position={[r.guess.lat, r.guess.lng]}
                  icon={guessIcon}
                  title={`Your guess, round ${i + 1}`}
                >
                  <Popup>Your guess · Round {i + 1}</Popup>
                </Marker>
                <Polyline
                  positions={[
                    [r.guess.lat, r.guess.lng],
                    [r.location.lat, r.location.lng],
                  ]}
                  pathOptions={{
                    color: "#ee3835",
                    weight: 3,
                    dashArray: "6 7",
                  }}
                />
              </>
            )}
            <Marker
              position={[r.location.lat, r.location.lng]}
              icon={correctIcon}
              title={`${r.location.name}, round ${i + 1}`}
            >
              <Popup>
                {r.location.name} · Round {i + 1}
              </Popup>
            </Marker>
          </Fragment>
        ))}
      </MapContainer>
      <button
        type="button"
        className="basemap-switch"
        aria-label={useSimple ? "Use detailed map" : "Use simple map"}
        onClick={() => {
          setMapReady(false);
          setTileError(false);
          if (useSimple) {
            setSimple(false);
            setVectorFailed(false);
          } else setSimple(true);
        }}
      >
        {useSimple ? "Detailed map" : "Simple map"}
      </button>
      {!mapReady && !tileError && (
        <span className="map-loading" role="status">
          Loading map…
        </span>
      )}
      {tileError && (
        <div className="map-error">
          Map tiles unavailable. Check your connection.
        </div>
      )}
      {onPlace && !results.length && (
        <button
          type="button"
          className="map-center-button"
          onClick={() => {
            const p = mapRef.current?.getCenter();
            if (p && inBounds(p)) onPlace({ lat: p.lat, lng: p.lng });
          }}
        >
          Pin map center
          <span className="sr-only">
            . Pan with arrow keys, then select to place a pin.
          </span>
        </button>
      )}
    </div>
  );
}
