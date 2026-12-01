/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Physically-Based 3D Raytracer, Mathematical Surface Plotter & Crisp Typography Renderer
 *
 * Pure-TypeScript zero-dependency raster image synthesis engine:
 *   - Analytic 3D ray-sphere, ray-plane, ray-annulus & heightfield raymarching
 *   - Schlick Fresnel dielectrics (glass/water refraction via Snell's law), conductor metals, matte Oren-Nayar/Lambertian
 *   - Rayleigh/Mie atmospheric sky dome, volumetric fog attenuation, water ripples & oak/marble procedural textures
 *   - Relativistic accretion-disk & ringed exoplanet astrophysics visualization (tagged clearly as visualization)
 *   - High-precision Mandelbrot / Julia complex fractals & 3D harmonic wave surfaces with Viridis/Inferno colormaps
 *   - Crisp 5x7 bitmap pixel typography & anti-aliased vector badge primitives
 */

import {
  acesFilmicToneMap,
  applyOpticalToneAndGrading,
  encodeRgbaToDataUrl,
  linearToSrgb,
  OpticalTreatment,
  RgbaImageBuffer
} from './hiImageCodecAndOps';

export type PhysicalSceneArchetype =
  | 'optics_glass_still_life'
  | 'alpine_landscape_water'
  | 'cosmic_astrophysics'
  | 'mathematical_fractal'
  | 'wave_harmonic_surface'
  | 'greeting_contextual_emblem'
  | 'architecture_landmark'
  | 'futuristic_city'
  | 'mechanical_robot'
  | 'stylized_vehicle'
  | 'microscopic_cell'
  | 'abstract_polyhedral_math';

export interface PhysicalRenderRequest {
  prompt: string;
  archetype?: PhysicalSceneArchetype;
  width?: number;
  height?: number;
  styleTreatment?: OpticalTreatment;
  seed?: number;
  supersample?: 1 | 2;
  exposureEv?: number;
}

export interface PhysicalRenderOutput {
  buffer: RgbaImageBuffer;
  dataUrl: string;
  archetypeUsed: PhysicalSceneArchetype;
  width: number;
  height: number;
  renderLatencyMs: number;
  sceneNotes: string;
  epistemicTag: string;
}

// ==========================================
// 1. VECTOR MATH & DETERMINISTIC PROCEDURAL NOISE
// ==========================================

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const add3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul3 = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const hadamard3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x * b.x, y: a.y * b.y, z: a.z * b.z });
const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
});
const len3 = (a: Vec3): number => Math.sqrt(dot3(a, a));
const norm3 = (a: Vec3): Vec3 => {
  const l = len3(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const reflect3 = (v: Vec3, n: Vec3): Vec3 => sub3(v, mul3(n, 2 * dot3(v, n)));
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t
});

function refract3(uv: Vec3, n: Vec3, etaiOverEtat: number): Vec3 | null {
  const cosTheta = Math.min(-dot3(uv, n), 1.0);
  const sin2Theta = etaiOverEtat * etaiOverEtat * (1 - cosTheta * cosTheta);
  if (sin2Theta > 1.0) return null; // Total internal reflection
  const rOutPerp = mul3(add3(uv, mul3(n, cosTheta)), etaiOverEtat);
  const rOutParallel = mul3(n, -Math.sqrt(Math.abs(1.0 - dot3(rOutPerp, rOutPerp))));
  return add3(rOutPerp, rOutParallel);
}

function schlickFresnel(cosine: number, ior: number): number {
  let r0 = (1 - ior) / (1 + ior);
  r0 = r0 * r0;
  return r0 + (1 - r0) * Math.pow(Math.max(0, 1 - cosine), 5);
}

function hash2D(ix: number, iy: number, seed = 17): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number, seed = 17): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, y: number, octaves = 5, seed = 17): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
    freq *= 2.04;
    amp *= 0.49;
  }
  return val;
}

// ==========================================
// 2. COLOR PALETTE PARSING FROM USER PROMPT
// ==========================================

const NAMED_COLORS_LINEAR: Record<string, Vec3> = {
  red: v3(0.75, 0.08, 0.06),
  crimson: v3(0.65, 0.05, 0.1),
  blue: v3(0.08, 0.28, 0.82),
  cobalt: v3(0.06, 0.18, 0.72),
  emerald: v3(0.06, 0.56, 0.34),
  green: v3(0.09, 0.52, 0.18),
  gold: v3(0.88, 0.62, 0.16),
  golden: v3(0.92, 0.65, 0.18),
  yellow: v3(0.85, 0.75, 0.1),
  amber: v3(0.82, 0.44, 0.08),
  orange: v3(0.86, 0.34, 0.06),
  purple: v3(0.45, 0.14, 0.72),
  violet: v3(0.52, 0.18, 0.8),
  cyan: v3(0.08, 0.68, 0.78),
  teal: v3(0.06, 0.48, 0.52),
  white: v3(0.88, 0.89, 0.91),
  silver: v3(0.76, 0.78, 0.82),
  copper: v3(0.85, 0.42, 0.25),
  black: v3(0.05, 0.055, 0.065)
};

function parseColorFromSlice(text: string, fallback: Vec3): Vec3 {
  const lower = text.toLowerCase();
  for (const [name, col] of Object.entries(NAMED_COLORS_LINEAR)) {
    if (new RegExp(`\\b${name}\\b`).test(lower)) return col;
  }
  return fallback;
}

export function resolveArchetypeFromPrompt(prompt: string): PhysicalSceneArchetype {
  const lower = prompt.toLowerCase();
  if (/^(hi|hello|hey|good morning|good evening|greetings)\b/.test(lower.trim()) && lower.trim().length < 48) {
    return 'greeting_contextual_emblem';
  }
  if (/\b(mandelbrot|julia|fractal|complex plane)\b/.test(lower)) {
    return 'mathematical_fractal';
  }
  if (/\b(wave interference|harmonic surface|sinc|3d plot|mathematical surface|fourier|mesh grid)\b/.test(lower)) {
    return 'wave_harmonic_surface';
  }
  if (/\b(torus|polyhedron|polyhedral|hyperbolic|impossible|mobius|dodecahedron|tesseract|geometric sculpture|abstract mathematical)\b/.test(lower)) {
    return 'abstract_polyhedral_math';
  }
  if (/\b(microscopic|cell|organelle|mitochondria|nucleus|bacteria|virus|membrane|biology)\b/.test(lower)) {
    return 'microscopic_cell';
  }
  if (/\b(robot|android|mech|mecha|automaton|cyborg)\b/.test(lower)) {
    return 'mechanical_robot';
  }
  if (/\b(car|ferrari|sports car|sedan|suv|truck|vehicle|supercar|motorcycle|highway)\b/.test(lower)) {
    return 'stylized_vehicle';
  }
  if (/\b(futuristic city|cyberpunk|skyline|skyscraper|neon city|metropolis|sci-fi city)\b/.test(lower)) {
    return 'futuristic_city';
  }
  if (/\b(temple|cathedral|parthenon|colosseum|monument|historical building|palace|architecture|archway|columns|fort|castle)\b/.test(lower)) {
    return 'architecture_landmark';
  }
  if (/\b(black hole|accretion|saturn|planet|exoplanet|cosmos|nebula|orbit|rings|solar|moon|galaxy|wormhole)\b/.test(lower)) {
    return 'cosmic_astrophysics';
  }
  if (/\b(mountain|landscape|lake|ocean|river|sunset|forest|horizon|valley|sea|sunrise|water reflection|clouds)\b/.test(lower)) {
    return 'alpine_landscape_water';
  }
  return 'optics_glass_still_life';
}

export function hasExplicitOpticsSubject(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return /\b(sphere|spheres|orb|orbs|glass|crystal|prism|refract|refraction|metal\s+ball|steel\s+ball|copper\s+sphere|chrome\s+sphere|marble\s+checker|optics\s+still\s+life|caustic|dielectric|wooden\s+table)\b/.test(
    lower
  );
}

export function hasNonRaytracerPrimarySubject(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return /\b(car|cars|ferrari|lamborghini|porsche|sports\s+car|supercar|sedan|suv|truck|motorcycle|bike|bicycle|train|bus|vehicle|flying\s+vehicle|spaceship|aircraft|airplane|jet|helicopter|drone|boat|ship|cat|kitten|dog|puppy|wolf|lion|tiger|bear|fox|eagle|bird|horse|animal|creature|dragon|human|person|people|man|woman|girl|boy|child|portrait|face|astronaut|soldier|cyberpunk\s+character|city|cityscape|metropolis|skyline|street|building|buildings|skyscraper|house|interior|room|sofa|couch|chair|furniture|kitchen|microscopic|microscope|bacteria|virus|neuron|cellular|biology\s+cell|surreal|dreamscape)\b/.test(
    lower
  );
}

export function isPromptSupportedByPhysicalRaytracer(prompt: string): boolean {
  if (hasNonRaytracerPrimarySubject(prompt) && !hasExplicitOpticsSubject(prompt)) {
    return false;
  }
  const arch = resolveArchetypeFromPrompt(prompt);
  if (arch === 'optics_glass_still_life') {
    return hasExplicitOpticsSubject(prompt);
  }
  if (
    arch === 'mechanical_robot' ||
    arch === 'stylized_vehicle' ||
    arch === 'futuristic_city' ||
    arch === 'architecture_landmark' ||
    arch === 'microscopic_cell'
  ) {
    // Open generative diffusion T2I is primary for photorealistic complex scenes unless explicit 3D raytracer requested
    return /\b(3d|raytrace|raytracer|wireframe|procedural|low poly)\b/i.test(prompt);
  }
  if (arch === 'alpine_landscape_water' && /\b(road|highway|street|car|vehicle|city|building)\b/i.test(prompt)) {
    return false;
  }
  return true;
}

// ==========================================
// 3. 3D OPTICS & GLASS STILL-LIFE RAYTRACER
// ==========================================

