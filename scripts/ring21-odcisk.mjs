// ODCISK ZAWARTOŚCI RINGU TERRA NOVY (Planeta 21) — czy zmiana w kodzie ringu niczego nie gubi ani nie dokłada.
//
//   node scripts/ring21-odcisk.mjs [--pomin "<wyrażenie nazw siatek zmienionych celowo>"]
//
// Bez przeglądarki i GPU: buduje ring z kodu HEAD (kopia `git archive HEAD src` w `.tmp/ring21-odcisk/head`) i z kodu
// roboczego, w ~180 pozach oka (kanał, miasto, taras, orbita; trzy kierunki kamery; sektory portów, szew obwodu, druga
// strona planety) i dla każdej siatki porównuje ZBIÓR instancji: liczbę i skrót posortowanych rekordów zaokrąglonych
// do 1 mm (kolejność w buforze nie wpływa na obraz), a dla nawierzchni — trójkąty w zakresie rysowania. Każda poza
// ma też drugą klatkę 3 m dalej (ruch uliczny bez przebudowy list).
// Kod wyjścia 1 — różnica poza siatkami z `--pomin`; siatka z `--pomin`, która ma MNIEJ instancji niż w HEAD, też
// jest zgłaszana. Optymalizacja pętli, odsiewu albo pamięci pozycji ma dać 0 różnic.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opcja = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };

if (opcja('zapisz')) await zapisz(opcja('korzen'), opcja('zapisz'));
else {
  const kat = join(repo, '.tmp', 'ring21-odcisk'), head = join(kat, 'head');
  rmSync(head, { recursive: true, force: true });
  mkdirSync(head, { recursive: true });
  // kopia kodu HEAD: tylko `src` i trzy pliki JSON, które kod importuje z `assets` (reszta zasobów — z repo)
  // (`dema`: lot planetarny bierze stamtąd profil terenu)
  const tar = execFileSync('git', ['archive', 'HEAD', 'src', 'dema'], { cwd: repo, maxBuffer: 1 << 30 });
  // katalog przez `cwd`, nie `-C`: tar z Git Basha bierze „C:\…” za adres zdalny
  const r = spawnSync('tar', ['-x'], { input: tar, cwd: head });
  if (r.status !== 0) throw new Error('tar: ' + r.stderr);
  for (const f of ['terra-nova/frachtowiec-m03/gniazda.json', 'terra-nova/orbita-21.montaz.json', 'terra-nova/porty-c.montaz.json']) {
    mkdirSync(dirname(join(head, 'assets', f)), { recursive: true });
    writeFileSync(join(head, 'assets', f), execFileSync('git', ['show', 'HEAD:assets/' + f], { cwd: repo, maxBuffer: 1 << 28 }));
  }
  const pliki = [join(kat, 'head.json'), join(kat, 'teraz.json')];
  for (const [i, korzen] of [head, repo].entries()) {
    const w = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--zapisz', pliki[i], '--korzen', korzen], { cwd: repo, stdio: ['ignore', 'inherit', 'inherit'] });
    if (w.status !== 0) process.exit(w.status || 1);
  }
  const [A, B] = pliki.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const pomin = opcja('pomin') ? new RegExp(opcja('pomin')) : null;
  let roznic = 0, siatek = 0, pominiete = 0;
  for (let i = 0; i < A.length; i++) {
    const a = A[i].siatki, b = B[i].siatki;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], y = b[k];
      if (pomin && pomin.test(k)) {
        pominiete++;
        if ((y?.n || 0) < (x?.n || 0)) { roznic++; console.log('MNIEJ niż w HEAD: poza', i, k, x?.n, '→', y?.n || 0); }
        continue;
      }
      siatek++;
      if (!x || !y || x.n !== y.n || x.h !== y.h || Math.abs(x.poz[0] - y.poz[0]) > 1e-6 || Math.abs(x.poz[1] - y.poz[1]) > 1e-6) {
        if (roznic++ < 30) console.log('RÓŻNICA: poza', i, JSON.stringify(A[i].poza), k, x ? `${x.n} ${x.h}` : '—', '≠', y ? `${y.n} ${y.h}` : '—');
      }
    }
  }
  console.log(`póz ${A.length}, porównań siatek ${siatek}, różnic ${roznic}, pominiętych jako zmiana zamierzona ${pominiete}`);
  process.exit(roznic ? 1 : 0);
}

