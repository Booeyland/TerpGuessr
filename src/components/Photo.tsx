import { useEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  Maximize,
  Minimize,
  RotateCcw,
  ImageOff,
} from "lucide-react";
export default function Photo({ src, round }: { src: string; round: number }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [src]);
  useEffect(() => {
    const f = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frame.current?.requestFullscreen();
    } catch {
      setFullscreen((v) => !v);
    }
  }
  return (
    <div
      ref={frame}
      className={`photo-frame ${fullscreen ? "photo-fullscreen" : ""}`}
      onPointerDown={(e) => {
        if (zoom > 1) {
          drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (drag.current)
          setOffset({
            x: Math.max(-700, Math.min(700, e.clientX - drag.current.x)),
            y: Math.max(-500, Math.min(500, e.clientY - drag.current.y)),
          });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      {!loaded && !failed && (
        <div className="photo-loading">
          <span className="spinner" />
          Finding your next corner of campus…
        </div>
      )}
      {failed ? (
        <div className="photo-loading">
          <ImageOff size={32} />
          <strong>This photo couldn't load.</strong>
          <button
            onClick={() => {
              setFailed(false);
              setLoaded(false);
              const img = frame.current?.querySelector("img");
              if (img) img.src = src;
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <img
          className={loaded ? "loaded" : ""}
          src={src}
          alt={`Campus photograph for round ${round}. Inspect the scene and guess its location.`}
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          style={{
            transform: `translate(${offset.x}px,${offset.y}px) scale(${zoom})`,
          }}
        />
      )}
      <div className="photo-tools" onPointerDown={(e) => e.stopPropagation()}>
        <button
          aria-label="Zoom out photograph"
          disabled={zoom === 1}
          onClick={() => {
            setZoom((z) => Math.max(1, z - 0.5));
            setOffset({ x: 0, y: 0 });
          }}
        >
          <Minus size={19} />
        </button>
        <span>{zoom.toFixed(1)}×</span>
        <button
          aria-label="Zoom in photograph"
          disabled={zoom === 4}
          onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
        >
          <Plus size={19} />
        </button>
        {zoom > 1 && (
          <button
            aria-label="Reset photograph"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
          >
            <RotateCcw size={16} />
          </button>
        )}
        <button
          aria-label={
            fullscreen ? "Exit fullscreen photograph" : "Fullscreen photograph"
          }
          onClick={toggleFull}
        >
          {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
        </button>
      </div>
    </div>
  );
}
