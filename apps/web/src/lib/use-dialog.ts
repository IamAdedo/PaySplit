import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Open dialogs, innermost last: only the top one reacts to Escape and Tab. */
const stack: symbol[] = [];
let lockedOverflow: string | null = null;

const focusables = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest('[inert]') && el.getClientRects().length > 0,
  );

interface UseDialogOptions {
  /** Escape closes the dialog; omit for dialogs that must be acted on. */
  onClose?: () => void;
  /** Ignore Escape while a request is in flight. */
  isBusy?: boolean;
  /** Lock page scroll behind the dialog (default true). */
  lockScroll?: boolean;
}

/**
 * Modal behaviour for a custom dialog panel: focus moves in on open (an element marked
 * `data-autofocus`, else the first field, else the panel), Tab cycles inside, Escape closes,
 * and focus returns to the trigger on close. Nested dialogs stack correctly.
 */
export function useDialog<T extends HTMLElement>(
  panelRef: RefObject<T | null>,
  { onClose, isBusy = false, lockScroll = true }: UseDialogOptions = {},
) {
  // Latest values without re-running the mount effect (which would steal focus again).
  const latest = useRef({ onClose, isBusy });
  useEffect(() => {
    latest.current = { onClose, isBusy };
  });

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const id = Symbol('dialog');
    stack.push(id);
    const isTop = () => stack[stack.length - 1] === id;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    if (lockScroll && stack.length === 1) {
      lockedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    // Focus after paint so children (and enter animations) have mounted.
    const frame = requestAnimationFrame(() => {
      if (panel.contains(document.activeElement)) return;
      const target =
        panel.querySelector<HTMLElement>('[data-autofocus]') ??
        focusables(panel).find((el) => el.matches('input, select, textarea')) ??
        panel;
      if (target === panel && !panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTop()) return;
      if (e.key === 'Escape') {
        if (latest.current.onClose && !latest.current.isBusy) {
          e.stopPropagation();
          latest.current.onClose();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables(panel);
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      const index = stack.indexOf(id);
      if (index !== -1) stack.splice(index, 1);
      if (lockScroll && stack.length === 0 && lockedOverflow !== null) {
        document.body.style.overflow = lockedOverflow;
        lockedOverflow = null;
      }
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, [panelRef, lockScroll]);
}
