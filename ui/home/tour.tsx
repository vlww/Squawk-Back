import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** First-run tour: three steps, each spotlighting one element marked with data-tour. */
/* The app sits in an iframe that can't scroll Jira's page, so a step low on the
   page puts its card above the target to keep it on screen. */
export const TOUR_STEPS: Array<{ target: string; text: string; above?: boolean }> = [
  { target: 'techlog', text: 'Every squawk your crews log lands in the Tech Log.' },
  { target: 'chronic', text: 'Squawk Back spots the same fault, worded differently.', above: true },
  { target: 'ask', text: 'Ask Squawk Box about any aircraft.' },
];

/*
 * "Seen" is remembered per user in this browser (keyed by account id), so the
 * app stores nothing about people on the server.
 */
const KEY = (accountId: string) => `squawk-back.tour.v1.${accountId || 'anon'}`;
let memory = false; // fallback when storage is blocked: show once per page load

export function tourSeen(accountId: string): boolean {
  try {
    return localStorage.getItem(KEY(accountId)) === '1';
  } catch {
    return memory;
  }
}

export function markTourSeen(accountId: string): void {
  memory = true;
  try {
    localStorage.setItem(KEY(accountId), '1');
  } catch {
    // storage blocked: the in-memory flag still stops a repeat on this load
  }
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6; // spotlight padding around the target
const CARD_W = 300;
const GAP = 12; // between target and card
const EDGE = 16; // card margin from the page edges

/*
 * Coordinates are document coordinates (viewport rect + scroll). The tour is
 * portalled into <body> so its containing block is the document origin too;
 * inside .home it picked up the centred max-width wrapper and drew offset.
 */
function measure(target: string): Box | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top + scrollY - PAD, left: r.left + scrollX - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

const same = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** Card position: centred on the target, right-aligned to it near the right edge, always fully on the page. */
function placeCard(box: Box | null, card: { w: number; h: number }, preferAbove: boolean, docW: number, docH: number) {
  const w = card.w;
  const h = card.h;
  if (!box) return { top: Math.max(EDGE, Math.min(120, docH - h - EDGE)), left: Math.max(EDGE, (docW - w) / 2), below: true };

  const roomAbove = box.top - GAP - h >= EDGE;
  const roomBelow = box.top + box.height + GAP + h <= docH - EDGE;
  const below = preferAbove ? !roomAbove : roomBelow || !roomAbove;
  const rawTop = below ? box.top + box.height + GAP : box.top - GAP - h;
  const top = Math.max(EDGE, Math.min(rawTop, docH - h - EDGE));

  const centred = box.left + box.width / 2 - w / 2;
  const right = box.left + box.width; // right edge of the spotlight
  const rawLeft = centred + w > docW - EDGE ? right - w : centred;
  const left = Math.max(EDGE, Math.min(rawLeft, docW - w - EDGE));
  return { top, left, below };
}

export function Tour({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ w: CARD_W, h: 150 });
  const [, setPage] = useState(0); // bumped on resize so page size is re-read
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const last = step === TOUR_STEPS.length - 1;

  const place = useCallback(() => {
    const b = measure(TOUR_STEPS[step].target);
    setBox((prev) => (same(prev, b) ? prev : b));
  }, [step]);

  // Re-measure until the layout settles: now, every frame until the target stops
  // moving (the heat map animates in), after web fonts load, and on any resize.
  useLayoutEffect(() => {
    place();
    let alive = true;
    let raf = 0;
    let prev: Box | null = null;
    let still = 0;
    const started = performance.now();
    const tick = () => {
      if (!alive) return;
      const b = measure(TOUR_STEPS[step].target);
      still = same(prev, b) ? still + 1 : 0;
      prev = b;
      place();
      if (still < 10 && performance.now() - started < 3000) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    document.fonts?.ready.then(() => alive && place());
    const onResize = () => {
      place();
      setPage((n) => n + 1);
    };
    addEventListener('resize', onResize);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
    const el = document.querySelector(`[data-tour="${TOUR_STEPS[step].target}"]`);
    if (ro) {
      ro.observe(document.documentElement);
      if (el) ro.observe(el);
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [place, step]);

  // The card's real size (border-box), so clamping uses what is actually drawn.
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setCard((c) => (c.w === w && c.h === h ? c : { w, h }));
  });

  useEffect(() => nextRef.current?.focus(), [step]);

  const next = () => (last ? onClose() : setStep((s) => s + 1));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft' && step > 0) setStep((s) => s - 1);
  };

  const docW = document.documentElement.clientWidth;
  const docH = Math.max(document.documentElement.scrollHeight, innerHeight);
  const pos = placeCard(box, card, !!TOUR_STEPS[step].above, docW, docH);

  return createPortal(
    <div className="tour" style={{ height: docH }} onKeyDown={onKey}>
      <div className="tour-catch" onClick={(e) => e.stopPropagation()} />
      {box && <div className="tour-spot" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />}
      <div
        ref={cardRef}
        className={`tour-card ${pos.below ? '' : 'is-above'}`}
        style={{ top: pos.top, left: pos.left, width: Math.min(CARD_W, docW - EDGE * 2) }}
        role="dialog"
        aria-modal="true"
        aria-label={`Tour, step ${step + 1} of ${TOUR_STEPS.length}`}
        key={step}
      >
        <div className="tour-top">
          <span className="label tour-n">
            {step + 1} / {TOUR_STEPS.length}
          </span>
          <span className="tour-dots" aria-hidden>
            {TOUR_STEPS.map((_, i) => (
              <i key={i} className={i === step ? 'is-on' : ''} />
            ))}
          </span>
        </div>
        <p className="tour-text">{TOUR_STEPS[step].text}</p>
        <div className="tour-actions">
          {!last && (
            <button type="button" className="tour-skip" onClick={onClose}>
              Skip
            </button>
          )}
          <button type="button" ref={nextRef} className="tour-next" onClick={next}>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
