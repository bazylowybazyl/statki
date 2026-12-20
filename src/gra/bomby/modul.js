// ============================================================
// NOWA GRA — MODUŁ BOMB (klej strony): klawisz 5 — bomba atomowa, 6 — plazmowa, 7 — Supernova.
// Zrzut w punkt pod kursorem: okręt pod kursorem (punkt
// na jego powierzchni — bomba jedzie za nim) albo płaszczyzna na wysokości gracza; rozkaz `bomba` do rdzenia
// (`src/okrety-szkielet/walka/bomby.js` — lot, fala, tarcza, rdzeń reaktora), wynik i wybuchy wracają migawką.
// Komunikat przy celowniku (pole `ctx.komunikatWalki` modułu walki) i linia HUD (gotowość bomb). Obraz — `obraz.js`.
// F2: fala kulista i wspólny dla bomb i rdzenia wariant rozbłysku, oba na żywo.
// ============================================================
import { ObrazBomb } from './obraz.js';
import { utworzDzwiekBomb } from './dzwiekBomb.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { promienEkranu, rzutNaEkran } from '../kamera.js';
import { scenaNaFizyke } from '../uklad.js';
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { BOMBY, RODZAJE_BOMB, WYNIK_BOMBY } from '../../okrety-szkielet/walka/bomby.js';
import { DT } from '../../okrety-szkielet/stale.js';

const AKCJA_RODZAJ = Object.freeze({ 'bomba.atom': 'atom', 'bomba.plazma': 'plazma', 'bomba.supernova': 'supernova' });

/** Przełącznik w grze: fala uderzeniowa bomb (sama refrakcja, kula w 3D — prośba użytkownika 2026-12-15). */
export const PRZELACZNIK_FALI_BOMB = Object.freeze({
  id: 'falaBomb',
  nazwa: 'Fala uderzeniowa bomb',
  krotko: 'fala bomb',
  opis: 'Kulista fala załamuje obraz w chwili pękania okrętów. Przy atomie można dodać szybszą falę. Wyłączenie usuwa też refrakcję powrotną i fale reaktora.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'kula', etykieta: 'kulista' }),
    Object.freeze({ wartosc: 'podwojna', etykieta: 'kulista + szybka' }),
    Object.freeze({ wartosc: 'brak', etykieta: 'wyłączona' })
  ]),
  domyslna: 'kula',
  tryb: 'naZywo'
});
export const PRZELACZNIK_DETONACJI = Object.freeze({
  id: 'rozblyskDetonacji',
  nazwa: 'Wybuchy bomb i reaktorów',
  krotko: 'wybuchy',
  opis: 'Wariant z powrotem pokazuje falę wracającą do środka i porywany przez nią pył. Ruch oderwanych płyt jest niezależny od ustawień grafiki.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'klasyczny', etykieta: 'klasyczne' }),
    Object.freeze({ wartosc: 'blysk', etykieta: 'błysk' }),
    Object.freeze({ wartosc: 'powrot', etykieta: 'błysk + powrót' })
  ]),
  domyslna: 'powrot',
  tryb: 'naZywo'
});
const PRZELACZNIK_KAMERY = Object.freeze({
  id: 'blyskKamery',
  nazwa: 'Prześwietlenie kamery',
  krotko: 'prześwietlenie',
  opis: 'Krótki skok ekspozycji i powidok widocznego wybuchu bomby lub reaktora. Wariant klasyczny pomija ten efekt.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'brak', etykieta: 'wyłączone' }),
    Object.freeze({ wartosc: 'slabe', etykieta: 'łagodne' }),
    Object.freeze({ wartosc: 'pelne', etykieta: 'pełne' })
  ]),
  domyslna: 'pelne',
  tryb: 'naZywo'
});
const KOMUNIKAT_MS = 2200;

const S = {
  obraz: null, dzwiek: null, gotowy: false,
  mysz: { x: 0, y: 0, jest: false },
  wynikNr: 0,
  zrzuty: 0, ostatniCel: null,
  komunikat: { txt: '', do: 0 }
};
const _o = [0, 0, 0], _r = { o: [0, 0, 0], d: [0, 0, 0] };

