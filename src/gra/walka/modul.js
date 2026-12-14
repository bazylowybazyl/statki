// ============================================================
// NOWA GRA — MODUŁ WALKI (krok 3 planu `docs/PLAN-nowa-gra-3d.md`: wieże na gniazdach, pociski w 3D, efekty broni).
// Kontrakt haków: `src/gra/moduly.js`. Klej strony: wejście → rozkazy rdzenia, migawka → obraz i hak narzędzi. Logika
// (wieże, pociski, trafienia, świat okrętów) — czyste moduły rdzenia `src/okrety-szkielet/walka/`, `swiat/` (worker).
//
// Gracz: kursor wyznacza punkt celowania — okręt pod kursorem (punkt na jego powierzchni w jego ramie M: cel jedzie
// z okrętem; `celKursora` po mapach wysokości lustra) albo płaszczyzna na wysokości gracza; wszystkie wieże Atlasa celują
// tam (rozkaz `celuj` z najbliższym krokiem). Grupa w ręku: 1 — działa (Tempest), 2 — bateria główna (Yamato L),
// 3 — rakiety; LPM trzymany — spust grupy (`ogien`), seria według kadencji wież. F7 — broń testowa z dema (promień z
// kamery w kursor: LPM i 1 / 2 / 3 wracają do powłoki), F6 — kukła przed dziobem, F10 — usuń ostatnio dodany okręt.
// Przełączniki w grze (panel F2): „Zasięg dział”, „Zasięg rakiet”, „Prędkość pocisków” (`przelaczniki.js`) → rozkaz
// `nastawyWalki` rdzenia; zasięg po mnożniku — `lotBroni` (`walka/bronie.js`), jedno źródło (grupy broni, kokpit, AI).
// Hak narzędzi `window.__gra.walka` (krok 4 — celownik i znaczniki): punkt celowania, stan grup broni, lista okrętów,
// dodawanie i usuwanie okrętów, spust i cel ręcznie.
// ============================================================
import { ObrazWalki } from './efekty.js';
import { utworzStanWalki, wyslijOgien as ogienS, celuj as celujS, poResecie, wiezaZasieguGrupy } from './stanWalki.js';
import { promienEkranu } from '../kamera.js';
import { scenaNaFizyke, fizykaNaScene } from '../uklad.js';
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { GRUPY, NAZWY_GRUP, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { NASTAWY_GRY } from '../../okrety-szkielet/walka/bronie.js';
import { PRZELACZNIKI_WALKI, zarejestrujPrzelacznikiWalki } from './przelaczniki.js';

/** Kukły F6 po kolei (modele, które są w danych). */
const KUKLY_F6 = ['bellator', 'frachtowiec', 'iron-skull'];
const GRUPA_Z_AKCJI = { 'bron.lekka': GRUPY.DZIALA, 'bron.ciezka': GRUPY.BATERIA, 'bron.rakieta': GRUPY.RAKIETY };

const S = utworzStanWalki();
const _o = [0, 0, 0], _r = { o: [0, 0, 0], d: [0, 0, 0] };

function gracz(ctx) { return ctx.fiz?.gracz || null; }
const wyslijOgien = (ctx) => ogienS(S, ctx.F, gracz(ctx)?.id);
const celuj = (ctx, cel) => celujS(S, ctx.F, gracz(ctx)?.id, cel);

/** Punkt celowania z kursora: okręt pod kursorem (lustro) albo płaszczyzna na wysokości gracza. */
function celZKursora(ctx) {
  const g = gracz(ctx);
  if (!g || !S.mysz.jest) return null;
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
  const zg = g.model.ramaM.o[2];
  let t = Math.abs(d[2]) > 1e-4 ? (zg - _o[2]) / d[2] : -1;
  if (!(t > 0)) t = 3000;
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
/** Wynik `grupy()` — obiekty TRWAŁE (kokpit czyta co klatkę: bez alokacji); pola broni i zasięgu liczone przy zmianie. */
const _grupy = GRUPY_GRACZA.map((grupa) => ({ grupa, nazwa: NAZWY_GRUP[grupa], bron: null, wieze: 0, zywe: 0, gotowe: 0, przeladowanieS: 0, wRece: false,
  zasieg: 0, predkosc: 0, czasLotu: 0 }));
/** Pamięć przeliczenia pól broni grupy (osobno — wynik `grupy()` idzie do JSON narzędzi). */
const _pamGrup = GRUPY_GRACZA.map(() => ({ klucz: -1, nastawy: null, okret: null }));

/**
 * Grupy broni gracza (hak `grupy()`): wieże, żywe, gotowe, przeładowanie, w ręku; broń, zasięg, prędkość i czas lotu —
 * z JEDNEJ broni (wieża o najmniejszym zasięgu żywych — `wiezaZasieguGrupy`), lot z lustra (`fiz.walka.lot`: nastawy
 * sceny, pamięć po id), przeliczane tylko przy zmianie okrętu, nastaw albo żywych wież grupy.
 */
function stanGrup(ctx) {
  const g = gracz(ctx), W = g?.walka, fw = ctx.fiz.walka;
  const wieze = g ? wiezeModelu(g.d) : [];
  for (let q = 0; q < _grupy.length; q++) {
    const o = _grupy[q], m = _pamGrup[q], grupa = o.grupa;
    let n = 0, zywe = 0, gotowe = 0, przel = 0, klucz = 0;
    for (let i = 0; i < wieze.length; i++) {
      if (wieze[i].grupa !== grupa) continue;
      n++;
      if (!W || !W.zyje[i]) continue;
      zywe++; klucz = (klucz * 31 + i + 1) | 0;
      if (W.przel[i] <= 0 && !W.salwa[i]) gotowe++;
      if (W.przel[i] > przel) przel = W.przel[i];
    }
    o.wieze = n; o.zywe = zywe; o.gotowe = gotowe; o.przeladowanieS = Math.round(przel * 100) / 100;
    o.wRece = grupa === S.grupa && S.tryb === 'wieze';
    if (m.okret !== g || m.nastawy !== fw?.nastawy || m.klucz !== klucz) {
      m.okret = g; m.nastawy = fw?.nastawy ?? null; m.klucz = klucz;
      const i = fw ? wiezaZasieguGrupy(wieze, W ? W.zyje : null, grupa, S.lot) : -1;
      const l = i >= 0 ? S.lot(bronOkretu(wieze[i].bron)) : null;
      o.bron = i >= 0 ? wieze[i].bron : null;
      o.zasieg = l ? Math.round(l.zasieg) : 0; o.predkosc = l ? Math.round(l.predkosc) : 0; o.czasLotu = l ? Math.round(l.czasLotu * 100) / 100 : 0;
    }
  }
  return _grupy;
}

export const modulWalki = {
  nazwa: 'walka',

  async start(ctx) {
    // nastawy zasięgu: przełączniki w grze (rejestr powłoki) → rdzeń (worker z najbliższym krokiem) i lustro
    S.lot = (B) => ctx.fiz.walka.lot(B);   // lot broni z lustra (nastawy sceny — te same, co w workerze)
    const zastosujNastawy = (n) => { S.nastawy = ctx.F.nastawyWalki(n); };
    try { zastosujNastawy(zarejestrujPrzelacznikiWalki(ctx.przelaczniki || null, zastosujNastawy)); }
    catch (e) { ctx.zglos?.(`walka: przełączniki — ${e?.stack || e}`); zastosujNastawy(NASTAWY_GRY); }
    S.obraz = new ObrazWalki(ctx);
    await S.obraz.start();
    // obraz okrętów za listą lustra (dodanie / usunięcie w biegu, reset)
    ctx.F.naZmianeOkretow.push((co) => {
      if (co === 'reset') {
        poResecie(S, ctx.F, gracz(ctx)?.id);
        S.obraz?.trafWg.clear();                 // licznik trafień narzędzi — id okrętów liczą się od nowa
        S.nastawy = ctx.F.nastawyWalki(S.nastawy);   // nastawy przełączników do rdzenia po każdym resecie
      }
      const t0 = performance.now(), r = ctx.okr3d.synchronizuj();
      if (co === 'dodajOkret') S.kosztDodania.push({ lustroMs: +(ctx.F.czasLustraDodania || 0).toFixed(2), obrazMs: +(performance.now() - t0).toFixed(2), ...r });
    });
    // klawisze deweloperskie bez akcji przeglądarki (F6 — pasek adresu, F7 — przeglądanie kursorem, F10 — menu okna)
    window.addEventListener('keydown', (e) => { if (e.code === 'F6' || e.code === 'F7' || e.code === 'F10') e.preventDefault(); });
    S.gotowy = true;
  },

  akcja(id, ctx) {
    if (id === 'walka.tryb') {
      S.tryb = S.tryb === 'wieze' ? 'test' : 'wieze';
      S.spust = false; wyslijOgien(ctx);
      return true;
    }
    if (id === 'walka.dodaj') { dodajPrzedDziobem(ctx); return true; }
    if (id === 'walka.usun') { const idU = S.dodane.pop(); if (idU != null) ctx.F.usunOkret(idU); return true; }
    if (S.tryb !== 'wieze') return false;
    const gr = GRUPA_Z_AKCJI[id];
    if (gr) { S.grupa = gr; wyslijOgien(ctx); return true; }
    return false;
  },

  wskaznik(typ, e, ctx) {
    if (e && Number.isFinite(e.clientX)) { S.mysz.x = e.clientX; S.mysz.y = e.clientY; S.mysz.jest = true; }
    if (S.tryb !== 'wieze') return false;
    if (typ === 'down' && e.button === 0) { S.spust = true; wyslijOgien(ctx); return true; }
    if (typ === 'up' && e.button === 0 && S.spust) { S.spust = false; wyslijOgien(ctx); }
    return false;
  },

  przedKrokiem(ctx, t) {
    if (!S.gotowy || ctx.S.pauza || !t.dtGry) return;
    celuj(ctx, S.celRecznie || (S.tryb === 'wieze' ? celZKursora(ctx) : null));
  },

  poKrokuFizyki() { if (S.obraz) S.obraz.poKroku(); },

  przedRenderem(ctx, t) {
    if (!S.obraz) return;
    { const K = S.klatki, n = performance.now(); if (K.ost) { const d = n - K.ost; K.n++; K.suma += d; if (d > K.max) K.max = d; } K.ost = n; }
    const fiz = ctx.fiz;
    const czasObrazu = fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0);
    S.obraz.przedRenderem(czasObrazu, t.dtGry > 0 ? t.alpha : 1);
    fizykaNaScene(ctx.u, S.punkt.fizyka[0], S.punkt.fizyka[1], S.punkt.fizyka[2], S.punkt.scena);
  },

  liniaHud(ctx) {
    if (S.tryb !== 'wieze') return 'broń testowa — F7: wieże';
    const G = stanGrup(ctx);
    let g = null;
    for (let q = 0; q < G.length; q++) if (G[q].grupa === S.grupa) g = G[q];
    return g ? `${S.grupa}: ${g.nazwa} ${g.gotowe}/${g.zywe}${S.spust ? ' — ogień' : ''} · F7 broń testowa · F6 kukła · F10 usuń` : '';
  },

  hak(ctx) {
    return {
      get tryb() { return S.tryb; },
      get grupa() { return S.grupa; },
      get spust() { return S.spust; },
      /**
       * Punkt celowania gracza: SCENA (x, y, z — do `rzutNaEkran(t.cam, …)`, celownik kroku 4), fizyka (x, y, z),
       * okręt pod kursorem (id) albo null.
       */
      punktCelowania: () => ({ scena: [...S.punkt.scena], fizyka: [...S.punkt.fizyka], okret: S.punkt.okret }),
      /**
       * Grupy broni gracza: wieże, żywe, gotowe do strzału, przeładowanie [s], w ręku; `zasieg` [j. świata] PO mnożniku
       * nastaw (najmniejszy zasięg broni żywych wież grupy — „cała salwa doleci”; rakiety — po mnożniku rakiet; zmienia się
       * na żywo z przełącznikiem), prędkość [j./s] i czas lotu [s] — wszystkie z broni o najmniejszym zasięgu (`bron`).
       * Obiekty TRWAŁE (te same w każdej klatce — kopiuj, jeśli trzymasz dłużej).
       */
      grupy: () => stanGrup(ctx),
      /** Okręty świata (lustro). */
      okrety: () => ctx.fiz.okrety.map((ok) => {
        const b = ok.model.bodies[0], W = ok.walka;
        return { id: ok.id, model: ok.d.klucz, gracz: ok === ctx.fiz.gracz, pozycja: [b.pos.x, b.pos.y, b.pos.z].map((v) => +v.toFixed(1)),
          dzialajacy: ok.dzialajacy, wieze: W ? W.n : wiezeModelu(ok.d).length, wiezeZywe: W ? W.zyje.reduce((a, v) => a + v, 0) : null,
          belkiZerwane: ok.zerwLicz, plytyOderwane: ok.stan.licz.oderwane, czesci: ok.zdalne?.czesci ?? 1 };
      }),
      /** Okręt w biegu: model, miejsce (układ fizyki { x, y, z, kurs }) albo null — przed dziobem gracza. → Promise id. */
      dodajOkret: (model, miejsce = null) => (miejsce ? ctx.F.dodajOkret(model, miejsce).then((id) => { if (id != null) S.dodane.push(id); return id; }) : dodajPrzedDziobem(ctx, model, 2600)),
      usunOkret: (id) => ctx.F.usunOkret(id),
      /** Nastawy zasięgu (rdzeń): { zasiegDzial, zasiegRakiet, predkosc }. */
      nastawy: () => ({ ...S.nastawy }),
      /**
       * Nastawy jak z panelu przełączników (narzędzia): { zasiegDzial?, zasiegRakiet?, predkosc? } — przez rejestr (zapis
       * i panel), bez rejestru wprost rozkazem. → nastawy.
       */
      ustawNastawy(o = {}) {
        const R = ctx.przelaczniki;
        for (const { pole, wpis } of PRZELACZNIKI_WALKI) {
          if (o[pole] === undefined) continue;
          if (R?.ma?.(wpis.id)) R.ustaw(wpis.id, o[pole]); else S.nastawy = ctx.F.nastawyWalki({ ...S.nastawy, [pole]: o[pole] });
        }
        return { ...S.nastawy };
      },
      /** Tryb i grupa: { tryb: 'wieze' | 'test', grupa: 1 | 2 | 3 }. */
      ustaw(o = {}) {
        if (o.tryb) S.tryb = o.tryb === 'test' ? 'test' : 'wieze';
        if (o.grupa) S.grupa = o.grupa;
        wyslijOgien(ctx);
        return { tryb: S.tryb, grupa: S.grupa };
      },
      /** Spust (narzędzia): trzymaj true / false — grupa w ręku. */
      ogien(trzymaj = true) { S.spust = !!trzymaj; wyslijOgien(ctx); return S.spust; },
      /** Cel ręcznie (narzędzia): { punkt: [x, y, z] } (fizyka) albo { okret: id, lokalny: [x, y, z] }; null — znów kursor. */
      celuj(cel) { S.celRecznie = cel || null; S.wyslany.rodzaj = 0; return true; },
      ostatnioDodane: () => S.czasDodania.slice(),
      /** Koszt dodania okrętu na STRONIE [ms]: okręt lustra i obraz (zakres puli, kopie materiałów). */
      kosztDodania: () => S.kosztDodania.slice(),
      /** Odstępy klatek od `zerujKlatki()` [ms]: liczba, średnio, najdłuższy. */
      klatki: () => ({ n: S.klatki.n, srMs: S.klatki.n ? +(S.klatki.suma / S.klatki.n).toFixed(2) : 0, maxMs: +S.klatki.max.toFixed(2) }),
      zerujKlatki() { S.klatki.n = 0; S.klatki.suma = 0; S.klatki.max = 0; S.klatki.ost = 0; return true; },
      stats: () => ({ obraz: { ...S.obraz?.stat }, wieze3D: { ...S.obraz?.wieze.stat }, rdzen: { ...ctx.fiz.walka?.licz }, pociski: ctx.fiz.walka?.n ?? 0,
        fx: S.obraz?.fxStats() ?? null, nastawy: { ...S.nastawy },
        pulaPlyt: { ...ctx.okr3d.zasoby.licz } })
    };
  }
};
