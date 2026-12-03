// Native <dialog> wrapper: showModal() gives the focus trap, Escape and the top layer. Focus goes to `initialFocus`
// (or the first control) on open, and back to whatever was focused before opening (or `returnFocus`) on close.
import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

export function Modal({ open, onClose, label, className = "w-dialog", initialFocus, returnFocus, children }: {
  open: boolean;
  onClose: () => void;
  label: string;
  className?: string;
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
      (initialFocus?.current ?? d.querySelector<HTMLElement>("[autofocus], input, button"))?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, initialFocus]);

  // Restore focus whenever the dialog closes (Escape, Cancel, or an action).
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClosed = () => {
      if (d.open) return; // a stale close event (StrictMode remount reopened it)
      const target = returnFocus?.current ?? opener.current;
      if (target?.isConnected) target.focus();
      onCloseRef.current();
    };
    d.addEventListener("close", onClosed);
    return () => { d.removeEventListener("close", onClosed); if (d.open) d.close(); };
  }, [returnFocus]);

  return (
    <dialog ref={ref} className={className} aria-label={label}
      onCancel={(e) => { e.preventDefault(); ref.current?.close(); }}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      {open && children}
    </dialog>
  );
}
