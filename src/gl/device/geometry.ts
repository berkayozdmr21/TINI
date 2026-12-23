import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../../core/math';

type Point = [x: number, y: number];
/** Returns the outline inset by `d`. Must always return the same number of points. */
export type Outline = (d: number, ring: number) => Point[];
export type Profile = { d: number; z: number }[];

/** Rounded rectangle whose radius shrinks as it is inset. With r = h/2 it is a stadium, with w = h = 2r a circle. */
export function roundedRect(w: number, h: number, r: number, perCorner = 14): Outline {
  return (d) => {
    const inset = Math.max(d, r);
    const cx = Math.max(w / 2 - inset, 0);
    const cy = Math.max(h / 2 - inset, 0);
    const rr = Math.max(r - d, 0);
    const pts: Point[] = [];
    const corners: [number, number, number][] = [
      [cx, cy, 0],
      [-cx, cy, 1],
      [-cx, -cy, 2],
      [cx, -cy, 3],
    ];
    for (const [x, y, q] of corners) {
      for (let i = 0; i <= perCorner; i++) {
        const a = (q + i / perCorner) * (Math.PI / 2);
        pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
      }
    }
    return pts;
  };
}

/** Circle with optional knurling. `depth(ring)` is the relative ridge height on that ring. */
export function knurledCircle(r: number, ridges: number, perRidge: number, depth: (ring: number) => number): Outline {
  const n = ridges * perRidge;
  return (d, ring) => {
    const k = depth(ring);
    return Array.from({ length: n }, (_, i): Point => {
      const a = (i / n) * TAU;
      const rr = Math.max(r - d, 0) * (1 - k * (0.5 - 0.5 * Math.cos(a * ridges)));
      return [Math.cos(a) * rr, Math.sin(a) * rr];
    });
  };
}

/**
 * Lofts an outline through a profile of (inset, height) pairs and closes the
 * last ring with a fan. Indexed, so normals come out smooth across the bevels.
 */
