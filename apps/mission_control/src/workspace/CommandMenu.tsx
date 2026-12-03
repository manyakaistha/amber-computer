// ⌘/Ctrl-K command menu: jump to jobs, views and actions. Type to filter, arrows move, Enter runs, Escape closes and
// returns focus to where it was.
import { useMemo, useRef, useState } from "react";
import { Modal } from "./Modal";

export interface Command {
  id: string;
  label: string;
  group: "Jobs" | "Go to" | "This job" | "Actions";
  keywords?: string;
  hint?: string;
  disabled?: boolean;
  run: () => void;
}

function score(c: Command, q: string): number {
  if (!q) return 1;
  const hay = `${c.label} ${c.keywords ?? ""} ${c.group}`.toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => hay.includes(w))) return 0;
  return c.label.toLowerCase().startsWith(words[0]) ? 3 : hay.split(/\s+/).some((t) => t.startsWith(words[0])) ? 2 : 1;
}

export function CommandMenu({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  return (
    <Modal open={open} onClose={onClose} label="Command menu" className="w-dialog w-palette">
      <Palette commands={commands} onClose={onClose} />
    </Modal>
  );
}

function Palette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const scored = commands.map((c, i) => ({ c, s: score(c, q), i })).filter((r) => r.s > 0);
    if (q) scored.sort((a, b) => b.s - a.s || a.i - b.i);
    return scored.map((r) => r.c);
  }, [commands, q]);
  const idx = Math.min(active, Math.max(0, results.length - 1));

  const run = (c: Command | undefined) => {
    if (!c || c.disabled) return;
    onClose();
    // Let the dialog close (and restore focus) before navigating.
    window.setTimeout(c.run, 0);
  };
  const move = (n: number) => {
    if (!results.length) return;
    const next = (n + results.length) % results.length;
    setActive(next);
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  let lastGroup = "";
  return (
    <div className="w-palette-body">
      <input autoFocus className="w-palette-input" role="combobox" aria-expanded="true" aria-controls="w-palette-list"
        aria-activedescendant={results[idx] ? `w-cmd-${results[idx].id}` : undefined} aria-label="Type a command or search"
        placeholder="Type a command or search…" value={q} spellCheck={false} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); move(idx + 1); }
          else if (e.key === "ArrowUp") { e.preventDefault(); move(idx - 1); }
          else if (e.key === "Home" && !q) { e.preventDefault(); move(0); }
          else if (e.key === "End" && !q) { e.preventDefault(); move(results.length - 1); }
          else if (e.key === "Enter") { e.preventDefault(); run(results[idx]); }
        }} />
      <div ref={list} id="w-palette-list" role="listbox" aria-label="Commands" className="w-palette-list">
        {results.length === 0 && <p className="w-palette-empty">No matches for “{q}”</p>}
        {results.map((c, i) => {
          const head = c.group !== lastGroup ? c.group : null;
          lastGroup = c.group;
          return (
            <div key={c.id} role="presentation">
              {head && <div className="w-palette-group" role="presentation">{head}</div>}
              <div id={`w-cmd-${c.id}`} role="option" aria-selected={i === idx} aria-disabled={c.disabled || undefined} data-index={i}
                className="w-palette-item" onMouseMove={() => i !== idx && setActive(i)} onClick={() => run(c)}>
                <span>{c.label}</span>
                {c.hint && <kbd className="w-kbd">{c.hint}</kbd>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="w-palette-foot" aria-hidden="true"><span><kbd className="w-kbd">↑</kbd><kbd className="w-kbd">↓</kbd> move</span><span><kbd className="w-kbd">Enter</kbd> open</span><span><kbd className="w-kbd">Esc</kbd> close</span></div>
    </div>
  );
}
