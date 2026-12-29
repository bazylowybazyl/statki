// Odbicia miasta w lagunie, łuna podłóg na budowlach, światła wzgórz, ślady łodzi i piana u stóp wodospadów (Palma Nova, etap 2), bez karty:
// mapa sylwet wobec prawdziwych modeli, promień odbity i łuna policzone prawdziwym WGSL przełożonym na JS, miejsca lamp i piany w planie.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, float, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { daneMiasta } from './helpers/miastoB.mjs';
import { opisTekstury, probnikTekstury, tlumaczRysunek } from './helpers/wgslPiksel.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzKolejke } from '../src/game/miastoB/kolejka.js';
import { X0, utworzUkladB } from '../src/game/miastoB/uklad.js';
import { czytajWarstwe } from '../src/game/miastoB/morzeDane.js';
import { daneMorza } from '../src/3d/miastoB/laguna.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { SIATKA_ODBIC, mapySylwet, polowka } from '../src/3d/miastoB/morzeSylwety.js';
import { SREDNIE_PODLOG, lunaMiasta, mapaLuny, odbicieMiasta, teksturyOdbic, utworzSwiatlaPowietrza } from '../src/3d/miastoB/morzeOdbicia.js';
import { lampyDoMapy, punktyWzgorz } from '../src/3d/miastoB/morzeSwiatlaWzgorz.js';
import { SLAD, plynaceLodzie } from '../src/3d/miastoB/morzeSlady.js';
import { barwaPodlogi, danePodlog, wezlyPodlog } from '../src/3d/miastoB/podlogi.js';
import { RODZAJ_WODY, siatkaWody } from '../src/3d/miastoB/wodospady.js';
import { wczytajPlikiZestawu } from '../src/3d/miastoB/zestawPliki.js';
import { ustawEgzemplarze } from '../src/3d/miastoB/zestawListy.js';

globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const plik = (n) => readFileSync(new URL('../assets/terra-nova/miasto-b/' + n, import.meta.url)), dm = daneMiasta(), p = planOrbity21({ x: 3e6, y: -2e6, R: 5675000 }, { x: 6.2e7, y: 2.6e7 }, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }), U = utworzUkladB({ orbita: p.orbita, dane: dm.dane, mapy: dm.mapy }), W = utworzRameB(U);
const Z = await wczytajPlikiZestawu(), E = ustawEgzemplarze(Z.modele, Z.miejsca, U), zestaw = { modele: Z.modele, egzemplarze: E, wierzcholki: Z.wierzcholki, indeksy: Z.indeksy }, { D } = await daneMorza(), tor = plik('kolejka-tor.bin'), kolejka = utworzKolejke(JSON.parse(plik('kolejka.json')), tor.buffer.slice(tor.byteOffset, tor.byteOffset + tor.byteLength)), punkty = punktyWzgorz(D, U, czytajWarstwe);
const podlogi = D.podlogi.map((q) => ({ V: q.V, T: q.T, swiatlo: SREDNIE_PODLOG[q.obraz] })), praca = mapySylwet({ zestaw, kolejka, morze: D.mapy, podlogi, lampy: lampyDoMapy(punkty), r: U.r, X0 }); let S = praca.next(), porcji = 0; while (!S.done) { porcji++; S = praca.next(); } S = S.value;
const { x0, g0, krok: K, nx, ny } = SIATKA_ODBIC, f16 = T.DataUtils.fromHalfFloat, slup = (x, g, l = 0) => { const P = S.A[l], i = Math.floor((x - x0) / K) >> l, j = Math.floor((g - g0) / K) >> l, k = (j * P.width + i) * 4, d = f16(P.data[k + 2]); return { gestosc: d, gora: d ? f16(P.data[k]) / d : 0, dol: d ? f16(P.data[k + 1]) / d : 0, daleko: f16(P.data[k + 3]), swiatlo: [0, 1, 2].map((c) => (S.B[l].data[k + c] / 255) ** 2 * 2), jasnosc: S.B[l].data[k + 3] / 255 }; };

test('połówka zgadza się z three i nie ma zer ujemnych ani nieskończoności', () => {
  for (const v of [0, 1, -1, .1, 13.37, 640, 12600, -240, 3.7e-3, 65504, 90000]) { const a = f16(polowka(v)); assert.ok(Math.abs(a - Math.min(65504, v)) <= Math.max(6e-5, Math.abs(v) * 6e-4) || v > 65504, `${v} → ${a}`); assert.ok(Number.isFinite(a)); }
});

