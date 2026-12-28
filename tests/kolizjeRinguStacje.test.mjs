// KOLIZJE W RINGU A KOLEJ Z DWIEMA STACJAMI: naprowadzanie na platformę przy Koronie miasta B ze strażą ścian, pełny obieg A → B → A z kolizjami i ruchem
// statków, droga powrotu bez brył w skrajni i gracz, który czeka przy stacji. Stacja przy Bramie i powrót z obwodu: `kolizjeRinguPoprawki`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { kroki, naRingu, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';
import { ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { daneToru, rozkazToru, zbierzTor } from '../src/okrety-szkielet/naped/tor.js';
import { kadlubOkretu, wybierzPlatforme } from '../src/gra/tor/platforma.js';
import { opisKolei } from '../src/gra/tor/opisKolei.js';
import { naObwodzie, naPowrocie } from '../src/game/tor21/trasa21.js';
import { OS } from '../src/okrety-szkielet/naped/ruchOsi.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DLUGIE = { ...DLUGI, skip: BEZ.skip || DLUGI.skip };
const ZESTAW = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url), 'utf8')), WOJSKOWY = { wojskowy: 1, reputacja: 100 };
const przeswit = (sc) => sc.ring.przeswit(sc.gracz).odstep, caly = (ok) => { const s = stan(ok); return s.belki === 0 && s.plyty === 0 && !s.zginal; };
const licznik = (sc) => { const w = { n: 0, krok() { const Z = sc.ring.migawka(); if (Z) for (let q = 0; q < Z.length; q += ZD_RINGU) if (Z[q + 2] === sc.gracz.id) w.n++; } }; return w; };

/** Scena przy ringu z koleją jak w grze: okręt dostaje swoją płaszczkę. */
async function kolej(k, { planeta = 'Ziemia', ruch = false } = {}) {
  const w = ring(planeta, { przerwa: true }), sc = await scenaPrzyRingu(k, w, { ruch }), P = wybierzPlatforme(ZESTAW, kadlubOkretu(sc.gracz.d)); sc.naped = utworzNapedSceny(sc);
  assert.ok(rozkazToru(sc, 'trasa', daneToru(w.o, w.uklad.srodekRingu, w.u, undefined, P.nad, true, { pod: P.pod, pol: P.polowa })).ok); rozkazToru(sc, 'gracz', WOJSKOWY);
  const [A, B] = sc.tor.stacje, zero = () => { sc.reset(); sc.naped = utworzNapedSceny(sc); };
  /** Okręt przy stacji: `ds` [m] w drodze jazdy od miejsca postoju, kurs `psi` [°] od kierunku jazdy. */
  const postaw = (S, ds, y, z, psi, v = 0) => { const p = naRingu(w, S.naRing(S.slot + ds), y, z), a = p.kurs + (S.zwrot < 0 ? Math.PI : 0) + psi * Math.PI / 180; sc.gracz.ustawPoze(p.x, p.y, z, a, Math.cos(a) * v, Math.sin(a) * v, 0); kroki(sc, 2); };
  return { w, sc, A, B, t: sc.tor, zero, postaw };
}