export function loft(outline: Outline, profile: Profile, closeStart = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const count = outline(0, 0).length;

  profile.forEach(({ d, z }, ring) => {
    for (const [x, y] of outline(d, ring)) {
      pos.push(x, y, z);
      uv.push(x, y);
    }
  });
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let j = 0; j < count; j++) {
      const a = ring * count + j;
      const b = ring * count + ((j + 1) % count);
      index.push(a, b, b + count, a, b + count, a + count);
    }
  }
  const last = (profile.length - 1) * count;
  const centre = pos.length / 3;
  pos.push(0, 0, profile[profile.length - 1]!.z);
  uv.push(0, 0);
  for (let j = 0; j < count; j++) index.push(last + j, last + ((j + 1) % count), centre);
  if (closeStart) {
    pos.push(0, 0, profile[0]!.z);
    uv.push(0, 0);
    for (let j = 0; j < count; j++) index.push((j + 1) % count, j, centre + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Straight side, quarter-round shoulder, then a top that dips by `dish` towards the middle. */
export function capProfile(height: number, bevel: number, reach: number, dish = 0, arc = 8, rings = 8): Profile {
  const p: Profile = [{ d: 0, z: 0 }];
  for (let i = 0; i <= arc; i++) {
    const a = (i / arc) * (Math.PI / 2);
    p.push({ d: bevel - bevel * Math.cos(a), z: height - bevel + bevel * Math.sin(a) });
  }
  for (let i = 1; i <= rings; i++) {
    const t = i / rings;
    p.push({ d: bevel + (reach - bevel) * t, z: height - dish * (1 - (1 - t) * (1 - t)) });
  }
  return p;
}

export function pillCap(w: number, h: number, height: number, dish: number, bevel = 0.02) {
  const r = Math.min(w, h) / 2;
  return loft(roundedRect(w, h, r, 14), capProfile(height, bevel, r * 0.98, dish, 8, 14));
}

/** The big dial: knurled skirt, soft shoulder and a finger dimple that doubles as the pointer. */
export function dialGeometry(r: number, height: number) {
  const profile: Profile = [
    { d: 0, z: 0 },
    { d: 0, z: 0.03 },
    { d: 0.012, z: 0.05 },
  ];
  const wallStart = profile.length;
  for (let i = 0; i <= 5; i++) profile.push({ d: 0.014 + i * 0.003, z: 0.055 + (i / 5) * (height - 0.115) });
  const wallEnd = profile.length - 1;
  const b = 0.05;
  for (let i = 1; i <= 9; i++) {
    const a = (i / 9) * (Math.PI / 2);
    profile.push({ d: 0.029 + b - b * Math.cos(a), z: height - b + b * Math.sin(a) });
  }
  const from = 0.029 + b;
  for (let i = 1; i <= 34; i++) {
    const t = i / 34;
    const groove = i === 3 || i === 5 ? 0.006 : 0;
    profile.push({ d: from + (r * 0.985 - from) * t, z: height - groove - 0.012 * (1 - (1 - t) ** 2) });
  }
  const depth = (ring: number) => (ring >= wallStart && ring <= wallEnd ? 0.034 : 0);
  const geo = loft(knurledCircle(r, 60, 5, depth), profile);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const dimple = { x: 0, y: r * 0.56, r: r * 0.27, depth: 0.055 };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z < height - 0.03) continue;
    const q = Math.hypot(x - dimple.x, y - dimple.y) / dimple.r;
    if (q < 1) pos.setZ(i, z - dimple.depth * (1 - q * q) ** 1.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Outline points of a rounded rectangle without the duplicates that upset triangulation when two corners meet. */
function rectPoints(w: number, h: number, r: number, x: number, y: number) {
  const pts: THREE.Vector2[] = [];
  for (const [px, py] of roundedRect(w, h, r, 14)(0, 0)) {
    const p = new THREE.Vector2(px + x, py + y);
    if (!pts.length || pts[pts.length - 1]!.distanceTo(p) > 1e-4) pts.push(p);
  }
  if (pts[0]!.distanceTo(pts[pts.length - 1]!) < 1e-4) pts.pop();
  return pts;
}

export const shapeRect = (w: number, h: number, r: number, x = 0, y = 0) => new THREE.Shape(rectPoints(w, h, r, x, y));
export const holeRect = (w: number, h: number, r: number, x = 0, y = 0) => new THREE.Path(rectPoints(w, h, r, x, y).reverse());

export function circlePath(x: number, y: number, r: number) {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, TAU, false);
  return p;
}

/** Extrudes a shape between two heights with rounded edges that stay inside the outline. */
export function slab(shape: THREE.Shape, z0: number, z1: number, bevel: number, curve = 18, crease = 0.62) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(z1 - z0 - bevel * 2, 0.0001),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 5,
    curveSegments: curve,
  });
  geo.translate(0, 0, z0 + bevel);
  const out = toCreasedNormals(geo, crease);

  // Smoothing bleeds the bevel into the large flat faces and leaves streaks there. Make those truly flat again.
  const pos = out.attributes.position as THREE.BufferAttribute;
  const nor = out.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 3) {
    const z = pos.getZ(i);
    if (Math.abs(pos.getZ(i + 1) - z) > 1e-6 || Math.abs(pos.getZ(i + 2) - z) > 1e-6) continue;
    const up = z > (z0 + z1) / 2 ? 1 : -1;
    for (let k = 0; k < 3; k++) nor.setXYZ(i + k, 0, 0, up);
  }
  return out;
}

/** Phyllotaxis-free concentric dots, the way real speaker grilles are drilled. */
export function concentricDots(radius: number, pitch: number): Point[] {
  const pts: Point[] = [[0, 0]];
  for (let ring = 1; ring * pitch <= radius; ring++) {
    const n = ring * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.13;
      pts.push([Math.cos(a) * ring * pitch, Math.sin(a) * ring * pitch]);
    }
  }
  return pts;
}

/** Closed, tumble-proof solid for loose parts: rounded on both faces, centred on the origin, axis along Y. */
export function looseSolid(outline: Outline, reach: number, height: number, bevel: number, dish = 0.02) {
  const top = capProfile(height, bevel, reach, dish, 7, 6);
  const bottom: Profile = [];
  for (let i = 7; i >= 1; i--) {
    const a = (i / 7) * (Math.PI / 2);
    bottom.push({ d: bevel - bevel * Math.cos(a), z: bevel - bevel * Math.sin(a) });
  }
  bottom.push({ d: 0, z: bevel });
  bottom.unshift({ d: reach, z: 0 });
  const geo = loft(outline, [...bottom, ...top.slice(1)], true);
  geo.translate(0, 0, -height / 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}
