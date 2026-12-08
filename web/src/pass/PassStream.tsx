// The passes this chain has minted, passing by on a wheel. It drifts on its own,
// is pushed by the page's scroll, can be dragged, and a card steps forward under
// the cursor. A click or a second tap opens that campaign.
import { useEffect, useRef, useState } from 'react';
import { CanvasTexture, Color, Fog, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2 } from 'three';
import { CARD_H, CARD_W, Card } from './card';
import type { Face } from './paint';
import { Spring, add, calm, lit, remove, wake, watch, type View } from './stage';

export interface StreamItem {
  face: Face;
  href: string;
  line: string; // who and when, under the wheel
}

const FOV = 28;
const STEP = 2.42;
const RADIUS = 10.5;
const COUNT = 12;
const DRIFT = 0.32;

/** A soft shadow, drawn once and laid behind every card. */
function shadowTexture(): CanvasTexture {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 340 });
  const ctx = c.getContext('2d')!;
  ctx.filter = 'blur(15px)';
  ctx.fillStyle = 'rgba(56, 30, 12, .38)';
  ctx.beginPath();
  ctx.roundRect(40, 42, 176, 256, 18);
  ctx.fill();
  // The card has a bite in its right edge; the shadow has it too, or it shows through as a brown disc.
  // The shadow lies 0.04 right and 0.1 under its card, so the bite is drawn that much left and up.
  ctx.filter = 'blur(2px)';
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(218, 160, 29, 0, Math.PI * 2);
  ctx.rect(218, 131, 38, 58);
  ctx.fill();
  return new CanvasTexture(c);
}

const paper = () => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#f4f1ea';

