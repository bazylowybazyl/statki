// Cały przejazd koleją ringu przez prawdziwy klej strony (`src/gra/tor/modul.js`), rdzeń i listy obrazu, bez karty: dokowanie na stacji, obwód z zakrętem
// i powrotem przed Bramę, F9, drugie dokowanie i zjazd do miasta B. Kamera jest umowna (za okrętem). Test długi (`HULLFALL_TESTY_DLUGIE=1`).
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
import { CEL_POWROTU, STACJE_KOLEI } from '../src/gra/tor/opisKolei.js';
import { PRZELACZNIK_TORU, opisJazdy, otworzPrzerwe } from '../src/gra/tor/stanToru.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { S_POWROTU, naObwodzie } from '../src/game/tor21/trasa21.js';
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
  await modulToru.start(ctx); await null; assert.deepEqual(zgloszenia, []); assert.ok(modulToru.obraz && modulToru.trasa.obwod);
  const cam = { position: new THREE.Vector3(), przod: [1, 0, 0], fov: 50, aspect: 16 / 9 }, wej = {}, G = { sc, ctx, wej, T: modulToru.trasa, O: modulToru.obraz, stan: () => sc.torStan };
  G.klatka = async () => {
    const t = { dtGry: 1 / 60, alpha: 1, wej, cam, teraz: 0 }; modulToru.przedKrokiem(ctx, t); await null; sc.krok(); sc.torStan = zbierzKrok(sc, 0).tor; modulToru.poKrokuFizyki(ctx);
    const r = sc.gracz.model.ramaM.o, q = sc.gracz.kurs(); cam.position.set(r[0] + ctx.u.X - Math.cos(q) * 3000, r[1] + ctx.u.Y - Math.sin(q) * 3000, r[2] + 900); cam.przod = [Math.cos(q) * .96, Math.sin(q) * .96, -.28];
    modulToru.poKamerze(ctx, t); assert.equal(G.O.stan.brak, 0, 'przepełniona lista obrazu');
  };
  G.do = async (war, s, co) => { let n = 0; while (!war() && n++ < s * 60) await G.klatka(); assert.ok(war(), `${co}: nie po ${s} s (${JSON.stringify({ ...sc.torStan, kolejka: sc.torStan?.kolejka?.faza })})`); return n / 60; };
  G.stacja = () => { zdejmijTor(sc); const c = G.T.poza(G.T.sStart - 5200, 0, 0, {}), S = uklad.srodekRingu; sc.gracz.ustawPoze(c.x + S.x - ctx.u.X, c.y + S.y - ctx.u.Y, 0, c.kurs, 0, 0, 0); };
  G.miastoB = () => { const c = G.T.poza(S_POWROTU - 4000, 0, 0, {}), S = uklad.srodekRingu; sc.gracz.ustawPoze(c.x + S.x - ctx.u.X, c.y + S.y - ctx.u.Y, 0, c.kurs + Math.PI, 0, 0, 0); };
  return G;
}

for (const okret of ['atlas', 'jacht-tn']) test(`${okret}: dokowanie, obwód z powrotem przed Bramę, F9, dokowanie, zjazd do miasta B i powrót`, DLUGI, async () => {
  const G = await gra(okret), { sc, T, wej } = G;
  for (const cel of ['obwod', 'miasto B']) {
    G.stacja(); for (let i = 0; i < 30; i++) await G.klatka();
    assert.equal(modulToru.opisStacji(G.stan())?.przyciski[0].akcja, 'zamow'); assert.ok((await modulToru.stacja('zamow')).ok);
    await G.do(() => G.stan().kolejka?.faza === 'gotowy' && G.stan().kolejka.droga, 75, 'wolna droga'); assert.equal(sc.gracz.shipPower.state, 0, 'okręt zgaszony');
    assert.equal(G.stan().wybor, 'zjazd', 'bez wyboru do Palma Nova'); const panel = () => { const w = modulToru.opisStacji(G.stan()); return [w.wiersze[0][1], w.przyciski.map((p) => p.klawisz).join('')]; }; assert.deepEqual(panel(), [STACJE_KOLEI.A.cel, 'WEU']);
    if (cel === 'obwod') { wej.bokP = true; await G.klatka(); await G.klatka(); wej.bokP = false; await G.do(() => G.stan().wybor === 'prosto', 1, 'E wybiera powrót'); assert.deepEqual(panel(), [CEL_POWROTU, 'WEU']); await modulToru.stacja('kierunek'); assert.equal(G.stan().wybor, 'zjazd', 'przycisk panelu'); await modulToru.stacja('kierunek'); }
    assert.ok(modulToru.rozjazd.zmienny());
    wej.naprzod = true; await G.do(() => G.stan().v > 1000, 6, 'odjazd'); wej.naprzod = false; const czas = await G.do(() => !G.stan().trzyma, 90, 'puszczenie');
    assert.equal(naObwodzie(G.stan().s), cel === 'obwod'); assert.ok(czas > 40 && czas < 70, `jazda ${czas} s`); assert.equal(sc.gracz.shipPower.state, 2, 'okręt włączony'); assert.ok(G.stan().pusta, 'platforma jedzie dalej sama');
    for (let i = 0; i < 60 * 25; i++) await G.klatka(); const q = G.stan().pusta; assert.ok(cel === 'obwod' ? q.v === 0 && q.s > T.koniecJazdy(q.s) + 2000 : q.v > 200 && q.s > T.sKorony + 5000, `${cel}: pusta platforma ${JSON.stringify(q)}`);
  }
  // powrót: ten sam okręt zawraca w kanale miasta B, zamawia platformę przy Koronie i jedzie nią pod Bramę
  G.miastoB(); for (let i = 0; i < 60; i++) await G.klatka();
  assert.equal(G.stan().kolejka.stacja, 'B'); assert.match(modulToru.opisStacji(G.stan()).stan, /Koronie/); assert.ok((await modulToru.stacja('zamow')).ok);
  await G.do(() => G.stan().kolejka?.faza === 'gotowy' && G.stan().kolejka.droga, 190, 'wolna droga w mieście B'); assert.equal(sc.gracz.shipPower.state, 0); assert.deepEqual([modulToru.opisStacji(G.stan()).przyciski.map((p) => p.klawisz).join(''), modulToru.rozjazd.zmienny()], ['WU', false], 'z Palma Nova jest jedna droga');
  wej.naprzod = true; await G.do(() => G.stan().v > 1000, 6, 'odjazd z miasta B'); wej.naprzod = false; let most = 0; const nazwy = new Set();
  const czas = await G.do(() => { const s = G.stan(); if (s.trzyma) nazwy.add(opisJazdy(s, T, { stan: '', klawisze: '' }, 0).stan.split('  ·')[0]); if (G.O.rozklad.LUK.mostPodniesiony === 1) most++; return !s.trzyma; }, 80, 'puszczenie przed Bramą');
  assert.ok(naObwodzie(G.stan().s) && czas > 38 && czas < 50, `powrót ${czas} s`); assert.equal(sc.gracz.shipPower.state, 2); assert.ok(most > 600, 'iglice mostu stoją'); assert.deepEqual([...nazwy], ['RAMPA POD MIASTO', 'TUNEL', 'MOST NA PAS POWROTNY', 'PAS POWROTNY', 'ZJAZD DO MIASTA A']);
  for (let i = 0; i < 60 * 8; i++) await G.klatka(); assert.equal(G.O.rozklad.LUK.mostPodniesiony, 0, 'iglice znowu schowane');
});
