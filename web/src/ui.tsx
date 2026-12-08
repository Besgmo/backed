// The small pieces every screen shares.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { percent, timeLeft } from './format';
import { FLAME, MARK } from './pass/paint';
import type { Summary } from './types';

export function Mark({ size = 28, color = FLAME }: { size?: number; color?: string }) {
  return (
    <svg width={(size * 44) / 56} height={size} viewBox="0 0 44 56" aria-hidden="true" className="mark">
      <path d={MARK} fill={color} />
    </svg>
  );
}

const ICONS: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 4.4 12.4L20 21m-9-3a7 7 0 0 0 7-7 7 7 0 0 0-7-7',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6 6 18',
  copy: 'M9 9V5h11v11h-4M4 9h11v11H4z',
  out: 'M8 16 17 7m-8 0h8v8',
  share: 'M12 15V4m0 0L8 8m4-4 4 4M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  sun: 'M12 4V2m0 20v-2M4 12H2m20 0h-2M6 6 4.6 4.6m14.8 14.8L18 18M6 18l-1.4 1.4M19.4 4.6 18 6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5Z',
  heart: 'M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9C20 15.4 12 20 12 20Z',
  plus: 'M12 5v14M5 12h14',
  pass: 'M6 3h10a2 2 0 0 1 2 2v4a3 3 0 0 0 0 6v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
  studio: 'M5 20v-6m0-4V4m7 16v-8m0-4V4m7 16v-4m0-4V4M2.8 14h4.4M9.8 8h4.4m2.4 8H21',
  wallet: 'M4 7a2 2 0 0 1 2-2h11v4M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Zm12 7h.5',
};

export function Icon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

interface ButtonProps {
  kind?: 'money' | 'ink' | 'line' | 'soft';
  big?: boolean;
  wide?: boolean;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}

/** A hover cuts the pass notch out of its right edge. */
export function Button({ kind = 'ink', big, wide, href, onClick, disabled, children }: ButtonProps) {
  const cls = `btn btn-${kind}${big ? ' btn-big' : ''}${wide ? ' btn-wide' : ''}`;
  const inner = <span>{children}</span>;
  if (href && !disabled) return <a className={cls} href={href} onClick={onClick}>{inner}</a>;
  return <button type="button" className={cls} onClick={onClick} disabled={disabled}>{inner}</button>;
}

export function Dropdown<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const current = options.findIndex(([v]) => v === value);

  useEffect(() => {
    if (!open) return;
    setAt(Math.max(0, current));
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, current]);

  const choose = (i: number) => {
    onChange(options[i][0]);
    setOpen(false);
  };

  return (
    <div className="dd" ref={root}>
      <button type="button" className="dd-button" aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) setOpen(true);
            else setAt((a) => (a + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
          } else if ((e.key === 'Enter' || e.key === ' ') && open) {
            e.preventDefault();
            choose(at);
          }
        }}>
        <span className="dd-label">{label}</span>
        <span>{options[current]?.[1]}</span>
        <Icon name="down" size={16} />
      </button>
      <ul className={`dd-list${open ? ' open' : ''}`} id={id} role="listbox" aria-label={label}>
        {options.map(([v, text], i) => (
          <li key={v} role="option" aria-selected={v === value} className={i === at ? 'at' : ''}
            onPointerEnter={() => setAt(i)} onClick={() => choose(i)}>
            <span>{text}</span>
            {v === value && <Icon name="check" size={16} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A sum that counts up the first time, and again when it changes. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    const start = performance.now();
    const base = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 1100);
      const v = Math.round(base + (value - base) * (1 - (1 - k) ** 4));
      from.current = v;
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

export function Progress({ raised, matched, goal }: { raised: number; matched: number; goal: number }) {
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setShown(true));
    seen.observe(ref.current!);
    return () => seen.disconnect();
  }, []);
  const own = Math.min(1, raised / goal);
  const added = Math.min(1 - own, matched / goal);
  return (
    <div className="bar" ref={ref} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent({ raised, matched, goal }))}>
      <i style={{ transform: `scaleX(${shown ? own : 0})` }} />
      {added > 0 && <i className="added" style={{ left: `${own * 100}%`, width: `${added * 100}%`, transform: `scaleX(${shown ? 1 : 0})` }} />}
    </div>
  );
}

export const coverSrc = (art: string) => (art.startsWith('https://') ? art : `covers/${art || 'none'}.jpg`);

/** A campaign picture. If none loads, the mark stands in its place. */
export function Cover({ art, shared }: { art: string; shared?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="cover" style={shared ? { viewTransitionName: 'cover' } : undefined}>
      {broken ? <Mark size={72} /> : <img src={coverSrc(art)} alt="" onError={() => setBroken(true)} />}
    </div>
  );
}

export function statusText(c: Summary, now = Date.now() / 1000): string {
  if (c.state === 'funded') return 'Funded';
  if (c.state === 'failed') return 'Not funded';
  if (c.state === 'ended') return 'Closed';
  return timeLeft(c.deadline, now);
}

export function StatePill({ campaign }: { campaign: Summary }) {
  return <span className={`pill state-${campaign.state}`}>{statusText(campaign)}</span>;
}

export function Copy({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="copy" title="Copy"
      onClick={() => void navigator.clipboard?.writeText(value).then(() => (setDone(true), setTimeout(() => setDone(false), 1200)))}>
      <span className="mono">{label ?? value}</span>
      <Icon name={done ? 'check' : 'copy'} size={15} />
    </button>
  );
}

/** Lines of a headline rise from under a mask, once. */
export function Rise({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <span className="rise">
      <span style={{ animationDelay: `${delay}ms` }}>{children}</span>
    </span>
  );
}

/** Fades an element up the first time it is seen. */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setSeen(true);
        o.disconnect();
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal${seen ? ' in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="notice">
      <Mark size={40} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