/** Naprowadzanie na stację B od `[ds, y, z, psi, v]` aż do zawiśnięcia nad miejscem postoju; platformy na razie nie ma. */
async function naprowadz(k, miejsca, planeta) {
  const { sc, t, B, zero, postaw } = await kolej(k, { planeta }), K = B.kol; Object.assign(K, { wjezdza: () => true, gotowa: () => false });
  for (const m of miejsca) {
    zero(); postaw(B, ...m); const co = `${k} ${m.join('/')}`, d0 = przeswit(sc), U = licznik(sc); assert.equal(t.st, B, co); assert.ok(d0 > 10, `${co}: miejsce próby w ścianie, ${d0.toFixed(0)} m`); assert.ok(rozkazToru(sc, 'zamow', WOJSKOWY).ok, co);
    let naj = 1e9, n = 0; const wisi = () => t.zam && Math.abs(t.gdzie.s - B.slot) < 5 && Math.abs(t.gdzie.y) < 5 && Math.abs(t.zam.p[OS.vs]) + Math.abs(t.zam.p[OS.vz]) < 2 && Math.abs(t.gdzie.psi) < .02;
    while (n++ < 120 * 60 && !wisi()) { sc.krok(); U.krok(); if (n % 15 === 0) naj = Math.min(naj, przeswit(sc)); }
    assert.ok(wisi(), `${co}: ${JSON.stringify(t.gdzie)}, ${sc.naped.komunikat?.tekst ?? ''}`); assert.ok(t.prowadzi && naj > Math.min(4, d0 - 3), `${co}: ${naj.toFixed(0)} m od ściany`);
    rozkazToru(sc, 'rezygnuj'); kroki(sc, 4 * 60, {}, U.krok); assert.equal(U.n, 0, co); assert.ok(caly(sc.gracz), co);
  }
}
test('stacja B: straż ścian prowadzi Atlasa nad platformę z każdej strony: z dołu i z góry kanału, od burt, tyłem i w pędzie', DLUGIE, () => naprowadz('atlas', [[-8300, 1100, 900, 170, 0], [-3000, 0, 0, 180, 300], [-6147, -319, -1272, -117, 195], [-7160, 910, -222, -104, 0], [-34, 713, 156, 165, 0], [930, -351, -51, -145, 204]]));
test('stacja B: to samo Aquilą i jachtem, także spod szyny', DLUGIE, async () => { await naprowadz('jacht-tn', [[-1333, -706, -1238, 133, 0], [-2418, 780, -1273, -101, 115], [-5801, -1088, -547, -107, 0], [603, -980, -173, -92, 55]]); await naprowadz('supercapital-tn', [[-8421, 1124, 122, 110, 234], [-2745, -1164, -221, -51, 93], [787, -21, 536, 105, 0]]); });
test('stacja B nad Planetą 21', DLUGIE, async () => { for (const k of ['atlas', 'jacht-tn', 'supercapital-tn']) await naprowadz(k, [[-7500, 1000, 900, 150, 0], [-3000, 0, 0, 180, 300], [-5200, -300, -350, 60, 0], [700, 700, 500, 0, 0]], 'Planeta 21'); });

/**
 * Pełny obieg jak u gracza: U przy Bramie, jazda do miasta B, hamowanie w kanale, U przy Koronie, jazda z powrotem i wylot przed Bramą. W drodze sprawdza prześwit
 * na prawdziwym polu: okręt na platformie się nie zderza, ale nic nie może stać w jego skrajni.
 */