test('sylwety: dominanta stoi tam i tak wysoko jak jej model, laguna jest pusta, belka wisi, wzgórza są lasem', () => {
  assert.ok(porcji > 20 && S.slupow > 60000 && S.slupow < 400000, `${porcji} porcji, ${S.slupow} słupów`); assert.deepEqual(S.A.map((q) => q.width), Array.from({ length: 6 }, (_, l) => nx >> l));
  for (const id of ['lodzik', 'cien', 'wachlarz', 'zagiel']) {
    const q = dm.dane.jedyne.find((w) => w.id === id), m = Z.modele.find((w) => w.id === id), i = E.model.indexOf(Z.modele.indexOf(m)), szczyt = E.dane[i * 16 + 2] + 419 + m.pudlo[5] * E.dane[i * 16 + 10]; let naj = 0; for (let a = -m.r; a <= m.r; a += K) for (let b = -m.r; b <= m.r; b += K) naj = Math.max(naj, slup(q.x + a, q.g + b).gora); assert.ok(naj > szczyt - 130 && naj < szczyt + 30, `${id}: ${naj | 0} m zamiast ${szczyt | 0}`);      // sama iglica cieńsza od oczka może zniknąć
  }
  const pusto = slup(1500, 2700); assert.ok(pusto.gestosc === 0 && pusto.daleko > 300, JSON.stringify(pusto)); let belka = 0, wisi = 0; const w = new Float64Array(12);
  for (let s = 24000; s < kolejka.L; s += 333) { if (kolejka.wTunelu(s)) continue; kolejka.ramka(s, w); if (w[2] < 120) continue; const q = slup(w[0], w[1]); belka++; if (q.gestosc > .05 && q.dol > 40 && q.gora > w[2] - 60) wisi++; } assert.ok(belka > 60 && wisi > belka * .8, `belka wisi w ${wisi} z ${belka} miejsc`);
  const las = slup(9000, 9300); assert.ok(las.gestosc > 3 && las.jasnosc < .5 && Math.abs(las.gora - czytajWarstwe(D.mapy, D.mapy.grunt, 9000, 9300) * .1) < 30, JSON.stringify(las));
  // średnia czterech oczek to prawdziwa średnia: suma gęstości nie zmienia się od poziomu do poziomu
  const suma = (l) => { let s = 0; for (let k = 2; k < S.A[l].data.length; k += 4) s += f16(S.A[l].data[k]); return s * 4 ** l; }; assert.ok(Math.abs(suma(3) / suma(0) - 1) < .01, `${suma(0)} → ${suma(3)}`);
});

