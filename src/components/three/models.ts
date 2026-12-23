import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedMesh, LatheGeometry, Material, Matrix4, Mesh, MeshStandardMaterial, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type ModelName = 'boundary' | 'drift' | 'adept' | 'logic' | 'omni';

/** Eased pointer state handed to every model, each frame it needs drawing. */
export type Pose = {
  hover: number;  // 0 at rest, 1 while hovered
  x: number;      // pointer on the ground plane, world units
  z: number;
  push: number;   // -1..1, side of the boundary the pointer is attacking from
};

export type Model = {
  object: Group;
  update: (pose: Pose) => void;
  /** Resting boundary height at x. Only the decision surface has one. */
  boundaryAt?: (x: number) => number;
};

const metal = (color: string, roughness: number, metalness = 1) =>
  new MeshStandardMaterial({ color, roughness, metalness });
const titan = () => metal('#b8bbbf', 0.36);
const gold = () => metal('#d8a214', 0.28);
const graphite = () => metal('#4a5057', 0.42, 0.8);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function add(group: Group, geometry: BufferGeometry, material: Material) {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/* ── Decision boundary: a field of pins, split by a gold line ─────────────── */
function boundary(): Model {
  const N = 48, STEP = 0.23, RADIUS = 5.3, BASE = -1.35;
  const boundaryAt = (x: number) => -0.95 * Math.sin(x * 0.62 + 0.5) - 0.35 * Math.sin(x * 1.35 - 1);

  // Pin profile with a small bevel, unit length, darkened towards the base
  const profile = [[0, 0], [0.081, 0], [0.094, -0.011], [0.094, -0.3], [0.094, -1]].map(([r, y]) => new Vector2(r, y));
  const geometry = new LatheGeometry(profile, 14);
  // Lathe profiles run bottom to top, so flip the winding of this top-down one
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  geometry.computeVertexNormals();
  const pos = geometry.getAttribute('position');
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) shade.fill(lerp(1, 0.16, smooth(0, 0.55, -pos.getY(i))), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new BufferAttribute(shade, 3));

  const pins: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = (i - (N - 1) / 2) * STEP, z = (j - (N - 1) / 2) * STEP, r = Math.hypot(x, z) / RADIUS;
    if (r <= 1) pins.push({ x, z, r });
  }

  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.92, vertexColors: true });
  const mesh = new InstancedMesh(geometry, material, pins.length);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(pins.length * 3), 3).setUsage(DynamicDrawUsage);
  const matrix = new Matrix4();
  pins.forEach((p, i) => mesh.setMatrixAt(i, matrix.makeTranslation(p.x, 0, p.z)));

  const cool = new Color('#c6cacf'), warm = new Color('#e6ae14');
  const object = new Group();
  object.add(mesh);

  const update = ({ hover, x: px, z: pz, push }: Pose) => {
    const m = mesh.instanceMatrix.array, c = mesh.instanceColor!.array;
    const line = (x: number) => boundaryAt(x) + push * 2.7 * Math.exp(-(((x - px) / 1.2) ** 2));
    const height = (x: number, z: number, r: number) => {
      const lift = 0.62 * hover * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / 0.8);
      const relief = Math.tanh((line(x) - z) * 0.8) + 0.2 * Math.sin(x * 0.9 - z * 0.7) + 0.12 * Math.cos(z * 1.3 + x * 0.4);
      return relief * (1 - 0.55 * smooth(0.7, 1, r)) + lift;
    };
    for (let i = 0; i < pins.length; i++) {
      const { x, z, r } = pins[i];
      const h = height(x, z, r);
      const slope = (line(x + 0.05) - line(x - 0.05)) / 0.1;
      const d = Math.abs(z - line(x)) / Math.sqrt(1 + slope * slope);
      const g = 1 - smooth(0.1, 0.165, d);
      const top = h + 0.2 * g;
      // Only height and length change, so write those two matrix cells directly
      m[i * 16 + 13] = top;
      m[i * 16 + 5] = top - BASE;
      // Shade the caps by the slope of the whole surface
      const nx = (height(x - 0.12, z, r) - height(x + 0.12, z, r)) / 0.24;
      const nz = (height(x, z - 0.12, r) - height(x, z + 0.12, r)) / 0.24;
      const light = (nx * -0.42 + 0.78 + nz * -0.46) / Math.sqrt(nx * nx + nz * nz + 1);
      const s = lerp(0.3 + 1.05 * Math.max(0, light) ** 1.5, 1.2, g * 0.85);
      c[i * 3] = lerp(cool.r, warm.r, g) * s;
      c[i * 3 + 1] = lerp(cool.g, warm.g, g) * s;
      c[i * 3 + 2] = lerp(cool.b, warm.b, g) * s;
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  };
  return { object, update, boundaryAt };
}

