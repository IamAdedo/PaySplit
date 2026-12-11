import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { assignRef } from '@/lib/assign-ref';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  /** Shown in the field once selected, when it should be shorter than the label (e.g. "+234"). */
  display?: string;
  /** Extra text the search also matches (e.g. a country code). */
  keywords?: string;
}

export interface ComboboxProps {
  options: SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Accessible name when there is no <label htmlFor={id}>. */
  'aria-label'?: string;
  'aria-describedby'?: string;
  /** Rendered inside the field, before the text (e.g. a colour swatch). */
  leading?: ReactNode;
  /** field: a full bordered input. bare: borderless, for use inside another control (a phone prefix). */
  variant?: 'field' | 'bare';
  className?: string;
  /** Minimum width of the option list; defaults to the field's width. */
  menuMinWidth?: number;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
}

/** Case- and accent-insensitive: "cote" finds "Côte d'Ivoire". */
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MENU_MAX_HEIGHT = 288;
const MENU_GAP = 6;

interface MenuPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/**
 * Searchable dropdown (ARIA 1.2 combobox with a listbox popup). Type to filter; ↑/↓, Home/End
 * to move; Enter to choose; Escape to close. The list renders in a portal so modals with
 * `overflow: hidden` don't clip it, and flips above the field when there's no room below.
 */
export function Combobox({
  options,
  value,
  onValueChange,
  id,
  placeholder,
  disabled = false,
  invalid = false,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  leading,
  variant = 'field',
  className,
  menuMinWidth,
  onBlur,
  inputRef: externalInputRef,
}: ComboboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;
  const optionId = (index: number) => `${inputId}-option-${index}`;

  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return options;
    return options.filter((option) =>
      normalize(`${option.label} ${option.keywords ?? ''}`).includes(q),
    );
  }, [options, query]);

  const setInputRef = useCallback(
    (element: HTMLInputElement | null) => {
      inputRef.current = element;
      assignRef(externalInputRef, element);
    },
    [externalInputRef],
  );

  const openMenu = () => {
    if (disabled) return;
    setOpen(true);
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    );
  };

  const closeMenu = () => {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };

  const choose = (option: SelectOption | undefined) => {
    if (!option) return;
    if (option.value !== value) onValueChange(option.value);
    closeMenu();
  };

  // Place the menu under (or above) the field, and follow it on scroll/resize.
  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = Math.max(rect.width, menuMinWidth ?? 0);
    const left = Math.min(rect.left, window.innerWidth - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - 8;
    const spaceAbove = rect.top - MENU_GAP - 8;
    const placeAbove = spaceBelow < 200 && spaceAbove > spaceBelow;
    setPosition(
      placeAbove
        ? {
            left,
            width,
            bottom: window.innerHeight - rect.top + MENU_GAP,
            maxHeight: Math.min(MENU_MAX_HEIGHT, spaceAbove),
          }
        : {
            left,
            width,
            top: rect.bottom + MENU_GAP,
            maxHeight: Math.min(MENU_MAX_HEIGHT, spaceBelow),
          },
    );
  }, [menuMinWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    let frame = 0;
    const onChange = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updatePosition);
    };
    window.addEventListener('scroll', onChange, true);
    window.addEventListener('resize', onChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onChange, true);
      window.removeEventListener('resize', onChange);
    };
  }, [open, updatePosition]);

  // Keep the highlighted option visible while moving with the keyboard.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' });
    // optionId is derived from inputId, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!open) return openMenu();
        if (filtered.length === 0) return;
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((index) => (index + step + filtered.length) % filtered.length);
        return;
      }
      case 'Home':
      case 'End':
        if (!open || filtered.length === 0) return;
        e.preventDefault();
        setActiveIndex(e.key === 'Home' ? 0 : filtered.length - 1);
        return;
      case 'Enter':
        if (!open) return;
        // Don't submit the surrounding form while choosing.
        e.preventDefault();
        choose(filtered[activeIndex]);
        return;
      case 'Escape':
        if (!open) return;
        // Close only the list, not the dialog the field sits in.
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        return;
      case 'Tab':
        if (open) closeMenu();
        return;
    }
  };

  const shownText = open ? query : (selected?.display ?? selected?.label ?? '');
  const isBare = variant === 'bare';

  return (
    <div ref={anchorRef} className={cn('relative', isBare && 'h-full')}>
      {leading && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
          {leading}
        </span>
      )}
      <input
        ref={setInputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={
          open && activeIndex >= 0 && filtered[activeIndex] ? optionId(activeIndex) : undefined
        }
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        value={shownText}
        placeholder={open ? (selected?.label ?? 'Search…') : placeholder}
        onClick={() => {
          if (!open) openMenu();
        }}
        onChange={(e) => {
          // While closed the field shows the selected label; the first keystroke starts a fresh
          // search instead of appending to that label.
          const typed = (e.nativeEvent as InputEvent).data;
          const next = open ? e.target.value : (typed ?? e.target.value.replace(shownText, ''));
          setQuery(next);
          setActiveIndex(0);
          if (!open) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          closeMenu();
          onBlur?.();
        }}
        className={cn(
          'w-full cursor-pointer text-[15px] text-ink outline-none placeholder:text-ink-muted disabled:cursor-not-allowed',
          open && 'cursor-text',
          isBare
            ? 'h-full bg-transparent pl-3.5 pr-7'
            : cn(
                'h-11 rounded-xl border bg-surface pl-3.5 pr-10 transition-colors disabled:bg-surface-subtle disabled:text-ink-muted',
                invalid
                  ? 'border-danger focus:border-danger focus:ring-3 focus:ring-danger/15'
                  : 'border-border focus:border-brand focus:ring-3 focus:ring-brand/15',
              ),
          Boolean(leading) && 'pl-12',
          className,
        )}
      />
      <svg
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-label transition-transform',
          isBare ? 'right-1.5' : 'right-3.5',
          open && 'rotate-180',
        )}
        width={isBare ? 16 : 18}
        height={isBare ? 16 : 18}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>

      {open &&
        position &&
        createPortal(
          <div
            className="fixed z-[70] animate-menu-in overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xl"
            style={{
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
            }}
            // Keep focus in the input while clicking the list.
            onMouseDown={(e) => e.preventDefault()}
          >
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? 'Options'}
              className="overflow-y-auto overscroll-contain py-1"
              style={{ maxHeight: position.maxHeight }}
            >
              {filtered.map((option, index) => {
                const isSelected = option.value === value;
                return (
                  <li
                    key={`${option.value}-${index}`}
                    id={optionId(index)}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(option)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-[15px] text-ink',
                      index === activeIndex && 'bg-surface-muted',
                      isSelected && 'font-medium',
                    )}
                  >
                    <span className="min-w-0 truncate">{option.label}</span>
                    {isSelected && (
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="shrink-0 text-brand"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </li>
                );
              })}
            </ul>
            {filtered.length === 0 && (
              <p role="status" className="px-3.5 py-3 text-sm text-ink-muted">
                {options.length === 0 ? 'No options available' : `No matches for “${query.trim()}”`}
              </p>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
