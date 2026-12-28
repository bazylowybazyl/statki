// Całe przejazdy szybką koleją przez prawdziwy klej strony (`src/gra/tor/modul.js`), rdzeń i listy obrazu, bez karty: stacja PORT, tunel pod miastem A, Palma Nova, powrót do portu,
// stacja przy Bramie z obwodem i odmowy wezwania. Kamera jest umowna (za okrętem). Test długi (`HULLFALL_TESTY_DLUGIE=1`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzKamere } from '../src/gra/kamera.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { modulToru } from '../src/gra/tor/modul.js';
import { PRZELACZNIK_TORU, opisJazdy, otworzPrzerwe } from '../src/gra/tor/stanToru.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { naObwodzie } from '../src/game/tor21/trasa21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { ScenaSzkieletu, daneModelu } from '../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { rozkazToru, zdejmijTor } from '../src/okrety-szkielet/naped/tor.js';
import { DLUGI } from './helpers/dlugie.mjs';

const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8'));
const element = () => ({ style: {}, dataset: {}, classList: { toggle() {}, add() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, append() {}, replaceChildren() {}, querySelector: () => element(), textContent: '', childElementCount: 0 });

/** Gra z torem: scena okrętu `k`, ring dużej Ziemi, moduł toru wystartowany tak jak na stronie. */
async function gra(k) {
  const siec = globalThis.fetch; globalThis.fetch = async (u, ...r) => (String(u).startsWith('file:') ? new Response(readFileSync(new URL(String(u)))) : siec(u, ...r)); globalThis.ProgressEvent ??= class {};
  globalThis.document = { createElement: element, body: element(), head: element() };
  const R = utworzRejestr({ magazyn: { getItem: (n) => (n === 'hullfall.gra.przelaczniki' ? JSON.stringify({ [PRZELACZNIK_TORU.poleZapisu]: 'wlaczony' }) : null), setItem() {} } }); R.dodaj(PRZELACZNIK_TORU);
  const mapa = zbudujDuzyUklad(1, 'wyl'), we = wejscieStoczni(mapa, [], 'C'); otworzPrzerwe(R, we); const uklad = ukladStoczni(we), p = plikiModelu(k), o = uklad.droga.orbita;
  const model = daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null });
  const sc = new ScenaSzkieletu({ [k]: model }, { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', gracz: k, kukly: [] }); sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  uklad.kadr = utworzKadrRingu(uklad); modulStoczni.uklad = uklad; modulStoczni.obraz = { grupa: new THREE.Group(), U: { slonce: uniform(new THREE.Vector3(.5, .3, .8)) } };
  const kam = utworzKamere(1920, 1080), zgloszenia = []; kam.ring = uklad.kadr;
  const ctx = { przelaczniki: R, uklad: { SUN: mapa.SUN ?? { x: 6e7, y: 6e7 } }, u: { X: uklad.srodekRingu.x + o.r, Y: uklad.srodekRingu.y }, fiz: sc, kam, okno: { W: 1920, H: 1080 }, komunikatWalki() {}, zglos: (t) => zgloszenia.push(t),
    okr3d: { dyszeGracza: null, obrazGracza: () => ({ okret: sc.gracz, zapisz() {}, rama: { pos: sc.gracz.model.ramaM.o, R: sc.gracz.model.ramaM.R } }) }, rozmycieRuchu: { bryly: new Set(), mnoznik: 1, sila: 1 },
    Core3D: { pxScale: 1, addFxStep() {}, setDistortLayerActive() {}, warmup: { add: () => ({ promise: Promise.resolve() }) }, scene: new THREE.Scene() },
    F: { zdalna: { rozkaz: async (_, ...a) => { const w = rozkazToru(sc, ...a); sc.torStan = zbierzKrok(sc, 0).tor; return w; } } } };
  modulToru.cel = 'PN'; modulToru.celB = 'port'; await modulToru.start(ctx); await null; assert.deepEqual(zgloszenia, []); assert.ok(modulToru.obraz && modulToru.trasa.obwod);
  const cam = { position: new THREE.Vector3(), przod: [1, 0, 0], fov: 50, aspect: 16 / 9 }, wej = {}, G = { sc, ctx, wej, T: modulToru.trasa, O: modulToru.obraz, stan: () => sc.torStan };
  G.klatka = async () => {
    const t = { dtGry: 1 / 60, alpha: 1, wej, cam, teraz: 0 }; modulToru.przedKrokiem(ctx, t); await null; sc.krok(); sc.torStan = zbierzKrok(sc, 0).tor; modulToru.poKrokuFizyki(ctx);
    const r = sc.gracz.model.ramaM.o, q = sc.gracz.kurs(); cam.position.set(r[0] + ctx.u.X - Math.cos(q) * 3000, r[1] + ctx.u.Y - Math.sin(q) * 3000, r[2] + 900); cam.przod = [Math.cos(q) * .96, Math.sin(q) * .96, -.28];
    modulToru.poKamerze(ctx, t); assert.equal(G.O.stan.brak, 0, 'przepełniona lista obrazu');
  };
  G.do = async (war, s, co) => { let n = 0; while (!war() && n++ < s * 60) await G.klatka(); assert.ok(war(), `${co}: nie po ${s} s (${JSON.stringify({ ...sc.torStan, kolejka: sc.torStan?.kolejka?.faza })})`); return n / 60; };
  G.stacja = () => { zdejmijTor(sc); const c = G.T.poza(G.T.sStart - 5200, 0, 0, {}), S = uklad.srodekRingu; sc.gracz.ustawPoze(c.x + S.x - ctx.u.X, c.y + S.y - ctx.u.Y, 0, c.kurs, 0, 0, 0); };
  return G;
}

/** Okręt w kanale na drodze `s`, dziobem ku Bramie (`zwrot` 1) albo ku R01. */
const wKanale = (G, s, zwrot = 1) => { zdejmijTor(G.sc); const c = G.T.poza(s, 0, 0, {}, true), S = modulStoczni.uklad.srodekRingu; G.sc.gracz.ustawPoze(c.x + S.x - G.ctx.u.X, c.y + S.y - G.ctx.u.Y, 0, c.kurs + (zwrot < 0 ? Math.PI : 0), 0, 0, 0); };
const E = async (G) => { G.wej.bokP = true; await G.klatka(); await G.klatka(); G.wej.bokP = false; await G.klatka(); };
/** Jazda od W do oddania sterów: nazwy miejsc po drodze i czas. */
async function jedz(G, limit, wKlatce = () => {}) {
  const nazwy = [], { wej, T, sc } = G; wej.naprzod = true; await G.do(() => G.stan().v > 60, 6, 'odjazd'); wej.naprzod = false; let gasnie = 0;
  const czas = await G.do(() => { const s = G.stan(); if (s.trzyma) { const n = opisJazdy(s, T, { stan: '', klawisze: '' }, 0).gdzie.split(', ')[0]; if (n !== nazwy.at(-1)) nazwy.push(n); if (s.zostalo > 12 && sc.gracz.shipPower.state !== 0) gasnie++; } wKlatce(s); return !s.trzyma; }, limit, 'puszczenie');
  assert.equal(gasnie, 0, 'okręt jedzie wyłączony'); assert.equal(sc.gracz.shipPower.state, 2, 'okręt włączony przed oddaniem sterów'); assert.ok(G.stan().pusta, 'platforma jedzie dalej sama'); return { nazwy, czas };
}
const gotowy = (G, limit = 75) => G.do(() => G.stan().kolejka?.faza === 'gotowy' && G.stan().kolejka.droga, limit, 'wolna droga');

for (const okret of ['custos', 'atlas', 'jacht-tn', 'supercapital-tn']) test(`${okret}: PORT, tunel pod miastem, Palma Nova i z powrotem do kanału przy porcie; potem Brama, E i obwód`, DLUGI, async () => {
  const G = await gra(okret), { sc, T } = G, uklad = modulStoczni.uklad; assert.equal(uklad.droga.orbita.tunelA, true); assert.ok(T.siec && G.O.rozklad.SIEC, 'sieć w trasie i w obrazie');
  // ── port: U w miejscu startu, panel z trzema celami, domyślnie Palma Nova ──
  const st = uklad.punkty.podejscia; assert.ok(!st.STACJA, 'miejsce startu dokłada lista strony'); wKanale(G, -19300); for (let i = 0; i < 30; i++) await G.klatka();
  const p = modulToru.opisStacji(G.stan()); assert.equal(p.stan, 'Stacja PORT'); assert.deepEqual(p.cele.map((c) => [c.nazwa, c.wybrany]), [['Palma Nova', true], ['Dookoła, do portu', false], ['Na ląd', false]]); assert.equal(p.przyciski[0].klawisz, 'U'); modulToru.klatkaZnacznika(G.stan(), true); assert.ok(modulToru.Z.jest && modulToru.Z.nazwa === 'Stacja PORT', 'znacznik stacji');
  assert.equal(modulToru.akcja('tor.zamow'), true); await null; await gotowy(G); assert.equal(sc.gracz.shipPower.state, 0, 'okręt zgaszony'); assert.equal(G.stan().wybor, 'zjazd');
  for (const [cel, wybor] of [['dookola', 'prosto'], ['lad', 'lad'], ['PN', 'zjazd']]) {
    await E(G);
    assert.equal(modulToru.cel, cel);
    assert.equal(G.stan().wybor, wybor);
  }
  const q = modulToru.opisStacji(G.stan()); assert.deepEqual(q.przyciski.map((k) => k.klawisz), ['W', 'U']); const zapowiedz = q.cele[0].czas.split(':'), a = await jedz(G, 90); assert.ok(Math.abs(a.czas - (+zapowiedz[0] * 60 + +zapowiedz[1])) < 9, `jazda ${a.czas.toFixed(1)} s, w panelu ${q.cele[0].czas}`); assert.ok(Math.abs(G.stan().s - T.sKorony) < 5000, 'koniec w Palma Nova'); for (let i = 0; i < 60; i++) await G.klatka(); assert.equal(G.stan().kolejka, null); modulToru.akcja('tor.zamow'); assert.match(modulToru.odmowa.opis.wskazowka, /^Stacja Palma Nova zwalnia tor/, 'zaraz po przyjeździe');
  assert.ok(a.nazwy.length >= 6 && a.nazwy.every((n) => /^[A-ZŁŚŻ][^,]+$/.test(n) && !/[A-ZĄĆĘŁŃÓŚŹŻ]{2}|\d/.test(n.replace('PORT', ''))), a.nazwy.join());
  // ── powrót: pas powrotny, drugi most, tunel, rampa portu ──
  for (let i = 0; i < 60 * 20; i++) await G.klatka(); wKanale(G, T.sKorony + 4000, -1); for (let i = 0; i < 60; i++) await G.klatka(); const b = modulToru.opisStacji(G.stan()); assert.deepEqual(b.cele.map((c) => [c.id, c.wybrany]), [['port', true], ['brama', false]]);
  modulToru.akcja('tor.zamow'); await null; await gotowy(G, 190); let mostB = 0, mostA = 0; const c = await jedz(G, 100, () => { if (G.O.rozklad.LUK.mostPodniesiony === 1) mostB++; if (modulToru.rozjazd.stan.mostPortu === 1) mostA++; });
  const m = modulToru.okretNaRingu(); assert.ok(c.czas > 58 && c.czas < 70 && m.s > 15000 && m.s < 35000 && Math.abs(m.bok) < 900, `powrót ${c.czas.toFixed(1)} s, km ${(m.s / 1000).toFixed(1)}, bok ${m.bok.toFixed(0)}`); assert.ok(mostA > 300 && mostB > 300, `iglice mostów ${mostA} ${mostB}`);
  for (let i = 0; i < 60 * 12; i++) await G.klatka(); assert.equal(modulToru.rozjazd.stan.mostPortu, 0, 'iglice drugiego mostu schowane'); assert.equal(modulToru.rozjazd.stan.zejscie, 1, 'zejście spod Bramy znowu podniesione');
  // ── Brama: E w czasie dokowania zmienia cel na obwód, a E przed drugą zwrotnicą wybiera Bramę zamiast portu ──
  G.stacja(); for (let i = 0; i < 30; i++) await G.klatka(); modulToru.akcja('tor.zamow'); await null; await G.do(() => G.stan().kolejka?.faza === 'naprowadza', 70, 'naprowadzanie'); await E(G); assert.equal(modulToru.cel, 'dookola'); await gotowy(G); for (let i = 0; i < 5; i++) await G.klatka(); assert.equal(G.stan().wybor, 'prosto', 'cel sprzed wejścia na platformę trafił do rdzenia');
  let kiedy = 0; const d = await jedz(G, 110, (s) => { const R = modulToru.rozjazd.stan; if (!kiedy && naObwodzie(s.s) && R.id === 'port' && R.widac > .9) { kiedy = 1; G.wej.bokP = true; } else if (kiedy && kiedy < 4) { kiedy++; if (kiedy === 4) G.wej.bokP = false; } });
  assert.ok(kiedy >= 4, 'tablica drugiej zwrotnicy'); assert.ok(naObwodzie(G.stan().s), 'koniec przed Bramą'); assert.ok(d.czas > 40 && d.czas < 70, `obwód ${d.czas.toFixed(1)} s`); assert.equal(modulToru.celB, 'port', 'E na zwrotnicy nie zmienia celu wybranego w Palma Nova');
});

test('U tam, gdzie platforma nie podjedzie, mówi dlaczego i jak daleko jest najbliższe miejsce; poza ringiem kieruje na ring', DLUGI, async () => {
  const G = await gra('custos'), mow = async (s, zwrot = 1) => { wKanale(G, s, zwrot); for (let i = 0; i < 6; i++) await G.klatka(); assert.equal(modulToru.akcja('tor.zamow'), true); await null; const w = modulToru.odmowa?.opis.wskazowka ?? ''; assert.ok(!G.stan().kolejka?.faza, `${s}: wezwanie nie może przejść`); return w; };
  assert.match(await mow(0), /^Tu jest stocznia\. .*Stacja PORT, 14,1 km za Tobą/); assert.match(await mow(0, -1), /Stacja PORT, 14,1 km przed Tobą/); assert.match(await mow(62000), /^Tu .*\. Najbliższy przystanek .*km (przed|za) Tobą$/);
  G.sc.gracz.ustawPoze(3e6, 3e6, 0, 0, 0, 0, 0); for (let i = 0; i < 6; i++) await G.klatka(); modulToru.akcja('tor.zamow'); assert.match(modulToru.odmowa.opis.wskazowka, /ringu Terra Novy, [\d,]+ km stąd/);
  wKanale(G, 112000); for (let i = 0; i < 6; i++) await G.klatka(); modulToru.akcja('tor.zamow'); await null; await G.klatka(); assert.ok(G.stan().kolejka.faza, 'M2: platforma jedzie po gracza'); assert.equal(modulToru.odmowa, null); modulToru.akcja('tor.zamow'); await null; await G.klatka(); assert.ok(!G.stan().kolejka.faza, 'drugie U odwołuje');
});