/* ── drift-anchor: a stack that slides away once the data drifts ──────────── */
function drift(): Model {
  const object = new Group(), base = titan(), accent = gold();
  const disc = new CylinderGeometry(1.3, 1.3, 0.13, 72);
  const discs = Array.from({ length: 15 }, (_, k) => {
    const d = add(object, disc, k === 8 ? accent : base);
    d.position.y = 0.065 + k * 0.155;
    return d;
  });
  return {
    object,
    update: ({ hover }) => {
      const t = lerp(0.18, 1, hover);
      discs.forEach((d, k) => {
        const q = Math.max(0, k - 7) ** 2;
        d.position.x = 0.024 * q * t;
        d.position.z = 0.01 * q * t;
      });
    },
  };
}

/* ── Adept: a staircase that opens to show the one step you need ──────────── */
function adept(): Model {
  const object = new Group(), base = titan(), accent = gold();
  add(object, new CylinderGeometry(0.17, 0.17, 2.75, 32), graphite()).position.y = 1.375;
  const tread = new RoundedBoxGeometry(1.35, 0.11, 0.52, 3, 0.025);
  const steps = Array.from({ length: 13 }, (_, k) => {
    const s = add(object, tread, k === 6 ? accent : base);
    s.position.y = 0.12 + k * 0.2;
    return s;
  });
  return {
    object,
    update: ({ hover }) => {
      const spread = lerp(0.2, 0.44, hover);
      steps.forEach((s, k) => {
        const a = 1.15 - (k - 6) * spread;
        s.position.x = Math.cos(a) * 0.75;
        s.position.z = Math.sin(a) * 0.75;
        s.rotation.y = -a;
      });
    },
  };
}

/* ── Logic Node: one technique pulled from a shelf of reports ─────────────── */
function logic(): Model {
  const object = new Group(), base = titan(), accent = gold();
  const slab = new RoundedBoxGeometry(0.07, 1.45, 1.9, 2, 0.018);
  const slabs = Array.from({ length: 19 }, (_, k) => {
    const s = add(object, slab, k === 7 ? accent : base);
    s.position.x = -1.62 + k * 0.18;
    return s;
  });
  return {
    object,
    update: ({ hover }) => slabs.forEach((s, k) => {
      const near = Math.exp(-(((k - 7) / 1.6) ** 2));
      s.position.y = 0.725 + (k === 7 ? lerp(0.22, 0.8, hover) : 0.12 * near * hover);
    }),
  };
}

/* ── Omni-QC: most boards stay low, the risky one stands out ──────────────── */
function omni(): Model {
  const object = new Group(), base = titan(), accent = gold();
  add(object, new RoundedBoxGeometry(3.1, 0.16, 3.1, 3, 0.04), graphite()).position.y = 0.08;
  const block = new RoundedBoxGeometry(0.42, 0.2, 0.42, 2, 0.025);
  const medium = new Set([4, 9, 10, 17, 21, 26, 29, 34]);
  const blocks = Array.from({ length: 36 }, (_, n) => {
    const risky = n === 20;
    const b = add(object, block, risky ? accent : base);
    b.position.set(-1.2 + (n % 6) * 0.48, 0, -1.2 + Math.floor(n / 6) * 0.48);
    return { b, h: risky ? 1.2 : medium.has(n) ? 0.55 : 0.2 };
  });
  return {
    object,
    update: ({ hover }) => blocks.forEach(({ b, h }) => {
      const now = lerp(0.2, h, lerp(0.35, 1, hover));
      b.scale.y = now / 0.2;
      b.position.y = 0.16 + now / 2;
    }),
  };
}

export const builders: Record<ModelName, () => Model> = { boundary, drift, adept, logic, omni };
