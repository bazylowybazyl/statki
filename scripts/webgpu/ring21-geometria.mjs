// Ile czasu karty kosztuje GEOMETRIA ringu Terra Novy (wierzchołki i trójkąty) wobec pikseli i ile zdejmie odsiew. Jedno
// uruchomienie gry, stojący kadr, wariant zmieniany co klatkę:
//   pełny / same wierzchołki (nożyczki 1 × 1 px) / drugi raz (ta sama scena na gotowej głębi: piksele bez nakładania)
//   / przebieg głębi stoczni (przełącznik gry `glebiaStoczni`) / kadr i kadr + głębia (listy i grupy trójkątów przebrane przez procesor z prawdziwej głębi sceny) / bez jednej grupy siatek.
// node scripts/webgpu/ring21-geometria.mjs [--podejscia ALEJA,CENTRUM,…] [--rozm 2560x1440] [--prob 8] [--grupami 1] [--ring ziemia] [--out …]
//   [--krotko 1 — tylko dawne / nowe rysowanie stoczni] [--lot D01,KANAL [--ujec 8] — obraz dawny i nowy w kolejnych miejscach lotu]
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptClusterizer as MC, MeshoptSimplifier as MS } from 'meshoptimizer';
import { readPng } from './png.mjs';
import { KATALOG_KOLEJKI } from '../../dema/kolejka-chrome.js';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/ring21-geometria'), [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const PODEJSCIA = String(args.podejscia || 'ALEJA,CENTRUM,ULICE,DZIELNICA,R01,D01,KANAL,TUNEL').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });

/** Kolejność trójkątów modelu po grupach ≤ 128 w obrębie części montażu. Trójkąty zostają te same (numery z indeksu GLB). */
async function podzial() {
  await MC.ready; await MS.ready;
  const b = readFileSync(join(repo, 'assets/porty-c.glb')), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = 20 + n + 8, montaz = JSON.parse(readFileSync(join(repo, 'assets/terra-nova/porty-c.montaz.json')));
  const opis = {}, kawalki = []; let od = 0;
  for (const nazwa of ['R01-Arc', 'R01', 'R01-Tunel']) {
    const q = j.meshes[j.nodes.find((x) => x.name === nazwa).mesh].primitives[0];
    const wez = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], t = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], ile = a.count * { SCALAR: 1, VEC3: 3 }[a.type], o = b.byteOffset + bin + (v.byteOffset || 0) + (a.byteOffset || 0); return new t(b.buffer.slice(o, o + ile * t.BYTES_PER_ELEMENT)); };
    const poz = wez(q.attributes.POSITION), ix = Uint32Array.from(wez(q.indices)), spaw = MS.generatePositionRemap(poz, 3), kol = [], zakresy = [0];
    for (const c of Object.values(montaz[nazwa])) {
      const cz = ix.subarray(c.start, c.start + c.ile).map((i) => spaw[i]), numery = new Map(), klucz = (a, d, e) => { const m = Math.min(a, d, e); return m === a ? `${a},${d},${e}` : m === d ? `${d},${e},${a}` : `${e},${a},${d}`; };
      for (let t = 0; t < cz.length; t += 3) { const k = klucz(cz[t], cz[t + 1], cz[t + 2]); (numery.get(k) ?? numery.set(k, []).get(k)).push((c.start + t) / 3); }
      const g = MC.buildMeshletsSpatial(cz, poz, 3, 255, 32, 128, .5);
      for (let i = 0; i < g.meshletCount; i++) {
        const e = MC.extractMeshlet(g, i);
        for (let t = 0; t < e.triangles.length; t += 3) kol.push(numery.get(klucz(e.vertices[e.triangles[t]], e.vertices[e.triangles[t + 1]], e.vertices[e.triangles[t + 2]])).pop());
        zakresy.push(kol.length);
      }
    }
    if (kol.length !== ix.length / 3 || new Set(kol).size !== kol.length) throw new Error(`${nazwa}: podział zgubił trójkąty (${kol.length} z ${ix.length / 3})`);
    opis[nazwa] = { od, ile: kol.length, zakresy }; const t = Uint32Array.from(kol); kawalki.push(Buffer.from(t.buffer)); od += t.byteLength;
    console.log(`${nazwa}: ${kol.length} trójkątów, ${zakresy.length - 1} grup`);
  }
  writeFileSync(join(out, 'grupy.json'), JSON.stringify(opis)); writeFileSync(join(out, 'grupy.bin'), Buffer.concat(kawalki));
}
await podzial();

