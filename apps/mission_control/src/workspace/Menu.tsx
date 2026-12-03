// Hand-built popover menu (WAI-ARIA menu button). Arrow keys / Home / End move, Enter or Space activates, Escape closes
// and restores focus to the trigger, Tab closes. Positioned against the trigger and flipped / clamped on collision.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";

export interface MenuItem {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Shown under the label when disabled, e.g. why the action is unavailable. */
  note?: string;
  /** Tooltip with the detail behind the note (e.g. which backend item it waits on). */
  tip?: string;
  group?: string;
  onSelect?: () => void;
}

export function MenuButton({ label, items, children, className = "w-iconbtn" }: { label: string; items: MenuItem[]; children?: ReactNode; className?: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<false | "first" | "last" | "none">(false);
  const [pos, setPos] = useState<{ left: number; top: number; placement: "below" | "above" } | null>(null);

  const close = useCallback((restore = true) => {
    setOpen(false);
    setPos(null);
    if (restore) trigger.current?.focus();
  }, []);

  const place = useCallback(() => {
    const t = trigger.current?.getBoundingClientRect();
    const m = menu.current;
    if (!t || !m) return;
    const w = m.offsetWidth, h = m.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = 4, pad = 8;
    let left = t.left;
    if (left + w > vw - pad) left = t.right - w;            // collide right: align to the trigger's right edge
    left = Math.max(pad, Math.min(left, vw - w - pad));
    let top = t.bottom + gap, placement: "below" | "above" = "below";
    if (top + h > vh - pad && t.top - gap - h >= pad) { top = t.top - gap - h; placement = "above"; } // collide bottom: flip
    top = Math.max(pad, Math.min(top, vh - h - pad));
    setPos({ left, top, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const items = menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]");
    if (items?.length && open !== "none") (open === "last" ? items[items.length - 1] : items[0]).focus();
    else menu.current?.focus();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !trigger.current?.contains(n)) close(false);
    };
    const onMove = () => place();
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, close, place]);

  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect?.();
  };

  const onMenuKey = (e: ReactKeyboardEvent) => {
    const list = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const i = list.indexOf(document.activeElement as HTMLElement);
    const focus = (n: number) => list[(n + list.length) % list.length]?.focus();
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); focus(i + 1); break;
      case "ArrowUp": e.preventDefault(); focus(i - 1); break;
      case "Home": e.preventDefault(); focus(0); break;
      case "End": e.preventDefault(); focus(list.length - 1); break;
      case "Escape": e.preventDefault(); e.stopPropagation(); close(true); break;
      case "Tab": close(false); break;
      case "Enter": case " ": {
        e.preventDefault();
        const item = items.find((it) => it.id === (document.activeElement as HTMLElement)?.dataset.id);
        if (item) activate(item);
        break;
      }
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {          // type-ahead: first item starting with the letter
          const start = list.slice(i + 1).concat(list.slice(0, i + 1));
          start.find((el) => el.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
        }
    }
  };

  const onTriggerKey = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen("first"); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setOpen("last"); }
  };

  let lastGroup: string | undefined;
  return (
    <>
      <button ref={trigger} type="button" className={className} aria-label={label} title={label} aria-haspopup="menu"
        aria-expanded={Boolean(open)} onKeyDown={onTriggerKey} onClick={() => (open ? close(true) : setOpen("none"))}>
        {children ?? <Icon name="more" />}
      </button>
      {open && createPortal(
        <div ref={menu} role="menu" aria-label={label} tabIndex={-1} className="w-menu" data-placement={pos?.placement}
          style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }} onKeyDown={onMenuKey}>
          {items.map((it) => {
            const sep = it.group !== lastGroup && lastGroup !== undefined;
            const head = it.group !== lastGroup ? it.group : undefined;
            lastGroup = it.group;
            return (
              <div key={it.id} role="none">
                {sep && <div role="separator" className="w-menu-sep" />}
                {head && <div role="presentation" className="w-menu-group">{head}</div>}
                <div role="menuitem" tabIndex={-1} data-id={it.id} aria-disabled={it.disabled || undefined}
                  className="w-menu-item" title={it.tip} onClick={() => activate(it)}>
                  <span className="w-menu-label">{it.label}{it.note && <span className="w-menu-note">{it.note}</span>}</span>
                  {it.hint && <kbd className="w-kbd">{it.hint}</kbd>}
                </div>
              </div>
            );
          })}
        </div>, document.body)}
    </>
  );
}
