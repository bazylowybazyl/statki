// ============================================================
// NOWA GRA — MODUŁ WALKI (krok 3 planu `docs/PLAN-nowa-gra-3d.md`: wieże na gniazdach, pociski w 3D, efekty broni).
// Kontrakt haków: `src/gra/moduly.js`. Klej strony: wejście → rozkazy rdzenia, migawka → obraz i hak narzędzi. Logika
// (wieże, pociski, trafienia, świat okrętów) — czyste moduły rdzenia `src/okrety-szkielet/walka/`, `swiat/` (worker).
//
// Gracz: kursor wyznacza punkt celowania — okręt pod kursorem (punkt na jego powierzchni w jego ramie M: cel jedzie
// z okrętem; `celKursora` po mapach wysokości lustra) albo płaszczyzna na wysokości gracza; wieże grup w RĘCE celują
// tam (rozkaz `celuj` z najbliższym krokiem). KIEROWANIE OGNIEM (decyzja użytkownika 2026-12-14): 1 — działa (Tempest)
// AUTO ↔ RĘKA, 2 — bateria główna (Yamato Capital) AUTO ↔ RĘKA (domyślnie działa AUTO, bateria RĘKA); LPM trzymany — spust
// grup w RĘCE; grupa AUTO strzela sama (rdzeń `walka/automat.js`: cele wskazane, bez nich najbliższy wróg w zasięgu);
// 3 — salwa rakiet w cele wskazane (bez nich — we wrogów w zasięgu rakiet; bez wrogów — napis przy celowniku).
// TRYB NAMIERZANIA: trzymany lewy Ctrl albo C — LPM na okręcie wskazuje go (koniec listy) albo zdejmuje; LPM nie strzela.
// Lista celów do rdzenia: namiar T / Tab pierwszy, potem wskazane; wrak, usunięty albo poza zasięgiem namiaru spada.
// W przeglądarce Ctrl + W / Ctrl + Shift + W zamyka kartę / okno — tego nie zatrzyma `preventDefault`: na czas trzymania
// klawisza trybu strona uzbraja pytanie przy zamykaniu (`beforeunload`), a skróty Ctrl kolidujące z klawiszami gry mają
// zabraną akcję (tylko w trybie; Ctrl + Shift + I / J / C i F-klawisze zawsze przechodzą). Namiar T / Tab liczy się jako
// cel automatu i salwy tylko na okręcie wrogim (neutralny / sojusznik — namiar informacyjny; do ognia trzeba wskazania).
// Lista celów: wrak i okręt usunięty spadają; cel dalej niż próg wskazania (≥ 1,1 × największy zasięg broni po mnożniku)
// jest POMIJANY przy wysyłce, nie usuwany. Lista dla innych modułów (kamera w walce): `ctx.celeWalki` i `__gra.walka.cele()`. F7 — broń testowa z dema (promień z
// kamery w kursor: LPM i 1 / 2 / 3 wracają do powłoki), F6 — kukła przed dziobem, F10 — usuń ostatnio dodany okręt.
// Przełączniki w grze (panel F2): „Prędkość pocisków”, „Energia i amunicja” (`przelaczniki.js`) → rozkaz
// `nastawyWalki` rdzenia; zasięg po mnożniku — `lotBroni` (`walka/bronie.js`), jedno źródło (grupy broni, kokpit, AI).
// Hak narzędzi `window.__gra.walka` (krok 4 — celownik i znaczniki): punkt celowania, stan grup broni, lista okrętów,
// dodawanie i usuwanie okrętów, spust i cel ręcznie.
// ============================================================
import { ObrazWalki } from './efekty.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { utworzStanWalki, wyslijOgien as ogienS, celuj as celujS, poResecie, wiezaZasieguGrupy, GRUPY_AUTO, przelaczAuto, wyslijAuto, wskazLubZdejmij,
  zlozCele, wyslijCele, komunikatSalwy, namiarJakoCel, KLIK_HOLOGRAMU_MS, pilnujSkupienia, swojOkret } from './stanWalki.js';
import { glebiaKursora, promienEkranu, rzutNaEkran } from '../kamera.js';
import { AKCJE_WALKI } from './akcje.js';
import { CelownikSuperbroni } from './superbronie.js';
import { utworzDzwiekDzial } from './dzwiekDzial.js';
import { utworzDzwiekRakiet } from './dzwiekRakiet.js';
import { scenaNaFizyke, fizykaNaScene } from '../uklad.js';
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { GRUPY, NAZWY_GRUP, RODZAJ, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { ID_BRONI, ramaWiezy } from '../../okrety-szkielet/walka/walka.js';
import { NASTAWY_GRY } from '../../okrety-szkielet/walka/bronie.js';
import { PRZELACZNIKI_WALKI, zarejestrujPrzelacznikiWalki, PRZELACZNIK_OBRONY_PUNKTOWEJ } from './przelaczniki.js';
import { ustawWygladCiws } from '../../3d/weapons/recipes.js';

/** Kukły F6 po kolei (modele, które są w danych). */
const KUKLY_F6 = ['bellator', 'frachtowiec', 'iron-skull'];
const GRUPA_Z_AKCJI = { 'bron.lekka': GRUPY.DZIALA, 'bron.ciezka': GRUPY.BATERIA };
/** Klawisze trybu namierzania (akcja `walka.namierzanie`: lewy Ctrl i C). */
const KLAWISZE_TRYBU = new Set(AKCJE_WALKI.find((a) => a.id === 'walka.namierzanie').klawisze);
/** Zasięg namiaru bez interfejsu (czujniki okrętu — `resolveShipSensors`: lockRange) i zapas; próg wskazania pokrywa broń. */
const ZASIEG_NAMIARU = 10000, ZAPAS_NAMIARU = 1.15, ZAPAS_BRONI = 1.1;
/**
 * Skróty przeglądarki z Ctrl, które kolidują z klawiszami gry (lot, pion, broń, interfejs, napęd) — zabierane TYLKO w trybie
 * namierzania. Ctrl + W / T / N / Tab przeglądarka i tak przepuszcza (stąd `beforeunload`); Ctrl + Shift + I / J / C
 * (narzędzia) i F-klawisze nigdy nie są blokowane.
 */
const SKROTY_TRYBU = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyP', 'KeyH', 'KeyX', 'KeyT', 'KeyN', 'KeyB', 'KeyO',
  'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Space', 'Enter', 'Equal', 'Minus', 'Digit0']);
const NARZEDZIA_PRZEGLADARKI = new Set(['KeyI', 'KeyJ', 'KeyC']);
const KOMUNIKAT_MS = 1800;