const raport = { rozm: [W, H], ring: args.ring || 'planeta21', widoki: {} };
const { server, base } = await startVite(5860 + Math.floor(Math.random() * 30));
// Bez kwantyzacji znaczników: domyślne 0,1 ms na pass to wielkość mierzonych różnic.
const chrome = await startChrome({ width: W, height: H, takt: true, extraArgs: ['--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization'] });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
const zapisz = () => writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
setTimeout(async () => { console.error('LIMIT CZASU'); zapisz(); await zamknij(); process.exit(3); }, (Number(args.limit) || 700) * 1000).unref();
const { cdp } = chrome, HAK = 'window.__gra', logi = await attachLogs(chrome);
const json = async (w, t = 90000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const strona = (w) => json(`import('/scripts/webgpu/ring21-geometria-strona.js').then((m) => m.${w})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await json(`${HAK}.runFrames(4)`); };
const zrzut = (n) => screenshotPng(cdp, join(out, `${n}.png`));
/** Piksele różne o więcej niż 8 / 255 [%]. */
const rozne = (a, b) => { const p = readPng(join(out, a + '.png')), q = readPng(join(out, b + '.png')); let k = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2])) > 8) k++; return +(400 * k / p.data.length).toFixed(3); };
/** Ile innych procesów z Chrome liczy teraz na tej samej karcie (pomiar przy > 0 powtórz). */
const obok = () => { try { return Math.max(0, readdirSync(KATALOG_KOLEJKI).filter((n) => n.startsWith('trzyma-')).length - 1); } catch { return -1; } };
let kod = 0;
try {
  const t0 = Date.now(), ziemia = args.ring === 'ziemia';
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${ziemia ? 'ukladPlanet=duzy' : 'ukladPlanet=dzisiejszy&planeta21=ring'}&podejscieC=${PODEJSCIA[0]}` });
  for (;;) {
    const s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`).catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await json("(document.body.classList.add('bez-hud'), 1)");
  await strona(`wczytajGrupy('/${(args.out || '.tmp/ring21-geometria').replaceAll('\\', '/')}/grupy')`);
  for (const [i, pod] of PODEJSCIA.entries()) {
    await json(`${HAK}.ustaw({ pauza: false })`); await strona('zegar()');
    if (i) await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${pod}')`);
    await czekaj(5000); await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(400);
    const rachunek = await strona(`przygotuj(${args.grupami === '1'})`), w = raport.widoki[pod] = { rachunek, stan: await strona('stan()') };
    for (const [n, plik] of [['pełny', 'pelny'], ['kadr i głębia', 'glebia'], ['przebieg głębi', 'przebieg'], ['pełny', 'pelny2']]) { await strona(`pokaz('${n}')`); await zrzut(`${pod}-${plik}`); }
    w.rozne = { odsiew: rozne(`${pod}-pelny`, `${pod}-glebia`), przebieg: rozne(`${pod}-pelny`, `${pod}-przebieg`), szum: rozne(`${pod}-pelny`, `${pod}-pelny2`) };
    w.obok = [obok()]; w.karta = await strona(`mierz(${Number(args.prob) || 8}, ${args.krotko ? "['pełny', 'przebieg głębi', 'same wierzchołki', 'wierzchołki: przebieg głębi']" : 'null'}, ${args.krotko ? 14000 : 40000})`); w.obok.push(obok());
    if (args.polowa !== '0') { await strona('skala(.5)'); w.polowa = await strona(`mierz(6, ['pełny', 'same wierzchołki', 'przebieg głębi'], 8000)`); await strona('skala(1)'); }
    zapisz();
    const g = (n, p = 'ortho') => w.karta[n]?.[p]?.ms ?? NaN, k = (x) => (x / 1000).toFixed(0).padStart(5), P = w.karta['pełny'];
    console.log(`\n═══ ${pod}  klatka karty ${P.razem.toFixed(2)} ms (${Object.entries(P).filter(([n]) => n !== 'razem' && P[n].ms > .02).map(([n, q]) => `${n} ${q.ms.toFixed(2)}`).join(', ')}) | różne px: odsiew ${w.rozne.odsiew}%, przebieg ${w.rozne.przebieg}%, sam ruch ulicy ${w.rozne.szum}% | inne Chrome na karcie ${w.obok}`);
    for (const [n, q] of Object.entries(w.karta)) { if (n.includes('bez: ')) continue; const o = q[n === 'drugi raz' ? 'gra 2' : 'ortho']; console.log(`    ${n.padEnd(38)} ${o.ms.toFixed(3)} ms   ${n === 'pełny' ? '' : (o.ms - P.ortho.ms).toFixed(3).padStart(7)}   (czystych ${o.czystych} z ${o.prob}, mediana ${o.mediana.toFixed(2)})`); }
    if (w.polowa) console.log(`    połowa boku kadru: ${Object.entries(w.polowa).map(([n, q]) => `${n} ${q.ortho.ms.toFixed(3)}`).join(', ')}`);
    for (const [n, r] of Object.entries(rachunek).sort((a, b) => b[1].tr - a[1].tr)) console.log(`    ${n.padEnd(22)} tys. tr. ${k(r.tr)} (zwinięte ${k(r.zwinTr)}) → ${k(r.kadrTr)} → ${k(r.glebiaTr)}   egz. ${String(r.egz).padStart(6)} → ${String(r.kadrEgz).padStart(6)} → ${String(r.glebiaEgz).padStart(6)}${args.grupami === '1' ? `   wierzchołki ${(g('same wierzchołki') - g('wierzchołki: bez: ' + n)).toFixed(3)} ms, całość ${(g('pełny') - g('bez: ' + n)).toFixed(3)} ms` : ''}`);
  }
  // Lot: ten sam zatrzymany kadr dawnym i nowym sposobem, w wielu miejscach i kątach.
  for (const pod of String(args.lot || '').split(',').filter(Boolean)) {
    const n = Number(args.ujec) || 8, w = raport.lot ??= {}; w[pod] = [];
    await json(`${HAK}.ustaw({ pauza: false })`); await strona('zegar()'); await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${pod}')`);
    await czekaj(3000); await json(`${HAK}.ustaw({ pauza: true })`);
    for (let k = 0; k < n; k++) {
      const { rozmycie } = await strona(`ujecie(${k}, ${n})`), plik = `lot-${pod}-${k}`;
      await strona('doku(false)'); await zrzut(plik + '-dawne'); const siatek = await strona('doku(true)'); await zrzut(plik + '-nowe');
      w[pod].push({ rozmycie, siatek, rozne: rozne(plik + '-dawne', plik + '-nowe') });
    }
    await strona('koniecLotu()');
    console.log(`lot ${pod}: różne piksele [%] ${w[pod].map((q) => q.rozne).join(' ')} | siatek głębi ${w[pod].map((q) => q.siatek).join(' ')}`);
  }
  const s = await json(`(() => { const s = ${HAK}.stats(); return { bledy: s.bledy, uwagi: s.uwagi, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }; })()`);
  raport.pipeline = { wKlatce: s.sync, nazwy: s.nazwy }; console.log('pipeline’y w klatce', s.sync, JSON.stringify(s.nazwy).slice(0, 400));
  raport.bledy = s.bledy; if (s.bledy.length) { kod = 1; console.log('błędy', s.bledy.slice(0, 5)); }
} catch (e) { console.error(e); raport.blad = String(e); kod = 1; } finally {
  raport.logi = logi.errors().slice(0, 20); if (raport.logi.length) console.log('logi:', raport.logi.join('\n').slice(0, 2500));
  zapisz();
  await zamknij();
}
process.exit(kod);
