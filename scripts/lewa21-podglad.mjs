#!/usr/bin/env node
// LEWA STRONA RINGU BEZ KARTY I BEZ CHROME: prawdziwe siatki i prawdziwy WGSL (pokład, moduły, przęsła, kadłub) na procesorze (`scripts/miasto-b/rysownik.mjs`).
//   node scripts/lewa21-podglad.mjs kanal,port,poklad [noc=1] [szer=960] [kolej=1] [maszty=zajeta] [zestaw=pudelka|katalog próby] [cien=0] [czas=100] [wy=.tmp/lewa21-podglad] [bez=przesla,kadlub] [mur=<katalog z burta.json>]
// Miasta po prawej nie rysuje. `cien=1` (domyślnie) liczy mapę cienia tym samym wzorem co karta, w mniejszej rozdzielczości.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { utworzRysownik, naPng } from './miasto-b/rysownik.mjs';

// Rysownik pamięta tekstury, a mapa cienia jest inna w każdym kadrze: kadr to osobny proces, dwa naraz.
const NAZWY = process.argv[2].split(',');
if (NAZWY.length > 1) {
  const kolejka = [...NAZWY]; let kod = 0;
  await Promise.all([0, 1].map(async () => { for (let n = kolejka.shift(); n; n = kolejka.shift()) await new Promise((ok) => fork(fileURLToPath(import.meta.url), [n, ...process.argv.slice(3)], { execArgv: ['--no-warnings'] }).on('exit', (k) => { kod ||= k; ok(); })); }));
  process.exit(kod);
}

