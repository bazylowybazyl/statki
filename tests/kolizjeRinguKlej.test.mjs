// KOLIZJE W RINGU, STRONA I WORKER: moduł `src/gra/kolizje/modul.js` z prawdziwym workerem fizyki (`fizyka.worker.js`) i prawdziwym kanałem
// (`FizykaZdalna`) w jednym procesie. Pliki pola idą do workera bez kopii, przełącznik F2 działa na żywo razem ze statkami, uderzenia wracają migawką.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { saDaneOkretow, daneModelu } from './helpers/aiScena.mjs';
import { ring } from './helpers/ringGry.mjs';
import { plikPola21 } from './helpers/przeloty21.mjs';
import { bajtyBryl } from './helpers/miastoB.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { FizykaZdalna } from '../src/okrety-szkielet/fizykaZdalna.js';
import { ustawRuchRingu } from '../src/okrety-szkielet/ruchRingu/stan.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { PLIKI_RINGU } from '../src/okrety-szkielet/ring/dane.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { daneLotu, odczytajBryly } from '../src/game/miastoB/lot.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { modulKolizji } from '../src/gra/kolizje/modul.js';
import { PRZELACZNIK_KOLIZJI, kolizjeWlaczone } from '../src/gra/kolizje/stanKolizji.js';
import { modulRuchuRingu } from '../src/gra/ruchRingu/modul.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { modulDworca } from '../src/gra/dworzec/modul.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, OPCJE = { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche' };

/** `self` workera: moduł workera ładuje się raz na proces, kolejne gry zaczynają w nim od `init`. */
let W = null;
async function zWorkerem(f) { const byl = globalThis.self; globalThis.self = W ??= {}; try { return await f(); } finally { globalThis.self = byl; } }

/** Gra bez obrazu: worker w tym procesie, lustro, moduły stoczni i dworca udawane, ruch i kolizje prawdziwe. */
async function gra({ zapis = null } = {}) {
  const w = ring(), o = w.o, L = []; let ujscie = null;
  await zWorkerem(() => import('../src/okrety-szkielet/fizyka.worker.js')); W.postMessage = (m, t) => { const k = structuredClone(m, { transfer: t ?? [] }); setImmediate(() => ujscie?.({ data: k })); };
  const worker = { postMessage: (m, t) => { const k = structuredClone(m, { transfer: t ?? [] }); setImmediate(() => { const b = globalThis.self; globalThis.self = W; try { W.onmessage({ data: k }); } finally { globalThis.self = b; } }); }, set onmessage(f) { ujscie = f; } };
  const m = plikiModelu('atlas'), json = (u) => JSON.parse(readFileSync('.' + u, 'utf8')), ab = readFileSync('.' + m.glb), surowe = { atlas: { sj: json(m.szkielet), pj: json(m.plyty), ab: ab.buffer.slice(ab.byteOffset, ab.byteOffset + ab.length), meta: { uklad: MODELE_SZKIELETU.atlas.uklad, klucz: 'atlas', nazwa: 'Atlas', rzadki: existsSync('.' + m.rzadki.szkielet) ? { sj: json(m.rzadki.szkielet), pj: json(m.rzadki.plyty) } : null } } };
  const fiz = new ScenaSzkieletu({ atlas: await daneModelu('atlas') }, { ...OPCJE, lustro: true }), bledy = [], ctx = {};
  const Z = new FizykaZdalna(worker, fiz, { blad: (t) => bledy.push(t), poKroku: () => { modulRuchuRingu.poKrokuFizyki(ctx); modulKolizji.poKrokuFizyki(ctx); }, przedWynikiem: (n, q) => { if (n === 'reset') fiz.reset(q.args[0]); else if (n === 'ruchRingu' && (q.wynik || !q.args[0])) ustawRuchRingu(fiz, q.args[0]); if (n === 'ringPlik' || n === 'ring') assert.equal(q.args.length, 0, 'wielkie bufory nie wracają na stronę'); } });
  Z.init(surowe, OPCJE, { zderzeniaOdlamkow: true, sprezystosc: true }); for (let i = 0; !Z.gotowy; i++) { assert.ok(i < 6000 && !bledy.length, 'worker nie wstał: ' + bledy.join()); await new Promise((r) => setTimeout(r, 5)); }
  const magazyn = { dane: zapis ? JSON.stringify({ [PRZELACZNIK_KOLIZJI.id]: zapis }) : null, getItem() { return this.dane; }, setItem(k, v) { this.dane = v; } }, R = utworzRejestr({ magazyn }), tabor = { statki: utworzRuchRingu21({ orbita: o, montaz: w.uklad.droga.montaz }), zegar: {} }, sledzone = [];
  modulStoczni.uklad = w.uklad; modulStoczni.obraz = { przesla: { tabor } }; modulDworca.obraz = { ruch: { statki: null } }; modulKolizji.pobierz = async (n) => { L.push(n); return plikPola21(PLIKI_RINGU[n]); };
  Object.assign(ctx, { fiz, u: w.u, przelaczniki: R, zglos: (t) => bledy.push(t), wybuch: () => true, Core3D: { warmup: { track: (p) => sledzone.push(p) } }, F: { zdalna: Z, naZmianeOkretow: [], ustawGracza: (...a) => Z.rozkaz('ustawGracza', ...a) } });
  await Z.rozkaz('miastoB', daneLotu(o.miastoB.uklad, w.uklad.srodekRingu, w.u, odczytajBryly(bajtyBryl())));
  await modulRuchuRingu.start(ctx); await modulKolizji.start(ctx); await Promise.all(sledzone);
  const kroki = async (n, wej = {}) => { for (let i = 0; i < n; i += 30) { await Z.krokiTeraz(Math.min(30, n - i), wej); } await Z.cisza(); };
  return { w, ctx, Z, R, fiz, bledy, L, kroki, H: modulKolizji.hak(ctx), sledzone, koniec() { ujscie = null; } };
}

test('przełącznik: domyślnie włączone, na żywo, z opisem i dwiema opcjami; bez rejestru kolizje są', () => {
  assert.equal(PRZELACZNIK_KOLIZJI.tryb, 'naZywo'); assert.equal(PRZELACZNIK_KOLIZJI.domyslna, 'wlaczone'); assert.deepEqual(PRZELACZNIK_KOLIZJI.opcje.map((q) => q.etykieta), ['włączone', 'wyłączone']);
  const R = utworzRejestr({}); assert.equal(kolizjeWlaczone(R), true); assert.equal(R.lista().length, 1); R.ustaw('kolizjeRingu', 'wylaczone'); assert.equal(kolizjeWlaczone(R), false); assert.equal(kolizjeWlaczone(null), true); assert.equal(kolizjeWlaczone({ ma: () => false }), true);
});

test('start: pliki idą do workera raz, kurtyna czeka na pole, a hak mówi, co stoi obok okrętu', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const g = await gra(), { H } = g;
  try {
    assert.deepEqual(g.bledy, []); assert.deepEqual(g.L, ['dworce', 'lewa', 'miasto', 'kanal', 'rozrywka', 'stocznia']); assert.equal(g.sledzone.length, 1); const s = await H.stan(); assert.ok(s.wl && s.dziala && s.zbudowany && s.rdzen.dziala && s.rdzen.ruch, JSON.stringify(s)); assert.ok(s.czasy.odczyt > 0 && s.czasy.budowa > 0);
    await H.postaw({ luk: 200000, bok: 900, z: -1300 }); const p = await H.przeswit(); assert.ok(p.odstep > 20 && p.odstep < 400, JSON.stringify(p)); const q = H.gdzie(); assert.ok(Math.abs(q.bok - 900) < 20 && Math.abs(q.luk - 200000) < 300, JSON.stringify(q));
    const w = naScianie(g.w); assert.match((await H.odstep(w.x, w.y, w.z)).sciana, /ściana|wnęka|kadłub/); assert.equal((await H.odstep(w.x * 0 + 5e6, 0, 0)).sciana, 'daleko');
    // uderzenie w burtę wraca migawką: iskry (para z „okrętem” 0), zdarzenia i lista ostatnich uderzeń
    await H.postaw({ luk: 200000, bok: 700, z: -1300, kurs: 35, v: 260 }); let iskry = 0; for (let i = 0; i < 12; i++) { await g.kroki(30); iskry += g.fiz.pary.some((r) => r.B === null && r.styk.nSladow > 0) ? 1 : 0; }
    const U = H.uderzenia(50); assert.ok(U.length > 0 && U.some((z) => z.zblizanie > 40), JSON.stringify(U.slice(0, 3))); assert.ok(U.every((z) => z.okret === 1 && ['udar', 'tarcie', 'zgniot'].includes(z.rodzaj))); assert.ok(g.fiz.gracz.stan.licz.oderwane + g.fiz.gracz.zerwLicz > 0); assert.equal(H.wyczysc(), true); assert.equal(H.uderzenia().length, 0);
    assert.equal(g.fiz.ring, null, 'strona nie trzyma pola'); assert.deepEqual(g.bledy, []);

    // wyłączone na żywo: okręt przelatuje przez burtę, statki jadą według wzoru, a włączenie z powrotem nie wczytuje niczego drugi raz
    await H.ustaw(false); await new Promise((r) => setTimeout(r, 20)); await g.Z.cisza(); let st = await H.stan(); assert.ok(!st.wl && !st.dziala && !st.rdzen.dziala && st.rdzen.ruch === null); assert.equal(g.fiz.ruchRingu, null); assert.equal(modulRuchuRingu.wlaczony, false);
    await g.Z.rozkaz('reset', {}); await H.postaw({ luk: 200000, bok: 900, z: -1300, kurs: 90, v: 300 }); await g.kroki(240, { naprzod: true }); assert.ok(H.gdzie().bok > 1900, `przeleciał na ${H.gdzie().bok.toFixed(0)}`); assert.equal(H.uderzenia().length, 0); assert.equal(g.fiz.gracz.zerwLicz, 0);
    await g.Z.rozkaz('reset', {}); await H.postaw({ luk: 200000, bok: 0, z: -1300 }); await H.ustaw(true); await new Promise((r) => setTimeout(r, 20)); await g.Z.cisza(); st = await H.stan(); assert.ok(st.wl && st.dziala && st.rdzen.dziala && st.rdzen.ruch); assert.equal(g.L.length, 6); assert.ok(g.fiz.ruchRingu);
    await H.postaw({ luk: 200000, bok: 300, z: -1300, kurs: 90, v: 300 }); await g.kroki(300, { naprzod: true }); assert.ok(H.gdzie().bok < 1300 && H.uderzenia().length > 0, 'ściana znów stoi'); assert.deepEqual(g.bledy, []);
  } finally { g.koniec(); }
});
function naScianie(w) { return { ...punktOrbity21(w.S, w.o, 200000, 1590, -1300) }; }

