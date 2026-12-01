import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CampusLocation } from "../types";
import type { Mystery } from "./types";
import { bundledMysteries } from "./bank";
import {
  exportMysteries,
  loadMysteries,
  saveMysteries,
  validateMysteries,
} from "./storage";
import { downloadText } from "../storage";
import { advanceCase, initialCase, matchesAnswer } from "./logic";
const fresh = (): Mystery => ({
  id: crypto.randomUUID(),
  answer: "",
  aliases: [],
  category: "Campus landmarks",
  difficulty: "medium",
  historyRelated: false,
  clues: Array.from({ length: 5 }, () => ({ text: "", sourceUrl: "" })),
  fact: "",
  sources: [],
  enabled: true,
});
function Preview({ m, onClose }: { m: Mystery; onClose: () => void }) {
  const [state, setState] = useState(initialCase);
  const [guess, setGuess] = useState("");
  return (
    <div className="modal-backdrop">
      <section
        className="modal mystery-preview"
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-mystery"
      >
        <button
          className="modal-close icon-button"
          onClick={onClose}
          aria-label="Close mystery preview"
        >
          <X />
        </button>
        <h2 id="preview-mystery">Preview investigation</h2>
        <p className="muted">Preview only. No score or achievement is saved.</p>
        <ol className="preview-clues">
          {m.clues
            .slice(0, state.status === "open" ? state.revealed : 5)
            .map((c, i) => (
              <li key={i}>{c.text}</li>
            ))}
        </ol>
        {state.status === "open" ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setState((s) =>
                  advanceCase(s, {
                    type: "guess",
                    value: guess,
                    correct: matchesAnswer(guess, m),
                  }),
                );
                setGuess("");
              }}
            >
              <label>
                Preview answer
                <input
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                />
              </label>
              <button className="primary">Test guess</button>
            </form>
            <button
              onClick={() =>
                setState((s) => advanceCase(s, { type: "reveal" }))
              }
              disabled={state.revealed === 5}
            >
              Reveal preview clue
            </button>
          </>
        ) : (
          <p role="status">
            {m.answer} · {state.score.toLocaleString()} points
          </p>
        )}
      </section>
    </div>
  );
}
export default function MysteryAdmin({
  locations,
}: {
  locations: CampusLocation[];
}) {
  const [mysteries, setMysteries] = useState(() =>
    loadMysteries(bundledMysteries),
  );
  const [edit, setEdit] = useState<Mystery | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<Mystery | null>(null);
  const [pending, setPending] = useState<Mystery[] | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  function save(next: Mystery[]) {
    try {
      if (!saveMysteries(next))
        throw Error(
          "Device storage is full or unavailable. Export a backup first.",
        );
      setMysteries(next);
      setNotice("Mystery collection saved.");
      setError("");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const sources = [...new Set(edit.clues.map((c) => c.sourceUrl))];
    const final = {
      ...edit,
      sources,
      aliases: edit.aliases.map((s) => s.trim()).filter(Boolean),
    };
    if (
      save(
        mysteries.some((m) => m.id === final.id)
          ? mysteries.map((m) => (m.id === final.id ? final : m))
          : [...mysteries, final],
      )
    )
      setEdit(null);
  }
  function move(index: number, direction: number) {
    if (!edit) return;
    const clues = [...edit.clues];
    [clues[index], clues[index + direction]] = [
      clues[index + direction],
      clues[index],
    ];
    setEdit({ ...edit, clues });
  }
  return (
    <main className="mystery-admin page-enter">
      <div className="admin-heading">
        <div>
          <p>THE CASE FILES</p>
          <h1>Mystery workshop.</h1>
          <span>
            Local editing tools. Review every clue against its source before
            enabling it.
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
          Add mystery
        </button>
      </div>
      <div className="admin-toolbar">
        <span>
          {mysteries.filter((m) => m.enabled).length} enabled ·{" "}
          {mysteries.length} total
        </span>
        <button
          onClick={() =>
            downloadText(
              exportMysteries(mysteries),
              "campus-detective-mysteries.json",
            )
          }
        >
          <Download size={16} />
          Export mysteries
        </button>
        <button onClick={() => upload.current?.click()}>
          <Upload size={16} />
          Import mysteries
        </button>
        <input
          ref={upload}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Import mystery database"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.size > 5 * 1024 * 1024)
                throw Error("Mystery imports must be under 5 MB.");
              setPending(validateMysteries(JSON.parse(await file.text())));
            } catch (error) {
              setError((error as Error).message);
            }
          }}
        />
      </div>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="success" role="status">
          <Check size={16} />
          {notice}
        </p>
      )}
      <div className="mystery-list">
        {mysteries.map((m) => (
          <article key={m.id} className={m.enabled ? "" : "disabled-location"}>
            <Search size={20} />
            <div>
              <h3>{m.answer}</h3>
              <p>
                {m.category} · {m.difficulty} · 5 sourced clues
              </p>
            </div>
            <button
              className="icon-button"
              aria-label={`Preview mystery ${m.answer}`}
              onClick={() => setPreview(m)}
            >
              <Eye size={18} />
            </button>
            <button
              className="icon-button"
              aria-label={`Edit mystery ${m.answer}`}
              onClick={() => {
                setEdit({ ...m, clues: m.clues.map((c) => ({ ...c })) });
                setError("");
              }}
            >
              <Pencil size={18} />
            </button>
            <button
              aria-label={`${m.enabled ? "Disable" : "Enable"} mystery ${m.answer}`}
              onClick={() =>
                save(
                  mysteries.map((x) =>
                    x.id === m.id ? { ...x, enabled: !x.enabled } : x,
                  ),
                )
              }
            >
              {m.enabled ? "Enabled" : "Disabled"}
            </button>
            <button
              className="icon-button danger"
              aria-label={`Delete mystery ${m.answer}`}
              onClick={() => setDeleting(m.id)}
            >
              <Trash2 size={18} />
            </button>
          </article>
        ))}
      </div>
      {edit && (
        <div className="modal-backdrop">
          <section
            className="modal mystery-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mystery-editor-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close mystery editor"
              onClick={() => setEdit(null)}
            >
              <X />
            </button>
            <h2 id="mystery-editor-title">
              {mysteries.some((m) => m.id === edit.id)
                ? "Edit mystery"
                : "Create a mystery"}
            </h2>
            <form onSubmit={submit}>
              <div className="form-row">
                <label>
                  Correct answer
                  <input
                    required
                    value={edit.answer}
                    onChange={(e) =>
                      setEdit({ ...edit, answer: e.target.value })
                    }
                  />
                </label>
                <label>
                  Photo / location reference
                  <select
                    value={edit.locationId || ""}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        locationId: e.target.value || undefined,
                      })
                    }
                  >
                    <option value="">No linked photo</option>
                    {locations.map((l) => (
                      <option value={l.id} key={l.id}>
                        {l.name} ({l.id})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Accepted aliases (comma separated)
                <input
                  value={edit.aliases.join(", ")}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      aliases: e.target.value
                        .split(",")
                        .map((s) => s.trimStart()),
                    })
                  }
                />
              </label>
              <div className="form-row">
                <label>
                  Category
                  <input
                    required
                    value={edit.category}
                    onChange={(e) =>
                      setEdit({ ...edit, category: e.target.value })
                    }
                  />
                </label>
                <label>
                  Difficulty
                  <select
                    value={edit.difficulty}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        difficulty: e.target.value as Mystery["difficulty"],
                      })
                    }
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={edit.historyRelated}
                  onChange={(e) =>
                    setEdit({ ...edit, historyRelated: e.target.checked })
                  }
                />
                History-related mystery
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={edit.enabled}
                  onChange={(e) =>
                    setEdit({ ...edit, enabled: e.target.checked })
                  }
                />
                Mystery enabled
              </label>
              <div className="clue-editor-list">
                {edit.clues.map((c, i) => (
                  <section key={i}>
                    <div>
                      <h3>
                        Clue {i + 1} ·{" "}
                        {i === 0
                          ? "Hardest"
                          : i === 4
                            ? "Easiest"
                            : "Intermediate"}
                      </h3>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Move clue ${i + 1} up`}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Move clue ${i + 1} down`}
                        disabled={i === 4}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={16} />
                      </button>
                    </div>
                    <label htmlFor={`clue-text-${i}`}>
                      Clue {i + 1} text
                      <textarea
                        id={`clue-text-${i}`}
                        required
                        value={c.text}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            clues: edit.clues.map((x, j) =>
                              i === j ? { ...x, text: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <label htmlFor={`clue-source-${i}`}>
                      Clue {i + 1} source URL
                      <input
                        id={`clue-source-${i}`}
                        required
                        type="url"
                        value={c.sourceUrl}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            clues: edit.clues.map((x, j) =>
                              i === j ? { ...x, sourceUrl: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                  </section>
                ))}
              </div>
              <label>
                Interesting fact
                <textarea
                  required
                  value={edit.fact}
                  onChange={(e) => setEdit({ ...edit, fact: e.target.value })}
                />
              </label>
              <div className="form-row">
                <label>
                  Map latitude (optional)
                  <input
                    type="number"
                    step="any"
                    value={Number.isFinite(edit.point?.lat) ? edit.point!.lat : ""}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        point: e.target.value
                          ? {
                              lat: Number(e.target.value),
                              lng: edit.point?.lng ?? NaN,
                            }
                          : undefined,
                      })
                    }
                  />
                </label>
                <label>
                  Map longitude (optional)
                  <input
                    type="number"
                    step="any"
                    value={Number.isFinite(edit.point?.lng) ? edit.point!.lng : ""}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        point: e.target.value
                          ? {
                              lat: edit.point?.lat ?? NaN,
                              lng: Number(e.target.value),
                            }
                          : undefined,
                      })
                    }
                  />
                </label>
              </div>
              <label>
                Coordinate source URL (if entering coordinates)
                <input
                  type="url"
                  required={!!edit.point}
                  value={edit.coordinateSource || ""}
                  onChange={(e) =>
                    setEdit({ ...edit, coordinateSource: e.target.value })
                  }
                />
              </label>
              {error && (
                <p className="alert" role="alert">
                  {error}
                </p>
              )}
              <div className="button-row">
                <button type="button" onClick={() => setEdit(null)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Save mystery
                  <Check size={16} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {preview && <Preview m={preview} onClose={() => setPreview(null)} />}
      {(pending || deleting) && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-mysteries"
          >
            <h2 id="import-mysteries">
              {deleting
                ? "Delete this mystery?"
                : `Replace collection with ${pending?.length} mysteries?`}
            </h2>
            <p>Export a backup first to keep your current case files.</p>
            <div className="button-row">
              <button
                onClick={() => {
                  setPending(null);
                  setDeleting(null);
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (
                    save(
                      deleting
                        ? mysteries.filter((m) => m.id !== deleting)
                        : pending!,
                    )
                  ) {
                    setPending(null);
                    setDeleting(null);
                  }
                }}
              >
                Confirm mystery change
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
