import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { cn } from '@renderer/lib/utils';

export interface LiquidToggleOption {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  ttl: number;
}

interface MotionState {
  started: boolean;
  /** Current pill rect, relative to the toggle container (physical pixels, works in RTL too). */
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  tx: number;
  ty: number;
  tw: number;
  th: number;
  dir: 1 | -1;
  boundsWidth: number;
  particles: Particle[];
  raf: number;
  last: number;
}

const DROP_COUNT = 4;
const PARTICLE_COUNT = 6;
const MAX_DT = 1 / 30;
/** Spring constants: a quick, slightly under-damped pull (ω ≈ 13.5 rad/s, ζ ≈ 0.8). */
const POSITION_K = 180;
const POSITION_C = 22;
const SIZE_K = 220;
const SIZE_C = 24;
const BURST_SIZE = 5;

function createMotion(): MotionState {
  return {
    started: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0,
    tx: 0,
    ty: 0,
    tw: 0,
    th: 0,
    dir: 1,
    boundsWidth: 0,
    particles: [],
    raf: 0,
    last: 0,
  };
}

function sameRects(a: Record<string, Rect>, b: Record<string, Rect>): boolean {
  const keys = Object.keys(b);
  if (Object.keys(a).length !== keys.length) return false;
  return keys.every((key) => {
    const p = a[key];
    const n = b[key];
    return (
      !!p &&
      Math.abs(p.left - n.left) < 0.5 &&
      Math.abs(p.top - n.top) < 0.5 &&
      Math.abs(p.width - n.width) < 0.5 &&
      Math.abs(p.height - n.height) < 0.5
    );
  });
}

/**
 * A segmented control with a liquid, gooey pill indicator: switching stretches the black pill in the
 * direction of travel, sends droplets and directional particles ahead of it, and lets them merge into
 * the new tab through an SVG goo filter (blur + alpha threshold) driven by spring physics.
 */