const ARG = Object.fromEntries(process.argv.slice(3).map((a) => a.split('='))), WY = resolve(ARG.wy ?? '.tmp/lewa21-podglad'), szer = +(ARG.szer ?? 960), wys = Math.round(szer * 9 / 16), bez = new Set((ARG.bez ?? '').split(','));
/** `zestaw=<katalog>` — modele z próbnego zestawu (`LEWA21_ZESTAW` w `lewa21-gry.mjs`), statki zawsze z `assets`. */
const PROBA = ARG.zestaw && ARG.zestaw !== 'pudelka' ? resolve(ARG.zestaw) : null;
function zDysku(u) {
  const p = String(u); if (ARG.mur && p.includes('terra-nova/wieze21/')) return readFileSync(join(resolve(ARG.mur), decodeURIComponent(p.split('/').pop()))); if (!PROBA || !p.includes('terra-nova/lewa21/')) return readFileSync(u); const n = p.split('/').pop();
  if (n === 'lewa21.json') { const moje = JSON.parse(readFileSync(join(PROBA, n), 'utf8')), gra = JSON.parse(readFileSync(u, 'utf8')); return JSON.stringify({ ...gra, moduly: moje.moduly }); }
  try { return readFileSync(join(PROBA, decodeURIComponent(n))); } catch { return readFileSync(u); }
}
globalThis.fetch = async (u) => { try { return new Response(zDysku(u)); } catch { return new Response('', { status: 404 }); } }; globalThis.self ??= globalThis;
/** Kadry: droga [m], bok, wysokość oka; kierunek patrzenia (wzdłuż lotu, ku kosmosowi, w górę), kąt widzenia. Oko gry w kanale: 1,6 km nad osią, 3,7 km za okrętem. */
export const KADRY = {
  start: [-18000, 9900 + 9200, 1500, [0, -1, -.13], 50], 'po-skrecie': [-21500, 60, 1500, [1, .0, -.27], 50], port: [-17000, 100, 1550, [1, .22, -.30], 50], 'port-w-lewo': [-14600, 700, 700, [.55, 1, -.36], 50],
  M2: [109300, 60, 1500, [1, .06, -.27], 50], 'M2-w-lewo': [115200, 600, 900, [.75, 1, -.38], 50], poklad: [-13300, 5300, -420, [1, .12, -.18], 50], parking: [113200, 6300, -480, [.8, .55, -.35], 50], dok: [138300, 60, 1500, [1, .10, -.25], 50],
  statek: [-14300, 7420, -795, [.25, 1, -.22], 50], jacht: [-14650, 5450, -640, [.9, .55, -.35], 50],
  'z-gory': [113000, 2500, 9500, [.35, .35, -1], 50], kosmos: [112000, 16500, 1500, [.6, -1, -.25], 50], daleko: [-60000, 200, 6000, [1, .08, -.16], 50], orbita: [60000, 15000, 130000, [.45, -.05, -1], 50],
  // kształt brzegu: wąski mur z kanału w obie strony, z góry, od kosmosu, od spodu, skos z bliska i z pokładu, z orbity
  'mur-kanal': [121000, 60, 1500, [1, .10, -.25], 50], 'mur-wstecz': [165000, 60, 1500, [-1, .10, -.25], 50], 'mur-z-gory': [125000, 3500, 9500, [.55, .30, -1], 50], 'mur-od-kosmosu': [120000, 15500, 700, [.62, -1, -.22], 50], 'mur-spod': [125000, 9000, -8000, [.75, -.55, .62], 50], 'mur-spod-szeroki': [106000, 16500, -7000, [.8, -1, .5], 50], skos: [131500, 9800, 900, [.85, -.55, -.36], 50], 'skos-poklad': [134600, 4100, -300, [.9, .55, -.16], 50],
  'mur-orbita': [150000, 26000, 130000, [.05, -.2, -1], 50], 'mur-orbita-335': [150000, 60000, 334000, [.02, -.16, -1], 50], wolny: [5676000, 60, 1500, [1, .12, -.27], 50]
};
/** `oko=s,bok,z,wzdłuż,ku kosmosowi,w górę[,kąt]` — własny kadr pod nazwą `oko`. */
if (ARG.oko) { const v = ARG.oko.split(',').map(Number); KADRY.oko = [v[0], v[1], v[2], v.slice(3, 6), v[6] || 50]; }
const R = await utworzRysownik(), { THREE, renderer } = R, I = (p) => import('../src/' + p), t0 = performance.now(); void renderer;
const [{ uniform }, { planOrbity21, montazOrbity21, wierszeKorpusu21 }, { ustawPrzerwe21 }, { utworzLewa21, POKLAD_LEWY }, { wczytajLewaStrone }, { blachaTN }, { mapaTechnikiTN }, { cienCialUniforms: C }, { przesuniecieSwiatla }, swiatlo, { wczytajPrzesla21 }, { siatkiPortowC }, { ukladStoczni }, { wejscieStoczni }, { zbudujDuzyUklad }] = await Promise.all([import('three/tsl'), I('game/ringStocznia/orbita21.js'), I('game/tor21/przerwa21.js'), I('game/ringStocznia/lewa21.js'), I('3d/lewa21/lewaStrona.js'), I('3d/ringStocznia/mapyStoczni.js'), I('3d/ringStocznia/technikaTN.js'), I('3d/slonce/cienCial.js'), I('data/kierunekSwiatlaSlonca.js'), I('3d/swiatloKanalu.js'), I('3d/ringStocznia/przesla21.js'), I('3d/ringStocznia/portyC.js'), I('game/ringStocznia/ukladStoczni.js'), I('gra/stocznia/stanStoczni.js'), I('gra/duzyUklad.js')]); void planOrbity21; void montazOrbity21; void wierszeKorpusu21; void wczytajLewaStrone; void blachaTN; void mapaTechnikiTN; void utworzLewa21;
// barwy z tekstu pliku: jego import ciągnie Core3D, który dokłada do rzutu kod spoza rysownika
const BARWY_STOCZNI = new Function('return ' + /BARWY_STOCZNI = Object\.freeze\((\{[\s\S]*?\n\})\)/.exec(readFileSync(new URL('../src/3d/ringStocznia/klockiStoczni3D.js', import.meta.url), 'utf8'))[1])();
const mapa = zbudujDuzyUklad(), we = wejscieStoczni(mapa, [], 'C'); ustawPrzerwe21(we.orbita); const uklad = ukladStoczni(we), o = uklad.droga.orbita, S = uklad.srodekRingu, slonce = uniform(new THREE.Vector3(0, 0, 1)), SUN = mapa.SUN, glb = (n) => { const b = readFileSync(new URL('../assets/' + n + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
uklad.alfaSlonca = SUN.r / Math.hypot(SUN.x - S.x - o.r * Math.cos(o.kat), -SUN.y - S.y - o.r * Math.sin(o.kat));
const { zestawZPudelek } = await import('../tests/helpers/zestawLewej.mjs'), P = await wczytajPrzesla21(uklad, slonce, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (p, l) => glb('ships3d/' + p + '_lod' + l), ARG.zestaw === 'pudelka' ? zestawZPudelek() : undefined), L = P.lewa; L.kolej(ARG.kolej === '1'); if (ARG.maszty) L.maszty(ARG.maszty);
uklad.droga.korpus.bezPokladu = true; uklad.droga.korpus.brzeg = L.brzeg; const kadlub = siatkiPortowC([], uklad.poczatek, slonce, uklad.droga.korpus, BARWY_STOCZNI).find((m) => m.name === 'RingStocznia:korpus'); kadlub.visible = true; kadlub.matrixAutoUpdate = true;
const grupa = new THREE.Group(); P.siatki.splice(P.siatki.findIndex((m) => m.name.endsWith('światła statków')), 1);      // macierz rzutu po indeksach: tego rysownik nie zna
grupa.position.set(uklad.poczatek.x, uklad.poczatek.y, 0); const Z_RINGU = /:(Brama|Portal|Odprawa|Przelot|Pylon|PasDna|Pochylnia|Kil|Wneka|Taras|Warsztat|Pasaz)/, moje = P.siatki.filter((m) => m.name.includes(':lewa:') || (!bez.has('przesla') && Z_RINGU.test(m.name))); grupa.add(...moje); if (!bez.has('kadlub')) grupa.add(kadlub);
console.log('wczytanie', Math.round(performance.now() - t0), 'ms; modeli', L.stan.modele, 'trójkątów w bibliotece', L.biblioteka.trojkatow); mkdirSync(WY, { recursive: true });

/** Mapa cienia na procesorze: te same trójkąty i ten sam wzór co `cien.js`, co czwarty teksel. */
async function cienNaProcesorze(sOka, Lr) {
  const K = L.cien, { OKNO_CIENIA: O, widocznoscCpu } = await I('3d/lewa21/cien.js'), nx = O.nx / 2, ny = O.ny / 2, pole = new Float32Array(nx * ny), dno = new Float32Array(nx * ny).fill(1e9), M = L.listy.mCien ?? null, d = L.bufory.miejsca, B = L.bufory, z = Math.max(.05, Lr[2]), rs = Lr[0] / z, rb = Lr[1] / z, sx = nx / O.szer, sy = ny / (O.b1 - O.b0), c0 = K.praca.srodek - L.stan.sektor * o.krok; void M;
  const X = [0, 0, 0], Y = [0, 0, 0], H = [0, 0, 0], l = L.listy.lCien.d;
  for (let e = 0; e < L.listy.lCien.ile; e++) {
    const gl = l[2 * e], nr = l[2 * e + 1] * 16, od = gl & 0xffffff, ile = (gl >>> 24) + 1, sk = d[nr + 6], s0 = d[nr + 8], b0 = d[nr + 9], h0 = d[nr + 10], ck = Math.cos(d[nr + 11]), si = Math.sin(d[nr + 11]);
    for (let t = od; t < od + ile; t++) {
      for (let k = 0; k < 3; k++) { const v = B.idx[3 * t + k] * 4, px = B.a[v] * sk, py = B.a[v + 1], h = B.a[v + 2] + h0 - POKLAD_LEWY.z, s = s0 + px * ck - py * si, b = b0 + px * si + py * ck; X[k] = (s - rs * h - c0 + O.szer / 2) * sx; Y[k] = (b - rb * h - O.b0) * sy; H[k] = h; }
      const D = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(D) < .005) continue; const i0 = Math.max(0, Math.floor(Math.min(...X))), i1 = Math.min(nx - 1, Math.floor(Math.max(...X))), j0 = Math.max(0, Math.floor(Math.min(...Y))), j1 = Math.min(ny - 1, Math.floor(Math.max(...Y))), za = Math.min(.5, .3 / Math.sqrt(Math.abs(D)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i + .5 - X[0], py = j + .5 - Y[0], u = (px * (Y[2] - Y[0]) - (X[2] - X[0]) * py) / D, v = ((X[1] - X[0]) * py - px * (Y[1] - Y[0])) / D; if (u < -za || v < -za || u + v > 1 + za) continue; const h = H[0] + (H[1] - H[0]) * Math.min(1, Math.max(0, u)) + (H[2] - H[0]) * Math.min(1, Math.max(0, v)); const e = j * nx + i, g = Math.max(0, h); if (g > pole[e]) pole[e] = g; if (g < dno[e]) dno[e] = g; }
    }
  }
  const vx = O.vx / 4, vy = O.vy / 4, wid = new Uint8Array(vx * vy), czytaj = (s, b) => { const i = Math.floor((s - c0 + O.szer / 2) * sx), j = Math.floor((b - O.b0) * sy); return i < 0 || j < 0 || i >= nx || j >= ny ? [0, 1e9] : [pole[j * nx + i], dno[j * nx + i]]; }; let maks = 0; for (const h of pole) if (h > maks) maks = h;
  for (let j = 0; j < vy; j++) for (let i = 0; i < vx; i++) wid[j * vx + i] = Math.round(255 * widocznoscCpu(czytaj, c0 - O.szer / 2 + (i + .5) * O.szer / vx, O.b0 + (j + .5) * (O.b1 - O.b0) / vy, Lr, uklad.alfaSlonca, 20, ((i & 1) + 2 * (j & 1)) / 4 * 2.39996323 / (2 * Math.PI)));
  const w = K.cele[0]; Object.assign(w.w.texture, { image: { data: pole, width: nx, height: ny }, type: THREE.FloatType, format: THREE.RedFormat }); Object.assign(w.v.texture, { image: { data: wid, width: vx, height: vy } }); K.uniformy.nr.value = 0; K.uniformy.jest.value = 1; K.uniformy.okno.value.set(c0, 0); K.uniformy.rzut.value.set(rs, rb); K.uniformy.stozek.value = Math.tan(uklad.alfaSlonca) / z; return { maks, srednio: wid.reduce((a, b) => a + b, 0) / wid.length / 255 };
}
const pusta = (t) => { t.image = { data: t.type === THREE.UnsignedByteType ? new Uint8Array(1) : new Float32Array(1), width: 1, height: 1 }; if (t.type === THREE.HalfFloatType) t.type = THREE.FloatType; }; for (const c of L.cien.cele) { pusta(c.w.texture); pusta(c.v.texture); } for (const t of [...L.poklad.material.userData.tekstury, ...(L.listy.drzewa?.tekstury ?? [])]) t.onUpdate = null;      // gra oddaje dane po wysłaniu na kartę

for (const n of process.argv[2].split(',')) {
  const k = KADRY[n]; if (!k) { console.log('nie ma kadru', n, Object.keys(KADRY).join(' ')); continue; }
  const t = performance.now(), [s, bok, z, [wz, kb, kz], fov] = k, a = o.kat - s / o.r, Rb = o.r + bok, sa = Math.sin(a), ca = Math.cos(a), oko = { x: S.x + Rb * ca, y: S.y + Rb * sa, z }, przod = new THREE.Vector3(wz * sa + kb * ca, -wz * ca + kb * sa, kz).normalize(), noc = ARG.noc === '1';
  const Ls = new THREE.Vector3(...przesuniecieSwiatla(SUN.x - oko.x, -SUN.y - oko.y)).normalize(); slonce.value.copy(Ls); uklad.droga.pula.luk = s; for (const m of P.siatki) m.updateMatrix();
  P.pozycja(oko.x, oko.y, z, 1, true, { position: oko, przod: przod.toArray(), fov, aspect: 16 / 9, viewH: ARG.wiersze ? +ARG.wiersze : wys }, null, +(ARG.czas ?? 100));
  const Lr = [Ls.x * sa - Ls.y * ca, Ls.x * ca + Ls.y * sa, Ls.z]; let cien = null; if (ARG.cien !== '0' && !noc && z < 30000) { L.cien.praca.srodek = s; L.zbudujCien(); cien = await cienNaProcesorze(s, Lr); } else L.cien.uniformy.jest.value = 0;
  const planeta = new THREE.Vector3(S.x - oko.x, S.y - oko.y, -z), doSl = noc ? planeta.clone().multiplyScalar(6) : new THREE.Vector3(SUN.x - oko.x, -SUN.y - oko.y, -z), Rp = o.r - o.wysokosc; C.wlaczony.value = 1; C.slonce.value.set(doSl.x, doSl.y, doSl.z, SUN.r); C.cialo[0].value.set(planeta.x, planeta.y, planeta.z, Rp); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(planeta.x, planeta.y, planeta.z, Rp); C.poswiataBarwa.value.set(.18, .30, .52);
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 10, 4e6); cam.up.set(0, 0, 1); cam.position.set(oko.x, oko.y, z); cam.lookAt(oko.x + przod.x, oko.y + przod.y, z + przod.z); cam.updateMatrixWorld(true); swiatlo.ustawSwiatloKanalu(cam, uklad);
  const prawo = przod.clone().cross(new THREE.Vector3(0, 0, 1)).normalize(), gora = prawo.clone().cross(przod), tg = Math.tan(fov * Math.PI / 360), q = planeta.lengthSq() - Rp * Rp, sN = doSl.clone().normalize();
  const tlo = (T, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = przod.clone().addScaledVector(prawo, (2 * (x + .5) / w - 1) * tg * 16 / 9).addScaledVector(gora, (1 - 2 * (y + .5) / h) * tg).normalize(), b = v.dot(planeta), D = b * b - q, i = (y * w + x) * 3; T[i] = .002; T[i + 1] = .003; T[i + 2] = .006; if (D > 0 && b > 0) { const l = b - Math.sqrt(D), N = v.multiplyScalar(l).sub(planeta).normalize(), f = Math.max(0, N.dot(sN)) * .9 + .01; T[i] = .10 * f; T[i + 1] = .22 * f; T[i + 2] = .42 * f; } } };
  const ob = await R.rysuj({ siatki: [], grupa, kamera: cam, szer, wys, tlo, watki: +(ARG.watki ?? 6) }), plik = join(WY, n + (noc ? '-noc' : '') + '.png'); writeFileSync(plik, naPng(ob.rgb, ob.W, ob.H));
  let lewych = 0, swieci = 0; const nryLewej = new Set(ob.stat.siatki.map((q, i) => (q.nazwa.includes(':lewa:') ? i + 1 : 0)).filter(Boolean)); for (let i = 0; i < ob.siatka.length; i++) if (nryLewej.has(ob.siatka[i])) { lewych++; if (Math.max(ob.rgb[3 * i], ob.rgb[3 * i + 1], ob.rgb[3 * i + 2]) > .5) swieci++; }
  console.log(n, noc ? 'noc' : 'dzień', Math.round(performance.now() - t), 'ms; lewa', JSON.stringify({ rys: L.stan.rysunki, tr: L.stan.trojkaty, brak: L.stan.brak, statki: L.stan.statki, ruch: L.stan.wRuchu }), 'cień', cien ? `${cien.maks | 0} m, ${cien.srednio.toFixed(2)}` : '—', `świecących ${(100 * swieci / Math.max(1, lewych)).toFixed(1)}% z ${lewych} px`, ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', plik);
  if (ARG.siatki) console.log(ob.stat.siatki.map((q) => `${q.nazwa.split(':').slice(-1)} ${q.trojkaty}/${q.widoczne}`).join(', '));
}
process.exit(0);
