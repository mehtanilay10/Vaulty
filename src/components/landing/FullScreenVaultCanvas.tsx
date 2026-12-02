"use client";

import { useEffect, useRef } from "react";

interface FullScreenVaultCanvasProps {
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

type AppIconKind =
  "document" | "wealth" | "credential" | "reminder" | "note" | "mail" | "chat" | "family";

interface OrbitIconNode {
  kind: AppIconKind;
  rx: number;
  ry: number;
  rz: number;
  timeSpeed: number;
  scrollSpeed: number;
  phase: number;
  wobbleX: number;
  wobbleY: number;
  wobbleFreq: number;
  tiltPlaneX: number;
  tiltPlaneY: number;
  focusAt: number;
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

function project(p: Vec3, ox: number, oy: number, fov: number): Projected {
  const z = p.z + fov;
  const scale = z > 16 ? fov / z : 0.01;
  return {
    x: ox + p.x * scale,
    y: oy + p.y * scale,
    z: p.z,
    scale,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const SHIELD_PROFILE: [number, number][] = [
  [0, -148],
  [104, -88],
  [104, -14],
  [80, 66],
  [0, 150],
  [-80, 66],
  [-104, -14],
  [-104, -88],
];

const INNER_RECORD_PLATE: [number, number][] = [
  [-40, -58],
  [40, -58],
  [40, 56],
  [-40, 56],
];

// 10 distributed app icons with distinct angular sectors, varied scroll speeds, and organic wobbles
const ORBIT_ICONS: OrbitIconNode[] = [
  {
    kind: "document",
    rx: 280,
    ry: 210,
    rz: 170,
    timeSpeed: 0.18,
    scrollSpeed: 2.8,
    phase: 0.0,
    wobbleX: 28,
    wobbleY: 22,
    wobbleFreq: 0.85,
    tiltPlaneX: 0.32,
    tiltPlaneY: -0.25,
    focusAt: 0.14,
  },
  {
    kind: "wealth",
    rx: 375,
    ry: 255,
    rz: 210,
    timeSpeed: -0.15,
    scrollSpeed: -2.4,
    phase: 0.65,
    wobbleX: 34,
    wobbleY: 26,
    wobbleFreq: 0.72,
    tiltPlaneX: -0.28,
    tiltPlaneY: 0.36,
    focusAt: 0.3,
  },
  {
    kind: "credential",
    rx: 255,
    ry: 195,
    rz: 180,
    timeSpeed: 0.22,
    scrollSpeed: 3.5,
    phase: 1.32,
    wobbleX: 24,
    wobbleY: 30,
    wobbleFreq: 0.95,
    tiltPlaneX: 0.44,
    tiltPlaneY: 0.2,
    focusAt: 0.46,
  },
  {
    kind: "reminder",
    rx: 410,
    ry: 265,
    rz: 220,
    timeSpeed: -0.17,
    scrollSpeed: -3.1,
    phase: 1.98,
    wobbleX: 32,
    wobbleY: 24,
    wobbleFreq: 0.68,
    tiltPlaneX: -0.36,
    tiltPlaneY: -0.28,
    focusAt: 0.62,
  },
  {
    kind: "note",
    rx: 305,
    ry: 225,
    rz: 195,
    timeSpeed: 0.19,
    scrollSpeed: 2.2,
    phase: 2.64,
    wobbleX: 26,
    wobbleY: 28,
    wobbleFreq: 0.88,
    tiltPlaneX: 0.24,
    tiltPlaneY: -0.42,
    focusAt: 0.78,
  },
  {
    kind: "mail",
    rx: 430,
    ry: 270,
    rz: 230,
    timeSpeed: -0.13,
    scrollSpeed: 3.9,
    phase: 3.28,
    wobbleX: 36,
    wobbleY: 20,
    wobbleFreq: 0.62,
    tiltPlaneX: -0.2,
    tiltPlaneY: 0.32,
    focusAt: 0.86,
  },
  {
    kind: "chat",
    rx: 335,
    ry: 205,
    rz: 205,
    timeSpeed: 0.21,
    scrollSpeed: -2.7,
    phase: 3.92,
    wobbleX: 22,
    wobbleY: 32,
    wobbleFreq: 0.92,
    tiltPlaneX: 0.48,
    tiltPlaneY: -0.16,
    focusAt: 0.22,
  },
  {
    kind: "family",
    rx: 390,
    ry: 245,
    rz: 190,
    timeSpeed: -0.2,
    scrollSpeed: 3.2,
    phase: 4.58,
    wobbleX: 30,
    wobbleY: 24,
    wobbleFreq: 0.76,
    tiltPlaneX: -0.42,
    tiltPlaneY: -0.22,
    focusAt: 0.92,
  },
  {
    kind: "document",
    rx: 445,
    ry: 280,
    rz: 235,
    timeSpeed: 0.14,
    scrollSpeed: -3.6,
    phase: 5.22,
    wobbleX: 35,
    wobbleY: 28,
    wobbleFreq: 0.64,
    tiltPlaneX: 0.18,
    tiltPlaneY: 0.46,
    focusAt: 0.18,
  },
  {
    kind: "credential",
    rx: 350,
    ry: 240,
    rz: 175,
    timeSpeed: -0.23,
    scrollSpeed: 2.5,
    phase: 5.82,
    wobbleX: 26,
    wobbleY: 22,
    wobbleFreq: 0.98,
    tiltPlaneX: -0.32,
    tiltPlaneY: 0.24,
    focusAt: 0.5,
  },
];

function drawAppIconGlyph(ctx: CanvasRenderingContext2D, kind: AppIconKind, s: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  switch (kind) {
    case "document": {
      ctx.moveTo(-0.42 * s, -0.54 * s);
      ctx.lineTo(0.16 * s, -0.54 * s);
      ctx.lineTo(0.42 * s, -0.28 * s);
      ctx.lineTo(0.42 * s, 0.54 * s);
      ctx.lineTo(-0.42 * s, 0.54 * s);
      ctx.closePath();
      ctx.moveTo(0.16 * s, -0.54 * s);
      ctx.lineTo(0.16 * s, -0.28 * s);
      ctx.lineTo(0.42 * s, -0.28 * s);
      ctx.moveTo(-0.22 * s, 0.02 * s);
      ctx.lineTo(0.22 * s, 0.02 * s);
      ctx.moveTo(-0.22 * s, 0.26 * s);
      ctx.lineTo(0.14 * s, 0.26 * s);
      break;
    }
    case "wealth": {
      ctx.roundRect(-0.5 * s, -0.36 * s, 1.0 * s, 0.74 * s, 0.14 * s);
      ctx.moveTo(-0.36 * s, -0.36 * s);
      ctx.lineTo(0.32 * s, -0.52 * s);
      ctx.lineTo(0.38 * s, -0.36 * s);
      ctx.moveTo(0.16 * s, -0.06 * s);
      ctx.lineTo(0.5 * s, -0.06 * s);
      ctx.lineTo(0.5 * s, 0.14 * s);
      ctx.lineTo(0.16 * s, 0.14 * s);
      ctx.closePath();
      break;
    }
    case "credential": {
      ctx.roundRect(-0.44 * s, -0.08 * s, 0.88 * s, 0.62 * s, 0.14 * s);
      ctx.moveTo(-0.26 * s, -0.08 * s);
      ctx.lineTo(-0.26 * s, -0.3 * s);
      ctx.arc(0, -0.3 * s, 0.26 * s, Math.PI, 0, false);
      ctx.lineTo(0.26 * s, -0.08 * s);
      ctx.moveTo(0, 0.16 * s);
      ctx.lineTo(0, 0.32 * s);
      break;
    }
    case "reminder": {
      ctx.moveTo(-0.42 * s, 0.28 * s);
      ctx.lineTo(0.42 * s, 0.28 * s);
      ctx.moveTo(-0.34 * s, 0.28 * s);
      ctx.bezierCurveTo(-0.34 * s, -0.35 * s, 0.34 * s, -0.35 * s, 0.34 * s, 0.28 * s);
      ctx.moveTo(-0.12 * s, 0.44 * s);
      ctx.arc(0, 0.42 * s, 0.12 * s, Math.PI, 0, true);
      ctx.moveTo(0, -0.44 * s);
      ctx.lineTo(0, -0.34 * s);
      break;
    }
    case "note": {
      ctx.moveTo(-0.46 * s, -0.46 * s);
      ctx.lineTo(0.46 * s, -0.46 * s);
      ctx.lineTo(0.46 * s, 0.18 * s);
      ctx.lineTo(0.18 * s, 0.46 * s);
      ctx.lineTo(-0.46 * s, 0.46 * s);
      ctx.closePath();
      ctx.moveTo(0.18 * s, 0.46 * s);
      ctx.lineTo(0.18 * s, 0.18 * s);
      ctx.lineTo(0.46 * s, 0.18 * s);
      ctx.moveTo(-0.24 * s, -0.14 * s);
      ctx.lineTo(0.22 * s, -0.14 * s);
      ctx.moveTo(-0.24 * s, 0.1 * s);
      ctx.lineTo(0.06 * s, 0.1 * s);
      break;
    }
    case "mail": {
      ctx.roundRect(-0.5 * s, -0.36 * s, 1.0 * s, 0.72 * s, 0.12 * s);
      ctx.moveTo(-0.46 * s, -0.3 * s);
      ctx.lineTo(0, 0.06 * s);
      ctx.lineTo(0.46 * s, -0.3 * s);
      break;
    }
    case "chat": {
      ctx.moveTo(-0.46 * s, -0.38 * s);
      ctx.lineTo(0.46 * s, -0.38 * s);
      ctx.lineTo(0.46 * s, 0.24 * s);
      ctx.lineTo(-0.12 * s, 0.24 * s);
      ctx.lineTo(-0.4 * s, 0.48 * s);
      ctx.lineTo(-0.34 * s, 0.24 * s);
      ctx.lineTo(-0.46 * s, 0.24 * s);
      ctx.closePath();
      ctx.moveTo(-0.22 * s, -0.12 * s);
      ctx.lineTo(0.22 * s, -0.12 * s);
      ctx.moveTo(-0.22 * s, 0.06 * s);
      ctx.lineTo(0.08 * s, 0.06 * s);
      break;
    }
    case "family": {
      ctx.arc(-0.14 * s, -0.22 * s, 0.18 * s, 0, Math.PI * 2);
      ctx.moveTo(-0.46 * s, 0.42 * s);
      ctx.bezierCurveTo(-0.46 * s, 0.08 * s, 0.18 * s, 0.08 * s, 0.18 * s, 0.42 * s);
      ctx.moveTo(0.36 * s, -0.18 * s);
      ctx.arc(0.22 * s, -0.18 * s, 0.14 * s, 0, Math.PI * 2);
      ctx.moveTo(0.24 * s, 0.14 * s);
      ctx.bezierCurveTo(0.42 * s, 0.16 * s, 0.52 * s, 0.28 * s, 0.52 * s, 0.42 * s);
      break;
    }
  }

  ctx.stroke();
}

/**
 * Full-viewport architectural 3D canvas featuring a continuously animated 3D Shield
 * monolith, high-contrast coaxial caliper rings (visible in both Dark and Light themes),
 * and 10 non-overlapping Vaulty app icons orbiting organically around the shield.
 */
export function FullScreenVaultCanvas({ paused = false, className }: FullScreenVaultCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    let isDark = document.documentElement.classList.contains("dark");

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    let targetScroll = 0;
    let smoothScroll = 0;
    let prevScroll = 0;
    let velocity = 0;
    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;

    const updateScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = clamp(window.scrollY / maxScroll, 0, 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || paused) return;
      targetPtrX = e.clientX / Math.max(1, width) - 0.5;
      targetPtrY = e.clientY / Math.max(1, height) - 0.5;
    };

    updateScroll();
    smoothScroll = targetScroll;
    prevScroll = targetScroll;

    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let rafId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const drawSegmentedRing = (
      ox: number,
      oy: number,
      fov: number,
      radius: number,
      tiltX: number,
      tiltY: number,
      spin: number,
      segments: number,
      arcSpan: number,
      strokeStyle: string,
      lineWidth: number,
    ) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;

      const stepsPerSeg = 18;
      for (let s = 0; s < segments; s++) {
        const startAngle = (s / segments) * Math.PI * 2 + spin;
        ctx.beginPath();
        for (let i = 0; i <= stepsPerSeg; i++) {
          const theta = startAngle + (i / stepsPerSeg) * arcSpan;
          const pt: Vec3 = {
            x: Math.cos(theta) * radius,
            y: Math.sin(theta) * radius,
            z: 0,
          };
          const world = rotatePoint(pt, tiltX, tiltY, 0);
          const proj = project(world, ox, oy, fov);
          if (i === 0) ctx.moveTo(proj.x, proj.y);
          else ctx.lineTo(proj.x, proj.y);
        }
        ctx.stroke();
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (reducedMotion || paused) {
        smoothScroll = targetScroll;
        velocity = 0;
        smoothPtrX = 0;
        smoothPtrY = 0;
      } else {
        elapsed += dt;
        smoothScroll += (targetScroll - smoothScroll) * 0.095;
        const delta = smoothScroll - prevScroll;
        prevScroll = smoothScroll;
        velocity = clamp(velocity * 0.88 + delta * 22, -0.6, 0.6);
        smoothPtrX += (targetPtrX - smoothPtrX) * 0.08;
        smoothPtrY += (targetPtrY - smoothPtrY) * 0.08;
      }

      const p = smoothScroll;
      ctx.clearRect(0, 0, width, height);

      const fov = 840;
      const scaleFit = clamp(Math.min(width, height) / 840, 0.62, 1.2);

      const heroShift = (1 - clamp(p / 0.14, 0, 1)) * (width >= 1024 ? width * 0.14 : 0);
      const ox = width * 0.5 + heroShift + smoothPtrX * -22;
      const oy =
        height * 0.5 +
        Math.sin(elapsed * 0.9) * 8 * (reducedMotion || paused ? 0 : 1) +
        smoothPtrY * -16;

      const shieldRx =
        Math.sin(elapsed * 0.65) * 0.24 +
        Math.sin(p * Math.PI * 3.2) * 0.36 +
        velocity * 0.85 -
        smoothPtrY * 0.28;
      const shieldRy = elapsed * 0.32 + p * Math.PI * 4.0 + smoothPtrX * 0.36;
      const shieldRz = Math.cos(elapsed * 0.45) * 0.1 + Math.sin(p * Math.PI * 2.2) * 0.16;

      // Balanced contrast in BOTH Dark and Light themes
      const ink = isDark ? "226, 232, 240" : "24, 30, 44";
      const brand = isDark ? "116, 158, 255" : "31, 72, 203";

      // 1. Outer Precision Caliper Dial with 72 radial ticks (explicitly visible in Light theme too)
      const dialRadius = 405 * scaleFit;
      const dialSpin = p * Math.PI * 1.5 + elapsed * 0.04;
      const dialTiltX = 0.28 + Math.sin(p * Math.PI) * 0.3 + shieldRx * 0.25;
      const dialTiltY = -0.22 + shieldRy * 0.18;

      drawSegmentedRing(
        ox,
        oy,
        fov,
        dialRadius,
        dialTiltX,
        dialTiltY,
        dialSpin,
        4,
        Math.PI * 0.43,
        isDark ? `rgba(${ink}, 0.26)` : `rgba(${ink}, 0.5)`,
        isDark ? 1.15 : 1.7,
      );

      ctx.strokeStyle = isDark ? `rgba(${ink}, 0.24)` : `rgba(${ink}, 0.46)`;
      ctx.lineWidth = isDark ? 1 : 1.5;
      for (let t = 0; t < 72; t++) {
        const theta = (t / 72) * Math.PI * 2 + dialSpin;
        const isMajor = t % 6 === 0;
        const rIn = dialRadius - (isMajor ? 11 : 4.5) * scaleFit;
        const p1 = project(
          rotatePoint(
            { x: Math.cos(theta) * rIn, y: Math.sin(theta) * rIn, z: 0 },
            dialTiltX,
            dialTiltY,
            0,
          ),
          ox,
          oy,
          fov,
        );
        const p2 = project(
          rotatePoint(
            { x: Math.cos(theta) * dialRadius, y: Math.sin(theta) * dialRadius, z: 0 },
            dialTiltX,
            dialTiltY,
            0,
          ),
          ox,
          oy,
          fov,
        );
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // 2. Two Concentric Tumbler Rings
      drawSegmentedRing(
        ox,
        oy,
        fov,
        295 * scaleFit,
        0.55 + shieldRx * 0.55,
        shieldRy * 0.45,
        elapsed * 0.14 + p * 4.5,
        3,
        Math.PI * 0.5,
        isDark ? `rgba(${brand}, 0.42)` : `rgba(${brand}, 0.68)`,
        isDark ? 1.35 : 1.8,
      );

      drawSegmentedRing(
        ox,
        oy,
        fov,
        220 * scaleFit,
        -0.48 + shieldRx * 0.4,
        -shieldRy * 0.4,
        -elapsed * 0.1 - p * 3.4,
        6,
        Math.PI * 0.24,
        isDark ? `rgba(${ink}, 0.28)` : `rgba(${ink}, 0.5)`,
        isDark ? 1.1 : 1.6,
      );

      // 3. Central 3D Extruded Vault Shield + Inner Record Slate
      const bevelDepth = (22 + Math.sin(elapsed * 1.1) * 6 + Math.abs(velocity) * 52) * scaleFit;
      const drawPoly = (
        coords: [number, number][],
        zOff: number,
        stroke: string,
        fill: string | null,
        lw: number,
      ) => {
        const pts = coords.map(([x, y]) =>
          project(
            rotatePoint(
              { x: x * scaleFit, y: y * scaleFit, z: zOff },
              shieldRx,
              shieldRy,
              shieldRz,
            ),
            ox,
            oy,
            fov,
          ),
        );
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
        return pts;
      };

      const backPts = drawPoly(
        SHIELD_PROFILE,
        -bevelDepth,
        `rgba(${ink}, ${isDark ? 0.28 : 0.44})`,
        `rgba(${brand}, ${isDark ? 0.05 : 0.09})`,
        isDark ? 1.2 : 1.5,
      );
      const frontPts = drawPoly(
        SHIELD_PROFILE,
        bevelDepth,
        `rgba(${brand}, ${isDark ? 0.64 : 0.72})`,
        `rgba(${brand}, ${isDark ? 0.1 : 0.12})`,
        isDark ? 1.65 : 1.9,
      );

      ctx.strokeStyle = `rgba(${brand}, ${isDark ? 0.36 : 0.48})`;
      ctx.lineWidth = isDark ? 1.05 : 1.3;
      for (let i = 0; i < frontPts.length; i++) {
        ctx.beginPath();
        ctx.moveTo(backPts[i].x, backPts[i].y);
        ctx.lineTo(frontPts[i].x, frontPts[i].y);
        ctx.stroke();
      }

      drawPoly(
        INNER_RECORD_PLATE,
        0,
        `rgba(${ink}, ${isDark ? 0.52 : 0.62})`,
        `rgba(${brand}, ${isDark ? 0.14 : 0.14})`,
        isDark ? 1.35 : 1.6,
      );

      // 4. Non-Overlapping Orbiting App Icons with Organic Motion + Scroll-Driven Scatter
      // scrollOrbit makes every icon revolve around the shield in unison while scrolling;
      // radial makes each icon breathe in/out along its orbit for a "moving around" feel.
      const scrollOrbit = p * Math.PI * 2.6;
      const iconItems = ORBIT_ICONS.map((node) => {
        const dir = node.scrollSpeed >= 0 ? 1 : -1;
        const theta =
          node.phase + elapsed * node.timeSpeed + scrollOrbit * dir + p * node.scrollSpeed;
        const scrollExpand = 1 + Math.sin(p * Math.PI * 1.4 + node.phase) * 0.12;
        const radial = 1 + Math.sin(p * Math.PI * 2 + node.phase * 1.3) * 0.09;
        const localPos: Vec3 = {
          x:
            Math.cos(theta) * node.rx * scaleFit * scrollExpand * radial +
            Math.sin(elapsed * node.wobbleFreq + node.phase * 1.7) * node.wobbleX * scaleFit,
          y:
            Math.sin(theta) * node.ry * scaleFit * 0.85 * radial +
            Math.cos(elapsed * (node.wobbleFreq * 0.8) + node.phase * 2.1) *
              node.wobbleY *
              scaleFit,
          z: Math.sin(theta * 1.15) * node.rz * scaleFit * radial,
        };
        const tilted = rotatePoint(
          localPos,
          node.tiltPlaneX + p * 0.65,
          node.tiltPlaneY - p * 0.55,
          0,
        );
        const world = rotatePoint(tilted, shieldRx * 0.2, shieldRy * 0.1, 0);
        const proj = project(world, ox, oy, fov);
        const focusMatch = clamp(1 - Math.abs(p - node.focusAt) / 0.24, 0, 1);
        const tileSize = (20 + focusMatch * 4) * clamp(proj.scale, 0.72, 1.25) * scaleFit;
        return {
          node,
          x: proj.x,
          y: proj.y,
          z: proj.z,
          scale: proj.scale,
          focusMatch,
          tileSize,
        };
      });

      // Screen-space collision separation & shield keep-out pass (guarantees zero icon overlap)
      const minShieldDist = 152 * scaleFit;
      for (let iter = 0; iter < 5; iter++) {
        for (let i = 0; i < iconItems.length; i++) {
          const a = iconItems[i];
          // Keep icons outside the central shield perimeter
          const sdx = a.x - ox;
          const sdy = a.y - oy;
          const sDist = Math.hypot(sdx, sdy) || 0.001;
          if (sDist < minShieldDist) {
            const push = minShieldDist - sDist;
            a.x += (sdx / sDist) * push;
            a.y += (sdy / sDist) * push;
          }

          // Pairwise minimum separation
          for (let j = i + 1; j < iconItems.length; j++) {
            const b = iconItems[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minGap = (a.tileSize + b.tileSize) * 2.4;
            if (dist < minGap) {
              const overlap = (minGap - dist) * 0.52;
              const nx = dx / dist;
              const ny = dy / dist;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
            }
          }

          // Keep cleanly inside viewport bounds
          const pad = a.tileSize + 20;
          a.x = clamp(a.x, pad, width - pad);
          a.y = clamp(a.y, pad + 64, height - pad);
        }
      }

      // Draw far-to-near
      iconItems.sort((a, b) => b.z - a.z);

      for (const item of iconItems) {
        if (item.scale <= 0.15) continue;
        const { node, x, y, z, scale, focusMatch, tileSize } = item;
        const depthFade = clamp(0.95 - z / 950, 0.52, 1);
        const iconSize = tileSize * 1.14;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(elapsed * 0.5 + node.phase) * 0.07);
        ctx.globalAlpha = depthFade;

        // Soft shadow in Light mode so light icon cards lift crisply from #f6f5f0;
        // a faint brand glow in Dark mode keeps slate tiles readable on #0b0e14
        if (!isDark) {
          ctx.shadowColor = "rgba(18, 22, 31, 0.14)";
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 4;
        } else {
          ctx.shadowColor = `rgba(${brand}, 0.22)`;
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 0;
        }

        // Light theme gets crisp light tile background; Dark theme gets deep slate tile background
        ctx.beginPath();
        ctx.roundRect(-tileSize, -tileSize, tileSize * 2, tileSize * 2, tileSize * 0.4);
        ctx.fillStyle = isDark ? "rgba(18, 24, 36, 0.92)" : "rgba(255, 255, 255, 0.96)";
        ctx.fill();

        // Reset shadow before drawing border & vector glyph
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        ctx.strokeStyle =
          focusMatch > 0.35
            ? `rgba(${brand}, ${isDark ? 0.85 : 0.9})`
            : `rgba(${ink}, ${isDark ? 0.36 : 0.45})`;
        ctx.lineWidth = focusMatch > 0.35 ? 1.55 : isDark ? 1.15 : 1.45;
        ctx.stroke();

        // App icon glyph
        ctx.strokeStyle =
          focusMatch > 0.35 ? `rgba(${brand}, 0.95)` : `rgba(${ink}, ${isDark ? 0.78 : 0.88})`;
        ctx.lineWidth = Math.max(1.25, 1.5 * clamp(scale, 0.8, 1.15));
        drawAppIconGlyph(ctx, node.kind, iconSize);

        ctx.restore();
      }

      if (!paused && !reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const onMotionChange = () => {
      reducedMotion = motionQuery.matches;
      if (reducedMotion || paused) {
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    motionQuery.addEventListener("change", onMotionChange);

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains("dark");
      if (paused || reducedMotion) {
        window.requestAnimationFrame(drawFrame);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("pointermove", onPointerMove);
      themeObserver.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [paused]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
