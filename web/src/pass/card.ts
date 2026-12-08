// The pass in three.js: a thick card with the round bite on its right edge, one
// material per tier, and real holes where it has claimed a reward.
import {
  BackSide, CanvasTexture, CircleGeometry, DoubleSide, ExtrudeGeometry, Group, Material, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, Path, SRGBColorSpace, Shape, ShapeGeometry,
} from 'three';
import { FACE_H, FACE_W, SKINS, paintBack, paintFront, type Face } from './paint';
import { envTexture } from './stage';

export const CARD_W = 2;
export const CARD_H = 2.8;
const DEPTH = 0.05;
const BEVEL = 0.016;
const HOLE_R = 0.098;
export const MAX_HOLES = 5;

/** Where the n-th punch goes: along the foot, under the amount. */
export const holeAt = (n: number): [number, number] => [0.72 - n * 0.27, -1.16];

function outline(holes: number): Shape {
  const w = CARD_W / 2;
  const h = CARD_H / 2;
  const r = 0.15;
  const bite = 0.27;
  const s = new Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w, -bite);
  s.absarc(w, 0, bite, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(w, h - r);
  s.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w + r, h);
  s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w, -h + r);
  s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  for (let i = 0; i < Math.min(holes, MAX_HOLES); i++) {
    const hole = new Path();
    hole.absarc(...holeAt(i), HOLE_R, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

function face(shape: Shape, mirrored: boolean): ShapeGeometry {
  const g = new ShapeGeometry(shape, 40);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / CARD_W + 0.5;
    uv.setXY(i, mirrored ? 1 - u : u, pos.getY(i) / CARD_H + 0.5);
  }
  return g;
}

function body(shape: Shape): ExtrudeGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: DEPTH, curveSegments: 40, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 3,
  });
  g.translate(0, 0, -DEPTH / 2);
  return g;
}

// Every card with the same number of holes has the same shape, so it is cut once and shared.
const shapes = new Map<number, [ExtrudeGeometry, ShapeGeometry, ShapeGeometry]>();

function cut(holes: number) {
  const n = Math.min(holes, MAX_HOLES);
  let made = shapes.get(n);
  if (!made) {
    const shape = outline(n);
    made = [body(shape), face(shape, false), face(shape, true)];
    shapes.set(n, made);
  }
  return made;
}

function material(tier: number, map: CanvasTexture | null, side?: typeof BackSide): Material {
  const base = { map, color: map ? 0xffffff : SKINS[tier].edge, envMap: envTexture(), ...(side === undefined ? {} : { side }) };
  switch (tier) {
    case 1: // sky acrylic
      return new MeshPhysicalMaterial({ ...base, roughness: 0.16, metalness: 0.02, clearcoat: 0.7, clearcoatRoughness: 0.08, envMapIntensity: 0.26 });
    case 2: // brushed silver
      return new MeshPhysicalMaterial({ ...base, roughness: 0.52, metalness: 0.55, clearcoat: 0.15, envMapIntensity: 0.34 });
    case 3: // black holographic foil
      return new MeshPhysicalMaterial({
        ...base, roughness: 0.24, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.12,
        iridescence: 0.8, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 120, iridescenceThicknessMaximum: 620, envMapIntensity: 0.55,
      });
    default: // uncoated paper
      return new MeshStandardMaterial({ ...base, roughness: 0.86, metalness: 0, envMapIntensity: 0.22 });
  }
}

export class Card {
  readonly group = new Group();
  holes = 0;
  private front: Mesh;
  private back: Mesh;
  private slab: Mesh;
  private textures: CanvasTexture[];
  private canvases: HTMLCanvasElement[];
  private materials: Material[];
  private face: Face;

  /** `res` shrinks the printed faces for cards that are only seen small. */
  constructor(f: Face, holes = 0, private res = 1) {
    this.face = f;
    this.canvases = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: FACE_W * res, height: FACE_H * res }));
    this.textures = this.canvases.map((c) => {
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
    this.materials = [material(f.tier, this.textures[0]), material(f.tier, this.textures[1], BackSide), material(f.tier, null)];
    this.slab = new Mesh(undefined, this.materials[2]);
    this.front = new Mesh(undefined, this.materials[0]);
    this.back = new Mesh(undefined, this.materials[1]);
    this.front.position.z = DEPTH / 2 + BEVEL + 0.001;
    this.back.position.z = -this.front.position.z;
    this.group.add(this.slab, this.front, this.back);
    this.punch(holes);
    this.paint(f);
  }

  paint(f: Face) {
    this.face = f;
    const [front, back] = this.canvases.map((c) => c.getContext('2d')!);
    front.setTransform(this.res, 0, 0, this.res, 0, 0);
    back.setTransform(this.res, 0, 0, this.res, 0, 0);
    paintFront(front, f);
    paintBack(back, f);
    this.textures.forEach((t) => (t.needsUpdate = true));
  }

  repaint() {
    this.paint(this.face);
  }

  /** Cuts the card so that it has this many holes. */
  punch(holes: number) {
    this.holes = holes;
    [this.slab.geometry, this.front.geometry, this.back.geometry] = cut(holes);
  }

  /** The little disc that falls out of a new hole. */
  chad(): Mesh {
    return new Mesh(new CircleGeometry(HOLE_R, 28), new MeshStandardMaterial({ color: SKINS[this.face.tier].edge, roughness: 0.7, side: DoubleSide }));
  }

  dispose() {
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
