// Po scripts/blender/hullfall_lod.py. Uruchom z katalogu gry: node scripts/hullfall-lod.mjs [klucz…]
// Trójkąt LOD należy do jednej płyty, żeby przy rozerwaniu trzy rogi leciały razem.
// Szukamy najbliższej powierzchni LOD0, z preferencją dla zgodnego materiału.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Box3, Vector3, Triangle } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { czytajGlb, akcesor } from './statki-glb-gry.mjs';
import { MASZYNY, konwertujMaszyne, zapiszBin } from './mysliwce-glb-gry.mjs';
import { daneModelu } from '../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { MAGIA_LOD, podpisModelu } from '../src/3d/okretySzkielet/lod.js';

const plik = (nazwa, poziom) => readFileSync(`.tmp/hullfall-lod/${nazwa}-lod${poziom}.glb`);
const json = p => JSON.parse(readFileSync(p, 'utf8'));
const out = 'assets/lod3d';
const wybrane = process.argv.slice(2);
await MeshoptSimplifier.ready;
mkdirSync(out, { recursive: true });

function powierzchnia(d) {
  const { pos, tri, triStart, aabb: A } = d.glb.trafienia;
  const kolory = d.glb.partie.map(p => {
    const C = new Map();
    for (let k = 0; k < p.obj.length; k++) {
      const o = p.obj[k];
      if (!C.has(o)) C.set(o, p.col.subarray(k * 4, k * 4 + 4));
    }
    return C;
  });
  const zakryte = new Set(wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.o));
  const obiekty = d.M.nazwa.map((_, o) => o).filter(o => !zakryte.has(o) && d.M.klasa[o] !== 'grodz' && d.M.klasa[o] !== 'modul' && !d.M.nazwa[o].startsWith('czesc__kratownica') && triStart[o] < triStart[o + 1]);
  const T = new Triangle(), Q = new Vector3();
  const kara = (d.promien * 0.006) ** 2;
  return (P, m) => {
    let best = Infinity, ob = -1;
    for (const o of obiekty) {
      const b = o * 6;
      const x = Math.max(0, A[b] - P.x, P.x - A[b + 3]), y = Math.max(0, A[b + 1] - P.y, P.y - A[b + 4]);
      const z = Math.max(0, A[b + 2] - P.z, P.z - A[b + 5]);
      if (x*x + y*y + z*z >= best) continue;
      const k = kolory[m].has(o) ? 0 : kara;
      for (let j = triStart[o]; j < triStart[o + 1]; j += 3) {
        T.a.fromArray(pos, tri[j] * 3); T.b.fromArray(pos, tri[j + 1] * 3); T.c.fromArray(pos, tri[j + 2] * 3);
        const koszt = T.closestPointToPoint(P, Q).distanceToSquared(P) + k;
        if (koszt < best) { best = koszt; ob = o; }
      }
    }
    if (ob < 0) throw new Error('brak powierzchni ' + d.klucz);
    return { ob, kolor: kolory[m].get(ob) || [255, 255, 255, 255] };
  };
}

