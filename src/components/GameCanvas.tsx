import { useEffect, useRef, type MutableRefObject } from 'react';
import { Renderer, type ViewState } from '../renderer';
import type { Simulation } from '../simulation';

interface Props {
  simRef: MutableRefObject<Simulation>;
  viewRef: MutableRefObject<ViewState>;
  rendererRef: MutableRefObject<Renderer | null>;
  rateRef: MutableRefObject<number>;
  interactive: boolean;
  onSelect: (id: number | null) => void;
  onDragCrew: (id: number, e: PointerEvent) => void;
}

/** Owns the frame loop plus pan, pinch, wheel and tap. */
export function GameCanvas({ simRef, viewRef, rendererRef, rateRef, interactive, onSelect, onDragCrew }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onSelect, onDragCrew, interactive });
  cb.current = { onSelect, onDragCrew, interactive };

  useEffect(() => {
    const canvas = ref.current!;
    const renderer = new Renderer(canvas);
    rendererRef.current = renderer;
    const fit = () => renderer.resize(canvas.clientWidth, canvas.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    // The static store art (wall signs and floor lettering) is painted once into an offscreen
    // cache. If that happens before the Korean web font is ready, the canvas falls back to a
    // font without Hangul glyphs and the signs keep those boxes. Repaint when fonts arrive.
    const repaint = () => renderer.invalidateArt();
    const fonts = document.fonts;
    fonts?.ready.then(repaint).catch(() => {});
    fonts?.addEventListener?.('loadingdone', repaint);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      simRef.current.update(dt * rateRef.current);
      renderer.draw(simRef.current, viewRef.current, dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    let crewDown: number | null = null;
    const local = (e: PointerEvent | WheelEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

    const down = (e: PointerEvent) => {
      if (!cb.current.interactive) return;
      const p = local(e);
      pts.set(e.pointerId, p);
      moved = 0;
      crewDown = null;
      if (pts.size === 1) {
        const h = renderer.hit(simRef.current, p.x, p.y);
        if (h.kind === 'crew') crewDown = h.id;
      } else pinch = 0;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      const prev = pts.get(e.pointerId);
      if (!prev) {
        if (cb.current.interactive && e.pointerType === 'mouse') canvas.style.cursor = renderer.hit(simRef.current, p.x, p.y).kind === 'ground' ? 'grab' : 'pointer';
        return;
      }
      if (pts.size === 2) {
        pts.set(e.pointerId, p);
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) renderer.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
        pinch = d;
        moved = 99;
        return;
      }
      moved += Math.hypot(p.x - prev.x, p.y - prev.y);
      if (crewDown !== null) {
        if (moved > 8) {
          const id = crewDown;
          crewDown = null;
          pts.clear();
          canvas.releasePointerCapture(e.pointerId);
          cb.current.onDragCrew(id, e);
        } else pts.set(e.pointerId, p);
        return;
      }
      if (moved > 5) { renderer.pan(p.x - prev.x, p.y - prev.y); canvas.style.cursor = 'grabbing'; }
      pts.set(e.pointerId, p);
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      canvas.style.cursor = 'grab';
      pinch = 0;
      crewDown = null;
      if (moved > 8 || e.type === 'pointercancel') return;
      const p = local(e);
      const sim = simRef.current;
      const h = renderer.hit(sim, p.x, p.y);
      if (h.kind === 'event') { const c = sim.actOnEvent(h.id); if (c) cb.current.onSelect(c.id); }
      else if (h.kind === 'crew') cb.current.onSelect(h.id);
      else if (h.kind === 'stray') sim.grabStray(h.index);
      else if (h.kind === 'customer') sim.greet(h.id);
      else cb.current.onSelect(null);
    };
    const wheel = (e: WheelEvent) => {
      if (!cb.current.interactive) return;
      e.preventDefault();
      const p = local(e);
      renderer.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0014));
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      fonts?.removeEventListener?.('loadingdone', repaint);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      rendererRef.current = null;
    };
  }, [simRef, viewRef, rendererRef, rateRef]);

  return <canvas ref={ref} className="floor" data-floor="1" aria-label="매장 화면" />;
}
