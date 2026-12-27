// ============================================================
// NOWA GRA — NAKŁADKA 2D INTERFEJSU (kanwa nad obrazem 3D, pod pasem walki), co klatkę: znaki okrętów, cel namierzony, skan X,
// nazwy planet i cel podróży, celownik. Każdy znak rzutuje punkt Z WYSOKOŚCIĄ kamerą gry (`widok.js`).
//
// Tu jest tylko KOLEJNOŚĆ i wspólny układ napisów (`ukladNapisow.js`); rysują: `znakiSwiata.js`, `celownik.js`,
// `skanSwiata.js`, `cialaSwiata.js`, `falaPlanety.js`, `polkule.js`, superbronie (`src/gra/walka/superbronie.js`). Pierwszeństwo miejsca: pas i panele →
// celownik → opis celu → podpisy planet → podpisy po skanie. Bez ramek i bez przygaszania obrazu gry.
//
// „POZA ZASIĘGIEM” = pocisk nie doleci do KADŁUBA celu: odległość środek–środek − promień celu > zasięg broni w ręce
// (największy; po mnożniku modułu walki); bez celu pod kursorem — odległość do punktu celowania.
// ============================================================
import { B } from './barwy.js';
import { szerTekstu, tekst, ustawEkran, utworzEkran } from './rysik.js';
import { utworzUkladNapisow } from './ukladNapisow.js';
import { utworzZnaki } from './znakiSwiata.js';
import { utworzCelownik } from './celownik.js';
import { utworzSkanSwiata } from './skanSwiata.js';
import { falaNaGlobie, miejscaNaGlobie } from './falaPlanety.js';
import { utworzPolkule } from './polkule.js';
import { rysujCzujkePlanety } from './czujkaPlanety.js';
import { utworzCiala } from './cialaSwiata.js';
import { utworzHudHiperu } from '../naped/hudHiperu.js';

const PUSTE = Object.freeze([]);
const promienCelu = (e) => 0.5 * Math.max(e.dlugosc || 0, e.szerokosc || 0);
const ZDANIA = new Map();
/** Komunikaty modułu walki są pisane wersalikami — nad polem walki idą zwykłym zdaniem. */
export function zdanie(txt) {
  let t = ZDANIA.get(txt);
  if (t === undefined) {
    t = txt === txt.toUpperCase() ? txt[0] + txt.slice(1).toLowerCase().replace(/\bf(\d)/g, 'F$1').replace(/ · /g, ', ') : txt.replace(/ · /g, ', ');
    if (ZDANIA.size > 400) ZDANIA.clear(); ZDANIA.set(txt, t);
  }
  return t;
}