async function zapisz(korzen, wynik) {
  const imp = (p) => import(pathToFileURL(resolve(korzen, p)).href);
  // zasoby binarne zawsze z repo (kopia HEAD ma tylko src)
  globalThis.fetch = async (url) => { const u = String(url), i = u.indexOf('/assets/'); return new Response(readFileSync(i >= 0 ? resolve(repo, u.slice(i + 1)) : new URL(u))); };
  const glb = (nazwa) => { const b = readFileSync(resolve(repo, 'assets', nazwa + '.glb')); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const T = await import('three/webgpu'), { uniform } = await import('three/tsl');
  const { describePlanet } = await imp('src/3d/planetGen/planetGenSpec.js');
  const { wczytajPrzesla21 } = await imp('src/3d/ringStocznia/przesla21.js');
  const { ukladStoczni } = await imp('src/game/ringStocznia/ukladStoczni.js');
  const { punktOrbity21 } = await imp('src/game/ringStocznia/orbita21.js');
  const { zbudujUklad } = await imp('src/gra/mapaUkladu.js');
  const { dodajPlanete } = await imp('src/gra/planeta21/modul.js');
  const { wejscieStoczni } = await imp('src/gra/stocznia/stanStoczni.js');
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const a = ukladStoczni(wejscieStoczni(mapa, [], 'C')), o = a.droga.orbita;
  const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  function ustaw(luk, czas, { bok = 0, z = 0, obrot = 0, okoZ = 900, zaRufa = 1800, bezKamery = false } = {}) {
    const p = punktOrbity21(a.srodekRingu, o, luk, bok, z);
    a.droga.pula.luk = luk;
    const k = p.kurs + obrot, c = Math.cos(k), s = Math.sin(k), d = Math.hypot(zaRufa, okoZ);
    P.pozycja(p.x, p.y, z, czas, true, bezKamery ? null : { position: { x: p.x - c * zaRufa, y: p.y - s * zaRufa, z: z + okoZ }, fov: 50, aspect: 32 / 9, przod: [c * zaRufa / d, s * zaRufa / d, -okoZ / d] });
  }
  function odcisk(mesh) {
    const g = mesh.geometry, n = g.isInstancedBufferGeometry ? g.instanceCount : 1;
    if (!(n > 0) || mesh.visible === false) return null;
    if (!g.isInstancedBufferGeometry) {
      // siatka zwykła (nawierzchnia): trójkąty zakresu rysowania — pozycje co 2 cm, atrybuty co do bitu
      const h = createHash('sha1'), poz = g.attributes.position.array, ix = g.index.array, ile = Math.min(g.drawRange.count, ix.length);
      const q = new Int32Array(ile * 3);
      for (let i = 0; i < ile; i++) { const v = ix[i] * 3; q[3 * i] = Math.round(poz[v] * 50); q[3 * i + 1] = Math.round(poz[v + 1] * 50); q[3 * i + 2] = Math.round(poz[v + 2] * 50); }
      h.update(Buffer.from(q.buffer));
      for (const k of ['ulice', 'styczna']) if (g.attributes[k]) { const at = g.attributes[k], w = new Float32Array(ile * at.itemSize); for (let i = 0; i < ile; i++) for (let c = 0; c < at.itemSize; c++) w[i * at.itemSize + c] = at.array[ix[i] * at.itemSize + c]; h.update(Buffer.from(w.buffer)); }
      return { n: ile / 3, h: h.digest('hex').slice(0, 16), poz: [mesh.position.x, mesh.position.y] };
    }
    const tablice = new Map();
    for (const at of Object.values(g.attributes)) {
      const zrodlo = at.isInterleavedBufferAttribute ? at.data : at;
      if (zrodlo.isInstancedInterleavedBuffer || at.isInstancedBufferAttribute) tablice.set(zrodlo, zrodlo.stride || at.itemSize);
    }
    const wiersze = [];
    for (let i = 0; i < n; i++) {
      let w = '';
      for (const [t, krok] of tablice) for (let c = 0; c < krok; c++) w += (Math.round(t.array[i * krok + c] * 1000) / 1000) + ',';
      wiersze.push(w);
    }
    wiersze.sort();
    return { n, h: createHash('sha1').update(wiersze.join('\n')).digest('hex').slice(0, 16), poz: [mesh.position.x, mesh.position.y] };
  }
  const zbierz = () => { const s = {}; for (const mesh of P.siatki) { const r = odcisk(mesh); if (r) s[mesh.name] = r; } return s; };
  const POZY = [], S0 = 40 * o.krok + 300;
  let t = 10;
  for (const luk of [S0, S0 + 170, S0 + 400, S0 + 2000, -3 * o.krok, 9000, 27000, 74000, 49000, 146000 * 3 + 9000, o.obwod / 2 + 555, 8001 * o.krok + 40])
    for (const [bok, z, okoZ, zaRufa] of [[0, -350, 700, 1800], [-6000, 1500, 1200, 1800], [-13000, 4000, 300, 900], [-9000, 20000, 6000, 9000], [3000, 60000, 20000, 30000]])
      for (const obrot of [0, 1.9, -2.6]) POZY.push({ luk, czas: (t += 0.37), opcje: { bok, z, okoZ, zaRufa, obrot } });
  POZY.push({ luk: S0, czas: 99, opcje: { bezKamery: true } }, { luk: S0 + 5000, czas: 99.5, opcje: { bezKamery: true, bok: -5000, z: 900 } });
  const out = [];
  for (const p of POZY) {
    ustaw(p.luk, p.czas, p.opcje);
    out.push({ poza: p, siatki: zbierz() });
    ustaw(p.luk + 3, p.czas + 0.004, p.opcje);
    out.push({ poza: { ...p, drugaKlatka: true }, siatki: zbierz() });
  }
  writeFileSync(wynik, JSON.stringify(out));
  console.log(korzen === repo ? 'kod roboczy:' : 'kod HEAD:', 'póz', out.length);
}
