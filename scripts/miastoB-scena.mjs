// Zestaw Palma Nova w Node: układ miasta na ringu, gotowe listy i materiał bez karty. Dla testów i `scripts/miastoB-podglad.mjs`.
import '../tests/helpers/bezKarty.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from '../tests/helpers/atrapaGpu.mjs';
import { daneMiasta } from '../tests/helpers/miastoB.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { wczytajPlikiZestawu } from '../src/3d/miastoB/zestawPliki.js';
import { wczytajZestaw } from '../src/3d/miastoB/zestaw.js';

export const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.self ??= globalThis;
// pliki zestawu i obrazki drzew z dysku zamiast z serwera
const siec = globalThis.fetch; globalThis.fetch = async (u, ...r) => { if (!String(u).startsWith('file:')) return siec(u, ...r); const p = fileURLToPath(String(u)); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 };
/** `R` — promień planety (Ziemia albo Planeta 21), `slonce` — kierunek ku Słońcu w RAMIE miasta. */
export function ukladTestowy(R = 6371000) {
  const plan = planOrbity21({ x: 3e6, y: -2e6, R }, { x: 6.2e7, y: 2.6e7 }, HALA), d = daneMiasta();
  return utworzUkladB({ orbita: plan.orbita, dane: d.dane, mapy: d.mapy, srodekRingu: plan.srodek, poczatek: { x: plan.srodek.x + 9e5, y: plan.srodek.y - 7e5 } });
}
/** Pliki zestawu z katalogu (domyślnie z assets). */
export const plikiZKatalogu = (kat) => wczytajPlikiZestawu(async (u) => { const p = path.join(kat, path.basename(fileURLToPath(u))); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); });
export const KATALOG = path.join(KORZEN, 'assets/terra-nova/miasto-b');
/** Słońce koncepcji: zza rufy, z lewej, 49° nad płaszczyzną ringu. */
export const SLONCE_B = [-.42, .50, .756];

export async function scenaB({ kat = KATALOG, slonce = SLONCE_B, uklad = ukladTestowy(), pliki = null } = {}) {
  const W = utworzRameB(uklad), l = new THREE.Vector3(...slonce).normalize(); W.slonce.value.copy(l);
  const c = W.obrot.value.x, s = W.obrot.value.y, wScenie = uniform(new THREE.Vector3(l.x * c - l.y * s, l.x * s + l.y * c, l.z));
  const Z = pliki ?? await plikiZKatalogu(kat), z = await wczytajZestaw({ uklad, slonce: wScenie, W, pliki: Z });
  return { uklad, W, slonce: wScenie, pliki: Z, z };
}
/** Kadr gry za okrętem w miejscu planu `x`: oko 3654 m od celu, 22° w dół (otwarty kanał). `dy` — bok, `kat` — pochylenie [°], `d` — odległość. */
export function kadrGry(uklad, x, { kat = 22, d = 3654, nad = 266, obrot = 0, fov = 50, bok = 0 } = {}) {
  const wy = {}; uklad.rama(x, -2160 - bok, 419, wy); const a = wy.kat + obrot, k = kat * Math.PI / 180, przod = [Math.cos(k) * Math.cos(a), Math.cos(k) * Math.sin(a), -Math.sin(k)];
  return { oko: { x: wy.x - przod[0] * d, y: wy.y - przod[1] * d, z: wy.z + nad - przod[2] * d }, widok: { przod, fov, aspect: 16 / 9, wiersze: 1080, gotowe: true } };
}
/** Widok z punktu na punkt, oba w planie. */
export function kadrPunkt(uklad, oko, cel, fov = 50) { const a = {}, b = {}; uklad.rama(...oko, a); uklad.rama(...cel, b); const f = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...f); return { oko: { x: a.x, y: a.y, z: a.z }, widok: { przod: f.map((v) => v / l), fov, aspect: 16 / 9, wiersze: 1080, gotowe: true } }; }

/** WGSL materiałów siatek z budowy three: { nazwa: { v, f, builder } }. */
export async function wgslSiatek(siatki, W, uklad) {
  const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
  const scena = new THREE.Scene(), grupa = new THREE.Group(); grupa.position.set(uklad.zero.x, uklad.zero.y, 0); grupa.rotation.z = uklad.kurs0; scena.add(grupa); grupa.add(...siatki); scena.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 5, 1e7); cam.updateMatrixWorld(); const wyn = {};
  for (const m of siatki) { const q = { object: m, material: m.material, geometry: m.geometry, scene: scena, camera: cam }; void q; const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = scena; b.camera = cam; b.material = m.material; b.context.material = m.material; b.build(); wyn[m.name] = { v: b.vertexShader, f: b.fragmentShader, builder: b }; }
  return { wyn, renderer, scena, cam, A };
}
