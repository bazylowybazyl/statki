// Pomocnik testu `smugiSlonca` (wzorzec „bez flagi”): skrót WGSL fragmentu nieba kamer 3D (createSkySphereMeshMaterial(U))
// zbudowanego w ŚWIEŻYM procesie (identyfikatory węzłów zależą od tego, co zbudowano wcześniej). node tests/helpers/nieboWgsl.mjs <repo>
import './bezKarty.mjs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const repo = process.argv[2];
globalThis.window = globalThis.window || {};
const THREE = await import(pathToFileURL(join(repo, 'node_modules/three/build/three.webgpu.js')).href);
const M = await import(pathToFileURL(join(repo, 'src/3d/skySphere.tsl.js')).href);
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false; r.highPrecision = true;
const mat = M.createSkySphereMeshMaterial(M.createSkySphereUniforms(new THREE.Texture(), new THREE.Texture()));
const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), mat);
const b = r.backend.createNodeBuilder(mesh, r);
b.material = mat; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mat;
b.build();
const w = b.fragmentShader;
console.log(createHash('sha256').update(w).digest('hex'), w.length);
