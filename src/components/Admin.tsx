import { useRef, useState } from "react";
import {
  Download,
  Upload,
  Plus,
  Trash2,
  Pencil,
  X,
  ImagePlus,
  Check,
  Eye,
  EyeOff,
} from "lucide-react";
import type { CampusLocation, Point } from "../types";
import { categories } from "../types";
import { hasCameraPosition } from "../logic";
import {
  downloadText,
  exportDatabase,
  optimizePhoto,
  validateLocations,
} from "../storage";
import CampusMap from "./CampusMap";
const fresh = (): CampusLocation => ({
  id: crypto.randomUUID(),
  name: "",
  lat: 38.987,
  lng: -76.943,
  image: "",
  difficulty: "medium",
  category: "Campus landmarks",
  description: "",
  photographer: "",
  license: "All rights reserved — used with permission",
  coordinateSource: "Owner-selected camera position",
  cameraStatus: "needs-review",
  cameraDescription: "",
  enabled: true,
});
export default function Admin({
  locations,
  onSave,
  onReset,
}: {
  locations: CampusLocation[];
  onSave: (l: CampusLocation[]) => boolean;
  onReset: () => void;
}) {
  const [edit, setEdit] = useState<CampusLocation | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  const [pending, setPending] = useState<CampusLocation[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [preview, setPreview] = useState<CampusLocation | null>(null);
  const importer = useRef<HTMLInputElement>(null);
  function save(next: CampusLocation[]) {
    setError("");
    try {
      validateLocations(next);
      if (next.some((l) => l.enabled && !hasCameraPosition(l)))
        throw new Error(
          "Confirm the photographer’s camera position before enabling this photo. You can save it disabled for later review.",
        );
      if (!onSave(next))
        throw new Error(
          "Device storage is full or unavailable. Export a backup, then use fewer or smaller photos.",
        );
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }
  async function upload(file?: File) {
    if (!file || !edit) return;
    setBusy(true);
    setError("");
    try {
      const image = await optimizePhoto(file);
      setEdit((current) =>
        current?.id === edit.id
          ? { ...current, image, cameraStatus: "needs-review" }
          : current,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importFile(file?: File) {
    if (!file) return;
    setError("");
    try {
      if (file.size > 20 * 1024 * 1024)
        throw new Error("Import files must be smaller than 20 MB.");
      setPending(validateLocations(JSON.parse(await file.text())));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const next = locations.some((l) => l.id === edit.id)
      ? locations.map((l) => (l.id === edit.id ? edit : l))
      : [...locations, edit];
    if (save(next)) {
      setEdit(null);
      setNotice("Location saved.");
    }
  }
  return (
    <main className="admin-page page-enter">
      <div className="admin-heading">
        <div>
          <p>YOUR CAMPUS COLLECTION</p>
          <h1>Make it your own.</h1>
          <span>
            A local editor for this browser. Export to back up or share your
            collection.
          </span>
        </div>
        <button
          className="primary"
          onClick={() => {
            setEdit(fresh());
            setError("");
          }}
        >
          <Plus size={18} />
          Add location
        </button>
      </div>
      <div className="admin-toolbar">
        <span>
          {locations.filter((l) => l.enabled && hasCameraPosition(l)).length}{" "}
          active ·{" "}
          {
            locations.filter(
              (l) =>
                l.enabled && hasCameraPosition(l) && l.difficulty === "hard",
            ).length
          }{" "}
          hard · {locations.length} total
        </span>
        <button
          onClick={() =>
            downloadText(exportDatabase(locations), "terpguessr-locations.json")
          }
        >
          <Download size={16} />
          Export JSON
        </button>
        <button onClick={() => importer.current?.click()}>
          <Upload size={16} />
          Import JSON
        </button>
        <button onClick={() => setConfirmReset(true)}>
          Restore starter set
        </button>
        <input
          ref={importer}
          className="sr-only"
          type="file"
          accept="application/json,.json"
          aria-label="Import location database"
          onChange={(e) => {
            void importFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <p className="admin-note">
        New photos are resized to 1,600 px and re-encoded to WebP. EXIF and
        camera metadata are removed. Your changes affect practice modes; the
        published daily challenge uses the bundled collection.
      </p>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <p className="success" role="status">
          <Check size={16} />
          {notice}
        </p>
      )}
      <div className="location-list">
        {locations.map((l) => (
          <article key={l.id} className={!l.enabled ? "disabled-location" : ""}>
            <button
              className="location-thumb"
              onClick={() => setPreview(l)}
              aria-label={`Preview ${l.name}`}
            >
              <img src={l.image} alt="" loading="lazy" />
            </button>
            <div>
              <h3>{l.name}</h3>
              <p>
                {l.category} <span>· {l.difficulty}</span>
              </p>
              <small>
                {l.lat.toFixed(6)}, {l.lng.toFixed(6)}
              </small>
              <p className="camera-review-status">
                {hasCameraPosition(l)
                  ? l.cameraStatus === "camera-gps" ||
                    l.cameraStatus === "source-viewpoint"
                    ? l.cameraStatus === "source-viewpoint"
                      ? "Published camera viewpoint"
                      : "Camera GPS"
                    : "Camera position confirmed"
                  : "Camera position needs review"}
                {l.cameraReviewNote && <span> · {l.cameraReviewNote}</span>}
              </p>
            </div>
            <button
              className="icon-button"
              aria-label={`${l.enabled ? "Disable" : "Enable"} ${l.name}`}
              onClick={() =>
                save(
                  locations.map((x) =>
                    x.id === l.id ? { ...x, enabled: !x.enabled } : x,
                  ),
                )
              }
            >
              {l.enabled ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
            <button
              className="icon-button"
              aria-label={`Edit ${l.name}`}
              onClick={() => {
                setEdit(l);
                setError("");
              }}
            >
              <Pencil size={18} />
            </button>
            <button
              className="icon-button danger"
              aria-label={`Delete ${l.name}`}
              onClick={() => setRemove(l.id)}
            >
              <Trash2 size={18} />
            </button>
          </article>
        ))}
      </div>
      {edit && (
        <div className="modal-backdrop editor-backdrop">
          <section
            className="modal editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close editor"
              onClick={() => setEdit(null)}
            >
              <X />
            </button>
            <h2 id="editor-title">
              {locations.some((l) => l.id === edit.id)
                ? "Edit location"
                : "Add a campus location"}
            </h2>
            <form onSubmit={submit}>
              <div className="editor-grid">
                <div>
                  <label className="upload-photo">
                    {edit.image ? (
                      <img src={edit.image} alt="Location preview" />
                    ) : (
                      <span>
                        <ImagePlus size={30} />
                        {busy ? "Optimizing…" : "Choose a campus photograph"}
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload campus photograph"
                      onChange={(e) => void upload(e.target.files?.[0])}
                    />
                  </label>
                  <label>
                    Location name
                    <input
                      required
                      value={edit.name}
                      onChange={(e) =>
                        setEdit({ ...edit, name: e.target.value })
                      }
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Difficulty
                      <select
                        value={edit.difficulty}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            difficulty: e.target
                              .value as CampusLocation["difficulty"],
                          })
                        }
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </label>
                    <label>
                      Category
                      <select
                        value={edit.category}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            category: e.target
                              .value as CampusLocation["category"],
                          })
                        }
                      >
                        {categories.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Short description
                    <textarea
                      required
                      value={edit.description}
                      onChange={(e) =>
                        setEdit({ ...edit, description: e.target.value })
                      }
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Photographer credit
                      <input
                        required
                        value={edit.photographer}
                        onChange={(e) =>
                          setEdit({ ...edit, photographer: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Image license
                      <input
                        required
                        value={edit.license}
                        onChange={(e) =>
                          setEdit({ ...edit, license: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={edit.enabled}
                      onChange={(e) =>
                        setEdit({ ...edit, enabled: e.target.checked })
                      }
                    />
                    Enabled for gameplay
                  </label>
                  <label className="checkbox-label camera-confirmation">
                    <input
                      type="checkbox"
                      checked={hasCameraPosition(edit)}
                      onChange={(e) =>
                        setEdit({
                          ...edit,
                          cameraStatus: e.target.checked
                            ? "owner-confirmed"
                            : "needs-review",
                          cameraReviewNote: e.target.checked
                            ? undefined
                            : edit.cameraReviewNote,
                        })
                      }
                    />
                    I confirmed the pin marks where the camera was, not the
                    landmark.
                  </label>
                </div>
                <div>
                  <label>Pin the camera’s position</label>
                  <p className="muted">
                    Stand in the photographer’s shoes. Pin the path, plaza, or
                    seat where they stood, rather than the building in the
                    photo.
                  </p>
                  <div className="editor-map">
                    <CampusMap
                      guess={edit}
                      onPlace={(p: Point) =>
                        setEdit({ ...edit, ...p, cameraStatus: "needs-review" })
                      }
                    />
                  </div>
                  <div className="form-row">
                    <label>
                      Latitude
                      <input
                        required
                        type="number"
                        step="any"
                        value={edit.lat}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            lat: Number(e.target.value),
                            cameraStatus: "needs-review",
                          })
                        }
                      />
                    </label>
                    <label>
                      Longitude
                      <input
                        required
                        type="number"
                        step="any"
                        value={edit.lng}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            lng: Number(e.target.value),
                            cameraStatus: "needs-review",
                          })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Camera position note
                    <input
                      value={edit.cameraDescription || ""}
                      placeholder="e.g. On the east path, facing the fountain"
                      onChange={(e) =>
                        setEdit({ ...edit, cameraDescription: e.target.value })
                      }
                    />
                  </label>
                  {edit.cameraReviewNote && (
                    <p className="camera-review-note">
                      {edit.cameraReviewNote}
                    </p>
                  )}
                  <a
                    className="camera-map-link"
                    href={`https://www.google.com/maps/search/?api=1&query=${edit.lat},${edit.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Inspect this pin in Google Maps ↗
                  </a>
                  <label>
                    Coordinate source
                    <input
                      required
                      value={edit.coordinateSource}
                      onChange={(e) =>
                        setEdit({ ...edit, coordinateSource: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Source URL (optional)
                    <input
                      type="url"
                      value={edit.sourceUrl || ""}
                      onChange={(e) =>
                        setEdit({
                          ...edit,
                          sourceUrl: e.target.value || undefined,
                        })
                      }
                    />
                  </label>
                  <label>
                    License URL (optional)
                    <input
                      type="url"
                      value={edit.licenseUrl || ""}
                      onChange={(e) =>
                        setEdit({
                          ...edit,
                          licenseUrl: e.target.value || undefined,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
              {error && (
                <p className="alert" role="alert">
                  {error}
                </p>
              )}
              <div className="button-row">
                <button type="button" onClick={() => setEdit(null)}>
                  Cancel
                </button>
                <button
                  className="primary"
                  disabled={busy || !edit.image}
                  type="submit"
                >
                  Save location
                  <Check size={17} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {(remove || pending || confirmReset) && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <h2 id="confirm-title">
              {remove
                ? "Delete this location?"
                : pending
                  ? `Import ${pending.length} locations?`
                  : "Restore the starter set?"}
            </h2>
            <p>
              {remove
                ? "This removes the location from your browser collection. Export first if you want a backup."
                : "This replaces your current local collection. Export a backup to keep your uploaded photographs."}
            </p>
            <div className="button-row">
              <button
                onClick={() => {
                  setRemove(null);
                  setPending(null);
                  setConfirmReset(false);
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (remove) {
                    if (save(locations.filter((l) => l.id !== remove)))
                      setRemove(null);
                  } else if (pending) {
                    if (save(pending)) {
                      setPending(null);
                      setNotice("Location database imported.");
                    }
                  } else {
                    onReset();
                    setConfirmReset(false);
                    setNotice("Starter collection restored.");
                  }
                }}
              >
                Confirm
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
          </section>
        </div>
      )}
      {preview && (
        <div className="modal-backdrop">
          <section
            className="modal preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close preview"
              onClick={() => setPreview(null)}
            >
              <X />
            </button>
            <h2 id="preview-title">{preview.name}</h2>
            <img src={preview.image} alt={preview.name} />
            <p>{preview.description}</p>
            <p className="muted">
              {preview.photographer} · {preview.license}
            </p>
          </section>
        </div>
      )}
    </main>
  );
}