interface SphereObject {
  center: Vec3;
  radius: number;
  kind: 'glass' | 'metal' | 'matte';
  albedo: Vec3;
  ior?: number;
  fuzz?: number;
}

function hitSphere(center: Vec3, radius: number, ro: Vec3, rd: Vec3, tMin: number, tMax: number): number | null {
  const oc = sub3(ro, center);
  const a = dot3(rd, rd);
  const halfB = dot3(oc, rd);
  const c = dot3(oc, oc) - radius * radius;
  const disc = halfB * halfB - a * c;
  if (disc < 0) return null;
  const sqrtd = Math.sqrt(disc);
  let root = (-halfB - sqrtd) / a;
  if (root < tMin || root > tMax) {
    root = (-halfB + sqrtd) / a;
    if (root < tMin || root > tMax) return null;
  }
  return root;
}

function buildOpticsSceneFromPrompt(prompt: string, seed: number): {
  spheres: SphereObject[];
  sunDir: Vec3;
  floorMode: 'oak_wood' | 'marble_checker' | 'emerald_slate';
  isSunset: boolean;
} {
  const lower = prompt.toLowerCase();
  const isSunset = /\b(sunset|golden|dusk|warm|evening)\b/.test(lower);
  const floorMode: 'oak_wood' | 'marble_checker' | 'emerald_slate' = /\b(wood|wooden|oak|table)\b/.test(lower)
    ? 'oak_wood'
    : /\b(emerald|jade|forest)\b/.test(lower)
    ? 'emerald_slate'
    : 'marble_checker';

  // Parse positional color hints ("red ... on the left", "blue ... on the right", "glass")
  const leftClause = lower.match(/(?:\b(?:left|first)\b[^,.]{0,40}|[^,.]{0,35}\bon the left\b)/)?.[0] || lower;
  const rightClause = lower.match(/(?:\b(?:right|last)\b[^,.]{0,40}|[^,.]{0,35}\bon the right\b)/)?.[0] || lower;

  const leftCol = parseColorFromSlice(leftClause, NAMED_COLORS_LINEAR.copper);
  const rightCol = parseColorFromSlice(rightClause, NAMED_COLORS_LINEAR.cobalt);
  const hasExplicitGlass = /\b(glass|crystal|water|refract|prism|transparent|lens|sphere|orb)\b/.test(lower);

  const spheres: SphereObject[] = [
    // Center primary hero sphere: optical glass or parsed dominant object
    {
      center: v3(0, 0.88, -3.1),
      radius: 0.88,
      kind: hasExplicitGlass || !/\b(matte|clay)\b/.test(lower) ? 'glass' : 'matte',
      albedo: v3(0.96, 0.99, 1.0),
      ior: 1.52
    },
    // Left sphere
    {
      center: v3(-1.85, 0.68, -3.45),
      radius: 0.68,
      kind: /\b(metal|gold|silver|chrome|steel|car|robot)\b/.test(leftClause) ? 'metal' : 'matte',
      albedo: leftCol,
      fuzz: 0.08
    },
    // Right sphere
    {
      center: v3(1.82, 0.64, -3.35),
      radius: 0.64,
      kind: 'metal',
      albedo: rightCol,
      fuzz: /\bmatte\b/.test(rightClause) ? 0.35 : 0.06
    },
    // Background accent orb for spatial depth
    {
      center: v3(0.75 + ((seed % 7) - 3) * 0.08, 0.34, -1.95),
      radius: 0.34,
      kind: 'matte',
      albedo: parseColorFromSlice(lower, NAMED_COLORS_LINEAR.emerald)
    }
  ];

  const sunDir = norm3(isSunset ? v3(-0.65, 0.28, -0.7) : v3(0.55, 0.68, -0.45));
  return { spheres, sunDir, floorMode, isSunset };
}

function traceOpticsRay(
  ro: Vec3,
  rd: Vec3,
  scene: ReturnType<typeof buildOpticsSceneFromPrompt>,
  depth = 0
): Vec3 {
  if (depth > 5) return v3(0, 0, 0);

  let closestT = 1e9;
  let hitKind: 'sky' | 'floor' | 'sphere' = 'sky';
  let hitSphereObj: SphereObject | null = null;

  // Floor plane at y = 0
  if (rd.y < -1e-4) {
    const tPlane = -ro.y / rd.y;
    if (tPlane > 1e-4 && tPlane < closestT) {
      closestT = tPlane;
      hitKind = 'floor';
    }
  }

  for (const sp of scene.spheres) {
    const t = hitSphere(sp.center, sp.radius, ro, rd, 1e-3, closestT);
    if (t !== null && t < closestT) {
      closestT = t;
      hitKind = 'sphere';
      hitSphereObj = sp;
    }
  }

  if (hitKind === 'sky') {
    const tSky = 0.5 * (rd.y + 1.0);
    const zenith = scene.isSunset ? v3(0.08, 0.14, 0.38) : v3(0.14, 0.38, 0.85);
    const horizon = scene.isSunset ? v3(0.95, 0.45, 0.18) : v3(0.72, 0.84, 0.96);
    let sky = mix3(horizon, zenith, Math.pow(Math.max(0, tSky), 0.72));
    const sunDot = Math.max(0, dot3(rd, scene.sunDir));
    sky = add3(sky, mul3(scene.isSunset ? v3(2.8, 1.3, 0.4) : v3(2.2, 2.0, 1.6), Math.pow(sunDot, 42)));
    sky = add3(sky, mul3(v3(0.45, 0.28, 0.14), Math.pow(sunDot, 5)));
    return sky;
  }

  const hitPt = add3(ro, mul3(rd, closestT));

  if (hitKind === 'floor') {
    const normal = v3(0, 1, 0);
    let albedo: Vec3;
    if (scene.floorMode === 'oak_wood') {
      const grain = fbm2D(hitPt.x * 1.4, hitPt.z * 7.5, 4);
      const ring = 0.5 + 0.5 * Math.sin(hitPt.x * 4.5 + grain * 8.0);
      albedo = mix3(v3(0.19, 0.1, 0.045), v3(0.44, 0.25, 0.11), ring);
    } else if (scene.floorMode === 'emerald_slate') {
      const n = fbm2D(hitPt.x * 2.2, hitPt.z * 2.2, 4);
      albedo = mix3(v3(0.06, 0.18, 0.15), v3(0.14, 0.34, 0.28), n);
    } else {
      const checker = (Math.floor(hitPt.x * 1.15) + Math.floor(hitPt.z * 1.15)) & 1;
      albedo = checker === 0 ? v3(0.76, 0.77, 0.79) : v3(0.14, 0.16, 0.2);
    }

    // Shadow check + simulated caustic glow under glass sphere
    let inShadow = false;
    for (const sp of scene.spheres) {
      if (hitSphere(sp.center, sp.radius, add3(hitPt, v3(0, 1e-3, 0)), scene.sunDir, 1e-3, 40) !== null) {
        if (sp.kind !== 'glass') inShadow = true;
      }
    }
    const glassCenter = scene.spheres[0].center;
    const distToCaustic = Math.hypot(hitPt.x - (glassCenter.x - scene.sunDir.x * 0.45), hitPt.z - (glassCenter.z - scene.sunDir.z * 0.45));
    const caustic = Math.exp(-distToCaustic * distToCaustic * 4.2) * 0.85;

    const ndl = Math.max(0, dot3(normal, scene.sunDir));
    const directLight = inShadow ? 0.14 : 0.14 + ndl * 1.15;
    const skyAmb = 0.24;
    let color = hadamard3(albedo, v3(directLight + skyAmb + caustic, directLight + skyAmb * 1.05 + caustic, directLight + skyAmb * 1.15 + caustic));

    // Subtle floor Fresnel reflection
    const reflDir = reflect3(rd, normal);
    const refl = traceOpticsRay(add3(hitPt, v3(0, 1e-3, 0)), reflDir, scene, depth + 1);
    const fres = 0.04 + 0.16 * Math.pow(1 - Math.max(0, -rd.y), 4);
    color = mix3(color, refl, fres);
    const fog = 1 - Math.exp(-closestT * 0.025);
    return mix3(color, v3(0.6, 0.68, 0.78), fog);
  }

  // Hit Sphere
  const sp = hitSphereObj!;
  const outwardNormal = norm3(sub3(hitPt, sp.center));

  if (sp.kind === 'glass') {
    const frontFace = dot3(rd, outwardNormal) < 0;
    const normal = frontFace ? outwardNormal : mul3(outwardNormal, -1);
    const ior = sp.ior || 1.5;
    const ratio = frontFace ? 1 / ior : ior;
    const cosTheta = Math.min(-dot3(rd, normal), 1.0);
    const fres = schlickFresnel(cosTheta, ior);
    const refrDir = refract3(rd, normal, ratio);
    const reflDir = reflect3(rd, normal);
    const reflCol = traceOpticsRay(add3(hitPt, mul3(normal, 1e-3)), reflDir, scene, depth + 1);
    if (!refrDir) return reflCol;
    const refrCol = traceOpticsRay(add3(hitPt, mul3(normal, -1e-3)), norm3(refrDir), scene, depth + 1);
    const combined = mix3(hadamard3(refrCol, sp.albedo), reflCol, Math.min(0.95, fres + 0.08));
    // Crisp solar specular highlight
    const halfVec = norm3(sub3(scene.sunDir, rd));
    const spec = Math.pow(Math.max(0, dot3(normal, halfVec)), 140) * 2.4;
    return add3(combined, v3(spec, spec, spec));
  }

  if (sp.kind === 'metal') {
    const reflDir = norm3(reflect3(rd, outwardNormal));
    const refl = traceOpticsRay(add3(hitPt, mul3(outwardNormal, 1e-3)), reflDir, scene, depth + 1);
    const halfVec = norm3(sub3(scene.sunDir, rd));
    const spec = Math.pow(Math.max(0, dot3(outwardNormal, halfVec)), 75) * 1.4;
    const ndl = Math.max(0, dot3(outwardNormal, scene.sunDir));
    return add3(hadamard3(sp.albedo, add3(refl, v3(ndl * 0.45, ndl * 0.45, ndl * 0.45))), mul3(sp.albedo, spec));
  }

  // Matte diffuse + soft shadow + rim specular
  let shadowed = false;
  for (const other of scene.spheres) {
    if (other === sp) continue;
    if (hitSphere(other.center, other.radius, add3(hitPt, mul3(outwardNormal, 1e-3)), scene.sunDir, 1e-3, 30) !== null) {
      shadowed = true;
      break;
    }
  }
  const ndl = Math.max(0, dot3(outwardNormal, scene.sunDir));
  const halfVec = norm3(sub3(scene.sunDir, rd));
  const softSpec = Math.pow(Math.max(0, dot3(outwardNormal, halfVec)), 28) * (shadowed ? 0.04 : 0.25);
  const ambientSky = 0.22 + 0.14 * outwardNormal.y;
  const light = shadowed ? ambientSky : ambientSky + ndl * 1.2;
  return add3(hadamard3(sp.albedo, v3(light, light, light)), v3(softSpec, softSpec, softSpec));
}

