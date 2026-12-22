'use client';
import { useEffect, useRef } from 'react';
export type Node = { label: string; color: string; active?: boolean };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** The NEXUSFERA sphere: named nodes joined to their neighbours. Active nodes light up and pulse. */
export function Sphere({ nodes, labels = false, className, filler = 0 }: { nodes: Node[]; labels?: boolean; className?: string; filler?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(nodes); live.current = nodes;
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = live.current.length + filler, step = Math.max(1, Math.floor(n / live.current.length));
    const pts = Array.from({ length: n }, (_, i) => { const y = 1 - (2 * (i + .5)) / n, r = Math.sqrt(1 - y * y), a = i * GOLDEN; return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, named: i % step === 0 && i / step < live.current.length ? i / step : -1 }; });
    const links: [number, number][] = [];
    pts.forEach((p, i) => pts.map((o, j) => [j, (p.x - o.x) ** 2 + (p.y - o.y) ** 2 + (p.z - o.z) ** 2] as const).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([j]) => { if (!links.some(([a, b]) => (a === j && b === i) || (a === i && b === j))) links.push([i, j]); }));
    let raf = 0, size = 0;
    const fit = () => { size = cv.clientWidth; const d = Math.min(devicePixelRatio, 2); cv.width = cv.height = size * d; g.setTransform(d, 0, 0, d, 0, 0); };
    const draw = (ms: number) => {
      const a = still ? .5 : ms / 14000, tilt = .38, R = size * (labels ? .4 : .42), c = size / 2;
      const css = getComputedStyle(cv), color = (s: string) => s.replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim());
      g.clearRect(0, 0, size, size);
      const at = pts.map((p) => { const x = p.x * Math.cos(a) + p.z * Math.sin(a), z = p.z * Math.cos(a) - p.x * Math.sin(a); return { x: c + x * R, y: c + (p.y * Math.cos(tilt) - z * Math.sin(tilt)) * R, z: z * Math.cos(tilt) + p.y * Math.sin(tilt), named: p.named }; });
      g.strokeStyle = color('var(--mute)');
      for (const [i, j] of links) { const z = (at[i].z + at[j].z) / 2; g.globalAlpha = .1 + (z + 1) * .2; g.lineWidth = Math.max(.6, size / 900); g.beginPath(); g.moveTo(at[i].x, at[i].y); g.lineTo(at[j].x, at[j].y); g.stroke(); }
      for (const p of [...at].sort((a, b) => a.z - b.z)) {
        const node = live.current[p.named], depth = (p.z + 1) / 2;
        const r = (node ? size / (labels ? 62 : 15) : size / 190) * (.55 + depth * .6) * (node?.active && !still ? 1.25 + Math.sin(ms / 220) * .2 : 1);
        g.globalAlpha = node ? (node.active === false ? .28 : .35 + depth * .65) : .15 + depth * .5;
        g.fillStyle = color(node?.color ?? 'var(--mute)'); g.beginPath(); g.arc(p.x, p.y, Math.max(r, .5), 0, 7); g.fill();
        if (node && labels && depth > .55) { g.globalAlpha = (depth - .55) * 2.1; g.fillStyle = color('var(--ink)'); g.font = `500 ${Math.max(11, size / 58)}px 'Lexend Variable', sans-serif`; g.fillText(node.label, p.x + r + 7, p.y + size / 180); }
      }
      g.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(() => { fit(); if (still) draw(0); }); ro.observe(cv); fit();
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(draw); }); io.observe(cv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [filler, labels, nodes.length]);
  return <canvas ref={ref} className={className} aria-hidden="true" style={className ? undefined : { width: '100%', aspectRatio: 1 }} />;
}
