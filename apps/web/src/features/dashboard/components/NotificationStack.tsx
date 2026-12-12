'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';

import { BellIcon, ChevronRightIcon } from '../dashboard-icons';

export interface NotificationSlide {
  id: string;
  text: string;
  onView?: () => void;
}

const ROTATE_MS = 6000;
/** Step 1: the front card tilts and lifts while the cards behind start moving forward. */
const TILT_MS = 420;
/** Step 2: the front card drops to the back and the next card settles in front. */
const SETTLE_MS = 750;

/**
 * Where each card sits, by depth (0 = front). Translate is % of the card's own size, so the
 * stack scales with the card: the 2nd card peeks out right and below, the 3rd further out and
 * turned slightly clockwise.
 */
interface Pose {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  /** Content opacity; the card body stays opaque so cards never show through each other. */
  content: number;
}

const POSES: Pose[] = [
  { x: 0, y: 0, rotate: 0, scale: 1, content: 1 },
  { x: 17, y: 24, rotate: 0, scale: 0.95, content: 0.35 },
  { x: 29, y: 54, rotate: 3, scale: 0.9, content: 0.2 },
];

/** The front card's pose at the top of the tilt, just before it leaves. */
const LEAVING: Pose = { x: -1, y: -4, rotate: -4, scale: 1.02, content: 1 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function poseAt(depth: number, phase: 'rest' | 'tilt'): Pose {
  const rest = POSES[depth] ?? LEAVING;
  if (phase === 'rest') return rest;
  if (depth === 0) return LEAVING;
  // Cards behind travel 40% of the way to the next slot forward while the front card tilts.
  const from = POSES[depth] ?? LEAVING;
  const to = POSES[depth - 1] ?? LEAVING;
  const t = 0.4;
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    rotate: lerp(from.rotate, to.rotate, t),
    scale: lerp(from.scale, to.scale, t),
    content: lerp(from.content, to.content, t),
  };
}

const EASE_TILT = 'cubic-bezier(0.4, 0, 0.2, 1)';
const EASE_SETTLE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    // jsdom has no matchMedia; without it the carousel simply animates.
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * The dashboard hero's notification carousel: a stack of up to three cards. Every few seconds
 * the front card tilts away and drops to the back of the stack, and the next one comes forward.
 */
export function NotificationStack({ slides }: { slides: NotificationSlide[] }) {
  const count = Math.min(slides.length, POSES.length);
  const [active, setActive] = useState(0);
  const [phase, setPhase] = useState<'rest' | 'tilt'>('rest');
  const [isPaused, setIsPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const tiltTimer = useRef<number | undefined>(undefined);

  const front = count > 0 ? active % count : 0;
  const frontSlide = slides[front];

  const goTo = useCallback(
    (target: number) => {
      if (count < 2 || phase === 'tilt' || target === front) return;
      if (reducedMotion) {
        setActive(target);
        return;
      }
      setPhase('tilt');
      tiltTimer.current = window.setTimeout(() => {
        setActive(target);
        setPhase('rest');
      }, TILT_MS);
    },
    [count, phase, front, reducedMotion],
  );

  // Auto-rotate; paused while the pointer or keyboard focus is on the stack, and off entirely
  // for reduced motion (the dots still switch cards).
  useEffect(() => {
    if (count < 2 || isPaused || reducedMotion || phase === 'tilt') return;
    const timer = window.setTimeout(() => goTo((front + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [count, isPaused, reducedMotion, phase, front, goTo]);

  useEffect(() => () => window.clearTimeout(tiltTimer.current), []);

  if (count === 0) return null;

  return (
    <div
      className="relative isolate h-[232px]"
      role="region"
      aria-roledescription="carousel"
      aria-label="Notifications"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsPaused(false);
      }}
    >
      {/* One persistent live region. It only announces while rotation is paused (the user is
          interacting), so auto-rotation doesn't interrupt screen readers every few seconds. */}
      <p
        className="sr-only"
        aria-live={isPaused || reducedMotion ? 'polite' : 'off'}
        aria-atomic="true"
      >
        {frontSlide?.text ?? ''}
      </p>

      {slides.slice(0, count).map((slide, index) => {
        const depth = (index - front + count) % count;
        const pose = poseAt(depth, phase);
        const isFront = depth === 0;
        const isLeaving = isFront && phase === 'tilt';

        const style: CSSProperties = {
          zIndex: 30 - depth * 10,
          transform: `translate3d(${pose.x}%, ${pose.y}%, 0) rotate(${pose.rotate}deg) scale(${pose.scale})`,
          transition: reducedMotion
            ? 'none'
            : phase === 'tilt'
              ? `transform ${TILT_MS}ms ${EASE_TILT}, background-color ${TILT_MS}ms ${EASE_TILT}`
              : `transform ${SETTLE_MS}ms ${EASE_SETTLE}, background-color ${SETTLE_MS}ms ${EASE_SETTLE}`,
          backgroundColor: isFront ? '#0B1A2B' : '#11253B',
        };

        return (
          <article
            key={slide.id}
            aria-hidden={!isFront}
            inert={!isFront}
            aria-roledescription="slide"
            aria-label={`Notification ${index + 1} of ${count}`}
            style={style}
            className={cn(
              'absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border p-5 will-change-transform',
              isFront
                ? 'border-white/10 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]'
                : 'border-white/[0.06]',
            )}
          >
            {/* Front-card sheen: deep navy fading to black in the bottom-right corner. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-500"
              style={{
                opacity: isFront ? 1 : 0,
                background:
                  'radial-gradient(90% 80% at 100% 100%, #000 0%, transparent 60%), linear-gradient(165deg, #0F2439 0%, #0A1828 55%, #050C16 100%)',
              }}
            />

            <div
              className="relative flex h-full flex-col transition-opacity"
              style={{
                opacity: pose.content,
                transitionDuration: `${isLeaving ? TILT_MS : SETTLE_MS}ms`,
              }}
            >
              <div className="flex items-center justify-between text-[15px]">
                <span className="flex items-center gap-2 text-white">
                  <BellIcon /> Notification
                </span>
                {slide.onView && (
                  <button
                    type="button"
                    onClick={slide.onView}
                    className="inline-flex items-center gap-1 font-medium text-brand-light hover:text-[#84CAFF]"
                  >
                    View <ChevronRightIcon size={18} />
                  </button>
                )}
              </div>

              <p className="mt-7 line-clamp-3 text-lg leading-7 text-white">{slide.text}</p>

              {count > 1 && (
                <div className="mt-auto flex justify-center gap-1 pt-4">
                  {slides.slice(0, count).map((dot, dotIndex) => (
                    <button
                      key={dot.id}
                      type="button"
                      aria-label={`Show notification ${dotIndex + 1}`}
                      aria-current={dotIndex === index}
                      onClick={() => goTo(dotIndex)}
                      className={cn(
                        'h-1 rounded-full transition-all duration-300',
                        dotIndex === index
                          ? 'w-8 bg-brand-light'
                          : 'w-2 bg-white/20 hover:bg-white/40',
                      )}
                    />
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