// Blender zostawił na pokładzie pierścienie bez wież. Z oryginału bierzemy
// tylko statyczne działa bez osobnego modelu gry, z własnym numerem mocowania.
function dopiszDziala(d, poziom, V, I) {
  const ruchome = new Set(wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.o));
  const dziala = d.M.nazwa.map((n, o) => !ruchome.has(o) && /^czesc__(bron-|wieza-glowna-)/.test(n));
  if (!dziala.some(Boolean)) return;
  for (const [m, p] of d.glb.partie.entries()) {
    const wgDziala = new Map();
    for (const v of p.idxP0) {
      const ob = p.obj[v];
      if (!dziala[ob]) continue;
      if (!wgDziala.has(ob)) wgDziala.set(ob, []);
      wgDziala.get(ob).push(v);
    }
    for (const [ob, src] of wgDziala) {
      // Po spawaniu ostrych krawędzi redukujemy osobno każdą wieżę i materiał.
      const pos = new Float32Array(src.length * 3);
      for (let i = 0; i < src.length; i++) pos.set(p.pos.subarray(3 * src[i], 3 * src[i] + 3), 3 * i);
      // Osobne wyspy siatki są pojedynczymi detalami. Luf nie wolno
      // scalać z innymi lufami, nawet jeśli dzielą materiał.
      const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
      const root = remap.slice();
      function znajdz(i) {
        while (i !== root[i]) { root[i] = root[root[i]]; i = root[i]; }
        return i;
      }
      for (let i = 0; i < src.length; i += 3) {
        root[znajdz(i + 1)] = znajdz(i);
        root[znajdz(i + 2)] = znajdz(i);
      }
      const wyspy = new Map();
      for (let i = 0; i < src.length; i++) {
        const k = znajdz(i);
        if (!wyspy.has(k)) wyspy.set(k, { idx: [], pudlo: new Box3() });
        const w = wyspy.get(k);
        w.idx.push(remap[i]);
        w.pudlo.expandByPoint(new Vector3().fromArray(pos, i * 3));
      }
      const t = 6 * ob, aabb = d.glb.trafienia.aabb;
      const dl = aabb[t + 3] - aabb[t];
      const prog = poziom === 1 ? Math.max(dl * 0.12, 9) : Math.max(dl * 0.19, 11);
      // Stanowisko krótsze niż próg (wyloty torped, mała podstawa PD na fregacie Marsa) zostaje w całości.
      const cale = dl < prog;
      const wynik = [];
      for (const { idx, pudlo } of wyspy.values()) {
        const r = pudlo.getSize(new Vector3());
        // Zachowaj też kontrastowe płyty dachu dużych wież.
        const dach = dl > 100 && pudlo.max.z > aabb[t + 2] + 0.57 * (aabb[t + 5] - aabb[t + 2]) && Math.min(r.x, r.y) > 0.08 * dl;
        if (Math.max(r.x, r.y, r.z) < prog && !dach && !cale) continue;
        // Tylko obłe elementy z wieloma segmentami (pierścienie i lufy).
        if (idx.length > 3 * 150) {
          const [krocej] = MeshoptSimplifier.simplify(Uint32Array.from(idx), pos, 3,
            3 * (poziom === 1 ? 80 : 40), 0.04, ['Sparse']);
          wynik.push(...krocej);
        } else wynik.push(...idx);
      }
      const A = new Vector3(), B = new Vector3(), C = new Vector3();
      for (let i = 0; i < wynik.length; i += 3) {
        A.fromArray(pos, wynik[i] * 3); B.fromArray(pos, wynik[i + 1] * 3); C.fromArray(pos, wynik[i + 2] * 3);
        const n = Triangle.getNormal(A, B, C, new Vector3());
        if (!n.lengthSq()) continue;
        for (let j = i; j < i + 3; j++) {
          const v = src[wynik[j]];
          I.push(V.length);
          V.push({ a: new Vector3().fromArray(p.pos, 3 * v), n, m, ob, kolor: p.col.subarray(v * 4, v * 4 + 4) });
        }
      }
    }
  }
}

// Bryła LOD z Blendera nie zawiera kołnierzy dodanych w eksporcie płyt.
// Jedna niska graniasta podstawa z numerem fizycznej barbety pod każdą dolną wieżą.
function dopiszBarbety(d, poziom, V, I) {
  const m = d.glb.partie.findIndex(p => p.material.name === 'stalCiemna');
  const kolor = [255, 255, 255, 255], bokow = poziom === 1 ? 8 : 5;
  for (const w of wiezeModelu(d)) {
    if (w.gora !== -1) continue;
    const ob = w.ukryjCzesc ? d.M.nazwa.indexOf(d.pj.obiekty[w.o].podpora) : w.o;
    if (ob < 0 || m < 0) continue;
    const b = d.glb.trafienia.aabb, i = 6 * ob, [x, y, z] = w.p;
    const r = (b[i + 3] - b[i]) * 0.46, start = V.length;
    for (let j = 0; j < bokow; j++) {
      const kat = 2 * Math.PI * j / bokow, n = new Vector3(Math.cos(kat), Math.sin(kat), 0);
      for (const h of [z, b[i + 5]]) V.push({ a: new Vector3(x + n.x*r, y + n.y*r, h), n, ob, m, kolor });
      const a = start + j*2, c = start + (j+1)%bokow*2;
      I.push(a, c, a+1, c, c+1, a+1);
      if (j > 1) I.push(start, a, a-2);
    }
  }
}