const S = utworzStanWalki();
const _o = [0, 0, 0], _r = { o: [0, 0, 0], d: [0, 0, 0] }, _s3 = [0, 0, 0], _px = { x: 0, y: 0, glebia: 0, przed: false };
/** Obraz celów dla nakładki interfejsu (obiekt trwały): lista id, tryb namierzania, komunikat. */
const _obraz = { ids: S.cele.ids, n: 0, namiar: -1, namierzanie: false, komunikat: '', komunikatKolor: '' };

function komunikat(txt, kolor = '') { S.komunikat.txt = txt; S.komunikat.kolor = kolor; S.komunikat.do = performance.now() + KOMUNIKAT_MS; }

/**
 * Okręt pod kursorem (px CSS) do wskazania: trafienie promienia w mapę wysokości lustra (`celKursora`), a bez niego
 * najbliższy rzut środka okrętu w promieniu max(28 px, pół długości kadłuba w px). → id albo null (gracz pominięty).
 */
function okretPodKursorem(ctx, mx, my) {
  const g = gracz(ctx);
  if (!g) return null;
  const r = promienEkranu(ctx.kam, mx, my, _r);
  scenaNaFizyke(ctx.u, r.o[0], r.o[1], r.o[2], _o);
  const traf = celKursora(ctx.fiz.okrety, _o[0], _o[1], _o[2], r.d[0], r.d[1], r.d[2], g);
  // wrak (okręt, który nie działa) nie jest celem — spadłby z listy w następnej klatce
  if (traf && traf.id !== g.id && okretLustra(ctx, traf.id)?.dzialajacy) return traf.id;
  const cam = ctx.kam.cam;
  let best = null, bestD = Infinity;
  for (const ok of ctx.fiz.okrety) {
    if (ok === g || !ok.dzialajacy) continue;
    const b = ok.model.bodies[0];
    if (b.dead) continue;
    fizykaNaScene(ctx.u, b.pos.x, b.pos.y, b.pos.z, _s3);
    const p = rzutNaEkran(cam, _s3[0], _s3[1], _s3[2], _px);
    if (!p.przed) continue;
    const ob = ok.d.obrys, dl = ob ? ob.x1 - ob.x0 : 2 * (ok.d.promien || 100);
    const rp = Math.max(28, 0.5 * dl * cam.pxNaJednostke * cam.odleglosc / Math.max(1, p.glebia));
    const d = Math.sqrt((p.x - mx) ** 2 + (p.y - my) ** 2);
    if (d <= rp && d < bestD) { bestD = d; best = ok.id; }
  }
  return best;
}

