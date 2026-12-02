"use client";

import { useEffect, useRef } from "react";

interface Vault3DCanvasProps {
  /** Ref containing smoothed 0..1 scroll progress across the scrollytelling stage */
  progressRef: React.MutableRefObject<number>;
  /** Ref containing normalized pointer offset (-0.5..0.5) */
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  /** Whether user has paused ambient motion */
  paused?: boolean;
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  z: number;
  scale: number;
}

interface Shard {
  angle: number;
  radius: number;
  yOffset: number;
  speed: number;
  w: number;
  h: number;
  tilt: number;
  depthPhase: number;
}

function rotatePoint(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = p.x * cy + z1 * sy;
  const z2 = -p.x * sy + z1 * cy;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x3 = x2 * cz - y1 * sz;
  const y3 = x2 * sz + y1 * cz;

  return { x: x3, y: y3, z: z2 };
}

function project(p: Vec3, width: number, height: number, fov: number): Projected {
  const z = p.z + fov;
  const scale = z > 10 ? fov / z : 0.01;
  return {
    x: width * 0.5 + p.x * scale,
    y: height * 0.5 + p.y * scale,
    z: p.z,
    scale,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

const SHIELD_PROFILE: [number, number][] = [
  [0, -138],
  [98, -82],
  [98, -12],
  [76, 62],
  [0, 140],
  [-76, 62],
  [-98, -12],
  [-98, -82],
];

const INNER_SLATE: [number, number][] = [
  [-44, -66],
  [44, -66],
  [44, 58],
  [-44, 58],
];

const SHARDS: Shard[] = Array.from({ length: 16 }, (_, i) => {
  const t = i / 16;
  return {
    angle: t * Math.PI * 2,
    radius: 210 + ((i * 53) % 140),
    yOffset: ((i % 5) - 2) * 52,
    speed: 0.12 + (i % 4) * 0.045,
    w: 24 + (i % 3) * 14,
    h: 32 + (i % 4) * 12,
    tilt: (i % 7) * 0.25 - 0.75,
    depthPhase: i * 0.9,
  };
});

/**
 * Real-time projected 3D wireframe vault monolith, orbital gimbal rings, and floating
 * archival folios synchronized to 5-chapter scroll progress and cursor parallax.
 */
export function Vault3DCanvas({
  progressRef,
  pointerRef,
  paused = false,
  className,
}: Vault3DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    const onMotionChange = () => {
      reducedMotion = motionQuery.matches;
    };
    motionQuery.addEventListener("change", onMotionChange);

    let isDark = document.documentElement.classList.contains("dark");
    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains("dark");
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObs = new ResizeObserver(resize);
    resizeObs.observe(canvas);

    let rafId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const getChapterColor = (p: number): [number, number, number] => {
      // 5 modules: Documents (Cobalt), Wealth (Emerald), Credentials (Brand/Slate), Reminders (Amber), Notes (Teal)
      const darkPalette: [number, number, number][] = [
        [91, 135, 255],
        [16, 185, 129],
        [148, 163, 184],
        [245, 158, 11],
        [20, 184, 166],
      ];
      const lightPalette: [number, number, number][] = [
        [31, 72, 203],
        [4, 120, 87],
        [71, 85, 105],
        [180, 83, 9],
        [13, 148, 136],
      ];
      const pal = isDark ? darkPalette : lightPalette;
      const scaled = Math.max(0, Math.min(4, p * 4));
      const idx = Math.min(3, Math.floor(scaled));
      const localT = scaled - idx;
      return lerpRgb(pal[idx], pal[idx + 1], localT);
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused && !reducedMotion) {
        elapsed += dt;
      }

      const p = Math.max(0, Math.min(1, progressRef.current));
      const ptr = pointerRef.current;

      ctx.clearRect(0, 0, width, height);

      const fov = 780;
      const [r, g, b] = getChapterColor(p);
      const centerX = width * 0.66;
      const centerY = height * 0.5;

      // Orbital camera path across 5 chapters
      const camRx = 0.24 + Math.sin(p * Math.PI * 3.2) * 0.42 + ptr.y * -0.24;
      const camRy = -0.35 + p * Math.PI * 3.6 + elapsed * 0.12 + ptr.x * 0.32;
      const camRz = Math.sin(p * Math.PI * 2) * 0.16;

      const explode = 22 + Math.abs(Math.sin(p * Math.PI * 4)) * 46;
      const scaleFit = Math.min(1.08, Math.max(0.68, Math.min(width, height) / 760));

      const projectAt = (pt: Vec3): Projected => {
        const z = pt.z + fov;
        const scale = z > 10 ? fov / z : 0.01;
        return {
          x: centerX + pt.x * scale,
          y: centerY + pt.y * scale,
          z: pt.z,
          scale,
        };
      };

      // Three concentric 3D orbital gimbal rings
      const ringConfigs = [
        {
          radius: 235 * scaleFit,
          tiltX: 1.05 + p * 0.9,
          tiltY: 0.25 + p * 1.3,
          speed: 0.2,
          dashed: false,
        },
        {
          radius: 292 * scaleFit,
          tiltX: -0.75 + p * 1.1,
          tiltY: -0.45 - p * 1.1,
          speed: -0.14,
          dashed: true,
        },
        {
          radius: 348 * scaleFit,
          tiltX: 0.4 + p * 1.4,
          tiltY: 0.85 + p * 0.7,
          speed: 0.09,
          dashed: false,
        },
      ];

      ringConfigs.forEach((ring, rIdx) => {
        const steps = 64;
        const pts: Projected[] = [];
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2 + elapsed * ring.speed;
          const local: Vec3 = {
            x: Math.cos(theta) * ring.radius,
            y: Math.sin(theta) * ring.radius,
            z: 0,
          };
          const tilted = rotatePoint(local, ring.tiltX, ring.tiltY, 0);
          const world = rotatePoint(tilted, camRx * 0.7, camRy * 0.7, camRz);
          pts.push(projectAt(world));
        }

        ctx.save();
        if (ring.dashed) {
          ctx.setLineDash([4, 8]);
        }
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(isDark ? 0.2 : 0.16) - rIdx * 0.04})`;
        ctx.lineWidth = rIdx === 0 ? 1.25 : 1;
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.restore();
      });

      // Central 3D beveled shield monolith wireframe
      const drawPoly = (
        coords: [number, number][],
        zOffset: number,
        strokeAlpha: number,
        fillAlpha: number,
      ): Projected[] => {
        const projected = coords.map(([x, y]) => {
          const rotated = rotatePoint(
            { x: x * scaleFit, y: y * scaleFit, z: zOffset * scaleFit },
            camRx,
            camRy,
            camRz,
          );
          return projectAt(rotated);
        });

        ctx.beginPath();
        projected.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();

        if (fillAlpha > 0) {
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${fillAlpha})`;
          ctx.fill();
        }
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${strokeAlpha})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();
        return projected;
      };

      const backPts = drawPoly(
        SHIELD_PROFILE,
        -explode,
        isDark ? 0.18 : 0.15,
        isDark ? 0.02 : 0.015,
      );
      const frontPts = drawPoly(
        SHIELD_PROFILE,
        explode,
        isDark ? 0.34 : 0.28,
        isDark ? 0.04 : 0.03,
      );

      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${isDark ? 0.16 : 0.12})`;
      ctx.lineWidth = 0.85;
      for (let i = 0; i < frontPts.length; i++) {
        ctx.beginPath();
        ctx.moveTo(backPts[i].x, backPts[i].y);
        ctx.lineTo(frontPts[i].x, frontPts[i].y);
        ctx.stroke();
      }

      drawPoly(INNER_SLATE, 0, isDark ? 0.42 : 0.32, isDark ? 0.06 : 0.04);

      // Orbiting 3D archival document shards
      SHARDS.forEach((shard) => {
        const theta = shard.angle + elapsed * shard.speed + p * Math.PI * 2;
        const radiusSpread = shard.radius * scaleFit;
        const center: Vec3 = {
          x: Math.cos(theta) * radiusSpread,
          y: shard.yOffset * scaleFit + Math.sin(elapsed * 0.8 + shard.depthPhase) * 12,
          z: Math.sin(theta) * radiusSpread,
        };

        const corners: Vec3[] = [
          { x: -shard.w * 0.5, y: -shard.h * 0.5, z: 0 },
          { x: shard.w * 0.5, y: -shard.h * 0.5, z: 0 },
          { x: shard.w * 0.5, y: shard.h * 0.5, z: 0 },
          { x: -shard.w * 0.5, y: shard.h * 0.5, z: 0 },
        ];

        const projectedCorners = corners.map((c) => {
          const local = rotatePoint(c, shard.tilt, theta + 0.5, shard.tilt * 0.6);
          const shifted = {
            x: center.x + local.x * scaleFit,
            y: center.y + local.y * scaleFit,
            z: center.z + local.z * scaleFit,
          };
          const world = rotatePoint(shifted, camRx * 0.5, camRy * 0.25, 0);
          return project(world, width * 1.32, height, fov);
        });

        const avgZ = projectedCorners.reduce((acc, pt) => acc + pt.z, 0) / 4;
        const depthFade = Math.max(0.06, Math.min(0.32, 0.28 - avgZ / 1000));

        ctx.beginPath();
        projectedCorners.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${depthFade * 0.2})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${depthFade})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      });

      if (!paused && !reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      themeObserver.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [paused, pointerRef, progressRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