// ==========================================
// 3B. MULTI-PRIMITIVE 3D GEOMETRY INTERSECTORS (BOX, CYLINDER, CONE, TORUS) & COMPOSITION ENGINE
// ==========================================

type PrimitiveKind = 'box' | 'cylinder_y' | 'cylinder_x' | 'cone_y' | 'sphere' | 'torus_z';
type PrimitiveMaterial = 'matte' | 'metal' | 'glass' | 'emissive';

interface ScenePrimitive {
  kind: PrimitiveKind;
  center: Vec3;
  size: Vec3; // box half-extents (x,y,z), cyl (radius, halfH, 0), cone (baseR, height, 0), sphere (r,0,0), torus (R, r, 0)
  mat: PrimitiveMaterial;
  albedo: Vec3;
  emission?: Vec3;
  checkerFloorTag?: boolean;
}

function intersectBox(ro: Vec3, rd: Vec3, center: Vec3, half: Vec3, tMin: number, tMax: number): { t: number; n: Vec3 } | null {
  let t0 = tMin;
  let t1 = tMax;
  let hitAxis = -1;
  let hitSign = 1;

  const roA = [ro.x - center.x, ro.y - center.y, ro.z - center.z];
  const rdA = [rd.x, rd.y, rd.z];
  const hA = [half.x, half.y, half.z];

  for (let i = 0; i < 3; i++) {
    const invD = Math.abs(rdA[i]) > 1e-7 ? 1 / rdA[i] : 1e8;
    let tNear = (-hA[i] - roA[i]) * invD;
    let tFar = (hA[i] - roA[i]) * invD;
    let sign = invD < 0 ? 1 : -1;
    if (tNear > tFar) {
      const tmp = tNear;
      tNear = tFar;
      tFar = tmp;
    }
    if (tNear > t0) {
      t0 = tNear;
      hitAxis = i;
      hitSign = sign;
    }
    if (tFar < t1) t1 = tFar;
    if (t0 > t1) return null;
  }
  if (hitAxis < 0) return null;
  const n = v3(hitAxis === 0 ? hitSign : 0, hitAxis === 1 ? hitSign : 0, hitAxis === 2 ? hitSign : 0);
  return { t: t0, n };
}

function intersectCylinderY(
  ro: Vec3,
  rd: Vec3,
  center: Vec3,
  radius: number,
  halfH: number,
  tMin: number,
  tMax: number
): { t: number; n: Vec3 } | null {
  const ox = ro.x - center.x;
  const oz = ro.z - center.z;
  const a = rd.x * rd.x + rd.z * rd.z;
  let bestT = tMax;
  let bestN: Vec3 | null = null;

  if (a > 1e-8) {
    const b = 2 * (ox * rd.x + oz * rd.z);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t > tMin && t < bestT) {
          const hy = ro.y + rd.y * t - center.y;
          if (Math.abs(hy) <= halfH) {
            bestT = t;
            bestN = norm3(v3(ox + rd.x * t, 0, oz + rd.z * t));
          }
        }
      }
    }
  }

  // Top & bottom caps
  if (Math.abs(rd.y) > 1e-7) {
    for (const sign of [-1, 1]) {
      const tCap = (center.y + sign * halfH - ro.y) / rd.y;
      if (tCap > tMin && tCap < bestT) {
        const px = ro.x + rd.x * tCap - center.x;
        const pz = ro.z + rd.z * tCap - center.z;
        if (px * px + pz * pz <= radius * radius) {
          bestT = tCap;
          bestN = v3(0, sign, 0);
        }
      }
    }
  }

  return bestN ? { t: bestT, n: bestN } : null;
}

function intersectCylinderX(
  ro: Vec3,
  rd: Vec3,
  center: Vec3,
  radius: number,
  halfW: number,
  tMin: number,
  tMax: number
): { t: number; n: Vec3 } | null {
  const swRo = v3(ro.y - center.y, ro.x - center.x, ro.z - center.z);
  const swRd = v3(rd.y, rd.x, rd.z);
  const hit = intersectCylinderY(swRo, swRd, v3(0, 0, 0), radius, halfW, tMin, tMax);
  if (!hit) return null;
  return { t: hit.t, n: v3(hit.n.y, hit.n.x, hit.n.z) };
}

function intersectConeY(
  ro: Vec3,
  rd: Vec3,
  baseCenter: Vec3,
  baseR: number,
  height: number,
  tMin: number,
  tMax: number
): { t: number; n: Vec3 } | null {
  const apexY = baseCenter.y + height;
  const k = (baseR / Math.max(0.01, height)) ** 2;
  const ox = ro.x - baseCenter.x;
  const oy = ro.y - apexY;
  const oz = ro.z - baseCenter.z;

  const a = rd.x * rd.x + rd.z * rd.z - k * rd.y * rd.y;
  const b = 2 * (ox * rd.x + oz * rd.z - k * oy * rd.y);
  const c = ox * ox + oz * oz - k * oy * oy;
  const disc = b * b - 4 * a * c;
  let bestT = tMax;
  let bestN: Vec3 | null = null;

  if (disc >= 0 && Math.abs(a) > 1e-8) {
    const sq = Math.sqrt(disc);
    for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
      if (t > tMin && t < bestT) {
        const y = ro.y + rd.y * t;
        if (y >= baseCenter.y && y <= apexY) {
          const px = ro.x + rd.x * t - baseCenter.x;
          const pz = ro.z + rd.z * t - baseCenter.z;
          const rHere = Math.hypot(px, pz) || 1;
          bestT = t;
          bestN = norm3(v3(px / rHere, baseR / height, pz / rHere));
        }
      }
    }
  }

  return bestN ? { t: bestT, n: bestN } : null;
}

function intersectTorusZApprox(
  ro: Vec3,
  rd: Vec3,
  center: Vec3,
  R: number,
  r: number,
  tMin: number,
  tMax: number
): { t: number; n: Vec3 } | null {
  // Fast sphere-tracing SDF for clean analytical torus
  const boundingR = R + r + 0.05;
  const bHit = hitSphere(center, boundingR, ro, rd, tMin, tMax);
  if (bHit === null) return null;

  let t = Math.max(tMin, bHit - 0.1);
  for (let step = 0; step < 36; step++) {
    if (t >= tMax) return null;
    const p = sub3(add3(ro, mul3(rd, t)), center);
    const qx = Math.hypot(p.x, p.y) - R;
    const d = Math.hypot(qx, p.z) - r;
    if (d < 0.002) {
      const eps = 0.003;
      const sdf = (pt: Vec3) => Math.hypot(Math.hypot(pt.x, pt.y) - R, pt.z) - r;
      const nx = sdf(add3(p, v3(eps, 0, 0))) - sdf(add3(p, v3(-eps, 0, 0)));
      const ny = sdf(add3(p, v3(0, eps, 0))) - sdf(add3(p, v3(0, -eps, 0)));
      const nz = sdf(add3(p, v3(0, 0, eps))) - sdf(add3(p, v3(0, 0, -eps)));
      return { t, n: norm3(v3(nx, ny, nz)) };
    }
    t += Math.max(0.004, d * 0.85);
  }
  return null;
}

function hitScenePrimitive(
  pr: ScenePrimitive,
  ro: Vec3,
  rd: Vec3,
  tMin: number,
  tMax: number
): { t: number; n: Vec3 } | null {
  switch (pr.kind) {
    case 'box':
      return intersectBox(ro, rd, pr.center, pr.size, tMin, tMax);
    case 'cylinder_y':
      return intersectCylinderY(ro, rd, pr.center, pr.size.x, pr.size.y, tMin, tMax);
    case 'cylinder_x':
      return intersectCylinderX(ro, rd, pr.center, pr.size.x, pr.size.y, tMin, tMax);
    case 'cone_y':
      return intersectConeY(ro, rd, pr.center, pr.size.x, pr.size.y, tMin, tMax);
    case 'torus_z':
      return intersectTorusZApprox(ro, rd, pr.center, pr.size.x, pr.size.y, tMin, tMax);
    case 'sphere': {
      const t = hitSphere(pr.center, pr.size.x, ro, rd, tMin, tMax);
      if (t === null) return null;
      const p = add3(ro, mul3(rd, t));
      return { t, n: norm3(sub3(p, pr.center)) };
    }
  }
}

interface MultiPrimitiveSceneConfig {
  primitives: ScenePrimitive[];
  sunDir: Vec3;
  skyZenith: Vec3;
  skyHorizon: Vec3;
  floorType: 'stone_plaza' | 'wet_asphalt' | 'grid_lab' | 'organic_membrane';
  cameraPos: Vec3;
  cameraLookAt: Vec3;
  note: string;
}

