import { ArrowRight, X } from "lucide-react";
export default function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop">
      <section
        className="modal help-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
      >
        <button
          className="modal-close icon-button"
          onClick={onClose}
          aria-label="Close instructions"
        >
          <X />
        </button>
        <h2 id="help-title">
          You know this place.
          <br />
          <span>Prove it.</span>
        </h2>
        <div className="help-steps">
          {[
            [
              "01",
              "Look around",
              "Study the photograph for buildings, paths, trees, and familiar details. Zoom in and drag the photo for a closer look.",
            ],
            [
              "02",
              "Drop a pin",
              "Pin where the photographer stood, not the building they photographed. Look at the foreground and viewing angle. Drag to adjust. Keyboard: focus the map, pan with arrow keys, then choose “Pin map center.”",
            ],
            [
              "03",
              "Make it count",
              "Lock in your guess. You’ll see the camera position, a viewpoint explanation, your distance, and your score. Complete five rounds to earn a campus rank.",
            ],
          ].map(([n, t, d]) => (
            <div key={n}>
              <b>{n}</b>
              <span>
                <h3>{t}</h3>
                <p>{d}</p>
              </span>
            </div>
          ))}
        </div>
        <div className="scoring-mini">
          <span>
            25 ft<strong>5,000</strong>
          </span>
          <span>
            250 ft<strong>3,500</strong>
          </span>
          <span>
            1,000 ft<strong>1,000</strong>
          </span>
          <span>
            2,500 ft<strong>0</strong>
          </span>
        </div>
        <p className="muted">
          Daily challenges reset at midnight Eastern Time. Speed run gives you
          15 seconds per photo; an unplaced pin earns zero. Unlimited explores
          every enabled location without repeats, then ends.
        </p>
        <button className="primary" onClick={onClose}>
          Got it. Let’s explore.
          <ArrowRight size={18} />
        </button>
      </section>
    </div>
  );
}