const gracz = (ctx) => ctx.fiz?.gracz || null;
const nazwaBomby = (nr) => (nr === 0 ? 'BOMBA A' : nr === 1 ? 'BOMBA P' : nr === BOMBY.supernova.nr ? 'SUPERNOVA' : 'BOMBA');

function komunikat(ctx, txt, kolor = '') {
  S.komunikat.txt = txt; S.komunikat.do = performance.now() + KOMUNIKAT_MS;
  ctx.komunikatWalki?.(txt, kolor);
}

/** Tekst wyniku zrzutu z migawki (`WYNIK_BOMBY`). */
export function tekstWynikuBomby(kod, nr) {
  const n = nazwaBomby(nr);
  if (kod === WYNIK_BOMBY.POSZLA) return `${n}: ZRZUT`;
  if (kod === WYNIK_BOMBY.PRZELADOWANIE) return `${n}: PRZEŁADOWANIE`;
  if (kod === WYNIK_BOMBY.BLOKADA) return `${n}: ZABLOKOWANA (SKOK / OKRĘT ZNISZCZONY)`;
  if (kod === WYNIK_BOMBY.POZA) return `${n}: POZA ZASIĘGIEM (${Math.round((BOMBY[RODZAJE_BOMB[nr]]?.zasiegZrzutu || 0) / 1000)} TYS. J.)`;
  return `${n}: BRAK CELU`;
}

/**
 * Cel spod kursora (px CSS): okręt pod kursorem (punkt w jego ramie M — jedzie z nim) albo punkt na płaszczyźnie wysokości
 * gracza (promień nad nią — 3000 j. wzdłuż promienia). Nowy obiekt (rozkaz idzie do workera kopią).
 */
export function celBombyZKursora(ctx, mx, my) {
  const g = gracz(ctx);
  if (!g) return null;
  const r = promienEkranu(ctx.kam, mx, my, _r);
  scenaNaFizyke(ctx.u, r.o[0], r.o[1], r.o[2], _o);
  const d = r.d;
  const traf = celKursora(ctx.fiz.okrety, _o[0], _o[1], _o[2], d[0], d[1], d[2], g);
  if (traf) return { okret: traf.id, lokalny: [traf.lokalny[0], traf.lokalny[1], traf.lokalny[2]] };
  const zg = g.model.ramaM.o[2];
  let t = Math.abs(d[2]) > 1e-4 ? (zg - _o[2]) / d[2] : -1;
  if (!(t > 0)) t = 3000;
  return { punkt: [_o[0] + d[0] * t, _o[1] + d[1] * t, _o[2] + d[2] * t] };
}

function zrzuc(ctx, rodzaj, cel = null) {
  const g = gracz(ctx);
  if (!g) return false;
  const c = cel || (S.mysz.jest ? celBombyZKursora(ctx, S.mysz.x, S.mysz.y) : null);
  if (!c) { komunikat(ctx, `${nazwaBomby(BOMBY[rodzaj].nr)}: BRAK CELU (KURSOR)`, 'poza'); return false; }
  S.ostatniCel = c;
  S.zrzuty++;
  ctx.F.bomba(g.id, rodzaj, c);
  return true;
}