function buildMultiPrimitiveScene(
  archetype: Exclude<
    PhysicalSceneArchetype,
    'optics_glass_still_life' | 'alpine_landscape_water' | 'cosmic_astrophysics' | 'mathematical_fractal' | 'wave_harmonic_surface' | 'greeting_contextual_emblem'
  >,
  prompt: string,
  seed: number
): MultiPrimitiveSceneConfig {
  const accent = parseColorFromSlice(prompt, NAMED_COLORS_LINEAR.cyan);
  const warmAccent = parseColorFromSlice(prompt, NAMED_COLORS_LINEAR.crimson);
  const prims: ScenePrimitive[] = [];

  if (archetype === 'architecture_landmark') {
    // Classical Parthenon / Monument with stepped marble base, fluted columns, architrave & triangular pediment cone/roof
    const marble = v3(0.86, 0.83, 0.77);
    const stoneDark = v3(0.55, 0.51, 0.45);
    prims.push({ kind: 'box', center: v3(0, 0.14, -4.4), size: v3(2.4, 0.14, 1.3), mat: 'matte', albedo: stoneDark });
    prims.push({ kind: 'box', center: v3(0, 0.34, -4.4), size: v3(2.15, 0.08, 1.1), mat: 'matte', albedo: marble });
    for (const cx of [-1.7, -1.02, -0.34, 0.34, 1.02, 1.7]) {
      prims.push({ kind: 'cylinder_y', center: v3(cx, 1.28, -3.55), size: v3(0.14, 0.86, 0), mat: 'matte', albedo: marble });
    }
    prims.push({ kind: 'box', center: v3(0, 2.28, -4.25), size: v3(2.15, 0.16, 1.05), mat: 'matte', albedo: marble });
    prims.push({ kind: 'box', center: v3(0, 1.28, -4.6), size: v3(1.5, 0.88, 0.55), mat: 'matte', albedo: v3(0.32, 0.28, 0.24) });
    // Central dome/spire or pediment tower
    prims.push({ kind: 'cone_y', center: v3(0, 2.44, -4.25), size: v3(1.9, 0.75, 0), mat: 'matte', albedo: v3(0.76, 0.62, 0.44) });
    // Courtyard obelisk
    prims.push({ kind: 'box', center: v3(-2.6, 0.9, -2.6), size: v3(0.22, 0.9, 0.22), mat: 'matte', albedo: stoneDark });
    prims.push({ kind: 'cone_y', center: v3(-2.6, 1.8, -2.6), size: v3(0.24, 0.38, 0), mat: 'metal', albedo: v3(0.88, 0.72, 0.25) });
    return {
      primitives: prims,
      sunDir: norm3(v3(0.55, 0.48, -0.58)),
      skyZenith: v3(0.12, 0.34, 0.84),
      skyHorizon: v3(0.84, 0.74, 0.62),
      floorType: 'stone_plaza',
      cameraPos: v3(1.1, 1.4, 1.5),
      cameraLookAt: v3(0, 1.35, -4.1),
      note: 'Multi-primitive procedural classical architecture (stepped plinth, colonnade cylinders, entablature, cone pediment, obelisk).'
    };
  }

  if (archetype === 'futuristic_city') {
    const towers = [
      { x: -2.4, z: -5.4, w: 0.58, h: 2.3, col: v3(0.14, 0.18, 0.28), neon: v3(0.1, 0.88, 0.95) },
      { x: -1.1, z: -4.4, w: 0.52, h: 1.85, col: v3(0.16, 0.16, 0.24), neon: v3(0.95, 0.22, 0.65) },
      { x: 0.05, z: -6.0, w: 0.72, h: 3.1, col: v3(0.11, 0.15, 0.26), neon: accent },
      { x: 1.35, z: -4.8, w: 0.54, h: 2.1, col: v3(0.15, 0.18, 0.26), neon: v3(0.95, 0.55, 0.12) },
      { x: 2.55, z: -5.6, w: 0.62, h: 2.55, col: v3(0.12, 0.15, 0.22), neon: v3(0.2, 0.92, 0.65) }
    ];
    for (const tw of towers) {
      prims.push({ kind: 'box', center: v3(tw.x, tw.h, tw.z), size: v3(tw.w, tw.h, tw.w * 0.9), mat: 'metal', albedo: tw.col });
      prims.push({ kind: 'box', center: v3(tw.x, tw.h * 1.4, tw.z + tw.w * 0.85), size: v3(tw.w * 0.72, 0.06, 0.06), mat: 'emissive', albedo: tw.neon, emission: mul3(tw.neon, 2.4) });
      prims.push({ kind: 'cylinder_y', center: v3(tw.x, tw.h * 2 + 0.45, tw.z), size: v3(0.05, 0.45, 0), mat: 'metal', albedo: v3(0.75, 0.8, 0.88) });
    }
    // Elevated skybridge
    prims.push({ kind: 'box', center: v3(0.1, 1.95, -4.6), size: v3(1.75, 0.12, 0.28), mat: 'metal', albedo: v3(0.28, 0.34, 0.42) });
    prims.push({ kind: 'box', center: v3(0.1, 1.95, -4.3), size: v3(1.6, 0.04, 0.04), mat: 'emissive', albedo: v3(0.15, 0.88, 0.98), emission: v3(0.4, 2.2, 2.6) });
    return {
      primitives: prims,
      sunDir: norm3(v3(-0.35, 0.22, -0.85)),
      skyZenith: v3(0.03, 0.05, 0.14),
      skyHorizon: v3(0.32, 0.12, 0.42),
      floorType: 'wet_asphalt',
      cameraPos: v3(0, 1.25, 1.7),
      cameraLookAt: v3(0, 1.65, -4.8),
      note: 'Multi-primitive procedural futuristic skyline (metallic skyscrapers, neon beacons, skybridge, wet reflective plaza).'
    };
  }

  if (archetype === 'mechanical_robot') {
    const armor = parseColorFromSlice(prompt, v3(0.68, 0.72, 0.78));
    const darkFrame = v3(0.14, 0.16, 0.2);
    // Feet & legs (boxes + cylinders)
    prims.push({ kind: 'box', center: v3(-0.46, 0.14, -3.2), size: v3(0.24, 0.14, 0.38), mat: 'metal', albedo: darkFrame });
    prims.push({ kind: 'box', center: v3(0.46, 0.14, -3.2), size: v3(0.24, 0.14, 0.38), mat: 'metal', albedo: darkFrame });
    prims.push({ kind: 'cylinder_y', center: v3(-0.46, 0.85, -3.25), size: v3(0.19, 0.58, 0), mat: 'metal', albedo: armor });
    prims.push({ kind: 'cylinder_y', center: v3(0.46, 0.85, -3.25), size: v3(0.19, 0.58, 0), mat: 'metal', albedo: armor });
    // Pelvis & armored chest torso
    prims.push({ kind: 'box', center: v3(0, 1.52, -3.25), size: v3(0.62, 0.18, 0.34), mat: 'metal', albedo: darkFrame });
    prims.push({ kind: 'box', center: v3(0, 2.22, -3.25), size: v3(0.76, 0.52, 0.42), mat: 'metal', albedo: armor });
    // Glowing chest core
    prims.push({ kind: 'cylinder_y', center: v3(0, 2.25, -2.81), size: v3(0.2, 0.06, 0), mat: 'emissive', albedo: accent, emission: mul3(accent, 2.8) });
    // Shoulders & cylindrical arms
    prims.push({ kind: 'box', center: v3(-1.02, 2.52, -3.25), size: v3(0.24, 0.22, 0.26), mat: 'metal', albedo: warmAccent });
    prims.push({ kind: 'box', center: v3(1.02, 2.52, -3.25), size: v3(0.24, 0.22, 0.26), mat: 'metal', albedo: warmAccent });
    prims.push({ kind: 'cylinder_y', center: v3(-1.05, 1.82, -3.2), size: v3(0.15, 0.5, 0), mat: 'metal', albedo: armor });
    prims.push({ kind: 'cylinder_y', center: v3(1.05, 1.82, -3.2), size: v3(0.15, 0.5, 0), mat: 'metal', albedo: armor });
    // Head + glowing visor bar + antenna
    prims.push({ kind: 'box', center: v3(0, 3.04, -3.22), size: v3(0.36, 0.28, 0.34), mat: 'metal', albedo: armor });
    prims.push({ kind: 'box', center: v3(0, 3.06, -2.87), size: v3(0.26, 0.07, 0.04), mat: 'emissive', albedo: v3(0.15, 0.9, 1.0), emission: v3(0.35, 2.4, 2.9) });
    prims.push({ kind: 'cylinder_y', center: v3(0.25, 3.45, -3.22), size: v3(0.03, 0.2, 0), mat: 'metal', albedo: darkFrame });
    return {
      primitives: prims,
      sunDir: norm3(v3(0.6, 0.65, -0.4)),
      skyZenith: v3(0.12, 0.16, 0.24),
      skyHorizon: v3(0.32, 0.36, 0.44),
      floorType: 'grid_lab',
      cameraPos: v3(0.45, 2.05, 1.45),
      cameraLookAt: v3(0, 1.85, -3.25),
      note: 'Articulated multi-primitive mechanical robot (boxy chest/head, glowing visor/reactor, cylindrical limbs & shoulders).'
    };
  }

  if (archetype === 'stylized_vehicle') {
    const carPaint = parseColorFromSlice(prompt, NAMED_COLORS_LINEAR.red);
    const tireCol = v3(0.06, 0.065, 0.075);
    const rimCol = v3(0.76, 0.79, 0.84);
    // Lower chassis & upper aerodynamic cabin canopy
    prims.push({ kind: 'box', center: v3(0, 0.56, -3.4), size: v3(0.92, 0.28, 1.85), mat: 'metal', albedo: carPaint });
    prims.push({ kind: 'box', center: v3(0, 0.98, -3.62), size: v3(0.74, 0.22, 0.88), mat: 'glass', albedo: v3(0.12, 0.2, 0.28) });
    // Rear wing spoiler
    prims.push({ kind: 'box', center: v3(0, 1.02, -5.05), size: v3(0.88, 0.05, 0.18), mat: 'metal', albedo: v3(0.1, 0.1, 0.12) });
    // Dual glowing headlights
    prims.push({ kind: 'box', center: v3(-0.62, 0.58, -1.53), size: v3(0.18, 0.07, 0.04), mat: 'emissive', albedo: v3(1, 0.95, 0.82), emission: v3(2.8, 2.5, 2.0) });
    prims.push({ kind: 'box', center: v3(0.62, 0.58, -1.53), size: v3(0.18, 0.07, 0.04), mat: 'emissive', albedo: v3(1, 0.95, 0.82), emission: v3(2.8, 2.5, 2.0) });
    // 4 cylindrical wheels + rims
    for (const wz of [-2.25, -4.45]) {
      for (const wx of [-0.94, 0.94]) {
        prims.push({ kind: 'cylinder_x', center: v3(wx, 0.34, wz), size: v3(0.34, 0.14, 0), mat: 'matte', albedo: tireCol });
        prims.push({ kind: 'cylinder_x', center: v3(wx * 1.04, 0.34, wz), size: v3(0.2, 0.06, 0), mat: 'metal', albedo: rimCol });
      }
    }
    return {
      primitives: prims,
      sunDir: norm3(v3(0.55, 0.45, -0.65)),
      skyZenith: v3(0.12, 0.32, 0.78),
      skyHorizon: v3(0.9, 0.62, 0.42),
      floorType: 'wet_asphalt',
      cameraPos: v3(2.1, 1.15, 0.35),
      cameraLookAt: v3(0, 0.62, -3.4),
      note: 'Multi-primitive procedural sports vehicle (painted chassis box, glass canopy, spoiler, glowing headlights, 4 cylindrical wheels).'
    };
  }

  if (archetype === 'microscopic_cell') {
    // Organic organelle geometry: central nucleus sphere + elongated mitochondria capsules/cylinders + translucent cell membrane
    prims.push({ kind: 'sphere', center: v3(-0.15, 1.1, -3.2), size: v3(0.58, 0, 0), mat: 'matte', albedo: v3(0.38, 0.16, 0.56) });
    prims.push({ kind: 'sphere', center: v3(-0.1, 1.15, -2.95), size: v3(0.22, 0, 0), mat: 'emissive', albedo: v3(0.75, 0.35, 0.95), emission: v3(0.7, 0.35, 1.0) });
    prims.push({ kind: 'cylinder_x', center: v3(1.05, 0.9, -3.0), size: v3(0.22, 0.48, 0), mat: 'matte', albedo: v3(0.88, 0.36, 0.22) });
    prims.push({ kind: 'cylinder_x', center: v3(-1.25, 1.45, -3.35), size: v3(0.18, 0.42, 0), mat: 'matte', albedo: v3(0.18, 0.74, 0.52) });
    prims.push({ kind: 'torus_z', center: v3(0.1, 1.05, -3.15), size: v3(1.65, 0.16, 0), mat: 'glass', albedo: v3(0.45, 0.85, 0.92) });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + (seed % 5) * 0.2;
      prims.push({
        kind: 'cylinder_y',
        center: v3(Math.cos(ang) * 0.95, 0.45 + (i % 3) * 0.4, -2.75 - Math.sin(ang) * 0.4),
        size: v3(0.08, 0.14, 0),
        mat: 'matte',
        albedo: v3(0.25, 0.68, 0.82)
      });
    }
    return {
      primitives: prims,
      sunDir: norm3(v3(0.35, 0.85, -0.35)),
      skyZenith: v3(0.04, 0.14, 0.2),
      skyHorizon: v3(0.09, 0.28, 0.34),
      floorType: 'organic_membrane',
      cameraPos: v3(0.15, 1.35, 1.15),
      cameraLookAt: v3(0, 1.05, -3.15),
      note: 'Procedural cellular biology scene (stained nucleus, mitochondria cylinders, glass lipid membrane torus, ribosomes).'
    };
  }

  // abstract_polyhedral_math: Interlocking geometric torus + floating metallic cubes + stepped spires
  prims.push({ kind: 'torus_z', center: v3(0, 1.35, -3.2), size: v3(0.92, 0.22, 0), mat: 'metal', albedo: v3(0.86, 0.68, 0.24) });
  prims.push({ kind: 'box', center: v3(0, 1.35, -3.2), size: v3(0.42, 0.42, 0.42), mat: 'glass', albedo: v3(0.65, 0.92, 1.0) });
  prims.push({ kind: 'box', center: v3(-1.55, 0.72, -3.5), size: v3(0.36, 0.72, 0.36), mat: 'metal', albedo: v3(0.16, 0.48, 0.86) });
  prims.push({ kind: 'cone_y', center: v3(1.55, 0.0, -3.5), size: v3(0.54, 1.65, 0), mat: 'metal', albedo: v3(0.78, 0.26, 0.44) });
  return {
    primitives: prims,
    sunDir: norm3(v3(0.5, 0.72, -0.45)),
    skyZenith: v3(0.08, 0.12, 0.28),
    skyHorizon: v3(0.55, 0.64, 0.78),
    floorType: 'grid_lab',
    cameraPos: v3(0.6, 1.6, 1.25),
    cameraLookAt: v3(0, 1.2, -3.3),
    note: 'Multi-primitive mathematical polyhedral composition (golden torus, glass cube, metallic monolith prism, cone).'
  };
}

