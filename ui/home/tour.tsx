import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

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

const PAD = 6;
const CARD_W = 300;

function measure(target: string): Box | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top + scrollY - PAD, left: r.left + scrollX - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

export function Tour({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = step === TOUR_STEPS.length - 1;

  const place = useCallback(() => setBox(measure(TOUR_STEPS[step].target)), [step]);

  useLayoutEffect(() => {
    place();
    const id = setTimeout(place, 450); // after entrance animations settle
    addEventListener('resize', place);
    return () => {
      clearTimeout(id);
      removeEventListener('resize', place);
    };
  }, [place]);

  useEffect(() => nextRef.current?.focus(), [step]);

  const next = () => (last ? onClose() : setStep((s) => s + 1));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft' && step > 0) setStep((s) => s - 1);
  };

  const docW = document.documentElement.clientWidth;
  const docH = Math.max(document.documentElement.scrollHeight, innerHeight);
  const roomAbove = !!box && box.top > 180;
  const below = !box || ((!TOUR_STEPS[step].above || !roomAbove) && box.top + box.height + 170 < docH) || !roomAbove;
  const cardTop = box ? (below ? box.top + box.height + 12 : box.top - 12) : 120;
  const cardLeft = box ? Math.min(Math.max(16, box.left + box.width / 2 - CARD_W / 2), docW - CARD_W - 16) : docW / 2 - CARD_W / 2;

  return (
    <div className="tour" style={{ height: docH }} onKeyDown={onKey}>
      <div className="tour-catch" onClick={(e) => e.stopPropagation()} />
      {box && <div className="tour-spot" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />}
      <div
        className={`tour-card ${below ? '' : 'is-above'}`}
        style={{ top: cardTop, left: cardLeft, width: CARD_W }}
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
    </div>
  );
}