// Zewnętrznych trójkątów nie wolno przywiązać do grodzi. Każda dostaje osobno
// samo lico blachy, bez osprzętu. Eksport blachy zaczyna się od dwóch ośmiokątów.
function dopiszGrodzie(d, poziom, V, I) {
  if (!d.M.klasa.includes('grodz')) return;
  const m = d.glb.partie.findIndex(p => p.material.name === 'stal'), p = d.glb.partie[m];
  for (let i = 0; i < p.obj.length;) {
    const ob = p.obj[i], start = V.length;
    if (d.M.klasa[ob] === 'grodz') {
      const krok = poziom === 1 ? 1 : 2;
      for (let j = i + 8; j < i + 16; j += krok) {
        const a = new Vector3().fromArray(p.pos, 3*j), n = new Vector3().fromArray(p.nor, 3*j);
        V.push({ a, n, ob, m, kolor: p.col.subarray(4*j, 4*j+4) });
      }
      for (let j = 2; j < 8 / krok; j++) I.push(start, start+j-1, start+j);
    }
    while (p.obj[i] === ob) i++;
  }
}

// W oddaleniu oderwana maszyna nadal ma własną bryłę i numer części.
// Położenia i wymiary są już w P0, tak samo jak siatki grodzi.
function dopiszModuly(d, poziom, V, I) {
  if (!d.moduly) return;
  const m = d.glb.partie.findIndex(p => p.material.name === 'stal');
  const kolor = [42, 46, 53, 255];
  const { obiekt, srodek, wymiary } = d.moduly;
  for (const [i, ob] of obiekt.entries()) {
    const { rodzaj } = d.pj.moduly[i];
    const kaseta = rodzaj === 'tempest' || rodzaj === 'rakiety';
    const boki = kaseta || poziom === 2 ? 4 : 6, start = V.length;
    const c = new Vector3().fromArray(srodek, i * 3);
    const r = new Vector3().fromArray(wymiary, i * 3).multiplyScalar(0.5);
    for (let j = 0; j < boki; j++) {
      const t = j * 2 * Math.PI / boki + (kaseta ? Math.PI / 4 : 0);
      const y = Math.cos(t) * (kaseta ? Math.SQRT2 : 1), z = Math.sin(t) * (kaseta ? Math.SQRT2 : 1);
      for (const x of [-1, 1]) {
        const a = new Vector3(x, y, z).multiply(r).add(c);
        const n = new Vector3(x * 0.6, y, z).normalize();
        V.push({ a, n, ob, m, kolor });
      }
      const a = start + 2 * j, b = start + 2 * ((j + 1) % boki);
      I.push(a, b, b + 1, a, b + 1, a + 1);
      if (j > 1) I.push(start, a, a - 2, start + 1, a - 1, a + 1);
    }
  }
}

function kadlub(glb, d, znajdz, poziom) {
  const { uklad: u, com } = d, s = u?.s || 1;
  const V = [], I = [];
  for (const node of glb.json.nodes) {
    if (node.matrix || node.translation || node.rotation || node.scale) throw new Error('wymagana siatka w układzie modelu');
    for (const p of glb.json.meshes[node.mesh].primitives) {
      const nazwa = glb.json.materials[p.material].name.replace(/\.\d+$/, '');
      const m = d.glb.partie.findIndex(q => q.material.name === nazwa);
      if (m < 0 || m > 255) throw new Error('obcy materiał ' + nazwa);
      const P = akcesor(glb, p.attributes.POSITION), N = akcesor(glb, p.attributes.NORMAL), idx = akcesor(glb, p.indices, true);
      const W = [], mapa = new Map();
      for (let i = 0; i < P.length; i += 3) {
        const a = new Vector3(s * P[i] + (u?.dx || 0) - com[0], -s * P[i + 2] + (u?.dy || 0) - com[1], s * P[i + 1] - com[2]);
        W.push({ a, n: new Vector3(N[i], -N[i + 2], N[i + 1]) });
      }
      // Pojedyncza długa ściana LOD2 nie może odlecieć jako pół okrętu.
      const limit2 = (d.promien / 5) ** 2;
      function dodaj(a, b, c) {
        const A = W[a], B = W[b], C = W[c];
        const ab = A.a.distanceToSquared(B.a), bc = B.a.distanceToSquared(C.a), ca = C.a.distanceToSquared(A.a);
        if (Math.max(ab, bc, ca) > limit2) {
          if (bc > ab && bc >= ca) return dodaj(b, c, a);
          if (ca > ab) return dodaj(c, a, b);
          const j = W.length;
          W.push({ a: A.a.clone().lerp(B.a, 0.5), n: A.n.clone().lerp(B.n, 0.5).normalize() });
          dodaj(a, j, c); dodaj(j, b, c);
          return;
        }
        const { ob, kolor } = znajdz(A.a.clone().add(B.a).add(C.a).multiplyScalar(1 / 3), m);
        for (const k of [a, b, c]) {
          const key = k * d.M.n + ob;
          if (!mapa.has(key)) { mapa.set(key, V.length); V.push({ ...W[k], m, ob, kolor }); }
          I.push(mapa.get(key));
        }
      }
      for (let i = 0; i < idx.length; i += 3) dodaj(idx[i], idx[i + 1], idx[i + 2]);
    }
  }
  dopiszDziala(d, poziom, V, I);
  dopiszBarbety(d, poziom, V, I);
  dopiszGrodzie(d, poziom, V, I);
  dopiszModuly(d, poziom, V, I);
  let max = 0;
  for (const { a } of V) max = Math.max(max, Math.abs(a.x), Math.abs(a.y), Math.abs(a.z));
  const buf = Buffer.alloc(20 + 16 * V.length + 4 * I.length), krok = max / 32767;
  buf.writeUInt32LE(MAGIA_LOD, 0); buf.writeUInt32LE(podpisModelu(d), 4);
  buf.writeUInt32LE(V.length, 8); buf.writeUInt32LE(I.length, 12); buf.writeFloatLE(krok, 16);
  V.forEach(({ a, n, m, ob, kolor }, i) => {
    const b = 20 + i * 16;
    for (let j = 0; j < 3; j++) {
      buf.writeInt16LE(Math.round(a.getComponent(j) / krok), b + 2 * j);
      buf.writeInt8(Math.round(n.getComponent(j) * 127), b + 6 + j);
    }
    buf.writeUInt8(m, b + 9); buf.writeUInt16LE(ob, b + 10); buf.set(kolor, b + 12);
  });
  I.forEach((v, i) => buf.writeUInt32LE(v, 20 + V.length * 16 + i * 4));
  console.log(d.klucz, I.length / 3, 'trójkątów,', new Set(V.map(v => v.ob)).size, 'mocowanych elementów');
  return buf;
}