function traceMultiPrimitiveRay(ro: Vec3, rd: Vec3, cfg: MultiPrimitiveSceneConfig, depth = 0): Vec3 {
  if (depth > 3) return cfg.skyHorizon;

  let closestT = 1e9;
  let bestN = v3(0, 1, 0);
  let hitPrim: ScenePrimitive | null = null;
  let hitFloor = false;

  if (rd.y < -1e-4) {
    const tPlane = -ro.y / rd.y;
    if (tPlane > 1e-4 && tPlane < closestT) {
      closestT = tPlane;
      hitFloor = true;
    }
  }

  for (const pr of cfg.primitives) {
    const hit = hitScenePrimitive(pr, ro, rd, 1e-3, closestT);
    if (hit && hit.t < closestT) {
      closestT = hit.t;
      bestN = hit.n;
      hitPrim = pr;
      hitFloor = false;
    }
  }

  if (!hitFloor && !hitPrim) {
    const tSky = Math.max(0, rd.y);
    let sky = mix3(cfg.skyHorizon, cfg.skyZenith, Math.pow(tSky, 0.68));
    const sunDot = Math.max(0, dot3(rd, cfg.sunDir));
    sky = add3(sky, mul3(v3(2.2, 1.9, 1.5), Math.pow(sunDot, 55)));
    return sky;
  }

  const hitPt = add3(ro, mul3(rd, closestT));

  if (hitFloor) {
    let albedo = v3(0.2, 0.22, 0.25);
    let reflStrength = 0.08;
    if (cfg.floorType === 'stone_plaza') {
      const tile = (Math.floor(hitPt.x * 1.4) + Math.floor(hitPt.z * 1.4)) & 1;
      albedo = tile === 0 ? v3(0.74, 0.68, 0.58) : v3(0.58, 0.52, 0.44);
    } else if (cfg.floorType === 'wet_asphalt') {
      const n = fbm2D(hitPt.x * 2.5, hitPt.z * 2.5, 3);
      albedo = mix3(v3(0.05, 0.06, 0.08), v3(0.11, 0.13, 0.16), n);
      reflStrength = 0.34;
    } else if (cfg.floorType === 'organic_membrane') {
      const ripple = 0.5 + 0.5 * Math.sin(hitPt.x * 3.0) * Math.cos(hitPt.z * 3.0);
      albedo = mix3(v3(0.06, 0.22, 0.26), v3(0.14, 0.38, 0.42), ripple);
    } else {
      const gx = Math.abs(hitPt.x - Math.round(hitPt.x));
      const gz = Math.abs(hitPt.z - Math.round(hitPt.z));
      albedo = gx < 0.03 || gz < 0.03 ? v3(0.12, 0.55, 0.68) : v3(0.16, 0.18, 0.22);
      reflStrength = 0.14;
    }

    let inShadow = false;
    const shadowOrigin = add3(hitPt, v3(0, 2e-3, 0));
    for (const pr of cfg.primitives) {
      if (hitScenePrimitive(pr, shadowOrigin, cfg.sunDir, 1e-3, 30) !== null) {
        inShadow = true;
        break;
      }
    }
    const ndl = Math.max(0, dot3(v3(0, 1, 0), cfg.sunDir));
    const lit = inShadow ? 0.18 : 0.24 + ndl * 1.1;
    let col = mul3(albedo, lit);
    if (reflStrength > 0.02 && depth < 2) {
      const reflDir = reflect3(rd, v3(0, 1, 0));
      const refl = traceMultiPrimitiveRay(shadowOrigin, reflDir, cfg, depth + 1);
      col = mix3(col, refl, reflStrength);
    }
    const fog = 1 - Math.exp(-closestT * 0.032);
    return mix3(col, cfg.skyHorizon, fog);
  }

  const pr = hitPrim!;
  if (pr.mat === 'emissive') {
    return pr.emission || mul3(pr.albedo, 2.2);
  }

  if (pr.mat === 'glass') {
    const reflDir = norm3(reflect3(rd, bestN));
    const refl = traceMultiPrimitiveRay(add3(hitPt, mul3(bestN, 2e-3)), reflDir, cfg, depth + 1);
    const halfVec = norm3(sub3(cfg.sunDir, rd));
    const spec = Math.pow(Math.max(0, dot3(bestN, halfVec)), 95) * 1.9;
    return add3(mix3(mul3(pr.albedo, 0.65), refl, 0.45), v3(spec, spec, spec));
  }

  if (pr.mat === 'metal') {
    const reflDir = norm3(reflect3(rd, bestN));
    const refl = traceMultiPrimitiveRay(add3(hitPt, mul3(bestN, 2e-3)), reflDir, cfg, depth + 1);
    const ndl = Math.max(0, dot3(bestN, cfg.sunDir));
    const halfVec = norm3(sub3(cfg.sunDir, rd));
    const spec = Math.pow(Math.max(0, dot3(bestN, halfVec)), 64) * 1.25;
    return add3(hadamard3(pr.albedo, add3(mul3(refl, 0.72), v3(0.28 + ndl * 0.6, 0.28 + ndl * 0.6, 0.28 + ndl * 0.6))), mul3(pr.albedo, spec));
  }

  let shadowed = false;
  const shOrigin = add3(hitPt, mul3(bestN, 2e-3));
  for (const other of cfg.primitives) {
    if (other === pr) continue;
    if (hitScenePrimitive(other, shOrigin, cfg.sunDir, 1e-3, 30) !== null) {
      shadowed = true;
      break;
    }
  }
  const ndl = Math.max(0, dot3(bestN, cfg.sunDir));
  const halfVec = norm3(sub3(cfg.sunDir, rd));
  const softSpec = Math.pow(Math.max(0, dot3(bestN, halfVec)), 24) * (shadowed ? 0.03 : 0.22);
  const ambient = 0.26 + 0.14 * bestN.y;
  const light = shadowed ? ambient : ambient + ndl * 1.1;
  return add3(mul3(pr.albedo, light), v3(softSpec, softSpec, softSpec));
}