export function LiquidToggle({
  options,
  value,
  onChange,
  ariaLabel,
  testIdPrefix,
  className,
}: {
  options: LiquidToggleOption[];
  /** Selected option id, or null when nothing is selected (e.g. a settings page is open). */
  value: string | null;
  onChange: (id: string) => void;
  ariaLabel: string;
  testIdPrefix: string;
  className?: string;
}) {
  const rawId = useId();
  const filterId = `liquid-goo-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const blobRef = useRef<HTMLDivElement>(null);
  const dropRefs = useRef<Array<HTMLDivElement | null>>([]);
  const particleRefs = useRef<Array<HTMLDivElement | null>>([]);
  const motionRef = useRef<MotionState | null>(null);
  if (!motionRef.current) motionRef.current = createMotion();

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const valueRef = useRef(value);
  valueRef.current = value;
  const rectsRef = useRef<Record<string, Rect>>({});

  const [rects, setRects] = useState<Record<string, Rect>>({});
  const [hovered, setHovered] = useState<string | null>(null);

  const apply = useCallback(() => {
    const m = motionRef.current;
    if (!m) return;

    // Speed stretches the pill along its direction of travel and squeezes its height a little,
    // like a drop of liquid being pulled toward the next tab.
    const speed = Math.abs(m.vx);
    const sp = Math.min(1, speed / 380);
    const stretch = Math.min(34, speed * 0.055);
    const width = Math.max(0, m.w + stretch);
    const height = Math.max(0, m.h * (1 - Math.min(0.1, stretch / 420)));
    let originX = m.dir > 0 ? m.x : m.x - stretch;
    originX = Math.max(0, Math.min(originX, Math.max(0, m.boundsWidth - width)));
    const top = m.y + (m.h - height) / 2;

    const blob = blobRef.current;
    if (blob) {
      blob.style.width = `${width}px`;
      blob.style.height = `${height}px`;
      blob.style.transform = `translate3d(${originX}px, ${top}px, 0)`;
    }

    // A label turns light exactly while the black liquid is under it; in dark mode the pill is
    // white and the covered label turns black (both come from --liquid-ink). The rest stay gray.
    const selected = valueRef.current;
    for (const option of optionsRef.current) {
      const el = tabRefs.current.get(option.id);
      const r = rectsRef.current[option.id];
      if (!el || !r) continue;
      const center = r.left + r.width / 2;
      const lit = selected !== null && width > 0 && center >= originX && center <= originX + width;
      el.style.color = lit ? 'var(--liquid-ink)' : '';
    }

    // Droplets: a small detached bead ahead of the leading edge and a tail behind; they merge with
    // the pill through the goo filter while moving and vanish when it settles. All of them stay
    // inside the bar (the liquid layer clips them), like the reference interaction.
    const cx = originX + width / 2;
    const cy = top + height / 2;
    const wobble = sp * 1.3;
    const t = m.last / 1000;
    const leadRadius = 4 * sp;
    const leadX = cx + m.dir * (width / 2 + 8 + 24 * sp);
    const maxLeadX = Math.max(leadRadius + 4, m.boundsWidth - leadRadius - 4);
    const clampedLeadX = Math.min(maxLeadX, Math.max(leadRadius + 4, leadX));
    const drops = [
      { x: cx + m.dir * (width / 2 + 2 + 9 * sp), y: cy + Math.sin(t * 21) * wobble, r: 7 * sp },
      // The leading bead rides far enough ahead to stay a separate drop until it is caught up.
      { x: clampedLeadX, y: cy - Math.cos(t * 17) * wobble, r: leadRadius },
      { x: cx - m.dir * (width / 2 + 1 + 8 * sp), y: cy + Math.cos(t * 19) * wobble, r: 7 * sp },
      { x: cx - m.dir * (width / 2 + 4 + 15 * sp), y: cy - Math.sin(t * 23) * wobble, r: 4.5 * sp },
    ];
    for (let i = 0; i < DROP_COUNT; i += 1) {
      const el = dropRefs.current[i];
      if (!el) continue;
      const d = drops[i];
      const r = d.r < 0.4 ? 0 : d.r;
      el.style.width = `${r * 2}px`;
      el.style.height = `${r * 2}px`;
      el.style.transform = `translate3d(${d.x - r}px, ${d.y - r}px, 0)`;
    }

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const el = particleRefs.current[i];
      if (!el) continue;
      const p = m.particles[i];
      if (!p) {
        el.style.width = '0px';
        el.style.height = '0px';
        continue;
      }
      const life = 1 - p.life / p.ttl;
      const r = Math.max(0, p.r * life);
      el.style.width = `${r * 2}px`;
      el.style.height = `${r * 2}px`;
      el.style.transform = `translate3d(${p.x - r}px, ${p.y - r}px, 0)`;
    }
  }, []);

  const tick = useCallback(
    (now: number) => {
      const m = motionRef.current;
      if (!m) return;
      const dt = Math.min(MAX_DT, Math.max(0.001, (now - m.last) / 1000));
      m.last = now;

      m.vx += ((m.tx - m.x) * POSITION_K - m.vx * POSITION_C) * dt;
      m.x += m.vx * dt;
      m.vy += ((m.ty - m.y) * POSITION_K - m.vy * POSITION_C) * dt;
      m.y += m.vy * dt;
      m.vw += ((m.tw - m.w) * SIZE_K - m.vw * SIZE_C) * dt;
      m.w += m.vw * dt;
      m.vh += ((m.th - m.h) * SIZE_K - m.vh * SIZE_C) * dt;
      m.h += m.vh * dt;
      if (Math.abs(m.vx) > 30) m.dir = m.vx > 0 ? 1 : -1;

      if (m.particles.length > 0) {
        for (const p of m.particles) {
          p.life += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 30 * dt;
          p.vx *= Math.max(0, 1 - 1.4 * dt);
        }
        m.particles = m.particles.filter((p) => p.life < p.ttl);
      }

      apply();

      const settled =
        Math.abs(m.tx - m.x) < 0.25 &&
        Math.abs(m.vx) < 1.5 &&
        Math.abs(m.ty - m.y) < 0.25 &&
        Math.abs(m.vy) < 1.5 &&
        Math.abs(m.tw - m.w) < 0.25 &&
        Math.abs(m.vw) < 1.5 &&
        Math.abs(m.th - m.h) < 0.25 &&
        Math.abs(m.vh) < 1.5 &&
        m.particles.length === 0;
      if (settled) {
        m.x = m.tx;
        m.y = m.ty;
        m.w = m.tw;
        m.h = m.th;
        m.vx = 0;
        m.vy = 0;
        m.vw = 0;
        m.vh = 0;
        m.raf = 0;
        apply();
        return;
      }
      m.raf = window.requestAnimationFrame(tick);
    },
    [apply],
  );

  const wake = useCallback(() => {
    const m = motionRef.current;
    if (!m || m.raf) return;
    if (typeof window.requestAnimationFrame !== 'function') {
      m.x = m.tx;
      m.y = m.ty;
      m.w = m.tw;
      m.h = m.th;
      m.particles = [];
      apply();
      return;
    }
    m.last = performance.now();
    m.raf = window.requestAnimationFrame(tick);
  }, [apply, tick]);

  const measure = useCallback((id: string): Rect | null => {
    const container = containerRef.current;
    const tab = tabRefs.current.get(id);
    if (!container || !tab) return null;
    const c = container.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    return { left: r.left - c.left, top: r.top - c.top, width: r.width, height: r.height };
  }, []);

  const snapTo = useCallback(
    (target: Rect) => {
      const m = motionRef.current;
      if (!m) return;
      if (m.raf) {
        window.cancelAnimationFrame(m.raf);
        m.raf = 0;
      }
      m.tx = m.x = target.left;
      m.ty = m.y = target.top;
      m.tw = m.w = target.width;
      m.th = m.h = target.height;
      m.vx = 0;
      m.vy = 0;
      m.vw = 0;
      m.vh = 0;
      m.particles = [];
      m.started = true;
      apply();
    },
    [apply],
  );

  const spawnParticles = useCallback((m: MotionState) => {
    const cy = m.y + m.h / 2;
    const startX = m.dir > 0 ? m.x + m.w * 0.4 : m.x + m.w * 0.6;
    for (let i = 0; i < BURST_SIZE; i += 1) {
      const spread = (Math.random() - 0.5) * m.h * 0.5;
      m.particles.push({
        x: startX + (Math.random() - 0.5) * m.w * 0.3,
        y: cy + spread * 0.6,
        vx: m.dir * (70 + Math.random() * 150),
        vy: spread * 1.1,
        r: 3.5 + Math.random() * 2,
        life: 0,
        ttl: 0.28 + Math.random() * 0.24,
      });
    }
    if (m.particles.length > PARTICLE_COUNT) m.particles = m.particles.slice(-PARTICLE_COUNT);
  }, []);

  const signature = options.map((o) => `${o.id}:${o.label}`).join('|');
  const prevValueRef = useRef<string | null>(null);
  const prevSignatureRef = useRef('');

  useLayoutEffect(() => {
    const m = motionRef.current;
    if (!m) return;
    const container = containerRef.current;
    if (container) m.boundsWidth = container.getBoundingClientRect().width;

    const opts = optionsRef.current;
    const nextRects: Record<string, Rect> = {};
    for (const o of opts) {
      const r = measure(o.id);
      if (r) nextRects[o.id] = r;
    }
    rectsRef.current = nextRects;
    setRects((prev) => (sameRects(prev, nextRects) ? prev : nextRects));

    if (value === null) {
      // Nothing is selected (a settings page is open): no label is lit by the pill.
      for (const el of tabRefs.current.values()) el.style.color = '';
    }

    const previousValue = prevValueRef.current;
    const valueChanged = previousValue !== value;
    const layoutChanged = prevSignatureRef.current !== signature;
    prevValueRef.current = value;
    prevSignatureRef.current = signature;

    if (value === null) return;
    const target = nextRects[value];
    if (!target) return;

    // First paint, coming back from a hidden state, a label/layout change or reduced motion: place instantly.
    if (!m.started || !valueChanged || layoutChanged || previousValue === null) {
      snapTo(target);
      return;
    }

    const fromCenter = m.x + m.w / 2;
    const toCenter = target.left + target.width / 2;
    if (Math.abs(toCenter - fromCenter) > 1) m.dir = toCenter > fromCenter ? 1 : -1;
    m.tx = target.left;
    m.ty = target.top;
    m.tw = target.width;
    m.th = target.height;
    m.started = true;
    spawnParticles(m);
    wake();
  }, [value, signature, measure, snapTo, spawnParticles, wake]);

  useEffect(() => {
    const onResize = () => {
      const m = motionRef.current;
      const container = containerRef.current;
      if (!m || !container) return;
      m.boundsWidth = container.getBoundingClientRect().width;
      if (value !== null) {
        const target = measure(value);
        if (target) snapTo(target);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [value, measure, snapTo]);

  useEffect(
    () => () => {
      const m = motionRef.current;
      if (m?.raf) window.cancelAnimationFrame(m.raf);
    },
    [],
  );

  const hoverRect = hovered && hovered !== value ? rects[hovered] : null;

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      data-testid={`${testIdPrefix}root`}
      className={cn(
        'relative isolate inline-flex items-center gap-0.5 rounded-full border border-border bg-card p-1 shadow-xs',
        className,
      )}
    >
      <svg aria-hidden focusable="false" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <filter
            id={filterId}
            x="-20%"
            y="-60%"
            width="140%"
            height="220%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="liquid-blur" />
            <feColorMatrix
              in="liquid-blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -8"
              result="liquid-goo"
            />
            <feComposite in="SourceGraphic" in2="liquid-goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {hoverRect && (
        <span
          aria-hidden
          className="pointer-events-none absolute rounded-full bg-muted transition-all duration-200"
          style={{
            left: `${hoverRect.left}px`,
            top: `${hoverRect.top}px`,
            width: `${hoverRect.width}px`,
            height: `${hoverRect.height}px`,
          }}
        />
      )}

      <div
        aria-hidden
        data-testid={`${testIdPrefix}liquid`}
        className={cn(
          'pointer-events-none absolute inset-0 z-10 transition-opacity duration-200',
          value ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div className="absolute inset-0 overflow-hidden rounded-full">
          <div className="absolute inset-0" style={{ filter: `url(#${filterId})` }}>
            <div
              ref={blobRef}
              data-testid={`${testIdPrefix}blob`}
              className="absolute rounded-full bg-zinc-900 dark:bg-zinc-50"
              style={{ left: 0, top: 0 }}
            />
            {Array.from({ length: DROP_COUNT }, (_, i) => (
              <div
                key={`liquid-drop-${i}`}
                ref={(el) => {
                  dropRefs.current[i] = el;
                }}
                className="absolute rounded-full bg-zinc-900 dark:bg-zinc-50"
                style={{ left: 0, top: 0 }}
              />
            ))}
            {Array.from({ length: PARTICLE_COUNT }, (_, i) => (
              <div
                key={`liquid-particle-${i}`}
                ref={(el) => {
                  particleRefs.current[i] = el;
                }}
                className="absolute rounded-full bg-zinc-900 dark:bg-zinc-50"
                style={{ left: 0, top: 0 }}
              />
            ))}
          </div>
        </div>
      </div>

      {options.map((o) => {
        const Icon = o.icon;
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            ref={(el) => {
              if (el) tabRefs.current.set(o.id, el);
              else tabRefs.current.delete(o.id);
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            data-testid={`${testIdPrefix}${o.id}`}
            onClick={() => onChange(o.id)}
            onMouseEnter={() => setHovered(o.id)}
            onMouseLeave={() => setHovered((h) => (h === o.id ? null : h))}
            onFocus={() => setHovered(o.id)}
            onBlur={() => setHovered((h) => (h === o.id ? null : h))}
            className={cn(
              'relative z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium',
              'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
