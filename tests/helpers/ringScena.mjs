// Pomocnik testów miejsc w ringu: świat z ringiem Terra Novy zbudowany tak jak w grze (układ planet, przełączniki, układ stoczni) i okręt gracza w
// prawdziwej scenie fizyki z automatem napędu, koleją i dokiem.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { daneModelu } from './aiScena.mjs';
import { utworzRejestr } from '../../src/gra/przelaczniki.js';
import { zbudujUklad } from '../../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../../src/gra/duzyUklad.js';
import { dodajPlanete } from '../../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../../src/gra/stocznia/stanStoczni.js';
import { ukladStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { utworzUkladB } from '../../src/game/miastoB/uklad.js';
import { kuleFizyki, pasFizyki, celePodrozy } from '../../src/gra/naped/kule.js';
import { celeRingu, daneRingu, zCelamiRingu } from '../../src/gra/naped/celeRingu.js';
import { PRZELACZNIK_TORU, PODEJSCIE_STACJI, klientKolei, otworzPrzerwe, torWlaczony, zPodejsciemToru } from '../../src/gra/tor/stanToru.js';
import { PRZELACZNIK_MIASTA, otworzMiasto, zPodejsciamiMiasta } from '../../src/gra/miastoB/stanMiasta.js';
import { PRZELACZNIK_DOKU } from '../../src/gra/dok/stanDoku.js';
import { ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { utworzNapedSceny } from '../../src/okrety-szkielet/naped/wpiecie.js';
import { daneToru, rozkazToru } from '../../src/okrety-szkielet/naped/tor.js';
import { daneDoku } from '../../src/okrety-szkielet/dok/stanowiska.js';
import { rozkazDoku } from '../../src/okrety-szkielet/dok/dok.js';
import { DT } from '../../src/okrety-szkielet/stale.js';

const plik = (n) => readFileSync(new URL('../../assets/terra-nova/miasto-b/' + n, import.meta.url));
let _miasto = null;
const daneMiasta = () => (_miasto ??= { dane: JSON.parse(plik('uklad.json')), mapy: new Uint8Array(gunzipSync(plik('uklad-mapy.bin'))), osiedla: JSON.parse(plik('osiedla.json')), bastiony: true, bryly: null });

/** `swiat`: 'duzy' (ring nad Ziemią), 'planeta21' (ring nad Planetą 21) albo 'halo' (dawny układ bez ringu Terra Novy). `wyl` — wyłączone przełączniki. */
export function swiatRingu(swiat = 'duzy', { kolej = true, miasto = true, dok = true } = {}) {
  const m = new Map([['hullfall.gra.przelaczniki', JSON.stringify({ [PRZELACZNIK_TORU.poleZapisu]: kolej ? 'wlaczony' : 'wylaczony', [PRZELACZNIK_MIASTA.id]: miasto ? 'palma' : 'dawne', [PRZELACZNIK_DOKU.id]: dok ? 'wlaczony' : 'wylaczony' })]]);
  const R = utworzRejestr({ magazyn: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } });
  R.dodaj(PRZELACZNIK_TORU); R.dodaj(PRZELACZNIK_MIASTA); R.dodaj(PRZELACZNIK_DOKU);
  const mapa = swiat === 'duzy' ? zbudujDuzyUklad(1, 'wyl') : zbudujUklad(1); if (swiat === 'planeta21') dodajPlanete(mapa, 5675000, 'ring');
  const we = swiat === 'halo' ? null : wejscieStoczni(mapa, [], 'C');
  let uklad = null;
  if (we) { otworzPrzerwe(R, we); if (miasto) otworzMiasto(R, we, daneMiasta()); uklad = ukladStoczni(we); zPodejsciamiMiasta(zPodejsciemToru({ opcje: [] }, uklad), uklad); }
  // początek fizyki blisko bramy ringu, jak w grze
  const B = uklad?.punkty.podejscia.BRAMA, u = B ? { X: Math.round(B.x) + 40000, Y: Math.round(B.y) - 30000 } : { X: 0, Y: 0 }, planeta = swiat === 'duzy' ? 'earth' : 'planeta21';
  const dane = uklad ? daneRingu(uklad, u, planeta) : null, jest = { kolej: torWlaczony(R) && !!uklad?.droga.orbita?.przerwa, dok: R.wartosc(PRZELACZNIK_DOKU.id) === 'wlaczony', miasto: !!uklad?.droga.orbita?.miastoB };
  const kule = kuleFizyki(mapa, u), pas = pasFizyki(mapa, u), stare = celePodrozy(mapa, u), nowe = celeRingu(uklad, u, jest);
  return { mapa, uklad, u, R, dane, kule, pas, stare, cele: zCelamiRingu(stare, nowe, swiat === 'duzy' ? 'start' : 'planeta21'), nowe, skala: mapa.skalaOrbit || 1, orbita: uklad?.droga.orbita ?? null };
}

/** Okręt `okret` w scenie. `start` — nazwa podejścia ringu albo { x, y, z, kurs, v? } w układzie fizyki. */
export async function wRingu(W, okret = 'custos', start = 'BRAMA') {
  const sc = new ScenaSzkieletu({ [okret]: await daneModelu(okret) }, { gracz: okret, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  const n = sc.naped = utworzNapedSceny(sc), ob = sc.gracz.d.obrys;
  n.rozkaz('kule', W.kule, { x: W.pas.x, y: W.pas.y, r0: W.pas.r0, r1: W.pas.r1 }, { skala: W.skala }); n.rozkaz('ring', W.dane);
  if (W.orbita?.przerwa) { rozkazToru(sc, 'trasa', daneToru(W.orbita, W.uklad.srodekRingu, W.u, undefined, 0, true, { pod: 0, pol: Math.max(300, (ob.x1 - ob.x0) / 2) })); rozkazToru(sc, 'gracz', klientKolei('jacht', 'mala')); }
  const port = W.uklad.punkty.porty.find((p) => p.id === 'R01');
  rozkazDoku(sc, 'miejsca', daneDoku(port, W.u));
  const S = {
    W, sc, n, get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; },
    ustaw(p) { if (typeof p === 'string') { const q = W.uklad.punkty.podejscia[p]; p = { x: q.x - W.u.X, y: q.y - W.u.Y, z: q.z, kurs: q.kurs }; } const v = p.v ?? 0, vk = p.vKurs ?? p.kurs; sc.gracz.ustawPoze(p.x, p.y, p.z, p.kurs, Math.cos(vk) * v, Math.sin(vk) * v, 0); return S; },
    /** Początek modelu i kurs w układzie fizyki. */
    miejsce() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com, p = [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); return { x: p[0], y: p[1], z: p[2], kurs: Math.atan2(R[3], R[0]), R }; },
    lec(id) { const c = W.cele.find((q) => q.id === id); return n.rozkaz('lec', { id: c.id, nazwa: c.nazwa, ...c.punkt }); },
    krok(k = 1) { while (k-- > 0) sc.krok(); },
    /** Leci do końca podróży; `co(S, t)` po każdym kroku. Zwraca czas. */
    doKonca(co = null, maks = 200) { let t = 0; do { sc.krok(); t += DT; co?.(S, t); } while (t < maks && (n.podroz || t < .1)); return t; }
  };
  S.ustaw(start); S.krok(2);
  return S;
}
export { PODEJSCIE_STACJI };