// ==========================================
// 4. ALPINE MOUNTAIN & REFLECTIVE WATER LAKE RAYTRACER
// ==========================================

function mountainTerrainHeight(x: number, z: number, seed: number): number {
  const ridge = Math.abs(fbm2D(x * 0.19 + 4.2, z * 0.19 - 2.1, 5, seed) - 0.5) * 2.0;
  const peak = Math.pow(1.0 - ridge, 1.8) * 3.6;
  const valleyMask = Math.min(1, Math.max(0, (Math.abs(x) - 1.1) * 0.35 + (-z - 3.5) * 0.18));
  return peak * valleyMask - 0.25;
}

function traceAlpineLandscape(ro: Vec3, rd: Vec3, prompt: string, seed: number): Vec3 {
  const isSunset = /\b(sunset|golden|dusk|warm|evening|orange)\b/.test(prompt.toLowerCase());
  const isNight = /\b(night|moon|star|midnight)\b/.test(prompt.toLowerCase());
  const sunDir = norm3(isSunset ? v3(-0.32, 0.17, -0.93) : isNight ? v3(0.28, 0.42, -0.86) : v3(0.45, 0.55, -0.7));

  const renderSky = (dir: Vec3): Vec3 => {
    const t = Math.max(0, dir.y);
    const zenith = isNight ? v3(0.015, 0.025, 0.08) : isSunset ? v3(0.11, 0.13, 0.34) : v3(0.09, 0.32, 0.82);
    const horizon = isNight ? v3(0.06, 0.09, 0.18) : isSunset ? v3(1.05, 0.42, 0.12) : v3(0.68, 0.82, 0.96);
    let col = mix3(horizon, zenith, Math.pow(t, 0.55));
    // Clouds
    if (dir.y > 0.04) {
      const cx = (dir.x / (dir.y + 0.18)) * 1.4;
      const cz = (dir.z / (dir.y + 0.18)) * 1.4;
      const cl = Math.max(0, fbm2D(cx, cz, 4, seed + 5) - 0.52) * 2.1;
      const cloudCol = isSunset ? v3(1.0, 0.55, 0.32) : isNight ? v3(0.14, 0.16, 0.24) : v3(0.95, 0.96, 0.98);
      col = mix3(col, cloudCol, Math.min(0.75, cl * Math.min(1, dir.y * 5)));
    }
    const sunDot = Math.max(0, dot3(dir, sunDir));
    const solarDisk = isNight ? v3(1.4, 1.45, 1.65) : isSunset ? v3(4.0, 1.65, 0.5) : v3(3.2, 2.9, 2.3);
    col = add3(col, mul3(solarDisk, Math.pow(sunDot, 160)));
    col = add3(col, mul3(isSunset ? v3(0.65, 0.25, 0.08) : v3(0.28, 0.28, 0.26), Math.pow(sunDot, 6)));
    return col;
  };

  // Water lake at y = 0.0
  let waterT = 1e9;
  if (rd.y < -1e-4) {
    waterT = -ro.y / rd.y;
  }

  // Terrain raymarch
  let t = 0.25;
  let hitTerrain = false;
  for (let i = 0; i < 68; i++) {
    if (t > 28 || t > waterT) break;
    const p = add3(ro, mul3(rd, t));
    const h = mountainTerrainHeight(p.x, p.z, seed);
    const diff = p.y - h;
    if (diff < 0.025 * t) {
      hitTerrain = true;
      break;
    }
    t += Math.max(0.08, diff * 0.45);
  }

  if (hitTerrain) {
    const p = add3(ro, mul3(rd, t));
    const eps = 0.04;
    const n = norm3(
      v3(
        mountainTerrainHeight(p.x - eps, p.z, seed) - mountainTerrainHeight(p.x + eps, p.z, seed),
        2 * eps,
        mountainTerrainHeight(p.x, p.z - eps, seed) - mountainTerrainHeight(p.x, p.z + eps, seed)
      )
    );
    const snowFactor = Math.min(1, Math.max(0, (p.y - 1.35) * 1.4 + (n.y - 0.6) * 0.9));
    const forestColor = v3(0.08, 0.22, 0.09);
    const graniteColor = v3(0.24, 0.22, 0.21);
    const baseRock = mix3(forestColor, graniteColor, Math.min(1, Math.max(0, (p.y - 0.45) * 1.2)));
    const albedo = mix3(baseRock, v3(0.92, 0.95, 0.98), snowFactor);
    const ndl = Math.max(0, dot3(n, sunDir));
    const amb = isSunset ? v3(0.22, 0.16, 0.24) : v3(0.18, 0.24, 0.34);
    const sunCol = isSunset ? v3(1.5, 0.85, 0.45) : v3(1.25, 1.18, 1.08);
    const shaded = hadamard3(albedo, add3(amb, mul3(sunCol, ndl)));
    const fog = 1 - Math.exp(-t * 0.048);
    return mix3(shaded, renderSky(v3(rd.x, 0.06, rd.z)), fog);
  }

  if (waterT < 28) {
    const wp = add3(ro, mul3(rd, waterT));
    const wave1 = Math.sin(wp.x * 3.8 + wp.z * 9.5) * 0.015;
    const wave2 = (fbm2D(wp.x * 2.8, wp.z * 5.2, 3, seed) - 0.5) * 0.045;
    const wn = norm3(v3(wave1, 1.0, wave2));
    const reflRd = norm3(reflect3(rd, wn));
    // Trace upward reflection against sky (simplified fast sky + dark mountain silhouette reflection)
    let reflCol = renderSky(v3(reflRd.x, Math.abs(reflRd.y), reflRd.z));
    const mountainHApprox = mountainTerrainHeight(wp.x, wp.z - 8, seed);
    if (reflRd.y * 8 < mountainHApprox) {
      reflCol = mul3(reflCol, 0.45);
    }
    const fres = schlickFresnel(Math.max(0, -dot3(rd, wn)), 1.333);
    const deepWater = isSunset ? v3(0.04, 0.06, 0.09) : v3(0.02, 0.09, 0.16);
    const waterCol = mix3(deepWater, reflCol, Math.min(0.95, fres + 0.22));
    const fog = 1 - Math.exp(-waterT * 0.032);
    return mix3(waterCol, renderSky(v3(rd.x, 0.05, rd.z)), fog);
  }

  return renderSky(rd);
}

// ==========================================
// 5. COSMIC / ASTROPHYSICS RAYTRACER (PLANETARY RINGS & ACCRETION DISK)
// ==========================================

