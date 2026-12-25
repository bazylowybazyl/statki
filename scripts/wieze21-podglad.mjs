#!/usr/bin/env node
// WIEŻE RINGU BEZ KARTY I BEZ CHROME: prawdziwe modele, układ, stan i WGSL na procesorze (`scripts/miasto-b/rysownik.mjs`), z murem i pokładem albo bez nich.
//   node scripts/wieze21-podglad.mjs rog,kula-przod [noc=1] [szer=960] [ring=0] [wy=.tmp/wieze21-podglad] [zestaw=obrysy] [poziom=0|1|2] [oko=s,bok,z,s,bok,z[,kąt]]
// Kadry i miejsca te same co w narzędziu gry (`scripts/webgpu/wieze21-kadry.mjs`). `ring=0` — same wieże, szybciej; mapy cienia pokładu tu nie ma.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { utworzRysownik, naPng } from './miasto-b/rysownik.mjs';
import { KADRY } from './webgpu/wieze21-kadry.mjs';

// Rysownik pamięta tekstury i bufory, więc kadr to osobny proces, dwa naraz.
const NAZWY = process.argv[2].split(',');
if (NAZWY.length > 1) {
  const kolejka = [...NAZWY]; let kod = 0;
  await Promise.all([0, 1].map(async () => { for (let n = kolejka.shift(); n; n = kolejka.shift()) await new Promise((ok) => fork(fileURLToPath(import.meta.url), [n, ...process.argv.slice(3)], { execArgv: ['--no-warnings'] }).on('exit', (k) => { kod ||= k; ok(); })); }));
  process.exit(kod);
}
const ARG = Object.fromEntries(process.argv.slice(3).map((a) => a.split('='))), WY = resolve(ARG.wy ?? '.tmp/wieze21-podglad'), szer = +(ARG.szer ?? 960), wys = Math.round(szer * 9 / 16), nazwa = NAZWY[0], ring = ARG.ring !== '0';
if (ARG.oko) { const v = ARG.oko.split(',').map(Number); KADRY.oko = { oko: v.slice(0, 3), cel: v.slice(3, 6), fov: v[6] }; }
const k = KADRY[nazwa]; if (!k?.oko) { console.log('nie ma kadru', nazwa, Object.keys(KADRY).filter((q) => KADRY[q].oko).join(' ')); process.exit(1); }
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } }; globalThis.self ??= globalThis;
const { THREE, rysuj } = await utworzRysownik(), I = (p) => import('../src/' + p), t0 = performance.now();
const [{ uniform }, { ustawPrzerwe21 }, { blachaTN }, { mapaTechnikiTN }, { cienCialUniforms: C }, { przesuniecieSwiatla }, swiatlo, { ukladStoczni }, { wejscieStoczni }, { zbudujDuzyUklad }, { wiezeOrbity21 }, { utworzStanWiez21 }, { wczytajWieze }] = await Promise.all([import('three/tsl'), I('game/tor21/przerwa21.js'), I('3d/ringStocznia/mapyStoczni.js'), I('3d/ringStocznia/technikaTN.js'), I('3d/slonce/cienCial.js'), I('data/kierunekSwiatlaSlonca.js'), I('3d/swiatloKanalu.js'), I('game/ringStocznia/ukladStoczni.js'), I('gra/stocznia/stanStoczni.js'), I('gra/duzyUklad.js'), I('game/ringStocznia/wieze21.js'), I('game/wieze21/stan.js'), I('3d/wieze21/wieze3D.js')]);
const mapa = zbudujDuzyUklad(), we = wejscieStoczni(mapa, [], 'C'); ustawPrzerwe21(we.orbita); const uklad = ukladStoczni(we), o = uklad.droga.orbita, S = uklad.srodekRingu, slonce = uniform(new THREE.Vector3(0, 0, 1)), SUN = mapa.SUN, glb = (n) => { const b = readFileSync(new URL('../assets/' + n + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
uklad.alfaSlonca = SUN.r / Math.hypot(SUN.x - S.x - o.r * Math.cos(o.kat), -SUN.y - S.y - o.r * Math.sin(o.kat));
const W = wiezeOrbity21(o), grupa = new THREE.Group(); grupa.position.set(uklad.poczatek.x, uklad.poczatek.y, 0);
const O = await wczytajWieze({ orbita: o, wieze: W, uklad, slonce, alfa: uklad.alfaSlonca, arkusz: blachaTN(), technika: mapaTechnikiTN(), zestaw: ARG.zestaw === 'obrysy' ? (await import('../tests/helpers/zestawWiez.mjs')).zestawWiez() : undefined }); grupa.add(...O.siatki); if (ARG.poziom) Object.assign(O.progi, [{ blisko: 1e6, srednio: 1e7 }, { blisko: 1, srednio: 1e7 }, { blisko: .1, srednio: 1 }][+ARG.poziom]);
let P = null; if (ring) {
  const { wczytajPrzesla21 } = await I('3d/ringStocznia/przesla21.js'), { siatkiPortowC } = await I('3d/ringStocznia/portyC.js'), BARWY = new Function('return ' + /BARWY_STOCZNI = Object\.freeze\((\{[\s\S]*?\n\})\)/.exec(readFileSync(new URL('../src/3d/ringStocznia/klockiStoczni3D.js', import.meta.url), 'utf8'))[1])();
  P = await wczytajPrzesla21(uklad, slonce, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (p, l) => glb('ships3d/' + p + '_lod' + l)); uklad.droga.korpus.bezPokladu = true; uklad.droga.korpus.brzeg = P.lewa.brzeg;
  const kadlub = siatkiPortowC([], uklad.poczatek, slonce, uklad.droga.korpus, BARWY).find((m) => m.name === 'RingStocznia:korpus'); kadlub.visible = true; kadlub.matrixAutoUpdate = true;
  P.siatki.splice(P.siatki.findIndex((m) => m.name.endsWith('światła statków')), 1); const Z = /:(Brama|Portal|Odprawa|Przelot|Pylon|PasDna|Pochylnia|Kil|Wneka|Taras|Warsztat|Pasaz)/; grupa.add(...P.siatki.filter((m) => m.name.includes(':lewa:') || Z.test(m.name)), kadlub);
  const pusta = (t) => { t.image = { data: t.type === THREE.UnsignedByteType ? new Uint8Array(1) : new Float32Array(1), width: 1, height: 1 }; if (t.type === THREE.HalfFloatType) t.type = THREE.FloatType; }; for (const c of P.lewa.cien.cele) { pusta(c.w.texture); pusta(c.v.texture); } for (const t of [...P.lewa.poklad.material.userData.tekstury, ...(P.lewa.listy.drzewa?.tekstury ?? [])]) t.onUpdate = null;
}

const naScenie = ([s, bok, z]) => { const a = o.kat - s / o.r; return new THREE.Vector3(S.x + (o.r + bok) * Math.cos(a), S.y + (o.r + bok) * Math.sin(a), z); }, oko = naScenie(k.oko), cel = naScenie(k.cel), przod = cel.clone().sub(oko).normalize(), fov = k.fov || 50, noc = ARG.noc === '1' || !!k.noc, a = o.kat - k.oko[0] / o.r;
// ── Stan wież: patrol od minuty albo cel na próbę, aż kule na nim staną ──
const stan = utworzStanWiez21(W), CELE = new Float64Array(8); W.liczMaski(k.oko[0], 72 * 120); if (k.celKul) CELE.set([1, ...k.celKul, 0, 0, 0, 1]); let czas = 60; for (let i = 0; i < 60 * (k.celKul ? 40 : 2); i++) { czas += 1 / 60; stan.krok(czas, CELE, k.celKul ? 1 : 0, k.oko[0]); O.krok(stan, czas); }
const Ls = new THREE.Vector3(...przesuniecieSwiatla(SUN.x - oko.x, -SUN.y - oko.y)).normalize(); slonce.value.copy(Ls); const cam = { position: oko, przod: przod.toArray(), fov, aspect: 16 / 9, viewH: wys };
if (P) { uklad.droga.pula.luk = k.oko[0]; for (const m of P.siatki) m.updateMatrix(); P.lewa.cien.uniformy.jest.value = 0; P.pozycja(oko.x, oko.y, oko.z, 1, true, cam, null, 100); } O.pozycja(oko, 1, czas, true, cam);
const planeta = new THREE.Vector3(S.x - oko.x, S.y - oko.y, -oko.z), doSl = noc ? planeta.clone().multiplyScalar(6) : new THREE.Vector3(SUN.x - oko.x, -SUN.y - oko.y, -oko.z), Rp = o.r - o.wysokosc; C.wlaczony.value = 1; C.slonce.value.set(doSl.x, doSl.y, doSl.z, SUN.r); C.cialo[0].value.set(planeta.x, planeta.y, planeta.z, Rp); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(planeta.x, planeta.y, planeta.z, Rp); C.poswiataBarwa.value.set(.18, .30, .52);
const kam = new THREE.PerspectiveCamera(fov, 16 / 9, 10, 4e6), pion = Math.abs(przod.z) > .985 ? new THREE.Vector3(Math.sin(a), -Math.cos(a), 0) : new THREE.Vector3(0, 0, 1); kam.up.copy(pion); kam.position.copy(oko); kam.lookAt(cel); kam.updateMatrixWorld(true); swiatlo.ustawSwiatloKanalu(kam, uklad);
const prawo = przod.clone().cross(pion).normalize(), gora = prawo.clone().cross(przod), tg = Math.tan(fov * Math.PI / 360), q = planeta.lengthSq() - Rp * Rp, sN = doSl.clone().normalize();
const tlo = (T, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = przod.clone().addScaledVector(prawo, (2 * (x + .5) / w - 1) * tg * 16 / 9).addScaledVector(gora, (1 - 2 * (y + .5) / h) * tg).normalize(), b = v.dot(planeta), D = b * b - q, i = (y * w + x) * 3; T[i] = .002; T[i + 1] = .003; T[i + 2] = .006; if (D > 0 && b > 0) { const l = b - Math.sqrt(D), N = v.multiplyScalar(l).sub(planeta).normalize(), f = Math.max(0, N.dot(sN)) * .9 + .01; T[i] = .10 * f; T[i + 1] = .22 * f; T[i + 2] = .42 * f; } } };
const t1 = performance.now(), ob = await rysuj({ siatki: [], grupa, kamera: kam, szer, wys, tlo, watki: +(ARG.watki ?? 6) }), plik = join(WY, nazwa + (noc && !k.noc ? '-noc' : '') + (ARG.poziom ? '-p' + ARG.poziom : '') + '.png'); mkdirSync(WY, { recursive: true }); writeFileSync(plik, naPng(ob.rgb, ob.W, ob.H));
const L = doSl.normalize(); console.log(nazwa, noc ? 'noc' : 'dzień', `budowa ${Math.round(t1 - t0)} ms, rysunek ${Math.round(performance.now() - t1)} ms`, JSON.stringify({ rys: O.stan.rysunki, tr: O.stan.trojkaty, brak: O.stan.brak, slonce: [Ls.x * Math.sin(a) - Ls.y * Math.cos(a), Ls.x * Math.cos(a) + Ls.y * Math.sin(a), Ls.z].map((v) => +v.toFixed(2)) }), ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', plik); void L;
process.exit(0);
