// Global keyboard shortcuts. Matched on `event.key` only. Letter shortcuts never fire while typing in a field, with a
// modifier held, or while a dialog is open; Ctrl/⌘-K works anywhere except inside another dialog.
import { useEffect, useRef } from "react";

export const SHORTCUTS: [string[], string][] = [
  [["Ctrl", "K"], "Open the command menu (⌘K on Mac)"],
  [["G", "D"], "Go to Decisions"],
  [["G", "J"], "Go to Jobs"],
  [["J"], "Next job (on a job)"],
  [["K"], "Previous job (on a job)"],
  [["?"], "Show keyboard shortcuts"],
  [["Esc"], "Close a menu, dialog or panel"],
];

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !["button", "checkbox", "radio", "submit", "reset", "range", "color"].includes((el as HTMLInputElement).type);
  return false;
}

export interface ShortcutHandlers {
  palette: () => void;
  help: () => void;
  goDecisions: () => void;
  goJobs: () => void;
  nextJob?: () => void;
  prevJob?: () => void;
}

export function useShortcuts(h: ShortcutHandlers) {
  const ref = useRef(h);
  ref.current = h;
  useEffect(() => {
    let gAt = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const dialogOpen = Boolean(document.querySelector("dialog[open]"));
      const menuOpen = Boolean(document.querySelector("[role=menu]"));
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if (dialogOpen && !document.querySelector("dialog[open].w-palette")) return;
        e.preventDefault();
        ref.current.palette();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || dialogOpen || menuOpen || isTypingTarget(e.target)) return;
      const k = e.key.toLowerCase();
      if (Date.now() - gAt < 1200) {
        gAt = 0;
        if (k === "d") { e.preventDefault(); ref.current.goDecisions(); return; }
        if (k === "j") { e.preventDefault(); ref.current.goJobs(); return; }
      }
      if (k === "g") { gAt = Date.now(); return; }
      if (e.key === "?") { e.preventDefault(); ref.current.help(); return; }
      if (k === "j" && ref.current.nextJob) { e.preventDefault(); ref.current.nextJob(); return; }
      if (k === "k" && ref.current.prevJob) { e.preventDefault(); ref.current.prevJob(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
