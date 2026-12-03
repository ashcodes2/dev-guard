import { useEffect, useRef } from 'react';

interface Node3D {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  status: 'healthy' | 'degraded';
}

const NODES: Node3D[] = [
  { id: 'gateway', label: 'Edge Gateway', x: 0, y: -1.15, z: 0.3, status: 'healthy' },
  { id: 'checkout', label: 'Checkout API', x: 1.45, y: -0.25, z: -0.5, status: 'degraded' },
  { id: 'auth', label: 'Auth Service', x: -1.4, y: -0.2, z: -0.45, status: 'healthy' },
  { id: 'worker', label: 'Agent Worker', x: -0.95, y: 0.95, z: 0.65, status: 'healthy' },
  { id: 'db', label: 'PostgreSQL', x: 0.95, y: 1.0, z: 0.6, status: 'healthy' },
  { id: 'probe', label: 'Probe Engine', x: 0, y: 0.15, z: 1.25, status: 'healthy' },
];

const EDGES: Array<[number, number]> = [
  [0, 1],
  [0, 2],
  [0, 5],
  [1, 4],
  [2, 3],
  [3, 4],
  [5, 1],
  [5, 2],
  [5, 3],
  [5, 4],
];

export function InfrastructureTopology3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frameId = 0;
    let angle = 0.45;
    let pulseT = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const project = (node: Node3D, rotY: number, width: number, height: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const tiltX = 0.28;
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);

      const x1 = node.x * cosY - node.z * sinY;
      const z1 = node.x * sinY + node.z * cosY;
      const y2 = node.y * cosX - z1 * sinX;
      const z2 = node.y * sinX + z1 * cosX;

      const cameraDist = 5.4;
      const scale = Math.min(width, height) * 0.25;
      const perspective = cameraDist / (cameraDist - z2);

      return {
        sx: width * 0.5 + x1 * scale * perspective,
        sy: height * 0.5 + y2 * scale * perspective,
        depth: z2,
        scale: perspective,
      };
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      ctx.clearRect(0, 0, width, height);

      const projected = NODES.map((n) => ({
        node: n,
        ...project(n, angle, width, height),
      }));

      // Subtle 3D floor grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i += 1) {
        const p1 = project({ id: '', label: '', x: i * 0.9, y: 1.55, z: -1.8, status: 'healthy' }, angle, width, height);
        const p2 = project({ id: '', label: '', x: i * 0.9, y: 1.55, z: 1.8, status: 'healthy' }, angle, width, height);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }

      // Edges and signal pulses
      EDGES.forEach(([aIdx, bIdx], idx) => {
        const a = projected[aIdx];
        const b = projected[bIdx];
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        if (!prefersReducedMotion) {
          const t = (pulseT + idx * 0.19) % 1;
          const px = a.sx + (b.sx - a.sx) * t;
          const py = a.sy + (b.sy - a.sy) * t;
          ctx.fillStyle = b.node.status === 'degraded' ? '#F59E0B' : '#FFFFFF';
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Sort back-to-front by depth
      const sorted = [...projected].sort((a, b) => a.depth - b.depth);

      for (const item of sorted) {
        const radius = 15 * item.scale;
        ctx.fillStyle = '#181818';
        ctx.strokeStyle = item.node.status === 'degraded' ? '#F59E0B' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Status dot
        ctx.fillStyle = item.node.status === 'degraded' ? '#F59E0B' : '#10B981';
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, 3 * item.scale, 0, Math.PI * 2);
        ctx.fill();

        // Node label
        ctx.font = '500 11px "Geist Mono Variable", "Geist Mono", monospace';
        ctx.fillStyle = item.depth > 0 ? '#E5E5E5' : '#9B9B9B';
        ctx.textAlign = 'center';
        ctx.fillText(item.node.label, item.sx, item.sy + radius + 14);
      }

      if (!prefersReducedMotion) {
        angle += 0.0028;
        pulseT = (pulseT + 0.006) % 1;
        frameId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.removeEventListener('resize', resize);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div className="relative h-[300px] w-full rounded-2xl border border-[#272727] bg-[#181818] sm:h-[360px]">
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="font-mono caption-5 text-[#9B9B9B]">Service topology (sample)</span>
        <span className="inline-flex items-center gap-1.5 font-mono caption-5 text-[#9B9B9B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
          6 nodes
        </span>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="3D interactive service topology showing Edge Gateway, Checkout API, Auth Service, Agent Worker, PostgreSQL, and Probe Engine"
        className="h-[256px] w-full sm:h-[316px]"
      />
    </div>
  );
}