// ── Funkcje TSL policzone na procesorze ──
const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
const mapy = teksturyOdbic(S), swiatla = utworzSwiatlaPowietrza(U), faza = uniform(0).setName('probaFaza'); mapaLuny().wypelnij(S.luna);
/** Materiał z jednym wyjściem → funkcja (a[4], b[4]) → rgb. */
function licz(cialo) {
  const vA = varyingProperty('vec4', 'vPa'), vB = varyingProperty('vec4', 'vPb'), m = new T.MeshBasicNodeMaterial(); m.positionNode = Fn(() => { vA.assign(vec4(0)); vB.assign(vec4(0)); return vec3(0); })(); m.colorNode = Fn(() => vec4(cialo(vA, vB), 1))(); const mesh = new T.Mesh(new T.PlaneGeometry(), m), b = renderer.backend.createNodeBuilder(mesh, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m; b.context.material = m; b.build();
  const F = tlumaczRysunek(b.fragmentShader, { galezie: true }), I = new Float64Array(F.rozmiarWe), wy = new Float64Array(F.rozmiarWy), g = new Float64Array(4), tekstury = {}, wart = { mbLunaMoc: 1, mbKrzywizna: 1 / U.r, probaFaza: 0, mbSwiatelIle: 0 };
  for (const q of b.getBindings()) for (const t of q.bindings) if (t.isSampledTexture) tekstury[t.name] = probnikTekstury(opisTekstury(t.textureNode?.value ?? t.texture), g);
  const plasko = (a) => Float32Array.from(a.flatMap((v) => [v.x, v.y, v.z, v.w])), O = { g, uniformy: new Proxy({}, { get: (_, n) => wart[n] ?? 1 }), bufory: { mbSwiatlaA: plasko(swiatla.a.array), mbSwiatlaB: plasko(swiatla.b.array), mbSwiatlaC: plasko(swiatla.c.array) }, tekstury }, od = (n) => F.wejscia.find((q) => q.nazwa === n)?.od, R = { v: new Float64Array(F.pochodne + 1), dx: new Float64Array(F.pochodne + 1), dy: new Float64Array(F.pochodne + 1) };
  return Object.assign((a, c) => { a.forEach((v, i) => { if (od('vPa') !== undefined) I[od('vPa') + i] = v; }); c.forEach((v, i) => { if (od('vPb') !== undefined) I[od('vPb') + i] = v; }); F.f(I, O, wy, R); return [wy[0], wy[1], wy[2]]; }, { wart, kod: b.fragmentShader });
}
const promien = licz((a, b) => { const odb = vec3(.02, .03, .05).toVar(); odbicieMiasta({ O: { T: mapy, S: swiatla, faza }, X0, q: a.xy, kier: b.xy, wznos: b.z, h: a.z, rozm: a.w, E: vec3(.6), niebo: vec3(.1), noc: b.w, odb, moc: float(1) }); return odb; });
const kierunek = (x, g, X, G) => { const l = Math.hypot(X - x, G - g); return [(X - x) / l, (G - g) / l]; };

test('promień odbity: pod wieżą widać wieżę, nad nią i nad pustą wodą niebo, belkę widać tylko na jej wysokości; żadnej nieliczby', () => {
  const q = dm.dane.jedyne.find((w) => w.id === 'lodzik'), oko = [2600, 2600], k = kierunek(...oko, q.x, q.g), d = Math.hypot(q.x - oko[0], q.g - oko[1]), jasno = (v) => v[0] * .3 + v[1] * .6 + v[2] * .1, strzal = (wznos, noc = 0, kk = k) => promien([oko[0] - X0, oko[1], 14, .03], [...kk, wznos, noc]);
  const trafiony = strzal(200 / d), nad = strzal(1400 / d); assert.ok(jasno(trafiony) > .2, 'wieża ' + trafiony); assert.ok(jasno(nad) < .06, 'niebo nad wieżą ' + nad); const noc = strzal(200 / d, 1); assert.ok(noc.every(Number.isFinite) && noc[0] > noc[2], 'nocą ciepłe okna ' + noc);
  const w = new Float64Array(12); let s = 30000; for (; s < kolejka.L; s += 50) { kolejka.ramka(s, w); if (w[2] > 260 && slup(w[0], w[1]).dol > 100 && slup(w[0], w[1] - 1500).gestosc === 0) break; } const kb = kierunek(w[0], w[1] - 700, w[0], w[1]), belka = (h) => promien([w[0] - X0, w[1] - 700, 14, .004], [...kb, (h - 14) / 700, 1]); assert.ok(jasno(belka(w[2] - 24)) > jasno(belka(w[2] - 170)) + .03, `belka ${belka(w[2] - 24)}, pod nią ${belka(w[2] - 170)}`);
  let ziarno = 11; const los = () => { ziarno = (ziarno * 16807) % 2147483647; return ziarno / 2147483647; }; for (let i = 0; i < 400; i++) { const f = los() * 6.283, v = promien([los() * 38000 - 1000 - X0, los() * 9000, 14, .01 + los() * .12], [Math.cos(f), Math.sin(f), .015 + los() * los(), los()]); assert.ok(v.every((c) => Number.isFinite(c) && c >= 0 && c < 12), String(v)); }
});

test('żar za składem: jasność belki wędruje z fazą rozkładu, a światła w powietrzu zapalają się razem z `moc`', () => {
  const w = new Float64Array(12); let s = 40000; for (; s < kolejka.L; s += 50) { kolejka.ramka(s, w); if (w[2] > 200 && slup(w[0], w[1]).dol > 60 && slup(w[0], w[1] - 1200).gestosc === 0) break; }
  const k = kierunek(w[0], w[1] - 500, w[0], w[1]), v = Array.from({ length: 24 }, (_, i) => { promien.wart.probaFaza = i / 24; return promien([w[0] - X0, w[1] - 500, 14, .004], [...k, (w[2] - 38) / 500, 1])[0]; }); promien.wart.probaFaza = 0; assert.ok(Math.max(...v) > Math.min(...v) * 1.3 + .02, v.map((q) => q.toFixed(2)).join(' '));
  swiatla.hologramy([{ id: 'x', x: 1500, g: 5200, r: 260, h0: 300, h1: 900, barwa: [.1, .9, .9], moc: 1 }]); assert.equal(swiatla.ile.value, 2); const p2 = licz((a, b) => { const odb = vec3(.02).toVar(); odbicieMiasta({ O: { T: mapy, S: swiatla, faza }, X0, q: a.xy, kier: b.xy, wznos: b.z, h: a.z, rozm: a.w, E: vec3(.6), niebo: vec3(.1), noc: b.w, odb, moc: float(1) }); return odb; }); p2.wart.mbSwiatelIle = 2; const hol = p2([1500 - X0, 3200, 14, .02], [0, 1, .28, 1]); assert.ok(hol[1] > .4 && hol[1] > hol[0] * 2, 'hologram ' + hol); swiatla.hologramy([]); assert.equal(swiatla.ile.value, 1);
});

test('żar w odbiciu wędruje z prawdziwym składem na całej trasie, także za dworcem, a niska belka wisi nad wodą', () => {
  const od = kolejka.obieg / kolejka.skladow, w = new Float64Array(12), C = S.C[0], sklady = new Float64Array(kolejka.skladow), t = 4321.5; kolejka.drogi(t, sklady); let n = 0, zaDworcem = 0, niskich = 0;
  for (let s = 0; s < kolejka.L; s += 157) {
    if (kolejka.wTunelu(s)) continue; kolejka.ramka(s, w); if (w[2] < 53) continue; const i = Math.floor((w[0] - x0) / K / 2), j = Math.floor((w[1] - g0) / K / 2), k = (j * C.width + i) * 4; if (C.data[k + 2] < 120) continue;
    // przy skrzyżowaniach torów w oczku mieszają się dwie chwile: tam wektor jest krótszy
    const cx = C.data[k] / 255 - .5, cy = C.data[k + 1] / 255 - .5; if (cx * cx + cy * cy < .04 && s < kolejka.znaki.peron1) continue; const wiek = ((t / od - Math.atan2(cy, cx) / (2 * Math.PI)) % 1 + 1) % 1 * od;
    let d = Infinity; for (const q of sklady) { let e = q - s; e -= Math.floor(e / kolejka.L) * kolejka.L; if (e < d) d = e; } if (d > 2500) continue; const v = kolejka.predkosc(s); n++; if (s > kolejka.znaki.odjazd + 2000) zaDworcem++;
    assert.ok(Math.abs(wiek - d / v) < 5 + d / v * .5 || Math.abs(wiek - od) < 3, `s ${s}: skład minął belkę ${(d / v).toFixed(1)} s temu, odbicie mówi ${wiek.toFixed(1)}`);
    const q = slup(w[0], w[1]); if (w[2] < 74 && q.gestosc > .2 && q.gora < w[2]) { niskich++; assert.ok(q.dol > 14, `belka na h ${w[2] | 0} stoi w wodzie od ${q.dol | 0}`); }
  }
  assert.ok(n > 60 && zaDworcem > 40 && niskich > 5, `${n} miejsc, ${zaDworcem} za dworcem, ${niskich} nisko`);
});

test('łuna podłóg: ściana przy „Wirze” dostaje jego barwę, wyżej coraz mniej, dach prawie nic, daleko od podłóg zero', () => {
  const luna = licz((a, b) => lunaMiasta(W, X0)(a.xyz, b.xyz)), punkt = (x, g, h, N) => { const r = U.rama(x, g, h, {}); return luna([r.x, r.y, r.z, 0], [...N, 0]); }, sc = (h) => punkt(13600, 520, h, [-1, 0, 0]); const a = sc(40), b = sc(400), c = sc(900), dach = punkt(13600, 520, 40, [0, 0, 1]);
  assert.ok(a[2] > .12 && a[2] > a[1] * 2 && a[0] > a[1] * 2, 'fiolet ' + a); assert.ok(b[2] < a[2] && c[2] < b[2] * .7, `${a[2]} ${b[2]} ${c[2]}`); assert.ok(dach[2] < a[2] * .15, 'dach ' + dach); assert.ok(Math.max(...punkt(2300, 6400, 60, [0, 1, 0])) < .004);
});

test('średnie barwy podłóg są średnimi obrazów z materiału', () => {
  const dane = danePodlog(D.podlogi, X0), P = wezlyPodlog(dane, D.opis.stale.zapad, X0), t = uniform(0).setName('probaCzas'), vA = varyingProperty('vec4', 'vPa'), m = new T.MeshBasicNodeMaterial(); m.positionNode = Fn(() => { vA.assign(vec4(0)); return vec3(0); })(); m.colorNode = Fn(() => vec4(barwaPodlogi(P, vA.z, vA.xy, t, vA.w).barwa, 1))(); const mesh = new T.Mesh(new T.PlaneGeometry(), m), b = renderer.backend.createNodeBuilder(mesh, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m; b.context.material = m; b.build();
  const F = tlumaczRysunek(b.fragmentShader), I = new Float64Array(F.rozmiarWe), wy = new Float64Array(F.rozmiarWy), plasko = (a) => Float32Array.from(a.flatMap((q) => [q.x, q.y, q.z, q.w])), O = { g: new Float64Array(4), t: 0, uniformy: new Proxy({}, { get: (_, n) => (n === 'probaCzas' ? O.t : 1) }), bufory: { mbPodlogaPola: dane.pola }, tekstury: {} }, od = F.wejscia.find((q) => q.nazwa === 'vPa').od; for (const n of 'ABCDE') O.bufory['mbPodloga' + n] = plasko(dane[n]); let ziarno = 5; const los = () => { ziarno = (ziarno * 16807) % 2147483647; return ziarno / 2147483647; };
  D.podlogi.forEach((q, nr) => { const s = [0, 0, 0]; let n = 0; for (const czas of [1.3, 13.1, 40.2]) { O.t = czas; dane.ustawTakt(Math.floor(czas / 2)); for (let i = 0; i < 260; i++) { const k = Math.floor(los() * q.T.length / 3) * 3, [a, c, d] = [q.T[k] * 4, q.T[k + 1] * 4, q.T[k + 2] * 4], u = los() * .5, v = los() * .5; I[od] = Math.fround(q.V[a] + (q.V[c] - q.V[a]) * u + (q.V[d] - q.V[a]) * v - X0); I[od + 1] = Math.fround(q.V[a + 1] + (q.V[c + 1] - q.V[a + 1]) * u + (q.V[d + 1] - q.V[a + 1]) * v); I[od + 2] = nr; I[od + 3] = 6; F.f(I, O, wy, null); for (let z = 0; z < 3; z++) s[z] += wy[z]; n++; } } s.forEach((v, z) => assert.ok(Math.abs(v / n - SREDNIE_PODLOG[q.obraz][z]) < .12, `${q.id}: ${s.map((c) => (c / n).toFixed(2))} zamiast ${SREDNIE_PODLOG[q.obraz]}`)); });
});

test('światła wzgórz: zawsze te same, w lesie albo na atolu, nie w wodzie; drogi idą wzdłuż stoku, a nie prosto w górę', () => {
  assert.deepEqual(punkty, punktyWzgorz(D, U, czytajWarstwe)); const n = punkty.length / 5, ile = [0, 0, 0, 0]; assert.ok(n > 900 && n < 5000, String(n)); let zle = 0, stromo = 0, par = 0;
  for (let i = 0; i < n; i++) { const [x, g, h, r] = punkty.subarray(i * 5, i * 5 + 5); ile[r]++; const L = czytajWarstwe(D.mapy, D.mapy.brzeg, x, g) * .1, H = czytajWarstwe(D.mapy, D.mapy.grunt, x, g) * .1; if (L < 5 || h < H || h > H + 66) zle++; if (i && r === 0 && punkty[i * 5 - 2] === 0) { const l = Math.hypot(x - punkty[i * 5 - 5], g - punkty[i * 5 - 4]); if (l < 70 && l > 20) { par++; if (Math.abs(h - punkty[i * 5 - 3]) / l > .45) stromo++; } } } assert.equal(zle, 0); assert.ok(ile.every((v) => v > 10), ile.join(' ')); assert.ok(par > 300 && stromo < par * .06, `${stromo} z ${par} odcinków za stromych`);
});

test('ślady łodzi: każda płynąca łódź ma swój, a jego początek leży dokładnie pod nią', () => {
  const L = plynaceLodzie(zestaw); let plynie = 0; for (let i = 0; i < E.n; i++) if (E.ruch[i] === 2) plynie++; assert.equal(L.length / 8, plynie); assert.ok(plynie > 200, String(plynie)); let i = -1;
  for (let k = 0; k < 60; k++) { do i++; while (E.ruch[i] !== 2); const [x, y, , kat, R, w, f0] = L.subarray(k * 8, k * 8 + 8), D_ = E.dane, o = i * 16, f = Math.fround(w * 40 + f0), a = Math.abs(R) * Math.sin(f), b = R * (1 - Math.cos(f)), kq = 2 * Math.atan2(D_[o + 6], D_[o + 7]); assert.ok(Math.abs(x + a * Math.cos(kat) - b * Math.sin(kat) - (D_[o] + a * Math.cos(kq) - b * Math.sin(kq))) < .01 && Math.abs(y + a * Math.sin(kat) + b * Math.cos(kat) - (D_[o + 1] + a * Math.sin(kq) + b * Math.cos(kq))) < .01); assert.ok(Math.min(Math.abs(w * R) * SLAD.sekund, SLAD.najdluzej) > 60, 'ślad za krótki'); }
});

test('piana leży na lustrach, tuż nad wodą, przy stopie każdego progu; bryzgi wylatują z niej, a nie z powietrza', () => {
  const q = siatkaWody(D, U), n = q.A.length / 4; let piana = 0, zle = 0, bryzgi = 0; for (let i = 0; i < n; i++) { const r = Math.floor(q.B[i * 4 + 3]), h = q.A[i * 4 + 2]; if (r === RODZAJ_WODY.piana) { piana++; const l = h > 0 ? (h - 14.3) / 80 : h + 2150.6; if (Math.abs(l - Math.round(l)) > .001) zle++; } if (r === RODZAJ_WODY.mgla && q.N[i * 4 + 3] > 0) { bryzgi++; assert.ok(q.N[i * 4 + 3] < 24, `rzut ${q.N[i * 4 + 3]} m`); } } assert.ok(piana > 3000 && zle === 0, `${piana}, źle ${zle}`); assert.ok(bryzgi / 4 > 1500 && bryzgi / 4 < 5000, String(bryzgi / 4));
});

test('przelew ma pianę tam, gdzie uderza, a kaskada spada za krawędzią każdej półki, nie przez jej posadzkę', () => {
  const q = siatkaWody(D, U), n = q.A.length / 4, P = []; for (let i = 0; i < n; i++) if (Math.floor(q.B[i * 4 + 3]) === RODZAJ_WODY.piana) P.push([q.A[i * 4] + X0, q.A[i * 4 + 1], q.A[i * 4 + 2]]);
  let ile = 0; for (const k of D.opis.wodospady.kurtyny) {
    if (k.r === 'prog') continue; const stopa = k.t.find((t, j) => j > 1 && t[1] < k.t[0][1] - 70); if (!stopa) continue; ile++; const [o, h] = stopa, lustro = 14 + 80 * Math.round((h - 14) / 80); if (Math.abs(h - lustro) > 2) continue; const i = k.s.length >> 1, x = k.s[i][0] + k.n[i][0] * o, g = k.s[i][1] + k.n[i][1] * o;
    let naj = Infinity; for (const p of P) if (Math.abs(p[2] - h) < 4) naj = Math.min(naj, Math.hypot(p[0] - x, p[1] - g)); assert.ok(naj < 24, `przelew ${k.s[i].map(Math.round)}: piana ${naj.toFixed(0)} m od uderzenia`);
  }
  assert.ok(ile > 100, String(ile));
  // półki: promień krawędzi (z gzymsem) i wysokość z danych układu
  const { x, g, a, b, pietra } = U.dane.zapadlisko, GZYMS = .034, qZ = (p) => Math.hypot((p[0] - x) / a, (p[1] - g) / b), liny = D.opis.wodospady.smugi.filter((s) => s.r === 'kaskada'); assert.equal(liny.length, 3);
  for (const s of liny) for (let i = 1; i < s.p.length; i++) { const [p, r] = [s.p[i - 1], s.p[i]]; if (p[2] - r[2] < 20) continue; const j = pietra.findLastIndex(([, h]) => p[2] < h + 6), kraw = pietra[j + 1][0] - GZYMS; assert.ok(qZ(r) < kraw + .003, `lina spada przy q ${qZ(r).toFixed(3)} z h ${p[2]}, krawędź ${kraw.toFixed(3)}`); }
});