export const modulBomb = {
  nazwa: 'bomby',

  async start(ctx) {
    S.dzwiek = utworzDzwiekBomb(ctx, globalThis);
    S.obraz = new ObrazBomb(ctx);
    S.obraz.start();
    const fala = (v) => { if (S.obraz) S.obraz.trybFali = v; };
    fala(ctx.przelaczniki?.dodaj ? ctx.przelaczniki.dodaj({ ...PRZELACZNIK_FALI_BOMB, przyZmianie: fala }) : PRZELACZNIK_FALI_BOMB.domyslna);
    const styl = (v) => { S.obraz.trybDetonacji = v; };
    styl(ctx.przelaczniki?.dodaj ? ctx.przelaczniki.dodaj({ ...PRZELACZNIK_DETONACJI, przyZmianie: styl }) : PRZELACZNIK_DETONACJI.domyslna);
    const kamera = (v) => { S.obraz.mocKamery = v === 'brak' ? 0 : v === 'slabe' ? 0.35 : 1; };
    kamera(ctx.przelaczniki?.dodaj ? ctx.przelaczniki.dodaj({ ...PRZELACZNIK_KAMERY, przyZmianie: kamera }) : PRZELACZNIK_KAMERY.domyslna);
    ctx.impulsReaktora = (p, t, rozmiar, id, nowy) => S.obraz.impulsReaktora(p, t, rozmiar, id, nowy);
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset') { S.obraz?.poResecie(); S.dzwiek?.reset(); S.wynikNr = 0; } });
    S.gotowy = true;
  },

  akcja(id, ctx) {
    const rodzaj = AKCJA_RODZAJ[id];
    if (!rodzaj) return false;
    // w pauzie odrzucona (rozkaz czekałby w kolejce i bomba poszłaby po pauzie w cel sprzed niej) — jak salwa rakiet
    if (ctx.S.pauza) { komunikat(ctx, 'PAUZA — BOMBA NIE POSZŁA', 'poza'); return true; }
    if (!shipPowerOn(ctx.fiz.gracz)) { komunikat(ctx, 'WYRZUTNIE BEZ ZASILANIA', 'poza'); return true; }
    zrzuc(ctx, rodzaj);
    return true;
  },

  wskaznik(typ, e) {
    if (e && Number.isFinite(e.clientX)) { S.mysz.x = e.clientX; S.mysz.y = e.clientY; S.mysz.jest = true; }
    return false;
  },

  poKrokuFizyki(ctx) {
    S.dzwiek?.poKroku();
    if (!S.obraz) return;
    S.obraz.poKroku();
    // wynik zrzutu (migawka: numer, kod, rodzaj) → komunikat przy celowniku
    const L = ctx.fiz.bomby?.lustro;
    if (L && L.wynik && L.wynik[0] !== S.wynikNr) {
      S.wynikNr = L.wynik[0];
      if (L.wynik[0] > 0) komunikat(ctx, tekstWynikuBomby(L.wynik[1], L.wynik[2]), L.wynik[1] === WYNIK_BOMBY.POSZLA ? '' : 'poza');
    }
  },

  przedRenderem(ctx, t) {
    if (!S.obraz) return;
    const fiz = ctx.fiz;
    const czasObrazu = fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0);
    S.dzwiek?.klatka(t.cam, czasObrazu);
    S.obraz.przedRenderem(czasObrazu, t.dtGry > 0 ? t.alpha : 1, t.cam);
  },

  liniaHud(ctx) {
    const L = ctx.fiz?.bomby?.lustro, g = L?.gotowe;
    const st = (i) => (g && g[i] > 0 ? `${g[i].toFixed(1).replace('.', ',')} s` : 'gotowa');
    const kom = performance.now() < S.komunikat.do ? ` · ${S.komunikat.txt}` : '';
    return `5 bomba A ${st(0)} · 6 bomba P ${st(1)} · 7 Supernova ${st(BOMBY.supernova.nr)}${kom}`;
  },

  hak(ctx) {
    return {
      /** Zrzut jak klawisz 5 / 6 / 7; cel: `{ punkt }` (fizyka) / `{ okret, lokalny }` albo z kursora. */
      zrzuc: (rodzaj, cel = null) => zrzuc(ctx, rodzaj, cel),
      /** Cel spod piksela CSS (jak kursor w chwili klawisza). */
      celPod: (x, y) => celBombyZKursora(ctx, x, y),
      /** Punkt fizyki → piksel CSS kamerą ostatniej klatki (narzędzia: kursor nad celem). */
      rzut: (x, y, z) => { const e = rzutNaEkran(ctx.kam.cam, ctx.u.X + x, ctx.u.Y + y, z); return { x: e.x, y: e.y, przed: e.przed }; },
      /** Lustro: bomby w locie, przeładowanie, wynik ostatniego zrzutu. */
      stan: () => { const L = ctx.fiz.bomby?.lustro; return L ? { wLocie: L.n, aktywne: L.aktywne, gotowe: [...L.gotowe], wynik: [...L.wynik] } : null; },
      komunikat: () => (performance.now() < S.komunikat.do ? S.komunikat.txt : ''),
      stats: () => ({ zrzuty: S.zrzuty, ostatniCel: S.ostatniCel, audio: S.dzwiek?.stat ?? null, obraz: S.obraz ? { ...S.obraz.stat, wybuchyWToku: S.obraz.wybuchy.length, trybFali: S.obraz.trybFali, trybDetonacji: S.obraz.trybDetonacji } : null })
    };
  }
};