function traceCosmicAstrophysics(ro: Vec3, rd: Vec3, prompt: string, seed: number): Vec3 {
  const lower = prompt.toLowerCase();
  const isBlackHole = /\b(black hole|accretion|singularity|schwarzschild|wormhole|event horizon)\b/.test(lower);
  const planetCenter = v3(0, 0, -4.2);
  const planetRadius = isBlackHole ? 0.95 : 1.25;
  const sunDir = norm3(v3(-0.72, 0.42, 0.55));

  // Crisp procedural starfield background
  const starGridX = Math.floor(rd.x * 165);
  const starGridY = Math.floor(rd.y * 165);
  const starGridZ = Math.floor(rd.z * 165);
  const h = hash2D(starGridX * 13 + starGridZ, starGridY * 17 - starGridZ, seed);
  let bg = v3(0.008, 0.011, 0.024);
  if (h > 0.986) {
    const brightness = (h - 0.986) * 95;
    bg = add3(bg, v3(brightness * 0.9, brightness * 0.94, brightness));
  }
  const nebula = Math.max(0, fbm2D(rd.x * 2.5 + 1.1, rd.y * 2.5 - 0.7, 4, seed) - 0.48);
  bg = add3(bg, mul3(isBlackHole ? v3(0.28, 0.09, 0.04) : v3(0.06, 0.16, 0.35), nebula * 1.4));

  // Ring plane tilted slightly
  const ringNormal = norm3(v3(0.14, 0.94, 0.31));
  const denom = dot3(rd, ringNormal);
  let ringT: number | null = null;
  let ringDist = 0;
  if (Math.abs(denom) > 1e-4) {
    const tPlane = dot3(sub3(planetCenter, ro), ringNormal) / denom;
    if (tPlane > 0.1) {
      const pRing = add3(ro, mul3(rd, tPlane));
      const d = len3(sub3(pRing, planetCenter));
      const rIn = isBlackHole ? 1.25 : 1.62;
      const rOut = isBlackHole ? 3.1 : 2.65;
      if (d >= rIn && d <= rOut) {
        ringT = tPlane;
        ringDist = (d - rIn) / (rOut - rIn);
      }
    }
  }

  const sphereT = hitSphere(planetCenter, planetRadius, ro, rd, 0.1, 40);

  // Determine nearest intersection
  const renderRingAt = (tVal: number): { color: Vec3; alpha: number } => {
    const pRing = add3(ro, mul3(rd, tVal));
    if (isBlackHole) {
      const tangent = norm3(cross3(ringNormal, sub3(pRing, planetCenter)));
      const doppler = 0.65 + 0.55 * dot3(tangent, rd);
      const spiral = fbm2D(ringDist * 14, Math.atan2(pRing.z - planetCenter.z, pRing.x - planetCenter.x) * 2.0, 4, seed);
      const radialGlow = Math.pow(1.0 - ringDist, 1.35) * (0.55 + 0.7 * spiral);
      const col = mul3(v3(2.8, 0.95, 0.25), radialGlow * doppler);
      return { color: col, alpha: Math.min(0.95, radialGlow * 1.2) };
    }
    const band = 0.45 + 0.55 * Math.sin(ringDist * 38.0) * Math.cos(ringDist * 11.0);
    const cassiniGap = ringDist > 0.58 && ringDist < 0.65 ? 0.1 : 1.0;
    const inPlanetShadow = hitSphere(planetCenter, planetRadius, pRing, sunDir, 1e-3, 20) !== null;
    const ringAlbedo = mix3(v3(0.45, 0.39, 0.31), v3(0.82, 0.74, 0.61), Math.max(0, band));
    const lit = mul3(ringAlbedo, inPlanetShadow ? 0.08 : 1.05);
    return { color: lit, alpha: Math.min(0.92, (0.35 + 0.6 * Math.abs(band)) * cassiniGap) };
  };

  if (sphereT !== null && (ringT === null || sphereT < ringT)) {
    const pHit = add3(ro, mul3(rd, sphereT));
    const n = norm3(sub3(pHit, planetCenter));
    if (isBlackHole) {
      // Event horizon dark core + bright photon ring rim
      const rim = Math.pow(1.0 - Math.max(0, -dot3(rd, n)), 4.5);
      return mul3(v3(3.2, 1.15, 0.35), rim);
    }
    const lat = n.y * 9.5 + fbm2D(n.x * 2.5, n.y * 5.0, 4, seed) * 1.6;
    const bandT = 0.5 + 0.5 * Math.sin(lat);
    const planetBase = mix3(v3(0.58, 0.42, 0.26), v3(0.85, 0.76, 0.58), bandT);
    const ndl = Math.max(0.02, dot3(n, sunDir));
    const atmoRim = Math.pow(1.0 - Math.max(0, -dot3(rd, n)), 3.2) * ndl;
    return add3(mul3(planetBase, ndl * 1.18 + 0.03), mul3(v3(0.35, 0.58, 0.95), atmoRim * 0.7));
  }

  if (ringT !== null) {
    const rEval = renderRingAt(ringT);
    if (sphereT !== null && sphereT > ringT) {
      const pHit = add3(ro, mul3(rd, sphereT));
      const n = norm3(sub3(pHit, planetCenter));
      const behindCol = isBlackHole
        ? mul3(v3(2.5, 0.9, 0.3), Math.pow(1.0 - Math.max(0, -dot3(rd, n)), 4))
        : mul3(v3(0.75, 0.62, 0.44), Math.max(0.03, dot3(n, sunDir)));
      return mix3(behindCol, rEval.color, rEval.alpha);
    }
    return mix3(bg, rEval.color, rEval.alpha);
  }

  return bg;
}

// ==========================================
// 6. CRISP 5x7 BITMAP PIXEL TYPOGRAPHY & MATHEMATICAL FRACTAL / WAVE PLOTTERS
// ==========================================

const FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '01010', '00100', '00100', '00100', '01010', '10001'],
  Y: ['10001', '01010', '00100', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00010', '00100', '01000', '10000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000'],
  '(': ['00100', '01000', '10000', '10000', '10000', '01000', '00100'],
  ')': ['00100', '00010', '00001', '00001', '00001', '00010', '00100'],
  '·': ['00000', '00000', '00000', '00100', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};

export function drawBitmapText(
  img: RgbaImageBuffer,
  text: string,
  startX: number,
  startY: number,
  scale: number,
  rgbaColor: [number, number, number, number]
): void {
  const upper = text.toUpperCase();
  const [cr, cg, cb, ca] = rgbaColor;
  const alpha = ca / 255;

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    const ox = startX + i * (6 * scale);
    for (let gy = 0; gy < 7; gy++) {
      const row = glyph[gy];
      for (let gx = 0; gx < 5; gx++) {
        if (row[gx] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = Math.round(ox + gx * scale + sx);
            const py = Math.round(startY + gy * scale + sy);
            if (px < 0 || px >= img.width || py < 0 || py >= img.height) continue;
            const idx = (py * img.width + px) * 4;
            img.data[idx] = Math.round(img.data[idx] * (1 - alpha) + cr * alpha);
            img.data[idx + 1] = Math.round(img.data[idx + 1] * (1 - alpha) + cg * alpha);
            img.data[idx + 2] = Math.round(img.data[idx + 2] * (1 - alpha) + cb * alpha);
            img.data[idx + 3] = 255;
          }
        }
      }
    }
  }
}

function infernoColor(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  const r = Math.min(1, Math.max(0, 1.35 * Math.pow(x, 0.72) - 0.1 * x));
  const g = Math.min(1, Math.max(0, 1.15 * Math.pow(x, 1.85)));
  const b = Math.min(1, Math.max(0, 0.72 * Math.sin(Math.PI * Math.pow(x, 0.55)) + 0.35 * Math.pow(x, 3)));
  return [r, g, b];
}

function renderMathematicalFractal(width: number, height: number, prompt: string): RgbaImageBuffer {
  const isJulia = /\bjulia\b/i.test(prompt);
  const data = new Uint8ClampedArray(width * height * 4);
  const maxIter = 96;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const aspect = width / height;
      const nx = (x / width - 0.5) * 2.9 * (aspect / 1.33);
      const ny = (y / height - 0.5) * 2.4;

      let zr = isJulia ? nx : 0;
      let zi = isJulia ? ny : 0;
      const cr = isJulia ? -0.745 : nx - 0.52;
      const ci = isJulia ? 0.186 : ny;

      let iter = 0;
      while (zr * zr + zi * zi <= 16 && iter < maxIter) {
        const nextR = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = nextR;
        iter++;
      }

      const idx = (y * width + x) * 4;
      if (iter >= maxIter) {
        data[idx] = 8;
        data[idx + 1] = 10;
        data[idx + 2] = 18;
      } else {
        const mod = Math.sqrt(zr * zr + zi * zi);
        const smooth = iter + 1 - Math.log2(Math.max(1, Math.log2(Math.max(1.0001, mod))));
        const t = Math.min(1, Math.max(0, smooth / 42));
        const [r, g, b] = infernoColor(t);
        data[idx] = Math.round(linearToSrgb(r) * 255);
        data[idx + 1] = Math.round(linearToSrgb(g) * 255);
        data[idx + 2] = Math.round(linearToSrgb(b) * 255);
      }
      data[idx + 3] = 255;
    }
  }

  const out = { width, height, data };
  drawBitmapText(
    out,
    isJulia ? 'JULIA SET C=-0.745+0.186I' : 'MANDELBROT SET Z=Z2+C',
    12,
    height - 20,
    2,
    [225, 240, 255, 220]
  );
  return out;
}

function renderHarmonicWaveSurface(width: number, height: number): RgbaImageBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // Dark scientific blueprint canvas
      const grid = x % 32 === 0 || y % 32 === 0 ? 18 : 0;
      data[idx] = 10 + grid;
      data[idx + 1] = 16 + grid;
      data[idx + 2] = 28 + grid;
      data[idx + 3] = 255;
    }
  }

  // Painter's algorithm isometric 3D wave surface z = sinc(r) * cos(x*0.3)
  const rows = 44;
  const cols = 72;
  for (let r = 0; r < rows; r++) {
    const vz = ((r / (rows - 1)) - 0.5) * 14;
    for (let c = 0; c < cols; c++) {
      const vx = ((c / (cols - 1)) - 0.5) * 14;
      const rad = Math.sqrt(vx * vx + vz * vz) + 1e-4;
      const vy = (Math.sin(rad * 1.45) / (rad * 0.72 + 0.45)) * 2.4;

      const sx = Math.round(width * 0.5 + (vx - vz * 0.52) * (width * 0.043));
      const sy = Math.round(height * 0.57 + (vz * 0.35 + vx * 0.14 - vy * 0.62) * (height * 0.048));

      const normH = Math.min(1, Math.max(0, (vy + 0.6) / 2.9));
      const [cr, cg, cb] = infernoColor(normH * 0.92 + 0.06);
      const rgb = [
        Math.round(linearToSrgb(cr) * 255),
        Math.round(linearToSrgb(cg) * 255),
        Math.round(linearToSrgb(cb) * 255)
      ];

      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const px = sx + dx;
          const py = sy + dy;
          if (px >= 0 && px < width && py >= 0 && py < height) {
            const pIdx = (py * width + px) * 4;
            data[pIdx] = rgb[0];
            data[pIdx + 1] = rgb[1];
            data[pIdx + 2] = rgb[2];
          }
        }
      }
    }
  }

  const out = { width, height, data };
  drawBitmapText(out, '3D HARMONIC SINC WAVE SURFACE', 14, 14, 2, [56, 189, 248, 240]);
  return out;
}