export function PassStream({ items }: { items: StreamItem[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState(-1);
  const key = items.map((i) => i.face.tierName + i.face.edition + i.face.title).join('|');

  useEffect(() => {
    const el = canvas.current!;
    const scene = new Scene();
    lit(scene);
    const fog = new Fog(new Color(paper()), 7, 15);
    scene.fog = fog;
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
    const phone = el.clientWidth < 600;
    const shade = shadowTexture();
    const shadePlane = new PlaneGeometry(CARD_W * 1.36, CARD_H * 1.2);
    const shadeMaterial = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });

    const list = items.length ? Array.from({ length: Math.max(COUNT, items.length) }, (_, i) => items[i % items.length]) : [];
    const length = list.length * STEP;
    const cards = list.map((item, i) => {
      const card = new Card(item.face, 0, phone ? 0.46 : 0.56);
      const shadow = new Mesh(shadePlane, shadeMaterial);
      shadow.position.set(0.04, -0.1, -0.09);
      card.group.add(shadow);
      scene.add(card.group);
      return { card, item, i, lift: new Spring(0, 0, 130, 19), enter: new Spring(calm() ? 1 : 0, 1, 42, 12) };
    });

    let offset = -0.45; // the first pass arrives at the middle as the page settles
    let speed = calm() ? 0 : DRIFT;
    let age = 0;
    let over = -1;
    let aim: number | null = null; // an offset to settle on
    let drag: { x: number; y: number; last: number; t: number; moved: number } | null = null;
    let unit = 100; // css pixels per scene unit at the front
    const pointer = new Vector2(9, 9);
    const ray = new Raycaster();
    const tilt = new Spring(0, 0, 30, 11);

    const wrap = (x: number) => ((((x + length / 2) % length) + length) % length) - length / 2;

    const view: View = {
      canvas: el, scene, camera, visible: false, dirty: true,
      update(dt, t) {
        const still = calm();
        age += dt;
        if (!drag) {
          if (aim !== null) {
            offset += (aim - offset) * Math.min(1, dt * 7);
            speed = 0;
          } else {
            const rest = still || over >= 0 ? 0 : DRIFT;
            speed += (rest - speed) * Math.min(1, dt * 1.8);
            offset += speed * dt;
          }
        }
        tilt.step(dt);
        cards.forEach((c) => {
          if (age > (c.i % 7) * 0.06) c.enter.step(dt);
          c.lift.target = over === c.i ? 1 : 0;
          c.lift.step(dt);
          const x = wrap(c.i * STEP - offset);
          const a = x / RADIUS;
          const up = c.lift.x;
          const bob = still ? 0 : Math.sin(t * 0.8 + x * 0.55) * 0.07;
          const rise = 1 - c.enter.x;
          c.card.group.position.set(RADIUS * Math.sin(a), bob + up * 0.1 - rise * 3.6, RADIUS * (Math.cos(a) - 1) + up * 0.55);
          c.card.group.rotation.set(tilt.x * 0.12, a * 0.82 * (1 - up), (-Math.sin(x * 0.5) * 0.055) * (1 - up) + rise * 0.4);
          c.card.group.scale.setScalar(1 + up * 0.035);
        });
        return !still || drag !== null || aim !== null || cards.some((c) => c.enter.x < 1 || c.lift.x !== c.lift.target);
      },
    };

    const unwatch = watch(view, (w, h) => {
      camera.aspect = w / h;
      const half = Math.tan((FOV * Math.PI) / 360);
      const share = w < 600 ? 0.8 : 0.81; // how much of the height the front card takes
      const visible = CARD_H / share;
      camera.position.z = visible / 2 / half;
      // On a very narrow box, step back so the front card keeps its sides.
      camera.position.z = Math.max(camera.position.z, (CARD_W * 1.34) / 2 / (half * camera.aspect));
      unit = h / (2 * half * camera.position.z);
      fog.near = camera.position.z + 0.4;
      fog.far = camera.position.z + 6.4;
      camera.updateProjectionMatrix();
    });
    add(view);

    void document.fonts.ready.then(() => {
      cards.forEach((c) => c.card.repaint());
      view.dirty = true;
      wake();
    });
    const themed = new MutationObserver(() => {
      fog.color.set(paper());
      view.dirty = true;
      wake();
    });
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const pick = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(cards.map((c) => c.card.group), true).find((h) => (h.object as Mesh).geometry !== shadePlane);
      return hit ? cards.findIndex((c) => c.card.group === hit.object.parent) : -1;
    };
    const point = (i: number) => {
      if (over === i) return;
      over = i;
      setAt(i < 0 ? -1 : i % items.length);
    };
    const move = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.last;
        const now = performance.now();
        offset -= dx / unit;
        speed = -dx / unit / Math.max(0.008, (now - drag.t) / 1000);
        drag.last = e.clientX;
        drag.t = now;
        drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
        if (drag.moved > 6) point(-1);
      } else if (e.pointerType === 'mouse') {
        point(pick(e));
        tilt.target = pointer.y * -0.4;
      }
      el.style.cursor = drag && drag.moved > 6 ? 'grabbing' : over >= 0 ? 'pointer' : 'grab';
      wake();
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), moved: 0 };
      aim = null;
      speed = 0;
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      const tap = drag.moved < 7;
      drag = null;
      speed = Math.max(-9, Math.min(9, speed));
      if (tap) {
        const i = pick(e);
        if (i >= 0) {
          const x = wrap(i * STEP - offset);
          // A mouse click opens; a finger first brings the card to the front.
          if (e.pointerType === 'mouse' || (over === i && Math.abs(x) < 0.3)) location.hash = cards[i].item.href;
          else {
            aim = offset + x;
            point(i);
          }
        } else point(-1);
      }
      wake();
    };
    const cancel = () => {
      drag = null;
      wake();
    };
    const leave = () => {
      if (drag) return;
      point(-1);
      aim = null;
      tilt.target = 0;
      wake();
    };
    let lastY = scrollY;
    const scrolled = () => {
      const d = scrollY - lastY;
      lastY = scrollY;
      if (!calm() && view.visible) {
        speed = Math.max(-7, Math.min(7, speed + d * 0.012));
        aim = null;
        wake();
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', cancel);
    addEventListener('pointerup', up);
    addEventListener('scroll', scrolled, { passive: true });

    return () => {
      unwatch();
      remove(view);
      themed.disconnect();
      cards.forEach((c) => c.card.dispose());
      shade.dispose();
      shadePlane.dispose();
      shadeMaterial.dispose();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', cancel);
      removeEventListener('pointerup', up);
      removeEventListener('scroll', scrolled);
    };
    // Rebuilt only when the set of passes changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shown = at >= 0 ? items[at] : undefined;

  return (
    <div className="stream">
      <canvas ref={canvas} role="img" aria-label="Passes minted on this chain, moving past" />
      <p className={`stream-line${shown ? ' on' : ''}`} aria-live="polite">
        {shown ? (
          <a href={shown.href}>{shown.line}</a>
        ) : (
          <span>Passes minted on this chain, newest first</span>
        )}
      </p>
      <ul className="sr-only">
        {items.map((i) => (
          <li key={i.face.title + i.face.tierName + i.face.edition}><a href={i.href}>{i.line}</a></li>
        ))}
      </ul>
    </div>
  );
}