// Obrys obu Bellatorów jest wspólny. Płyty i podpis materiałów trzeba dobrać z właściwego zestawu.
for (const nazwa of [...Object.keys(MODELE_SZKIELETU), 'bellator-grodzie']) {
  const grodzie = nazwa === 'bellator-grodzie', klucz = grodzie ? 'bellator' : nazwa, model = MODELE_SZKIELETU[klucz];
  if (wybrane.length ? !wybrane.includes(nazwa) : model.probny) continue;
  const p = plikiModelu(klucz, grodzie), bufor = readFileSync('.' + p.glb);
  const glb = parsujGlb(bufor.buffer.slice(bufor.byteOffset, bufor.byteOffset + bufor.byteLength));
  const d = daneModelu(json('.' + p.szkielet), json('.' + p.plyty), glb, { klucz, uklad: model.uklad });
  const znajdz = powierzchnia(d);
  for (const l of [1, 2]) {
    const dane = kadlub(czytajGlb(plik(model.kat.split('/').pop(), l)), d, znajdz, l);
    writeFileSync(`${out}/${nazwa}-lod${l}.bin`, dane);
  }
}

// W scalonym modelu nie ma punktów wylotu. Odwzorowanie MAIN z raportów eksportu
// pełnych maszyn TN (x, y, z, promień), żeby sam plik .blend wystarczył do ponownego wypieku.
const WYLOTY = {
  fighter: [[-12, 4.3, 0, 1.11], [-12, -4.3, 0, 1.11]],
  interceptor: [[-15, 0, 0, 1.702], [-13.9, 4.2, -0.4, 0.888], [-13.9, -4.2, -0.4, 0.888]],
  bomber: [[-21, 11, 0, 1.85], [-21, 3.7, 0, 1.85], [-21, -3.7, 0, 1.85], [-21, -11, 0, 1.85]],
  torpedo: [[-13.5, 7.65, 0, 0.851], [-13.5, 5.3, 0, 0.851], [-13.5, -5.3, 0, 0.851], [-13.5, -7.65, 0, 0.851]]
};
for (const m of MASZYNY) {
  if (wybrane.length && !wybrane.includes(m.rodzaj)) continue;
  const dysze = WYLOTY[m.rodzaj].map(([x, y, z, promien]) => ({ x, y, z, promien }));
  for (const l of [1, 2]) {
    const { dane, raport: wynik } = await konwertujMaszyne(plik(m.zrodlo, l), { ...m, budzet: Infinity, dysze });
    if (wynik.nieznaneMaterialy.length) throw new Error(wynik.nieznaneMaterialy.join(', '));
    console.log(m.rodzaj, wynik.trojkaty, 'trójkątów');
    writeFileSync(`${out}/${m.rodzaj}-lod${l}.bin`, zapiszBin(dane));
  }
}