function renderGreetingContextualEmblem(width = 320, height = 160): RgbaImageBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const glowDist = Math.hypot(nx - 0.18, ny - 0.5);
      const glow = Math.exp(-glowDist * glowDist * 14);
      const idx = (y * width + x) * 4;
      const baseR = 0.02 + nx * 0.025 + glow * 0.08;
      const baseG = 0.04 + ny * 0.03 + glow * 0.32;
      const baseB = 0.09 + nx * 0.06 + glow * 0.45;
      data[idx] = Math.round(linearToSrgb(baseR) * 255);
      data[idx + 1] = Math.round(linearToSrgb(baseG) * 255);
      data[idx + 2] = Math.round(linearToSrgb(baseB) * 255);
      data[idx + 3] = 255;
    }
  }

  // Draw small raytraced glowing cyan-emerald sphere icon on the left
  const iconCx = Math.round(width * 0.18);
  const iconCy = Math.round(height * 0.5);
  const iconR = Math.round(height * 0.24);
  for (let y = iconCy - iconR; y <= iconCy + iconR; y++) {
    for (let x = iconCx - iconR; x <= iconCx + iconR; x++) {
      const dx = (x - iconCx) / iconR;
      const dy = (y - iconCy) / iconR;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1 || x < 0 || x >= width || y < 0 || y >= height) continue;
      const dz = Math.sqrt(1 - r2);
      const n = v3(dx, -dy, dz);
      const light = norm3(v3(-0.5, 0.6, 0.65));
      const diff = Math.max(0.15, dot3(n, light));
      const spec = Math.pow(Math.max(0, dot3(n, norm3(add3(light, v3(0, 0, 1))))), 42) * 1.4;
      const idx = (y * width + x) * 4;
      data[idx] = Math.round(linearToSrgb(acesFilmicToneMap(0.08 * diff + spec)) * 255);
      data[idx + 1] = Math.round(linearToSrgb(acesFilmicToneMap(0.72 * diff + spec)) * 255);
      data[idx + 2] = Math.round(linearToSrgb(acesFilmicToneMap(0.88 * diff + spec)) * 255);
    }
  }

  // Thin glowing border frame
  for (let x = 2; x < width - 2; x++) {
    for (const y of [2, height - 3]) {
      const idx = (y * width + x) * 4;
      data[idx] = 34;
      data[idx + 1] = 211;
      data[idx + 2] = 238;
    }
  }

  const img = { width, height, data };
  drawBitmapText(img, 'HELLO · HI ENGINE', Math.round(width * 0.34), Math.round(height * 0.34), 2, [224, 242, 254, 255]);
  drawBitmapText(img, 'VISUAL CORE READY', Math.round(width * 0.34), Math.round(height * 0.56), 2, [52, 211, 153, 240]);
  return img;
}

// ==========================================
// 7. UNIFIED RAYTRACE CAMERA & PUBLIC ENTRYPOINT
// ==========================================

export function renderPhysicalScene3D(req: PhysicalRenderRequest): PhysicalRenderOutput {
  const t0 = performance.now();
  const archetype = req.archetype || resolveArchetypeFromPrompt(req.prompt);
  const seed = Number.isFinite(req.seed) ? Number(req.seed) : 42;
  const treatment: OpticalTreatment = req.styleTreatment || 'natural';

  if (archetype === 'greeting_contextual_emblem') {
    const w = req.width || 320;
    const h = req.height || 160;
    let buf = renderGreetingContextualEmblem(w, h);
    if (treatment !== 'natural' || (req.exposureEv && req.exposureEv !== 0)) {
      buf = applyOpticalToneAndGrading(buf, treatment, req.exposureEv || 0);
    }
    return {
      buffer: buf,
      dataUrl: encodeRgbaToDataUrl(buf.width, buf.height, buf.data),
      archetypeUsed: archetype,
      width: buf.width,
      height: buf.height,
      renderLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
      sceneNotes: 'Minimalist contextual greeting emblem rendered with 3D shaded orb and crisp bitmap typography.',
      epistemicTag: 'Procedural 3D Badge'
    };
  }

  const width = Math.min(720, Math.max(128, req.width || 448));
  const height = Math.min(720, Math.max(128, req.height || 336));

  if (archetype === 'mathematical_fractal') {
    let buf = renderMathematicalFractal(width, height, req.prompt);
    if (treatment !== 'natural' || (req.exposureEv && req.exposureEv !== 0)) {
      buf = applyOpticalToneAndGrading(buf, treatment, req.exposureEv || 0);
    }
    return {
      buffer: buf,
      dataUrl: encodeRgbaToDataUrl(buf.width, buf.height, buf.data),
      archetypeUsed: archetype,
      width: buf.width,
      height: buf.height,
      renderLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
      sceneNotes: 'Complex plane smooth escape-time Mandelbrot/Julia fractal with inferno colormap.',
      epistemicTag: 'Exact Complex Dynamics Visualization'
    };
  }

  if (archetype === 'wave_harmonic_surface') {
    let buf = renderHarmonicWaveSurface(width, height);
    if (treatment !== 'natural' || (req.exposureEv && req.exposureEv !== 0)) {
      buf = applyOpticalToneAndGrading(buf, treatment, req.exposureEv || 0);
    }
    return {
      buffer: buf,
      dataUrl: encodeRgbaToDataUrl(buf.width, buf.height, buf.data),
      archetypeUsed: archetype,
      width: buf.width,
      height: buf.height,
      renderLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
      sceneNotes: '3D sinc radial harmonic interference wave surface plotted in isometric projection.',
      epistemicTag: 'Exact Mathematical Surface Plot'
    };
  }

  // True 3D Raytraced Renderings (Multi-Primitive Procedural Compositions + Optics + Terrain + Astrophysics)
  const isMultiPrim =
    archetype === 'architecture_landmark' ||
    archetype === 'futuristic_city' ||
    archetype === 'mechanical_robot' ||
    archetype === 'stylized_vehicle' ||
    archetype === 'microscopic_cell' ||
    archetype === 'abstract_polyhedral_math';

  const multiPrimCfg = isMultiPrim ? buildMultiPrimitiveScene(archetype, req.prompt, seed) : null;
  const supersample = req.supersample === 2 ? 2 : 1;
  const aspect = width / height;
  const ro = multiPrimCfg
    ? multiPrimCfg.cameraPos
    : archetype === 'alpine_landscape_water'
    ? v3(0, 0.85, 1.5)
    : archetype === 'cosmic_astrophysics'
    ? v3(0, 0.65, 1.4)
    : v3(0, 1.35, 1.65);
  const lookAt = multiPrimCfg
    ? multiPrimCfg.cameraLookAt
    : archetype === 'alpine_landscape_water'
    ? v3(0, 0.72, -5.0)
    : archetype === 'cosmic_astrophysics'
    ? v3(0, 0, -4.2)
    : v3(0, 0.62, -3.1);

  const forward = norm3(sub3(lookAt, ro));
  const right = norm3(cross3(forward, v3(0, 1, 0)));
  const up = cross3(right, forward);
  const fovRad = (48 * Math.PI) / 180;
  const halfH = Math.tan(fovRad / 2);
  const halfW = aspect * halfH;

  const opticsScene =
    archetype === 'optics_glass_still_life' ? buildOpticsSceneFromPrompt(req.prompt, seed) : null;

  const data = new Uint8ClampedArray(width * height * 4);
  const exposureGain = Math.pow(2, req.exposureEv || 0);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      const samples = supersample * supersample;

      for (let sy = 0; sy < supersample; sy++) {
        for (let sx = 0; sx < supersample; sx++) {
          const u = ((x + (sx + 0.5) / supersample) / width) * 2 - 1;
          const v = 1 - ((y + (sy + 0.5) / supersample) / height) * 2;
          const rd = norm3(add3(forward, add3(mul3(right, u * halfW), mul3(up, v * halfH))));

          let rad: Vec3;
          if (multiPrimCfg) {
            rad = traceMultiPrimitiveRay(ro, rd, multiPrimCfg);
          } else if (archetype === 'alpine_landscape_water') {
            rad = traceAlpineLandscape(ro, rd, req.prompt, seed);
          } else if (archetype === 'cosmic_astrophysics') {
            rad = traceCosmicAstrophysics(ro, rd, req.prompt, seed);
          } else {
            rad = traceOpticsRay(ro, rd, opticsScene!);
          }
          accR += rad.x;
          accG += rad.y;
          accB += rad.z;
        }
      }

      const r = acesFilmicToneMap((accR / samples) * exposureGain);
      const g = acesFilmicToneMap((accG / samples) * exposureGain);
      const b = acesFilmicToneMap((accB / samples) * exposureGain);

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(linearToSrgb(r) * 255);
      data[idx + 1] = Math.round(linearToSrgb(g) * 255);
      data[idx + 2] = Math.round(linearToSrgb(b) * 255);
      data[idx + 3] = 255;
    }
  }

  let buf: RgbaImageBuffer = { width, height, data };
  if (treatment !== 'natural') {
    buf = applyOpticalToneAndGrading(buf, treatment, 0);
  }

  const epistemicTag =
    archetype === 'cosmic_astrophysics' && /\b(wormhole|singularity|black hole)\b/i.test(req.prompt)
      ? 'Theoretical Astrophysical Visualization (Geometric Optics Render)'
      : multiPrimCfg
      ? 'Procedural Multi-Primitive 3D Geometry Render (Not Learned Diffusion)'
      : 'Pure-TS 3D Physical Raytraced Render';

  return {
    buffer: buf,
    dataUrl: encodeRgbaToDataUrl(buf.width, buf.height, buf.data),
    archetypeUsed: archetype,
    width: buf.width,
    height: buf.height,
    renderLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
    sceneNotes: multiPrimCfg
      ? multiPrimCfg.note
      : `Rendered via Pure-TS 3D Raytracer (${archetype}, ${width}x${height}, SSAA=${supersample}x${supersample}, ACES Filmic).`,
    epistemicTag
  };
}