function okretLustra(ctx, id) { const L = ctx.fiz.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
/** Cel listy ważny (zostaje na liście): okręt w lustrze, nie gracz, działa (wrak spada), ciało główne żyje. */
function celWazny(ctx, id) {
  const g = gracz(ctx), ok = okretLustra(ctx, id);
  return !!(g && ok && ok !== g && ok.dzialajacy && !ok.model.bodies[0].dead);
}
/**
 * Największy zasięg broni gracza po mnożniku (żywe i martwe wieże, wszystkie grupy — rakiety też) [j.]; pamięć po okręcie
 * i nastawach sceny (lustro).
 */
const _zasMaks = { okret: null, nastawy: null, bron: 0, z: 0 };
function zasiegMaks(ctx) {
  const g = gracz(ctx), n = ctx.fiz?.walka?.nastawy;
  if (!g || !S.lot) return 0;
  const bron = g.walka?.wersjaBroni ?? 0;
  if (_zasMaks.okret !== g || _zasMaks.nastawy !== n || _zasMaks.bron !== bron) {
    let z = 0;
    for (const w of wiezeNaOkrecie(g)) { const l = S.lot(bronOkretu(w.bron)); if (l && l.zasieg > z) z = l.zasieg; }
    _zasMaks.okret = g; _zasMaks.nastawy = n; _zasMaks.bron = bron; _zasMaks.z = z;
  }
  return _zasMaks.z;
}
/** Próg wskazania [j.]: zasięg namiaru × zapas, ale nie mniej niż 1,1 × największy zasięg broni po mnożniku. */
const progWskazania = (ctx) => Math.max((ctx.hak?.interfejs?.zasiegNamiaru?.() || ZASIEG_NAMIARU) * ZAPAS_NAMIARU, ZAPAS_BRONI * zasiegMaks(ctx));
/** Cel w progu wskazania od gracza (poza nim — pomijany przy wysyłce, zostaje na liście). */
function celWZasiegu(ctx, id, prog) {
  const g = gracz(ctx), ok = okretLustra(ctx, id);
  if (!g || !ok) return false;
  const p = g.model.bodies[0].pos, q = ok.model.bodies[0].pos;
  return (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 <= prog * prog;
}
/**
 * Namiar T / Tab jako cel automatu: okręt namiaru interfejsu, jeśli jest w TYM świecie lustra (po resecie stara encja
 * wskazuje okręt sprzed resetu — to samo id należy do nowego) i jest WROGI graczowi; inaczej −1 (namiar informacyjny).
 */
const namiarWrogi = (ctx) => namiarJakoCel(ctx.hak?.interfejs?.namiarOkretObj?.() || null, gracz(ctx), ctx.fiz.okrety);

function gracz(ctx) { return ctx.fiz?.gracz || null; }
/** Krótki klik nad hologramem: wskazanie części dla automatu i rakiet. Swojego okrętu nie wskaże. */
function kliknijHologram(H, g, e) {
  if (swojOkret(g, H.ok)) { komunikat('To swój okręt', 'poza'); return; }
  const n = H.klik(e.clientX, e.clientY);
  komunikat(!n ? 'Ogień w cały okręt' : n === 'Kadłub' ? 'Ogień we wskazane miejsce kadłuba' : `Ogień w część: ${n}`);
}
/** Klik w menu nad hologramem: kategoria, kolejność albo cały typ broni. */
function kliknijMenu(H, g) {
  if (H.menu.co === 'typ' && swojOkret(g, H.ok)) { komunikat('To swój okręt', 'poza'); return; }
  const t = H.klikMenu(); if (t) komunikat(t);
}
const wyslijOgien = (ctx) => ogienS(S, ctx.F, gracz(ctx)?.id);
const celuj = (ctx, cel) => celujS(S, ctx.F, gracz(ctx)?.id, cel);

/** Punkt celowania z kursora: okręt pod kursorem (lustro) albo płaszczyzna na wysokości gracza. */
function celZKursora(ctx) {
  const g = gracz(ctx);
  if (!g || !S.mysz.jest) return null;
  // kursor nad hologramem namierzonego okrętu celuje w to samo miejsce prawdziwego kadłuba; obok niego w ostatnie wskazane
  const H = ctx.hologramCelu;
  if (H?.nad) {
    const c = H.cel(S.celH) ?? (S.celH.okret === H.ok.id ? S.celH : null);
    if (!c) return null;
    H.ok.model.zRamyT(c.lokalny, 0, S.punkt.fizyka); S.punkt.okret = c.okret;
    return c;
  }
  S.celH.okret = -1;
  const r = promienEkranu(ctx.kam, S.mysz.x, S.mysz.y, _r);
  scenaNaFizyke(ctx.u, r.o[0], r.o[1], r.o[2], _o);
  const d = r.d, fiz = ctx.fiz;
  const traf = celKursora(fiz.okrety, _o[0], _o[1], _o[2], d[0], d[1], d[2], g);
  const P = S.punkt;
  if (traf) {
    P.fizyka[0] = traf.swiat[0]; P.fizyka[1] = traf.swiat[1]; P.fizyka[2] = traf.swiat[2]; P.okret = traf.id;
    const c = S.celO; c.okret = traf.id; c.lokalny[0] = traf.lokalny[0]; c.lokalny[1] = traf.lokalny[1]; c.lokalny[2] = traf.lokalny[2];
    return c;
  }
  // Nad planetą z lotem do gruntu kursor pokazuje ląd albo wodę (`planeta21/modul.js`), nie płaszczyznę gry. Tuż przy wrogu ważniejsza jest jego odległość.
  if (fiz.atmosfera && !ctx.kam.czyn?.przyWrogu(_o, d, g.model.ramaM.o) && ctx.lot21?.celNaGruncie(_o, d, P.fizyka)) {
    P.okret = null;
    const c = S.celP; c.punkt[0] = P.fizyka[0]; c.punkt[1] = P.fizyka[1]; c.punkt[2] = P.fizyka[2];
    return c;
  }
  const t = glebiaKursora(ctx.kam, _o, d, g.model.ramaM.o);
  P.fizyka[0] = _o[0] + d[0] * t; P.fizyka[1] = _o[1] + d[1] * t; P.fizyka[2] = _o[2] + d[2] * t; P.okret = null;
  const c = S.celP; c.punkt[0] = P.fizyka[0]; c.punkt[1] = P.fizyka[1]; c.punkt[2] = P.fizyka[2];
  return c;
}

/** Kukła przed dziobem gracza (burtą do niego, `odl` j. przed dziobem; kolejne na zmianę w lewo i w prawo). */
function dodajPrzedDziobem(ctx, model = null, odl = 2600) {
  const g = gracz(ctx), fiz = ctx.fiz;
  if (!g) return Promise.resolve(null);
  const dost = KUKLY_F6.filter((k) => fiz.modele[k]);
  const klucz = model && fiz.modele[model] ? model : dost[S.nrKukly++ % Math.max(1, dost.length)];
  if (!klucz) return Promise.resolve(null);
  const R = g.model.ramaM.R, p = g.model.ramaM.o;
  const fx = R[0], fy = R[3], fl = Math.hypot(fx, fy) || 1;
  const n = S.dodane.length, bok = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 700;
  const x = p[0] + fx / fl * (odl + g.d.promien) - fy / fl * bok, y = p[1] + fy / fl * (odl + g.d.promien) + fx / fl * bok;
  const kurs = Math.atan2(fy, fx) + Math.PI / 2;
  const t0 = performance.now();
  return ctx.F.dodajOkret(klucz, { x, y, z: p[2], kurs }).then((id) => {
    if (id != null) { S.dodane.push(id); S.czasDodania.push({ id, model: klucz, ms: +(performance.now() - t0).toFixed(1) }); }
    return id;
  });
}

const GRUPY_GRACZA = Object.freeze([GRUPY.DZIALA, GRUPY.BATERIA, GRUPY.RAKIETY]);

/** Stan obrony punktowej gracza (hak `obrona()`, kokpit, linia HUD) — obiekt TRWAŁY, liczony z lustra. */
const _obrona = { wieze: 0, zywe: 0, aktywna: false, celujace: 0, zestrzelone: 0, tryb: 'wszyscy', wyglad: 'zloty', pociski: 0, male: 0 };
function stanObrony(ctx) {
  const g = gracz(ctx), W = g?.walka, fw = ctx.fiz.walka, O = _obrona;
  O.wieze = 0; O.zywe = 0; O.celujace = 0;
  if (g) {
    const wieze = wiezeNaOkrecie(g);
    for (let i = 0; i < wieze.length; i++) {
      if (wieze[i].grupa !== GRUPY.OBRONA) continue;
      O.wieze++;
      if (W && W.zyje[i]) { O.zywe++; if (W.pd && W.pd.cel[i] >= 0) O.celujace++; }
    }
  }
  O.aktywna = !!(W && W.pd && W.pd.aktywna);
  O.zestrzelone = fw?.licz?.zestrzelone ?? 0; O.pociski = fw?.nPd ?? 0; O.male = fw?.maleIle ?? 0; O.tryb = fw?.pdTryb ?? O.tryb;
  return O;
}
/** Wynik `grupy()` — obiekty TRWAŁE (kokpit czyta co klatkę: bez alokacji); pola broni i zasięgu liczone przy zmianie. */
const _grupy = GRUPY_GRACZA.map((grupa) => ({ grupa, nazwa: NAZWY_GRUP[grupa], bron: null, wieze: 0, zywe: 0, gotowe: 0, przeladowanieS: 0, wRece: false, auto: false,
  zasieg: 0, predkosc: 0, czasLotu: 0, salwy: -1, salwyMaks: -1, brakEnergii: false }));
/** Pamięć przeliczenia pól broni grupy (osobno — wynik `grupy()` idzie do JSON narzędzi). */
const _pamGrup = GRUPY_GRACZA.map(() => ({ klucz: -1, nastawy: null, okret: null, bron: 0 }));

/**
 * Grupy broni gracza (hak `grupy()`): wieże, żywe, gotowe, przeładowanie, w ręku; broń, zasięg, prędkość i czas lotu —
 * z JEDNEJ broni (wieża o najmniejszym zasięgu żywych — `wiezaZasieguGrupy`), lot z lustra (`fiz.walka.lot`: nastawy
 * sceny, pamięć po id), przeliczane tylko przy zmianie okrętu, nastaw albo żywych wież grupy. Zasoby (`walka/zasoby.js`): `salwy` /
 * `salwyMaks` — salwy w żywych wyrzutniach grupy (−1: broń bez limitu), `brakEnergii` — akumulator nie starcza na strzał żadnej z wież.
 */
function stanGrup(ctx) {
  const g = gracz(ctx), W = g?.walka, fw = ctx.fiz.walka;
  const wieze = g ? wiezeNaOkrecie(g) : [], bron = W?.wersjaBroni ?? 0, Z = W && fw?.nastawy?.zasoby ? W.zasoby : null;
  for (let q = 0; q < _grupy.length; q++) {
    const o = _grupy[q], m = _pamGrup[q], grupa = o.grupa;
    let n = 0, zywe = 0, gotowe = 0, przel = 0, klucz = 0, salwy = 0, maks = 0, koszt = Infinity;
    for (let i = 0; i < wieze.length; i++) {
      if (wieze[i].grupa !== grupa) continue;
      n++;
      if (!W || !W.zyje[i]) continue;
      zywe++; klucz = (klucz * 31 + i + 1) | 0;
      if (W.przel[i] <= 0 && !W.salwa[i]) gotowe++;
      if (W.przel[i] > przel) przel = W.przel[i];
      if (Z && Z.amunicjaMaks[i] > 0) { salwy += Z.amunicja[i]; maks += Z.amunicjaMaks[i]; }
      if (Z && Z.koszt[i] < koszt) koszt = Z.koszt[i];
    }
    o.salwy = maks ? salwy : -1; o.salwyMaks = maks || -1; o.brakEnergii = !!Z && koszt < Infinity && koszt > Z.energia;
    o.wieze = n; o.zywe = zywe; o.gotowe = gotowe; o.przeladowanieS = Math.round(przel * 100) / 100;
    o.auto = S.tryb === 'wieze' && !!S.auto[grupa];
    o.wRece = S.tryb === 'wieze' && GRUPY_AUTO.includes(grupa) && !S.auto[grupa];
    if (m.okret !== g || m.nastawy !== fw?.nastawy || m.klucz !== klucz || m.bron !== bron) {
      m.okret = g; m.nastawy = fw?.nastawy ?? null; m.klucz = klucz; m.bron = bron;
      const i = fw ? wiezaZasieguGrupy(wieze, W ? W.zyje : null, grupa, S.lot) : -1;
      const l = i >= 0 ? S.lot(bronOkretu(wieze[i].bron)) : null;
      o.bron = i >= 0 ? wieze[i].bron : null;
      o.zasieg = l ? Math.round(l.zasieg) : 0; o.predkosc = l ? Math.round(l.predkosc) : 0; o.czasLotu = l ? Math.round(l.czasLotu * 100) / 100 : 0;
    }
  }
  return _grupy;
}

/** Wariant efektów dział ciężkich (hak narzędzi `efektyDzial`). */
const efektyDzial = (v) => { S.obraz?.dziala?.ciezkie?.ustaw(v); };

export const modulWalki = {
  nazwa: 'walka',

  async start(ctx) {
    // nastawy zasięgu: przełączniki w grze (rejestr powłoki) → rdzeń (worker z najbliższym krokiem) i lustro
    S.lot = (B) => ctx.fiz.walka.lot(B);   // lot broni z lustra (nastawy sceny — te same, co w workerze)
    const zastosujNastawy = (n) => { S.nastawy = ctx.F.nastawyWalki(n); };
    try { zastosujNastawy(zarejestrujPrzelacznikiWalki(ctx.przelaczniki || null, zastosujNastawy)); }
    catch (e) { ctx.zglos?.(`walka: przełączniki — ${e?.stack || e}`); zastosujNastawy(NASTAWY_GRY); }
    // obrona punktowa (kto ma PD) — przełącznik w grze, na żywo
    const zastosujObrone = (v) => { S.pdTryb = ctx.F.obronaPunktowa(v); };
    const zastosujWyglad = (v) => { _obrona.wyglad = ustawWygladCiws(v); };
    try {
      const R = ctx.przelaczniki || null;
      zastosujObrone(R ? R.dodaj({ ...PRZELACZNIK_OBRONY_PUNKTOWEJ, przyZmianie: zastosujObrone }) : PRZELACZNIK_OBRONY_PUNKTOWEJ.domyslna);
      zastosujWyglad('zloty');
    } catch (e) { ctx.zglos?.(`walka: przełączniki PD — ${e?.stack || e}`); }
    // kierowanie ogniem: grupy na automacie od startu (domyślnie działa AUTO, bateria RĘKA); lista celów dla innych modułów
    // (kamera w walce) — obiekt trwały { ids, n, namiar } w `ctx.celeWalki` (czytać, nie pisać)
    wyslijAuto(S, ctx.F, gracz(ctx)?.id, true);
    ctx.celeWalki = S.cele;
    ctx.punktCelownika = () => S.tryb === 'wieze' && S.mysz.jest ? S.punkt.scena : null;
    // napis przy celowniku dla innych modułów (bomby: przeładowanie, poza zasięgiem) — ten sam, co salwy i trybu
    ctx.komunikatWalki = komunikat;
    ctx.superbronie = new CelownikSuperbroni(ctx, celZKursora);
    ctx.dzwiekDzial = utworzDzwiekDzial(ctx, globalThis);
    ctx.dzwiekRakiet = utworzDzwiekRakiet(ctx, globalThis);
    const przerwij = () => { if (ctx.superbronie.wybor) ctx.superbronie.anuluj(); };
    ctx.kanwa?.addEventListener('pointercancel', przerwij);
    window.addEventListener('blur', przerwij);
    S.obraz = new ObrazWalki(ctx);
    await S.obraz.start();
    // wygląd dział ciężkich — przełącznik w grze, na żywo (partia powstaje w `start`)
    efektyDzial('mocne');
    // obraz okrętów za listą lustra (dodanie / usunięcie w biegu, reset)
    ctx.F.naZmianeOkretow.push((co) => {
      if (co === 'gracz') {
        ctx.superbronie.reset();
        wyslijAuto(S, ctx.F, gracz(ctx)?.id, true);
      }
      if (co === 'reset') {
        ctx.superbronie.reset();
        ctx.dzwiekDzial?.reset();
        ctx.dzwiekRakiet?.reset();
        poResecie(S, ctx.F, gracz(ctx)?.id);
        S.obraz?.dziala?.reset();
        S.obraz?.trafWg.clear(); S.obraz?.rakietyWg.clear();   // liczniki trafień narzędzi — id okrętów liczą się od nowa
        if (S.obraz) { S.obraz.trafWlasne = 0; S.obraz.wlasneSzcz.length = 0; S.obraz.rakiety.poResecie(); }
        S.nastawy = ctx.F.nastawyWalki(S.nastawy);   // nastawy przełączników do rdzenia po każdym resecie
        if (S.pdTryb) S.pdTryb = ctx.F.obronaPunktowa(S.pdTryb);   // obrona punktowa — też
        S.salwaNr = 0;                               // licznik salw nowej `Walka` (migawka) liczy od zera
      }
      S.obraz?.wieze.wyczyscWirniki(ctx.fiz);          // wirniki luf obrotowych okrętów, których już nie ma
      const t0 = performance.now(), r = ctx.okr3d.synchronizuj();
      if (co === 'dodajOkret') S.kosztDodania.push({ lustroMs: +(ctx.F.czasLustraDodania || 0).toFixed(2), obrazMs: +(performance.now() - t0).toFixed(2), ...r });
    });
    // klawisze deweloperskie bez akcji przeglądarki (F6 — pasek adresu, F7 — przeglądanie kursorem, F10 — menu okna)
    window.addEventListener('keydown', (e) => { if (e.code === 'F6' || e.code === 'F7' || e.code === 'F10') e.preventDefault(); });
    // TRYB NAMIERZANIA (lewy Ctrl albo C trzymany): stan z własnych zdarzeń klawiszy (fokus traci — tryb gaśnie od razu,
    // także w ukrytej karcie, gdzie klatki nie idą). Tylko w trybie: skróty Ctrl kolidujące z klawiszami gry
    // (`SKROTY_TRYBU`) bez akcji przeglądarki, Ctrl + kółko bez powiększania strony; Ctrl + Shift + I / J / C i F-klawisze —
    // zawsze przeglądarce. Ctrl + W / Ctrl + Shift + W (zamknięcie karty / okna) — nie do zatrzymania: pytanie
    // `beforeunload` uzbrojone TYLKO na czas trzymania klawisza trybu. AltGr (polska klawiatura: ControlLeft + AltRight)
    // nie włącza trybu — ControlLeft z Altem / AltGraph jest pomijany, a AltRight zdejmuje wcześniejszy ControlLeft.
    const wTrybie = () => S.tryb === 'wieze' && S.klawiszeTrybu.size > 0;
    const altGr = (e) => e.altKey || !!e.getModifierState?.('AltGraph');
    window.addEventListener('keydown', (e) => {
      if (e.code === 'AltRight' || (e.code === 'ControlLeft' && altGr(e))) S.klawiszeTrybu.delete('ControlLeft');
      else if (KLAWISZE_TRYBU.has(e.code) && !(e.code === 'KeyC' && e.ctrlKey && e.shiftKey)) S.klawiszeTrybu.add(e.code);
      if (wTrybie() && e.ctrlKey && SKROTY_TRYBU.has(e.code) && !(e.shiftKey && NARZEDZIA_PRZEGLADARKI.has(e.code))) e.preventDefault();
    }, true);
    window.addEventListener('keyup', (e) => { if (KLAWISZE_TRYBU.has(e.code)) S.klawiszeTrybu.delete(e.code); }, true);
    const zgas = () => { S.klawiszeTrybu.clear(); S.namierzanie = false; };
    window.addEventListener('blur', zgas);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') zgas(); });
    window.addEventListener('wheel', (e) => { if (e.ctrlKey && wTrybie()) e.preventDefault(); }, { passive: false, capture: true });
    window.addEventListener('beforeunload', (e) => { if (wTrybie()) { e.preventDefault(); e.returnValue = ''; } });
    S.gotowy = true;
  },

  akcja(id, ctx) {
    if (id === 'walka.hexlance' || id === 'walka.gungnir') {
      if (S.tryb !== 'wieze') { komunikat('F7 · WRÓĆ DO WIEŻ', 'poza'); return true; }
      if (S.spust) { S.spust = false; wyslijOgien(ctx); }
      ctx.superbronie.wybierz(id === 'walka.hexlance' ? 'hexlance' : 'gungnir');
      return true;
    }
    if (id === 'walka.tryb') {
      ctx.superbronie?.anuluj();
      S.tryb = S.tryb === 'wieze' ? 'test' : 'wieze';
      S.spust = false; wyslijOgien(ctx); wyslijAuto(S, ctx.F, gracz(ctx)?.id);   // broń testowa — automat wył.
      return true;
    }
    if (id === 'walka.dodaj') { dodajPrzedDziobem(ctx); return true; }
    if (id === 'walka.usun') { const idU = S.dodane.pop(); if (idU != null) ctx.F.usunOkret(idU); return true; }
    if (S.tryb !== 'wieze') return false;
    const gr = GRUPA_Z_AKCJI[id];
    if (gr) {
      // 1 / 2: grupa AUTO ↔ RĘKA (spust od nowa — trzymany LPM łapie grupę, która przeszła do ręki)
      S.narzGrupa = null;                       // klawisz gracza — koniec trybu narzędzi „jedna grupa w ręku”
      const a = przelaczAuto(S, gr);
      wyslijAuto(S, ctx.F, gracz(ctx)?.id); wyslijOgien(ctx);
      komunikat(`${NAZWY_GRUP[gr].toUpperCase()}: ${a ? 'AUTO' : 'RĘKA'}`);
      return true;
    }
    if (id === 'bron.rakieta') {
      // 3: salwa w cele — wynik (cele, wyrzutnie) wraca migawką (`poKrokuFizyki` → napis przy celowniku)
      // w pauzie odrzucona (rozkaz czekałby w kolejce i salwa wyszłaby po zdjęciu pauzy, w cele sprzed pauzy)
      if (ctx.S.pauza) { komunikat('PAUZA — SALWA NIE WYSZŁA', 'poza'); return true; }
      const g = gracz(ctx);
      if (!shipPowerOn(g)) { komunikat('WYRZUTNIE BEZ ZASILANIA', 'poza'); return true; }
      if (g) ctx.F.salwaRakiet(g.id);
      return true;
    }
    return false;
  },

  wskaznik(typ, e, ctx) {
    if (e && Number.isFinite(e.clientX)) { S.mysz.x = e.clientX; S.mysz.y = e.clientY; S.mysz.jest = true; }
    if (S.tryb !== 'wieze' || (typ === 'down' && ctx.fiz.dokStan?.faza === 'stoi')) return false;      // w doku klik wybiera gniazdo broni (`src/gra/dok/modul.js`)
    const H = ctx.hologramCelu;
    // menu nad hologramem celu działa też przy wybranej superbroni i nigdy nie strzela
    if (e.button === 0 && typ === 'down' && H?.nadHologramem(e.clientX, e.clientY) && H.nadMenu) { S.menuOd = true; kliknijMenu(H, gracz(ctx)); return true; }
    if (e.button === 0 && typ === 'up' && S.menuOd) { S.menuOd = false; return true; }
    if (ctx.superbronie?.wskaznik(typ, e)) return true;
    // nad hologramem celu: krótki klik wskazuje część (ogień rusza dopiero po `KLIK_HOLOGRAMU_MS`, `przedKrokiem`)
    if (e.button === 0 && typ === 'down' && H?.nadHologramem(e.clientX, e.clientY)) { S.holoOd = performance.now(); return true; }
    if (e.button === 0 && typ === 'up' && S.holoOd) {
      S.holoOd = 0;
      if (H?.nadHologramem(e.clientX, e.clientY)) kliknijHologram(H, gracz(ctx), e);
      return true;
    }
    // tryb namierzania: LPM wskazuje / zdejmuje cel, nie strzela
    if (S.namierzanie && e.button === 0 && (typ === 'down' || typ === 'up')) {
      if (typ === 'down') {
        const id = okretPodKursorem(ctx, e.clientX, e.clientY), r = wskazLubZdejmij(S, id);
        komunikat(r === 'dodany' ? 'CEL WSKAZANY' : r === 'zdjety' ? 'CEL ZDJĘTY' : 'BRAK OKRĘTU POD KURSOREM', r ? '' : 'poza');
      }
      return true;
    }
    if (typ === 'down' && e.button === 0) { S.spust = true; wyslijOgien(ctx); return true; }
    if (typ === 'up' && e.button === 0 && S.spust) { S.spust = false; wyslijOgien(ctx); }
    return false;
  },

  przedKrokiem(ctx, t) {
    if (!S.gotowy) return;
    // tryb namierzania: trzymany klawisz (tryb wież); wejście w tryb puszcza spust (LPM w trybie nie strzela)
    const nam = S.tryb === 'wieze' && S.klawiszeTrybu.size > 0;
    if (nam && !S.namierzanie && S.spust) { S.spust = false; wyslijOgien(ctx); }
    S.namierzanie = nam;
    // lista celów (namiar T / Tab + wskazane; nieważne spadają) i maska automatu — do rdzenia po zmianie
    const g = gracz(ctx);
    if (S.holoOd && performance.now() - S.holoOd > KLIK_HOLOGRAMU_MS) { S.holoOd = 0; if (!nam) { S.spust = true; wyslijOgien(ctx); } }
    if (pilnujSkupienia(S, ctx.F, g, ctx.hologramCelu, ctx.fiz.czas * 1000) === 'padla') { const t = ctx.hologramCelu?.kolejna(); if (t) komunikat(t); }
    if (g) {
      const prog = progWskazania(ctx);
      zlozCele(S, namiarWrogi(ctx), (id) => celWazny(ctx, id), (id) => celWZasiegu(ctx, id, prog));
      wyslijCele(S, ctx.F, g.id); wyslijAuto(S, ctx.F, g.id);
    }
    if (ctx.S.pauza || !t.dtGry) return;
    celuj(ctx, S.celRecznie || (S.tryb === 'wieze' ? celZKursora(ctx) : null));
  },

  poKrokuFizyki(ctx) {
    ctx.superbronie?.poKroku();
    ctx.dzwiekDzial?.poKroku();
    ctx.dzwiekRakiet?.poKroku();
    if (S.obraz) S.obraz.poKroku();
    // wynik salwy rakiet w cele (migawka: numer, cele, wyrzutnie) → napis przy celowniku
    const T = gracz(ctx)?.walka;
    if (T && T.salwaNr !== S.salwaNr) {
      S.salwaNr = T.salwaNr;
      komunikat(komunikatSalwy(T.salwaCele, T.salwaWyrz), T.salwaCele > 0 && T.salwaWyrz > 0 ? '' : 'poza');
    }
  },

  przedRenderem(ctx, t) {
    ctx.dzwiekDzial?.klatka(t.cam);
    const dtO = t.dtGry > 0 ? -(1 - t.alpha) * DT : 0;
    ctx.dzwiekRakiet?.klatka(t.cam, dtO);
    if (!S.obraz) return;
    { const K = S.klatki, n = performance.now(); if (K.ost) { const d = n - K.ost; K.n++; K.suma += d; if (d > K.max) K.max = d; } K.ost = n; }
    const fiz = ctx.fiz;
    const czasObrazu = fiz.czas + dtO;
    S.obraz.przedRenderem(czasObrazu, t.dtGry > 0 ? t.alpha : 1, t.cam);
    fizykaNaScene(ctx.u, S.punkt.fizyka[0], S.punkt.fizyka[1], S.punkt.fizyka[2], S.punkt.scena);
  },

  liniaHud(ctx) {
    if (S.tryb !== 'wieze') return 'broń testowa — F7: wieże';
    const a = (gr) => (S.auto[gr] ? 'AUTO' : 'RĘKA');
    const O = stanObrony(ctx);
    const pd = O.wieze ? ` · PD ${O.zywe}/${O.wieze}${O.aktywna ? '' : ' wył.'}` : '';
    const d = ctx.fiz?.gracz?.deimos?.stan, l = ctx.fiz?.gracz?.superlaser?.stan, s = ctx.fiz?.superbronie?.stan;
    const superbron = d ? ` · 4 Deimos${d.deimos ? ' ' + Math.ceil(d.deimos) + ' s' : ''}${l ? ` · 8 Superlaser${l.superlaser ? ' ' + Math.ceil(l.superlaser) + ' s' : ''}` : ''}` : s ? ` · 4 Hexlance${s.hexlance > 0 ? ' ' + Math.ceil(s.hexlance) + ' s' : ''} · 8 Gungnir${s.gungnir > 0 ? ' ' + Math.ceil(s.gungnir) + ' s' : ''}` : '';
    return `1 działa ${a(GRUPY.DZIALA)} · 2 bateria ${a(GRUPY.BATERIA)} · 3 salwa${superbron} · cele ${S.cele.n}${S.namierzanie ? ' · NAMIERZANIE' : ''}${S.spust ? ' — ogień' : ''}${pd} · F7 broń testowa`;
  },

  hak(ctx) {
    return {
      get tryb() { return S.tryb; },
      get grupa() { return S.grupa; },
      /** Wariant efektów dział ciężkich bez panelu F2 (zrzuty porównawcze). */
      efektyDzial(v) { efektyDzial(v); return v; },
      get spust() { return S.spust; },
      superbron: () => ({ ...(ctx.fiz.gracz?.deimos?.stan || ctx.fiz.superbronie.stan), wybor: ctx.superbronie.wybor, bok: ctx.superbronie.bok }),
      /** Superlaser okrętu gracza („Olimp”) albo null. */
      superlaser: () => (ctx.fiz.gracz?.superlaser ? { ...ctx.fiz.gracz.superlaser.stan } : null),
      get narzGrupa() { return S.narzGrupa; },
      get namierzanie() { return S.namierzanie; },
      /** Kierowanie ogniem: stan grup { 1: true (AUTO) | false (RĘKA), 2: … }. */
      auto: () => ({ ...S.auto }),
      /** Grupa AUTO / RĘKA (narzędzia; jak klawisz 1 / 2 — bez komunikatu). */
      ustawAuto(grupa, wl) { S.narzGrupa = null; if (GRUPY_AUTO.includes(grupa)) S.auto[grupa] = !!wl; wyslijAuto(S, ctx.F, gracz(ctx)?.id); wyslijOgien(ctx); return { ...S.auto }; },
      /** Lista celów wysłana do rdzenia (namiar pierwszy, potem wskazane) i same wskazane (kliknięte). */
      cele: () => ({ lista: Array.from(S.cele.ids.subarray(0, S.cele.n)), namiar: S.cele.namiar, wskazane: S.wskazane.slice() }),
      /** Wskaż / zdejmij okręt `id` (narzędzia — jak LPM w trybie namierzania). */
      wskaz: (id) => wskazLubZdejmij(S, id),
      /** Największy zasięg broni gracza po mnożniku [j.] i próg wskazania celów (≥ 1,1 × ten zasięg). */
      zasiegMaks: () => zasiegMaks(ctx),
      progWskazania: () => progWskazania(ctx),
      /** Narzędzia (A/B kosztu obrazu rakiet): true — rakiety jak dawniej (smuga pocisku `WeaponFx`), false — smugi z dema. */
      /** Narzędzia: widoczność siatek obrazu rakiet (bit 0 smugi, 1 kłęby, 2 poświaty, 3 kadłubki). */
      rakietySiatki(maska = 15) { const s = S.obraz?.rakiety.efekty.siatki || []; s.forEach((m, k) => { m.visible = !!((maska >> Math.min(k, 3)) & 1); }); return s.map((m) => m.name); },
      skalaRakiet(k) { S.obraz.rakiety.skala = k; },
      rakietyDiag() { const e = S.obraz?.rakiety.efekty; if (!e) return null; const m = e.siatki[2].material, g = e.siatki[2].geometry; const a = g.getAttribute('iPwA'), d = a.data.array; return { blending: m.blending, src: m.blendSrc, dst: m.blendDst, transparent: m.transparent, n: g.instanceCount, prob: Array.from(d.slice(0, 24)).map((v) => +v.toFixed(2)) }; },
      rakietyStare(wl) { if (S.obraz) { S.obraz.rakietyStare = !!wl; if (wl) S.obraz.rakiety.poResecie(); } return !!wl; },
      /** Okręt pod pikselem CSS (jak LPM w trybie namierzania) → id albo null. */
      okretPod: (x, y) => okretPodKursorem(ctx, x, y),
      /** Salwa rakiet w cele (jak klawisz 3). */
      salwa() { const g = gracz(ctx); if (g) ctx.F.salwaRakiet(g.id); return !!g; },
      /** Ostatnia salwa z migawki gracza: { nr, cele, wyrzutnie } i komunikat przy celowniku. */
      ostatniaSalwa: () => { const T = gracz(ctx)?.walka; return T ? { nr: T.salwaNr, cele: T.salwaCele, wyrzutnie: T.salwaWyrz } : null; },
      komunikat: () => (performance.now() < S.komunikat.do ? S.komunikat.txt : ''),
      /** Cele wież automatu gracza (id okrętu na wieżę, −1 brak) z migawki. */
      celeWiez: () => { const T = gracz(ctx)?.walka; return T ? Array.from(T.celA) : []; },
      /** Postęp ładowania wież okrętu `id` (domyślnie gracza): działa szynowe i kule laserowe, 0 — nie ładuje. */
      ladowania(id) { const T = (id == null ? gracz(ctx) : okretLustra(ctx, id))?.walka; return T ? Array.from(T.ladowanie) : []; },
      /** Obraz dla nakładki interfejsu (obiekt trwały): ids / n / namiar, tryb namierzania, komunikat. */
      obrazCelow() {
        const O = _obraz, K = S.komunikat;
        O.n = S.cele.n; O.namiar = S.cele.namiar; O.namierzanie = S.namierzanie;
        const zywy = performance.now() < K.do;
        O.komunikat = zywy ? K.txt : ''; O.komunikatKolor = zywy ? K.kolor : '';
        return O;
      },
      /**
       * Punkt celowania gracza: SCENA (x, y, z — do `rzutNaEkran(t.cam, …)`, celownik kroku 4), fizyka (x, y, z),
       * okręt pod kursorem (id) albo null. Wstrząs kadru jest w punkcie sceny doliczony, więc celownik zostaje przy kursorze.
       */
      punktCelowania: () => ({ scena: S.punkt.scena.map((v, q) => v + (ctx.kam.cam.wstrzas?.[q] ?? 0)), fizyka: [...S.punkt.fizyka], okret: S.punkt.okret }),
      /**
       * Grupy broni gracza: wieże, żywe, gotowe do strzału, przeładowanie [s], w ręku; `zasieg` [j. świata] PO mnożniku
       * nastaw (najmniejszy zasięg broni żywych wież grupy — „cała salwa doleci”; rakiety — po mnożniku rakiet; zmienia się
       * na żywo z przełącznikiem), prędkość [j./s] i czas lotu [s] — wszystkie z broni o najmniejszym zasięgu (`bron`).
       * Obiekty TRWAŁE (te same w każdej klatce — kopiuj, jeśli trzymasz dłużej).
       */
      grupy: () => stanGrup(ctx),
      /** Rakiety w locie w układzie fizyki (narzędzia: ujęcie z bliska). */
      pociski() {
        const P = ctx.fiz.walka, w = [];
        for (let i = 0; i < (P?.n ?? 0) && w.length < 512; i++) if (P.rodzaj[i] === RODZAJ.RAKIETA) w.push({ id: ID_BRONI[P.bron[i]], x: P.px[i], y: P.py[i], z: P.pz[i] });
        return w;
      },
      /** Energia i amunicja okrętu (domyślnie gracza): { wl, energia, maks [MJ], moc [MW], mocMaks, salwy: [zostało, zapas] | [−1, −1] }. */
      zasoby(id) {
        const T = (id == null ? gracz(ctx) : okretLustra(ctx, id))?.walka?.zasoby;
        return T ? { wl: !!ctx.fiz.walka?.nastawy?.zasoby, energia: T.energia, maks: T.maks, moc: T.moc, mocMaks: T.mocMaks, salwy: T.salwy() } : null;
      },
      /**
       * Obrona punktowa gracza (obiekt TRWAŁY — kokpit czyta co klatkę): wieże PD (CIWS), żywe, celujące teraz, obrona
       * działa (przełącznik, skok, zniszczony), zestrzelone małe cele (wszystkie strony, od resetu), pociski PD w locie, małe
       * cele w rejestrze (`male` — rakiety w locie),
       * tryb przełącznika i wygląd CIWS.
       */
      obrona: () => stanObrony(ctx),
      /** Obrona punktowa jak z panelu (narzędzia): 'wszyscy' | 'gracz' | 'wrogowie' | 'wyl' — przez rejestr. */
      ustawObrone(tryb) {
        const R = ctx.przelaczniki;
        if (R?.ma?.(PRZELACZNIK_OBRONY_PUNKTOWEJ.id)) R.ustaw(PRZELACZNIK_OBRONY_PUNKTOWEJ.id, tryb); else S.pdTryb = ctx.F.obronaPunktowa(tryb);
        return ctx.fiz.walka?.pdTryb;
      },
      /** Narzędzia: salwa rakiet okrętu `id` (także NPC) w okręt `celId` — cel wskazany okrętu i salwa (gotowe wyrzutnie). */
      /** Narzędzia: obrona punktowa okrętu `id` jawnie (bierna kukła bez AI ma ją wyłączoną — sceny pomiaru PD włączają). */
      obronaOkretu(id, wl = true) { return ctx.F.obronaOkretu(id, wl); },
      salwaOkretu(id, celId) { ctx.F.celeWskazane(id, [celId]); ctx.F.salwaRakiet(id); return true; },
      /** Narzędzia: próba baterii nieruchomej kukły, cel w układzie fizyki. */
      ogienOkretu(id, grupa, punkt) {
        ctx.F.celuj(id, punkt ? { punkt } : null);
        ctx.F.ogien(id, grupa, !!punkt);
        return true;
      },
      /** Narzędzia: czopy wież obrony punktowej okrętu `id` (domyślnie gracza) w układzie fizyki (lustro). */
      wiezePd(id) {
        const ok = id == null ? gracz(ctx) : okretLustra(ctx, id);
        if (!ok) return [];
        const out = [], P = new Float64Array(3), M = new Float64Array(9);
        const def = wiezeNaOkrecie(ok);
        for (let i = 0; i < def.length; i++) if (def[i].grupa === GRUPY.OBRONA) { ramaWiezy(ok, def[i], P, M); out.push({ i, nazwa: def[i].nazwa, p: [P[0], P[1], P[2]].map((v) => +v.toFixed(1)), gora: [M[2], M[5], M[8]].map((v) => +v.toFixed(3)) }); }
        return out;
      },
      /** Wygląd CIWS jak z panelu (narzędzia): 'zloty' | 'strumien' | 'iskry'. */
      wygladCiws(v) {
        _obrona.wyglad = ustawWygladCiws(v);
        return _obrona.wyglad;
      },
      /** Okręty świata (lustro). */
      okrety: () => ctx.fiz.okrety.map((ok) => {
        const b = ok.model.bodies[0], W = ok.walka;
        return { id: ok.id, model: ok.d.klucz, gracz: ok === ctx.fiz.gracz, pozycja: [b.pos.x, b.pos.y, b.pos.z].map((v) => +v.toFixed(1)),
          dzialajacy: ok.dzialajacy, wieze: W ? W.n : wiezeNaOkrecie(ok).length, wiezeZywe: W ? W.zyje.reduce((a, v) => a + v, 0) : null,
          belkiZerwane: ok.zerwLicz, plytyOderwane: ok.stan.licz.oderwane, czesci: ok.zdalne?.czesci ?? 1 };
      }),
      /** Okręt w biegu: model, miejsce (układ fizyki { x, y, z, kurs }) albo null — przed dziobem gracza. → Promise id. */
      dodajOkret: (model, miejsce = null) => (miejsce ? ctx.F.dodajOkret(model, miejsce).then((id) => { if (id != null) S.dodane.push(id); return id; }) : dodajPrzedDziobem(ctx, model, 2600)),
      usunOkret: (id) => ctx.F.usunOkret(id),
      /** Nastawy zasięgu (rdzeń): { zasiegDzial, zasiegRakiet, predkosc }. */
      nastawy: () => ({ ...S.nastawy }),
      /**
       * Narzędzia ustawiają prędkość przez panel, a zasięgi bez zapisu, rozkazem do rdzenia.
       */
      ustawNastawy(o = {}) {
        const R = ctx.przelaczniki;
        for (const { pole, wpis } of PRZELACZNIKI_WALKI) {
          if (o[pole] === undefined) continue;
          if (R?.ma?.(wpis.id)) R.ustaw(wpis.id, o[pole]); else S.nastawy = ctx.F.nastawyWalki({ ...S.nastawy, [pole]: o[pole] });
        }
        // Sceny pomiarowe zmieniają zasięg wyłącznie w bieżącym przebiegu.
        if (o.zasiegDzial !== undefined || o.zasiegRakiet !== undefined) S.nastawy = ctx.F.nastawyWalki({ ...S.nastawy, ...o });
        return { ...S.nastawy };
      },
      /**
       * Tryb i grupa NARZĘDZI: { tryb: 'wieze' | 'test', grupa: 1 | 2 | 3 | null } — `grupa` = jedna grupa w ręku jak przed
       * kierowaniem ogniem (spust tylko jej, także rakiet; automat wył. — dawne sceny mierzą to samo co dotąd); `grupa: null`
       * albo `ustawAuto` — z powrotem stan gracza (AUTO / RĘKA, LPM grupami w ręce).
       */
      ustaw(o = {}) {
        if (o.tryb) S.tryb = o.tryb === 'test' ? 'test' : 'wieze';
        if (o.grupa !== undefined) { S.narzGrupa = o.grupa || null; if (o.grupa) S.grupa = o.grupa; }
        wyslijOgien(ctx); wyslijAuto(S, ctx.F, gracz(ctx)?.id);
        return { tryb: S.tryb, grupa: S.grupa };
      },
      /** Spust (narzędzia): trzymaj true / false — grupy w RĘCE. */
      ogien(trzymaj = true) { S.spust = !!trzymaj; wyslijOgien(ctx); return S.spust; },
      /** Cel ręcznie (narzędzia): { punkt: [x, y, z] } (fizyka) albo { okret: id, lokalny: [x, y, z] }; null — znów kursor. */
      celuj(cel) { S.celRecznie = cel || null; S.wyslany.rodzaj = 0; return true; },
      ostatnioDodane: () => S.czasDodania.slice(),
      /** Koszt dodania okrętu na STRONIE [ms]: okręt lustra i obraz (zakres puli, kopie materiałów). */
      kosztDodania: () => S.kosztDodania.slice(),
      /** Odstępy klatek od `zerujKlatki()` [ms]: liczba, średnio, najdłuższy. */
      klatki: () => ({ n: S.klatki.n, srMs: S.klatki.n ? +(S.klatki.suma / S.klatki.n).toFixed(2) : 0, maxMs: +S.klatki.max.toFixed(2) }),
      zerujKlatki() { S.klatki.n = 0; S.klatki.suma = 0; S.klatki.max = 0; S.klatki.ost = 0; return true; },
      /** Rysunek wież okrętów: dok okrętu dopisuje do niego broń na suwnicy i na barce. */
      wiezeObrazu: () => S.obraz?.wieze ?? null,
      stats: () => ({ obraz: { ...S.obraz?.stat }, wieze3D: { ...S.obraz?.wieze.stat }, rdzen: { ...ctx.fiz.walka?.licz }, pociski: ctx.fiz.walka?.n ?? 0,
        audio: ctx.dzwiekDzial?.stat ?? null,
        audioRakiet: ctx.dzwiekRakiet?.stat ?? null,
        fx: S.obraz?.fxStats() ?? null, rakiety: S.obraz ? { ...S.obraz.rakiety.stat } : null, nastawy: { ...S.nastawy },
        pulaPlyt: { ...ctx.okr3d.zasoby.licz } })
    };
  }
};
