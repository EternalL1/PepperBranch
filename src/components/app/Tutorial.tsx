'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Orchid } from '@/components/Orchid';
import { HOME, isAt, LEVELS, petals, STEPS } from '@/lib/tutorial';
import './tutorial.css';

/*
 * Which step you're on, for this tab only: a reload keeps it, a new tab starts
 * clean. Whether you've met the tutorial is kept for good, so the invitation
 * on Your projects and project pages shows until then.
 */
const STEP = 'vdocs-tutorial-step';
const MET = 'vdocs-tutorial-met';
const CHANGED = 'vdocs-tutorial';

function read(where: 'sessionStorage' | 'localStorage', key: string) {
  try {
    return window[where].getItem(key);
  } catch {
    return null; // Storage can be blocked; then there's no tutorial, and nothing breaks.
  }
}

function setStep(step: number | null) {
  try {
    if (step === null) sessionStorage.removeItem(STEP);
    else sessionStorage.setItem(STEP, String(step));
    localStorage.setItem(MET, '1');
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

/** Whether the tutorial is on the screen. */
export function useInTutorial() {
  return useSyncExternalStore(subscribe, () => read('sessionStorage', STEP), () => null) !== null;
}

/** A full page load, so a replay finds the practice project as it was at the start. */
function start() {
  setStep(0);
  window.location.assign(HOME);
}

export function StartTutorial({ again = false }: { again?: boolean }) {
  return (
    <button className="btn" type="button" onClick={start}>
      {again ? 'Play again' : 'Play the tutorial'}
    </button>
  );
}

/** On Your projects and your project's page, until you've played it or said no: people who join by invite never see the empty page's button. */
export function TutorialInvite() {
  const met = useSyncExternalStore(subscribe, () => read('localStorage', MET), () => '1');
  if (met) return null;
  return (
    <section className="card card-b quest-invite">
      <Orchid size={40} petals={0} />
      <div>
        <h2>New to vDocs?</h2>
        <p>Learn it by using it: five short levels in a practice project.</p>
      </div>
      <div className="btn-row">
        <button className="btn quiet" type="button" onClick={() => setStep(null)}>
          No thanks
        </button>
        <StartTutorial />
      </div>
    </section>
  );
}

/** Next keeps pages you've left in the document, hidden; only what's on screen counts. */
const onScreen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length > 0);

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Brings what to press into view when it's off the screen, or under the bar or the guide's card. */
function reveal(target: HTMLElement, card: HTMLElement | null) {
  // The bar at the top is always on screen.
  if (target.closest('.top')) return;
  const { top, bottom } = target.getBoundingClientRect();
  const phone = window.innerWidth <= 900;
  const floor = window.innerHeight - (phone ? (card?.offsetHeight ?? 0) + 24 : 24);
  if (top < 90 || bottom > floor) window.scrollBy({ top: top - Math.max(100, (floor - (bottom - top)) / 2), behavior: calm() ? 'auto' : 'smooth' });
}

/** The guide: says what to do next, highlights where, and moves on once you've done it. Until then, nothing else on the page works. */
export function Tutorial() {
  const path = usePathname();
  const saved = useSyncExternalStore(subscribe, () => read('sessionStorage', STEP), () => null);
  const index = saved === null ? -1 : Number(saved);
  const step = STEPS[index];
  const card = useRef<HTMLElement>(null);
  // The step on which you last pressed something that's off.
  const [strayed, setStrayed] = useState(-1);

  useEffect(() => {
    if (!step) return;
    if (step.to && isAt(path, step.to)) {
      setStep(index + 1);
      return;
    }
    if (!isAt(path, step.at)) return;

    let marked: HTMLElement | undefined;
    const look = () => {
      if (step.shows && onScreen(step.shows)) {
        setStep(index + 1);
        return;
      }
      const target = onScreen(step.target);
      if (target === marked) return;
      marked?.removeAttribute('data-quest');
      marked = target;
      if (!target) return;
      target.setAttribute('data-quest', '');
      reveal(target, card.current);
    };
    look();
    const watch = new MutationObserver(look);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'data-selected', 'data-flash'] });
    return () => {
      watch.disconnect();
      marked?.removeAttribute('data-quest');
    };
  }, [path, index, step]);

  // Only the highlighted part works, so you can't click your way out of the tutorial by mistake.
  const practising = !!step && path.startsWith(HOME);
  useEffect(() => {
    if (!practising) return;
    const guard = (e: Event) => {
      // What the page does by itself isn't you straying.
      if (!e.isTrusted || !(e.target instanceof Element)) return;
      const control = e.target.closest('a, button, input, textarea, select, label, summary');
      if (!control || card.current?.contains(control)) return;
      // Arrow keys switch tabs without a click.
      if (e instanceof KeyboardEvent && !(e.key.startsWith('Arrow') && control.matches('[role="tab"]'))) return;
      const target = onScreen(step.target);
      if (isAt(path, step.at) && (target?.contains(control) || (step.also && control.closest(step.also)))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setStrayed(index);
      if (target) reveal(target, card.current);
      if (!calm()) card.current?.animate({ transform: ['none', 'scale(1.02)', 'none'] }, { duration: 200, easing: 'ease-out' });
    };
    // Before the page's own handlers. auxclick: the middle button opens links too.
    const kinds = ['click', 'auxclick', 'keydown'];
    kinds.forEach((kind) => window.addEventListener(kind, guard, true));
    return () => kinds.forEach((kind) => window.removeEventListener(kind, guard, true));
  }, [practising, path, index, step]);

  // Left with the browser's own buttons: the way back stays on screen, and your own pages work as usual.
  if (index < 0 || (!step && !path.startsWith(HOME))) return null;
  const finished = !step;
  const lost = step && !isAt(path, step.at) && !(step.to && isAt(path, step.to));
  return (
    <section className="quest" ref={card} aria-label="Tutorial" data-finished={finished || undefined}>
      <Orchid size={finished ? 72 : 44} petals={petals(index)} />
      <div className="quest-text" role="status">
        <p className="meta">{finished ? 'All five levels done' : `Level ${step.level + 1} of ${LEVELS.length}: ${LEVELS[step.level]}`}</p>
        <h2>{finished ? 'You know vDocs now' : step.title}</h2>
        <p>
          {finished
            ? 'Write in a draft, check it, merge it. The same steps work in your own projects.'
            : lost
              ? 'You’ve left this step’s page. Go back to carry on, or press × to leave the tutorial.'
              : step.body}
        </p>
        {strayed === index && !lost && <p className="quest-stray">For now, only the highlighted part works. To leave the tutorial, press ×.</p>}
      </div>
      {lost && (
        <Link className="btn small" href={step.at.endsWith('/') ? `${step.at}carl` : step.at}>
          Take me back
        </Link>
      )}
      {finished ? (
        <div className="btn-row">
          <StartTutorial again />
          <Link className="btn primary" href="/projects" onClick={() => setStep(null)}>
            Go to your projects
          </Link>
        </div>
      ) : (
        <button className="quest-close" type="button" aria-label="Leave the tutorial" title="Leave the tutorial" onClick={() => setStep(null)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </section>
  );
}
