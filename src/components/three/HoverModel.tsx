'use client';

import { useEffect, useRef, useState } from 'react';
import type { View } from './engine';
import type { ModelName } from './models';

interface Props {
  model: ModelName;
  label: string;
  /** Still picture shown only when the browser has no WebGL. */
  fallback: string;
  className?: string;
}

/**
 * A 3D model that reacts to the mouse. Three.js loads only when the model is
 * close to the viewport. The nearest [data-model-host] is the hover area.
 */
export default function HoverModel({ model, label, fallback, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'idle' | 'ready' | 'failed'>('idle');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const host = canvas.closest<HTMLElement>('[data-model-host]') ?? canvas;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let view: View | null = null;
    let cancelled = false;

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      view?.point(clamp(((e.clientX - r.left) / r.width) * 2 - 1), clamp(1 - ((e.clientY - r.top) / r.height) * 2));
    };
    const onLeave = () => view?.leave();
    const onFocus = () => { if (host.matches(':focus-visible')) view?.point(0, 0); };
    const resizer = new ResizeObserver(() => view?.resize());

    const loader = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      loader.disconnect();
      import('./engine')
        .then(({ View }) => {
          if (cancelled) return;
          view = new View(canvas, model, still);
          resizer.observe(canvas);
          setState('ready');
        })
        .catch(() => { if (!cancelled) setState('failed'); });
    }, { rootMargin: '400px' });
    loader.observe(canvas);

    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave);
    host.addEventListener('pointercancel', onLeave);
    host.addEventListener('focus', onFocus);
    host.addEventListener('blur', onLeave);
    return () => {
      cancelled = true;
      loader.disconnect();
      resizer.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointercancel', onLeave);
      host.removeEventListener('focus', onFocus);
      host.removeEventListener('blur', onLeave);
      view?.dispose();
    };
  }, [model]);

  return (
    <div className={className} style={{ position: 'relative' }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: state === 'ready' ? 1 : 0, transition: 'opacity 0.5s var(--ease-entrance)' }}
      />
      {state === 'failed' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={fallback} alt={label} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
      )}
    </div>
  );
}