test('zapisane „wyłączone”: start nie pobiera ani jednego pliku, a pierwsze włączenie dociąga je w grze', BEZ, async () => {
  const g = await gra({ zapis: 'wylaczone' });
  try {
    assert.deepEqual(g.L, []); assert.equal(g.sledzone.length, 0); assert.equal(modulRuchuRingu.wlaczony, false); assert.equal(modulKolizji.liniaHud(), '');
    g.H.ustaw(true); assert.equal(modulKolizji.liniaHud(), 'ściany ringu: wczytywanie'); g.R.ustaw('kolizjeRingu', 'wlaczone'); await modulKolizji.wczytaj(); await g.Z.cisza(); await new Promise((r) => setTimeout(r, 20)); await g.Z.cisza();
    assert.equal(g.L.length, 6); assert.ok((await g.H.stan()).dziala); assert.equal(modulKolizji.liniaHud(), ''); assert.deepEqual(g.bledy, []);
  } finally { g.koniec(); }
});

test('brak pliku pola: gra zgłasza błąd i zostaje bez ścian, następna próba może się udać', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const g = await gra({ zapis: 'wylaczone' });
  try {
    const pobierz = modulKolizji.pobierz; modulKolizji.pobierz = async (n) => { if (n === 'kanal') throw new Error('kanal21.bin: 404'); return pobierz(n); }; assert.equal(await modulKolizji.ustaw(true), false); assert.ok(g.bledy.some((t) => /kanal21\.bin: 404/.test(t))); assert.equal((await g.H.stan()).dziala, false);
    assert.equal(modulKolizji.liniaHud(), 'ściany ringu: brak danych'); assert.equal(modulRuchuRingu.wlaczony, false, 'bez ścian statki też przenikają');
    modulKolizji.pobierz = pobierz; assert.equal(await modulKolizji.ustaw(true), true); assert.ok((await g.H.stan()).rdzen.dziala); assert.equal(modulKolizji.liniaHud(), ''); assert.ok(modulRuchuRingu.wlaczony);
  } finally { g.koniec(); }
});

test('bez ringu Terra Novy moduł nic nie robi', async () => {
  const bylo = modulStoczni.uklad, R = utworzRejestr({}); modulStoczni.uklad = null;
  try { await modulKolizji.start({ przelaczniki: R, F: { zdalna: { rozkaz: () => assert.fail('rozkaz bez ringu') } } }); assert.equal(R.lista().length, 0); assert.equal(modulKolizji.liniaHud(), ''); assert.equal(modulKolizji.hak({ fiz: { gracz: null }, przelaczniki: R }).gdzie(), null); } finally { modulStoczni.uklad = bylo; }
});
