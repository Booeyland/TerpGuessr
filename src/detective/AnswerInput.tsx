import { useId, useState } from "react";
import { Search, ArrowRight } from "lucide-react";
import { suggestAnswers } from "./logic";
import type { Mystery } from "./types";
export default function AnswerInput({
  bank,
  onGuess,
}: {
  bank: Mystery[];
  onGuess: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const id = useId();
  const suggestions = suggestAnswers(value, bank);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const answer = open && cursor >= 0 ? suggestions[cursor]?.answer : value;
    if (answer?.trim()) {
      onGuess(answer);
      setValue("");
      setOpen(false);
      setCursor(-1);
    }
  }
  return (
    <form onSubmit={submit} className="answer-form">
      <label htmlFor={id}>Search campus locations</label>
      <div className="answer-search">
        <Search size={17} />
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={id + "-options"}
          aria-activedescendant={
            cursor >= 0 && open ? id + "-" + cursor : undefined
          }
          autoComplete="off"
          value={value}
          placeholder="Building, nickname, or landmark…"
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setValue(e.target.value);
            setCursor(-1);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setCursor((c) => Math.min(suggestions.length - 1, c + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            }
            if (e.key === "Escape") {
              setOpen(false);
              setCursor(-1);
            }
          }}
        />
        {open && suggestions.length > 0 && (
          <ul role="listbox" id={id + "-options"}>
            {suggestions.map((m, i) => (
              <li
                role="option"
                aria-selected={i === cursor}
                id={id + "-" + i}
                key={m.id}
                onMouseDown={(e) => e.preventDefault()}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setValue(m.answer);
                    setOpen(false);
                    setCursor(-1);
                  }}
                  className={cursor === i ? "highlighted" : ""}
                >
                  {m.answer}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button className="primary" disabled={!value.trim()} type="submit">
        Submit guess
        <ArrowRight size={18} />
      </button>
    </form>
  );
}