async function obieg(k, planeta) {
  const { sc, t, A, B, w, postaw } = await kolej(k, { planeta, ruch: true }), U = licznik(sc), tor = sc.ring.pole.zabudowa.kawalki.find((q) => q.iglica), T = t.T; let zd = 0, naj = { d: 1e9 }, most = 0, podniesione = 0;
  const krok = (ster = {}) => kroki(sc, 1, ster, () => { U.krok(); zd += sc.ruchRingu.zdarzenia.filter((z) => z.okret === sc.gracz.id).length; }), czekaj = (co, war, s) => { let n = 0; while (!war()) { assert.ok(n++ < s * 60, `${k}: ${co}, faza ${t.zam?.faza ?? t.stan}`); krok(); } };
  const wsiadz = (S) => { assert.equal(t.st, S); const r = rozkazToru(sc, 'zamow', WOJSKOWY); assert.ok(r.ok, `${r.powod}: ${JSON.stringify([t.gdzie.s - S.slot, t.gdzie.y, t.gdzie.z].map(Math.round))}`); let d = 1e9, n = 0; czekaj(`dokowanie ${S.id}`, () => { if (t.prowadzi && n++ % 15 === 0) d = Math.min(d, przeswit(sc)); return t.stan === 'czeka' && t.uchwyt === 1 && S.kol.wolna(); }, 180); assert.ok(d > 4, `${k}, stacja ${S.id}: ${d.toFixed(0)} m od ściany`); assert.equal(t.s, S.slot); };
  const jedz = () => { assert.ok(rozkazToru(sc, 'jedz').ok); let n = 0; czekaj('jazda', () => { if (t.trzyma && n++ % 3 === 0) { const d = przeswit(sc); if (d < naj.d) naj = { d, przeslo: +(T.sRingu(t.s) / w.o.krok).toFixed(2) }; } if (naPowrocie(t.s) && t.s > B.slot + 300 && t.trzyma) { most++; podniesione += tor.mostPodniesiony ? 1 : 0; } return !t.trzyma; }, 120); };
  postaw(A, -4000, 500, 200, 20, 100); wsiadz(A); assert.equal(t.wybor, 'zjazd'); jedz(); assert.ok(!tor.mostPodniesiony && !tor.podniesiona, 'do miasta B obie iglice leżą');
  czekaj('odjazd platformy', () => !t.stan, 8); let n = 0; while (n++ < 40 * 60 && Math.hypot(sc.gracz.model.bodies[0].vel.x, sc.gracz.model.bodies[0].vel.y) > 60) krok({ wstecz: true }); assert.equal(t.st, B, 'wolny okręt należy już do stacji B'); assert.ok(U.n === 0 && caly(sc.gracz), 'hamowanie w kanale miasta B');
  wsiadz(B); jedz(); assert.ok(most > 600 && podniesione > most - 5, 'most stoi podniesiony'); assert.ok(naj.d > 5, `${k}: ${naj.d.toFixed(0)} m od ściany w przęśle ${naj.przeslo}`); assert.ok(naObwodzie(t.pusta.s) && t.st === A && A.kol.lista.length > 0, 'kolejka przy Bramie stoi, zanim gracz tam dojedzie'); assert.equal(t.naOs, true, 'z miasta B okręt wraca nad kolejką tak samo jak z obwodu');
  for (let i = 0; i < 60 * 60; i++) krok({ naprzod: true }); const q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.equal(t.naOs, false); assert.ok(!tor.mostPodniesiony); assert.deepEqual([U.n, zd], [0, 0], `${k}: ściany, statki`); assert.ok(caly(sc.gracz)); assert.ok(q.luk < 292000 && Math.abs(q.z) < 60 && Math.abs(q.bok) < 300, JSON.stringify(q));
}
test('pełny obieg A → B → A Atlasem: dwa dokowania, dwie jazdy i powrót nad kolejką bez dotknięcia ściany ani statku', DLUGIE, () => obieg('atlas'));
test('pełny obieg A → B → A jachtem i Aquilą, a nad Planetą 21 Atlasem', DLUGIE, async () => { await obieg('jacht-tn'); await obieg('supercapital-tn'); await obieg('atlas', 'Planeta 21'); });

test('kto czeka nad stacją na swoją kolej, nie zatrzymuje kolejki, a kto wisi przed nią, ten zasłania tor i panel mu to mówi', BEZ, async () => {
  const { sc, t, A, zero, postaw } = await kolej('atlas', { ruch: true }), stoj = (s, war = () => false) => { const b = sc.gracz.model.bodies[0]; let n = 0; while (n++ < s * 60 && !war()) { sc.krok(); if (!t.prowadzi && !t.trzyma) { b.vel.x *= .9; b.vel.y *= .9; b.vel.z *= .9; } } return n / 60; }, klient = { wojskowy: 1, reputacja: 0 }, panel = () => opisKolei(zbierzTor(t).kolejka, { okret: 'Atlas', platforma: 'platforma-atlas', wojskowy: true, czasJazdy: 50, wybor: 'zjazd' });
  postaw(A, 0, 0, 420, 0); stoj(2); assert.equal(t.zaslania, false); assert.ok(rozkazToru(sc, 'zamow', klient).ok); assert.ok(stoj(90, () => t.stan === 'czeka') < 60, 'wsiadł');
  zero(); postaw(A, 1250, 0, 0, 0); stoj(2); assert.ok(rozkazToru(sc, 'zamow', klient).ok); const ruszyly = () => A.kol.lista.filter((e) => e.faza === 'jedzie' && e.s < A.brama + 9000).length; stoj(40); assert.ok(t.zaslania && t.zam.faza === 'kolejka'); assert.equal(ruszyly(), 0); assert.match(panel().wskazowka, /Zasłaniasz tor/);
  postaw(A, -1500, 900, 300, 0); stoj(1); assert.equal(t.zaslania, false); assert.match(panel().wskazowka, /Zostań/); assert.ok(stoj(90, () => t.stan === 'czeka') < 60, 'po odsunięciu kolejka rusza');
});
