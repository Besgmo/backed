// One large pass that acts out the story beside it: it changes material, is
// minted with a full turn, takes a punch and shows its back.
import { useEffect, useRef } from 'react';
import { Material, Mesh, PerspectiveCamera, Scene } from 'three';
import { CARD_H, CARD_W, Card, holeAt } from './card';
import type { Face } from './paint';
import { Spring, add, calm, lit, remove, wake, watch, type View } from './stage';

export type Scene3 = { tier: number; holes: number; back: boolean; spins: number };

const FOV = 22;

export function StoryPass({ faces, scene: want }: { faces: Face[]; scene: Scene3 }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(want);
  const nudge = useRef<() => void>(() => {});
  const key = JSON.stringify(faces);
  target.current = want;

  useEffect(() => {
    const el = canvas.current!;
    const scene = new Scene();
    lit(scene);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
    const cards = faces.map((f) => {
      const card = new Card(f, 0, 0.8);
      card.group.visible = false;
      scene.add(card.group);
      return card;
    });
    const last = cards.length - 1;

    let tier = Math.min(target.current.tier, last);
    let turns = 0;
    let lastSpins = target.current.spins;
    const ry = new Spring(-0.28, -0.28, 55, 13);
    const rx = new Spring(-0.06, -0.06, 60, 14);
    const px = new Spring(0, 0, 40, 12);
    const py = new Spring(0, 0, 40, 12);
    const press = new Spring(0, 0, 260, 18);
    let chads: { mesh: Mesh; vx: number; vy: number; life: number }[] = [];
    let wait = 0;

    const view: View = {
      canvas: el, scene, camera, visible: false, dirty: true,
      update(dt, t) {
        const w = target.current;
        const wanted = Math.min(w.tier, last);
        if (w.spins !== lastSpins) {
          lastSpins = w.spins;
          if (!calm()) turns += 1;
        }
        ry.target = turns * Math.PI * 2 + (w.back ? Math.PI + 0.24 : -0.28);
        // The material changes while the card is edge on.
        if (wanted !== tier) {
          if (calm() || Math.abs(ry.target - ry.x) < Math.PI * 1.1) tier = wanted;
        }
        cards.forEach((c, i) => (c.group.visible = i === tier));
        const card = cards[tier];

        wait = Math.max(0, wait - dt);
        if (card.holes < w.holes && wait === 0) {
          const n = card.holes + 1;
          card.punch(n);
          if (!calm()) {
            press.x = 0.4;
            const chad = card.chad();
            const [x, y] = holeAt(n - 1);
            chad.position.set(x, y, 0.12);
            scene.add(chad);
            chads.push({ mesh: chad, vx: 0.35, vy: 1.5, life: 1.3 });
            wait = 0.7;
          }
        } else if (card.holes > w.holes) card.punch(w.holes);

        [ry, rx, px, py, press].forEach((s) => s.step(dt));
        const still = calm();
        card.group.rotation.set(rx.x + py.x + (still ? 0 : Math.sin(t * 0.7) * 0.035), ry.x + px.x + (still ? 0 : Math.sin(t * 0.52) * 0.09), 0.04);
        card.group.position.set(0, still ? 0 : Math.sin(t * 0.9) * 0.05, -press.x);

        for (const c of chads) {
          c.life -= dt;
          c.vy -= 6 * dt;
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y += c.vy * dt;
          c.mesh.position.z += 0.9 * dt;
          c.mesh.rotation.x += 8 * dt;
          c.mesh.rotation.y += 5 * dt;
          if (c.life <= 0) {
            scene.remove(c.mesh);
            c.mesh.geometry.dispose();
            (c.mesh.material as Material).dispose();
          }
        }
        chads = chads.filter((c) => c.life > 0);
        return !still || chads.length > 0 || card.holes !== w.holes;
      },
    };

    const unwatch = watch(view, (w, h) => {
      camera.aspect = w / h;
      const half = Math.tan((FOV * Math.PI) / 360);
      camera.position.z = Math.max((CARD_H * 1.16) / 2 / half, (CARD_W * 1.4) / 2 / (half * camera.aspect));
      camera.updateProjectionMatrix();
    });
    add(view);
    nudge.current = () => {
      view.dirty = true;
      wake();
    };
    void document.fonts.ready.then(() => {
      cards.forEach((c) => c.repaint());
      nudge.current();
    });

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const box = el.getBoundingClientRect();
      px.target = ((e.clientX - box.left) / box.width - 0.5) * 0.6;
      py.target = ((e.clientY - box.top) / box.height - 0.5) * 0.35;
      wake();
    };
    const leave = () => {
      px.target = py.target = 0;
      wake();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);

    return () => {
      unwatch();
      remove(view);
      cards.forEach((c) => c.dispose());
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => nudge.current(), [want.tier, want.holes, want.back, want.spins]);

  return <canvas ref={canvas} className="story-pass" role="img" aria-label="A pass, acting out the step described" />;
}
