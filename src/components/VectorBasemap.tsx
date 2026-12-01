import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type L from "leaflet";
import "maplibre-gl/dist/maplibre-gl.css";

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>';

export default function VectorBasemap({
  onReady,
  onFailure,
}: {
  onReady: () => void;
  onFailure: () => void;
}) {
  const map = useMap();
  useEffect(() => {
    let cancelled = false;
    let layer: L.MaplibreGL | undefined;
    let ready = false;
    const fail = () => {
      if (!cancelled && !ready) onFailure();
    };
    const timeout = setTimeout(fail, 12000);
    async function initialize() {
      try {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("webgl2");
        if (!context) {
          fail();
          return;
        }
        context.getExtension("WEBGL_lose_context")?.loseContext();
        const [{ maplibreGL }, { setWorkerUrl }, { default: workerUrl }] =
          await Promise.all([
            import("@maplibre/maplibre-gl-leaflet"),
            import("maplibre-gl"),
            import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
          ]);
        if (cancelled) return;
        setWorkerUrl(workerUrl);
        layer = maplibreGL({
          style: "https://tiles.openfreemap.org/styles/liberty",
          attributionControl: false,
          interactive: false,
        }).addTo(map);
        map.attributionControl.addAttribution(ATTRIBUTION);
        const vectorMap = layer.getMaplibreMap();
        // The hosted style occasionally references POI sprites it doesn't ship.
        // Keep the text labels and omit only those absent decorative icons.
        vectorMap.setMissingStyleImageResolver((id) => {
          if (!vectorMap.hasImage(id))
            vectorMap.addImage(id, {
              width: 1,
              height: 1,
              data: new Uint8Array(4),
            });
        });
        vectorMap.once("load", () => {
          if (!cancelled) {
            ready = true;
            clearTimeout(timeout);
            onReady();
          }
        });
        vectorMap.on("error", fail);
      } catch {
        fail();
      }
    }
    void initialize();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      map.attributionControl.removeAttribution(ATTRIBUTION);
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [map, onReady, onFailure]);
  return null;
}
