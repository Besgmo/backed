// One pass you can handle: it leans toward the cursor, spins when dragged (the
// back says what it opens) and punches when it claims.
import { useEffect, useRef } from 'react';
import { Material, Mesh, PerspectiveCamera, Scene } from 'three';
import { Card, CARD_H, CARD_W, holeAt } from './card';
import { FACE_H, FACE_W, paintFront, type Face } from './paint';
import { Spring, add, calm, lit, remove, supported, wake, watch, type View } from './stage';

interface Props {
  face: Face;
  holes?: number;
  float?: boolean;
  tilt?: [number, number]; // resting lean, radians
  className?: string;
  label?: string;
}

const FOV = 22;

export function PassView({ face, holes = 0, float = false, tilt = [-0.05, -0.16], className = '', label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ card: Card; punchTo(n: number): void; paint(f: Face): void } | null>(null);
  const key = JSON.stringify(face);

  useEffect(() => {
    const el = canvas.current!;
    if (!supported()) {
      el.classList.add('flat');
      el.width = FACE_W / 2;
      el.height = FACE_H / 2;
      const ctx = el.getContext('2d')!;
      ctx.scale(0.5, 0.5);
      void document.fonts.ready.then(() => paintFront(ctx, face));
      return;
    }
    const scene = new Scene();
    lit(scene);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
    const card = new Card(face, holes);
    scene.add(card.group);

    const rx = new Spring(tilt[0]);
    const ry = new Spring(tilt[1]);
    const lift = new Spring(0);
    const press = new Spring(0, 0, 320, 20);
    let hovering = false;
    let drag: { x: number; from: number; moved: number } | null = null;
    let chads: { mesh: Mesh; vx: number; vy: number; spin: number; life: number }[] = [];
    let floatT = Math.random() * 6;

    const view: View = {
      canvas: el, scene, camera, visible: false, dirty: true,
      update(dt) {
        let moving = [rx.step(dt), ry.step(dt), lift.step(dt), press.step(dt)].some(Boolean);
        const bob = float && !calm();
        if (bob) floatT += dt;
        card.group.rotation.set(rx.x + (bob ? Math.sin(floatT * 0.9) * 0.03 : 0), ry.x + (bob ? Math.sin(floatT * 0.7) * 0.07 : 0), 0);
        card.group.position.set(0, bob ? Math.sin(floatT * 1.1) * 0.04 : 0, lift.x - press.x);
        for (const c of chads) {
          c.life -= dt;
          c.vy -= 6.5 * dt;
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y += c.vy * dt;
          c.mesh.position.z += 1.1 * dt;
          c.mesh.rotation.x += c.spin * dt;
          c.mesh.rotation.y += c.spin * 0.6 * dt;
        }
        if (chads.some((c) => c.life <= 0)) {
          chads.filter((c) => c.life <= 0).forEach((c) => {
            scene.remove(c.mesh);
            c.mesh.geometry.dispose();
            (c.mesh.material as Material).dispose();
          });
          chads = chads.filter((c) => c.life > 0);
          moving = true;
        }
        return moving || bob || chads.length > 0;
      },
    };

    const unwatch = watch(view, (w, h) => {
      camera.aspect = w / h;
      // Fit the card with a margin for its lean and shadow.
      const half = Math.tan((FOV * Math.PI) / 360);
      camera.position.z = Math.max((CARD_H * 1.12) / 2 / half, (CARD_W * 1.18) / 2 / (half * camera.aspect));
      camera.updateProjectionMatrix();
    });
    add(view);
    void document.fonts.ready.then(() => {
      card.repaint();
      view.dirty = true;
      wake();
    });

    const rest = () => {
      rx.target = tilt[0];
      ry.target = tilt[1] + Math.round((ry.target - tilt[1]) / Math.PI) * Math.PI;
      lift.target = 0;
      wake();
    };
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const px = (e.clientX - box.left) / box.width - 0.5;
      const py = (e.clientY - box.top) / box.height - 0.5;
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.moved = Math.max(drag.moved, Math.abs(dx));
        ry.target = drag.from + (dx / box.width) * Math.PI * 1.4;
        rx.target = py * 0.4;
      } else if (hovering) {
        const flips = Math.round((ry.target - px * 0.55) / Math.PI);
        ry.target = flips * Math.PI + px * 0.55;
        rx.target = py * 0.45;
      }
      wake();
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      hovering = true;
      lift.target = 0.22;
      wake();
    };
    const leave = () => {
      hovering = false;
      if (!drag) rest();
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, from: ry.x, moved: 0 };
      lift.target = 0.22;
      el.setPointerCapture(e.pointerId);
      wake();
    };
    const up = () => {
      if (!drag) return;
      const flipped = drag.moved < 6; // a tap turns the card over
      const base = tilt[1];
      ry.target = base + (flipped ? Math.round((ry.x - base) / Math.PI) + 1 : Math.round((ry.target - base) / Math.PI)) * Math.PI;
      rx.target = tilt[0];
      lift.target = hovering ? 0.22 : 0;
      drag = null;
      wake();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    api.current = {
      card,
      paint(f) {
        card.paint(f);
        view.dirty = true;
        wake();
      },
      punchTo(n) {
        if (n > card.holes && !calm()) {
          press.x = 0.34;
          const chad = card.chad();
          const [x, y] = holeAt(n - 1);
          chad.position.set(x, y, 0.1);
          scene.add(chad);
          chads.push({ mesh: chad, vx: -0.5, vy: 1.3, spin: 7, life: 1.2 });
          ry.target = tilt[1];
          rx.target = tilt[0];
        }
        card.punch(n);
        view.dirty = true;
        wake();
      },
    };

    return () => {
      unwatch();
      remove(view);
      card.dispose();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      api.current = null;
    };
    // The card is built once per tier; its text and holes update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face.tier]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => api.current?.paint(face), [key]);
  useEffect(() => {
    if (api.current && api.current.card.holes !== holes) api.current.punchTo(holes);
  }, [holes]);

  return (
    <canvas ref={canvas} className={`pass-view ${className}`} role="img"
      aria-label={label ?? `${face.tierName} pass, ${face.title}, ${face.amount}`} />
  );
}