export function utworzNakladke(kanwa) {
  const rysujHiper = utworzHudHiperu();
  const g = kanwa.getContext('2d'), E = utworzEkran(), uklad = utworzUkladNapisow(), znaki = utworzZnaki(), celownik = utworzCelownik(), skan = utworzSkanSwiata(), ciala = utworzCiala();
  const _q = { x: 0, y: 0, depth: 1 }, _cel = { x: 0, y: 0, r: 0, krawedz: false }, _cp = { x: 0, y: 0 }, _pam = { k: 0 }, _pam2 = { k: 0 };
  const O = { x: 0, y: 0, odl: 0, poza: false, zimny: false, auto: false, bronie: PUSTE, n: 0, zasieg: NaN, tarcza: 0, kadlub: 0, dt: 0 };
  let czysta = false;
  const N = {
    kanwa, ekran: E, uklad, znaki, skan, celownik, polkule: utworzPolkule(),
    /** Okręt pod kursorem w tej klatce (LPM w trybie namierzania i T biorą go wprost z rzutu) albo null. */
    nad: null,
    stat: { znaki: 0, skan: 0, miejsca: 0, celNaEkranie: false, celPx: null, celownik: false, celownikPx: null, cialo: null, malych: 0, rysMs: 0, pozaZasiegiem: false, napisow: 0, pominietych: 0,
      wskazane: 0, pozaKadrem: 0, namierzanie: false, komunikat: '' },
    /** Prostokąty napisów ostatniej klatki (narzędzia; kopia). */
    napisy: () => uklad.lista(),
    rozmiar(w, h, d = 1) {
      ustawEkran(E, w, h, d);
      const bw = Math.round(w * E.dpr), bh = Math.round(h * E.dpr);
      if (kanwa.width !== bw || kanwa.height !== bh) { kanwa.width = bw; kanwa.height = bh; }
    },
    /**
     * s = { widok, swiat, cel (encja namierzona), czas (czas gry), dt (s klatki), mysz { x, y, nad }, pas (stan pasa), hud (wysokość pasa [px]), strefy, ciala, cele (obraz celów
     *   walki), punkt (punkt celowania, scena [3] albo null), zimny (broń zablokowana), auto, superbron, kamera, orbita (skan planety),
     *   hiper (migawka napędu), poczatek (układ fizyki), zStartu }.
     */
    rysuj(s) {
      const t0 = performance.now(), v = s.widok, sw = s.swiat, gr = sw.gracz, S = N.stat;
      if (!gr) { if (!czysta) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, kanwa.width, kanwa.height); czysta = true; } return; }
      czysta = false; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, kanwa.width, kanwa.height); g.setTransform(E.dpr, 0, 0, E.dpr, 0, 0); g._skala = E.dpr;
      const cel = s.cel && !s.cel.dead ? s.cel : null, st = s.pas;
      uklad.zacznij(E.W, E.H, s.strefy); skan.krok(s.czas);
      znaki.zbierz(E, v, gr, sw.npcs, cel, s.hud);
      if (s.cele && s.cele.n) znaki.numeruj(s.cele.ids, s.cele.n); else znaki.stat.wskazane = 0;
      N.nad = s.mysz.nad ? znaki.pod(s.mysz.x, s.mysz.y) : null;

      // plan: celownik i opis celu zajmują miejsce, zanim cokolwiek się narysuje
      const jest = !s.orbita?.czujka && !s.orbita?.nad && planCelownika(s, gr, v, st);
      const zas = st.zasiegReki, odlCelu = cel ? odl(gr, cel) - promienCelu(cel) : 0, celPoza = !!cel && !s.zimny && zas > 0 && odlCelu > zas;
      if (jest) {
        if (N.nad) O.poza = !s.zimny && zas > 0 && odl(gr, N.nad) - promienCelu(N.nad) > zas;
        const P = celownik.uloz(g, E, O, s.orbita ? N.polkule.strefa : null);
        uklad.zajmij(P.x0, P.y0, P.x1, P.y1, '◎ celownik');
      }
      const SB = !jest && s.superbron?.wybor && s.mysz.nad ? s.superbron.uloz(s.mysz, E.W, E.u) : null;
      if (SB) uklad.zajmij(SB.x0, SB.y0, SB.x1, SB.y1, '◎ superbroń');
      znaki.planCelu(g, uklad, cel, s.dt, celPoza, jest ? O : SB ? s.mysz : null, SB || celownik.pole);

      znaki.zajmijZnaki(uklad);
      if (s.orbita?.czujka) {
        const { cx, cy } = s.orbita, r = 200 * E.u;
        uklad.zajmij(cx - r, cy - r, cx + r, cy + r, 'Czujka planety');
      }
      if (s.orbita?.alfa) falaNaGlobie(g, E, v, s.orbita);
      skan.rysuj(g, E, v, s.czas);
      rysujHiper(g, E, uklad, s);
      if (s.ciala) ciala.rysuj(g, E, uklad, s.ciala, s.mysz, s.hud);
      S.miejsca = s.orbita ? miejscaNaGlobie(g, E, uklad, s.orbita) : 0;
      if (s.orbita?.alfa) N.polkule.rysuj(g, E, s.orbita);
      znaki.rysuj(g, uklad, N.nad, skan, jest ? celownik.pole : SB);
      if (sw.maszyny && sw.maszyny.length) znaki.maszyny(g, v, sw.maszyny, uklad);
      if (s.orbita) rysujCzujkePlanety(g, E, s.orbita);

      S.celownik = false; S.celownikPx = null;
      if (s.superbron?.wybor) S.celownik = !!s.mysz.nad; else if (jest) { celownik.rysuj(g, E, O); S.celownik = true; _cp.x = O.x; _cp.y = O.y; S.celownikPx = _cp; }
      if (s.superbron) s.superbron.rysuj(g, s.kamera, s.mysz, E.u, jest ? celownik.pole : null);
      podKursorem(s, jest);

      S.skan = skan.count; S.znaki = znaki.stat.znakow; S.pozaKadrem = znaki.stat.poza; S.wskazane = znaki.stat.wskazane; S.cialo = s.ciala ? ciala.cialo : null; S.malych = ciala.malych;
      S.pozaZasiegiem = jest ? O.poza : celPoza; S.napisow = uklad.ile; S.pominietych = uklad.pominietych;
      const jestCel = znaki.celNa(_cel); S.celNaEkranie = jestCel && !_cel.krawedz; S.celPx = jestCel ? _cel : null;
      S.rysMs = performance.now() - t0;
    }
  };
  const odl = (a, b) => { const x = b.x - a.x, y = b.y - a.y, z = (b.z || 0) - (a.z || 0); return Math.sqrt(x * x + y * y + z * z); };

  function planCelownika(s, gr, v, st) {
    const P = s.punkt; if (!P || !s.mysz.nad || s.superbron?.wybor || st.zniszczony) return false;
    v.projectScene(P[0], P[1], P[2], _q); if (!(_q.depth > 0)) return false;
    const x = P[0] - gr.x, y = P[1] + gr.y, z = P[2] - (gr.z || 0);
    O.x = _q.x; O.y = _q.y; O.odl = Math.sqrt(x * x + y * y + z * z); O.zimny = !!s.zimny; O.auto = !!s.auto; O.bronie = st.wRece; O.n = st.wRece.length; O.zasieg = st.zasiegReki;
    O.poza = !O.zimny && st.zasiegReki > 0 && O.odl > st.zasiegReki; O.tarcza = st.tarczaMax > 0 ? st.tarcza : -1; O.kadlub = st.kadlub; O.dt = s.dt;
    return true;
  }
  /** Pod celownikiem: podpowiedź trybu namierzania i komunikat walki (salwa, przełączenie grupy, odmowa). */
  function podKursorem(s, jest) {
    const Q = s.cele, u = E.u; N.stat.namierzanie = !!Q?.namierzanie; N.stat.komunikat = Q?.komunikat || '';
    if (!Q || !s.mysz.nad) return;
    let y = (jest ? Math.max(O.y + 44 * u, celownik.pole.y1 + 10 * u) : s.mysz.y + 44 * u); const x = jest ? O.x : s.mysz.x;
    if (Q.namierzanie) y = wiersz('Lewy przycisk: wskaż albo zdejmij cel', x, y, B.kosc, _pam);
    if (Q.komunikat) wiersz(zdanie(Q.komunikat), x, y, Q.komunikatKolor === 'poza' ? B.plomien : B.kosc, _pam2);
  }
  function wiersz(txt, x, y, barwa, pam) {
    const px = 16 * E.u, w = szerTekstu(g, txt, px) + 4, q = uklad.umiesc(w, px * 1.2, x, y, 'center', 1, 3, pam, txt);
    if (q) tekst(g, txt, q.x + 2, q.y + px * 0.34, px, barwa, 600, 'left', 2.6 * E.u, 5 * E.u);
    return (q ? q.y : y) + px * 1.3;
  }
  return N;
}
/** px środka encji w kamerze ostatniej klatki (narzędzia i testy). */
export function rzutEncji(widok, e, out = { x: 0, y: 0, depth: 1 }) { return widok.project(e.x, e.y, out, e.z || 0); }
