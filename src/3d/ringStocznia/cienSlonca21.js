// CIENIE SŁOŃCA NA RINGU 21: spięcie mapy Słońca (`src/3d/slonce/mapaSlonca.js`) z miastem ringu.
//   const C = cienSlonca21({ orbita, alfa }); ustawMapeSlonca(C.mapa);     // PRZED materiałami miasta, jak `ustawOdbiciaRingu`
//   C.ustawMiasto({ domy, montaz, tn2, siatki });                          // gdy modele są wczytane
//   Core3D.addFxStep(C.krok); await C.wypiecz(renderer);                    // pod kurtyną, po `C.ustawOko`
//   co klatkę: C.ustawOko(x, y, z, L, { przod, piksel, wolno })
// W materiale `cienSlonca(…)` zastępuje `cienDzielnicy(…)`: te same argumenty i wynik (0 — w Słońcu, 1 — w cieniu), na końcu dochodzi
// punkt { rel, n, odl, przyGruncie, naDachu, dal }. Bez punktu albo bez mapy to dokładnie dawna funkcja.
//
// Dawny cień (marsz po planie) zostaje tam, gdzie mapa nie sięga: za ostatnim poziomem, na dachu tarasu, zanim okna się zbiorą
// i przy przełączniku „dawne”. Przejście jest płynne, bo mapa podaje wagę miejsca.
//
// WIEŻE, pałace i pierzeje z Blendera (`dal` w punkcie) są węższe od swojej działki, więc w planie stoją we własnym cieniu: dawny marsz
// oddaje ich ścianom od strony Słońca 16% światła, a promienie po trójkątach 93%. Za zasięgiem mapy ciemniałyby więc między 9 a 13 km,
// żeby 20 km od oka zmienić się w jasne bryły. Przy nowych cieniach dostają tam stały cień `dal`, bez marszu.
//
// AGENT: rzecz z DACHU tarasu (`miejscePlanu.w` < 0, w nawierzchni `goraDachu`) podaje `naDachu` — mapa zna tylko dolny arkusz i na
// dachu dałaby cień ulicy leżącej kilometr niżej.
import { Break, If, Loop, abs, clamp, cos, dot, float, int, max, mix, renderGroup, select, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { PLAN_TN as P, przekrojMiasta21, rozwiniecie21, zgiecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { mapaSlonca } from '../slonce/mapaSlonca.js';
import { cienDzielnicy, cienDzielnicyPoziom } from './cienDzielnicy.js';
import { PLAN_OKA, miejscePlanu, ustawPlanOka } from './miejscePlanu.js';
import { bibliotekaCienia21, blokiZSiatek, rzucajacy21 } from './rzucajacy21.js';

let MAPA = null;
/** Bramka „nowe” dla rzeczy bez dawnego cienia w dali; mapa liczy się jedna naraz. */
export const CIEN_NOWE = uniform(0).setName('ring21CienNowe').setGroup(renderGroup);
/** Mapa, którą biorą materiały budowane PO tym wywołaniu; null — dawny cień. */
export const ustawMapeSlonca = (m) => { MAPA = m; };

const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
/** Wartości potrzebne i w gałęzi mapy, i w dawnym marszu: do zmiennych przed pierwszą gałęzią (pułapka 29 reguły `webgpu-tsl`). */
function przygotuj({ rel, n, odl, przyGruncie = false, naDachu = null }, L, Z) {
  const wezel = typeof przyGruncie !== 'boolean', grunt = wezel ? zm(select(przyGruncie, float(1), float(0))) : null;
  return {
    punkt: { rel: zm(rel, vec3(0).toVar()), n: zm(n, vec3(0).toVar()), odl: zm(odl), przyGruncie: wezel ? grunt.greaterThan(.5) : przyGruncie },
    kat: zm(dot(L, Z)), dach: naDachu ? zm(select(naDachu, float(1), float(0))) : null, nowy: zm(float(0)), waga: zm(float(0))
  };
}
function zMapy(q, kiedy) {
  If(q.dach ? kiedy.and(q.dach.lessThan(.5)) : kiedy, () => {
    const { v, waga } = MAPA.widocznosc(q.punkt);
    q.nowy.assign(v.oneMinus().mul(smoothstep(-.03, .12, q.kat))); q.waga.assign(waga);   // o zmierzchu gaśnie razem z dawnym
  });
}

/** Zamiennik `cienDzielnicy`. Wołać na najwyższym poziomie `colorNode`, nie w gałęzi: dawny marsz liczy pochodne ekranowe. */
export function cienSlonca(mapa, uv, L, X, Y, Z, h, blisko, kiedy, poza = 0, punkt = null) {
  if (!MAPA || !punkt) return cienDzielnicy(mapa, uv, L, X, Y, Z, h, blisko, kiedy, poza);
  const q = przygotuj(punkt, L, Z), teraz = zm(select(kiedy, float(1), float(0))).greaterThan(.5);
  zMapy(q, teraz);
  if (punkt.dal === undefined) return mix(cienDzielnicy(mapa, uv, L, X, Y, Z, h, blisko, teraz.and(q.waga.lessThan(.997)), poza), q.nowy, q.waga);
  const bezPlanu = zm(q.dach ? CIEN_NOWE.mul(q.dach.oneMinus()) : CIEN_NOWE), dawny = cienDzielnicy(mapa, uv, L, X, Y, Z, h, blisko, teraz.and(bezPlanu.lessThan(.5)), poza);
  const wDali = select(teraz, smoothstep(-.03, .12, q.kat).mul(punkt.dal), float(poza));
  return mix(mix(dawny, wDali, bezPlanu), q.nowy, q.waga);
}
/** Zamiennik `cienDzielnicyPoziom` dla wierzchołka (dalekie bryły); może stać w gałęzi. */
export function cienSloncaPoziom(mapa, miejsce, L, X, Y, Z, poziom = 0, punkt = null) {
  if (!MAPA || !punkt) return cienDzielnicyPoziom(mapa, miejsce, L, X, Y, Z, poziom);
  const q = przygotuj(punkt, L, Z), wynik = zm(float(0));
  zMapy(q, q.waga.lessThan(.5));
  If(q.waga.lessThan(.997), () => { wynik.assign(cienDzielnicyPoziom(mapa, miejsce, L, X, Y, Z, poziom)); });
  return mix(wynik, q.nowy, q.waga);
}

const NA_METR = Math.PI / 2 / P.dlugoscLuku, BRAK_GRUNTU = -1e6, KROKOW = 20;
/**
 * Dolny arkusz miasta na promieniu punktu `p0` (oś w = 0): położenie wzdłuż promienia. Start z poziomu ulic, dalej do zera wysokości
 * nad gruntem z `miejscePlanu`. Na płaskim mieście trafia od razu, na łuku i ścianie tarasu po kilku krokach.
 *
 * Miejsca nad gruntem tworzą w przekroju bryłę wypukłą, więc wysokość wzdłuż promienia rośnie coraz wolniej i krok wzdłuż stycznej albo
 * siecznej nigdy nie przeskakuje pierwszego przecięcia od dołu. Pierwszy krok bierze styczną z przekroju, następne sieczną: ona widzi
 * też pochylenie gruntu wzdłuż ringu w pasach zmiany zgięcia, którego przekrój nie zna. Nachylenia nie wolno sztucznie podnosić, bo na
 * ścianie, na którą Słońce pada płasko (poniżej 6°), krok jest wtedy kilka razy za krótki i promień zostaje bez gruntu. Gdy sieczna nie
 * rośnie (pas zmiany zgięcia), krok ma długość samej wysokości, czyli odległości od gruntu: tyle na pewno nie przeskoczy przecięcia.
 *
 * Promień, który dolnego arkusza nie przecina (wychodzi nad dach tarasu albo mija ścianę), dostaje `BRAK_GRUNTU`: nic nie rzuca na nim cienia.
 */
export const grunt21 = (p0, L) => {
  const w = zm(float(P.poziom).sub(PLAN_OKA.rama.y).sub(p0.z).div(max(.05, L.z))), h = zm(float(0)), nachylenie = zm(float(1)), w0 = zm(float(0)), h0 = zm(float(0)), jest = zm(float(0));
  Loop({ start: int(0), end: int(KROKOW), type: 'int', condition: '<', name: 'krok' }, ({ krok }) => {
    const q = miejscePlanu(p0.add(L.mul(w))).toVar();
    h.assign(q.z);
    If(q.w.lessThan(-.5), () => { Break(); });                                       // nad dachem tarasu
    If(abs(h).lessThan(.05), () => { jest.assign(1); Break(); });
    If(krok.equal(int(0)), () => {
      const fi = zm(clamp(q.y.sub(P.zalom), 0, P.dlugoscLuku).mul(max(q.w, 0)).mul(NA_METR));
      nachylenie.assign(L.z.mul(cos(fi)).add(dot(L.xy, PLAN_OKA.oko.xy).mul(sin(fi))));
    }).Else(() => { nachylenie.assign(h.sub(h0).div(w.sub(w0))); });
    w0.assign(w); h0.assign(h);
    w.subAssign(h.div(select(nachylenie.greaterThan(.005), nachylenie, 1)));
  });
  return select(jest.greaterThan(.5), w, float(BRAK_GRUNTU));
};

/** Promień kątowy Słońca widzianego z miejsca (x, y) sceny; `SUN` — wpis układu (y w dół). */
export const alfaSlonca = (SUN, x, y) => SUN.r / Math.sqrt((SUN.x - x) ** 2 + (-SUN.y - y) ** 2);

const DALEKO = 14000, NA_LUKU = 16;
// Przekrój miasta: płaska część i ściana są proste, dzieli się tylko łuk (błąd wysokości do 3 m).
const WEZLY = Float64Array.from([0, ...Array.from({ length: NA_LUKU + 1 }, (_, k) => P.zalom + P.dlugoscLuku * k / NA_LUKU), P.W]);
/** Oko w przekroju miasta: `wysokosc` — odległość od dolnego arkusza, `droga` — ile metrów wzdłuż (dy, dz) do niego (najwyżej `DALEKO`). */
export function okoNadMiastem(u, s, bok, z, dy, dz, out) {
  const f = zgiecie21(u, s), q = okoNadMiastem.q;
  let naj = Infinity, droga = DALEKO, y0 = 0, z0 = 0;
  for (let k = 0; k < WEZLY.length; k++) {
    przekrojMiasta21(q, f, WEZLY[k]);
    const y1 = q.y - bok, z1 = q.z - z;
    if (k) {
      const ey = y1 - y0, ez = z1 - z0, a = Math.min(1, Math.max(0, -(y0 * ey + z0 * ez) / (ey * ey + ez * ez))), y = y0 + a * ey, w = z0 + a * ez;
      naj = Math.min(naj, Math.sqrt(y * y + w * w));
      const m = dy * ez - dz * ey, t = (y0 * ez - z0 * ey) / m, b = (y0 * dz - z0 * dy) / m;   // promień widoku i odcinek przekroju
      if (m !== 0 && t > 0 && t < droga && b >= 0 && b <= 1) droga = t;
    }
    y0 = y1; z0 = z1;
  }
  out.wysokosc = naj; out.droga = droga;
  return out;
}
okoNadMiastem.q = {};

/** `alfa` — promień kątowy Słońca (`alfaSlonca`), stały dla ringu. Tekstury i odczyt istnieją od razu, treść przychodzi z `wypiecz`. */
export function cienSlonca21({ orbita, alfa, u = rozwiniecie21(orbita), nastawy }) {
  const mapa = mapaSlonca({ alfa, nazwa: 'Terra Nova / cień Słońca', nastawy }), krok = mapa.krok;
  const oko = { wysokosc: 0, droga: 0 }, warunki = { wolno: true, wysokosc: 0, x: 0, y: 0, z: 0, piksel: 0 };
  let montaz = null, rewizja = 0, gotowe = false, nowe = true, rzucajace = null;
  krok.name = 'ring 21: cienie Słońca';
  krok.czynny = false;
  // Wyjątek w kroku zamyka mapę (`mapa.gotowa`), a niskie Słońce ją wyłącza: wieże w dali wracają wtedy do dawnego cienia razem z resztą.
  const brama = () => { krok.czynny = gotowe && nowe && mapa.gotowa; CIEN_NOWE.value = krok.czynny && !mapa.okna.nisko ? 1 : 0; };
  return {
    mapa, krok, alfa,
    get rzucajace() { return rzucajace; },
    /** `domy` — działki planu (`wczytajDzielnice21`), `montaz` — rejestr adresów, `tn2` — wypiek domów, `siatki` — siatki ringu z dużymi
     *  budynkami (albo gotowe `bloki`: numer bryły → [daleki, pełny]). */
    ustawMiasto({ domy, montaz: m = null, tn2, siatki, bloki = blokiZSiatek(siatki) }) {
      montaz = m; rewizja = m?.rewizja ?? 0;
      rzucajace = rzucajacy21({ domy, orbita, u, montaz: m, biblioteka: bibliotekaCienia21(tn2, bloki) });
      mapa.ustawRzucajace(Object.assign(rzucajace, { grunt: grunt21 }));
    },
    /** Raz na klatkę, przed `Core3D.fx`: oko względem środka ringu [m, double], L — kierunek do Słońca { x, y, z }, `przod` — kierunek
     *  widoku [x, y, z], `piksel` — kąt piksela [rad], `wolno` — czy klatka ma miejsce na kawałek mapy (bool albo funkcja). Bez argumentów: ring niewidoczny. */
    ustawOko(x, y, z, L, { przod = null, piksel = 0, wolno = true } = {}) {
      if (L === undefined) { mapa.ustawOko(); return; }
      brama();
      if (montaz && montaz.rewizja !== rewizja) { rewizja = montaz.rewizja; mapa.uniewaznij(); }   // odłączony budynek zabiera swój cień
      const R = Math.sqrt(x * x + y * y), c = x / R, s = y / R, W = warunki;
      const px = przod ? przod[0] : 0, py = przod ? przod[1] : 0, pz = przod ? przod[2] : 0;
      okoNadMiastem(u, (orbita.kat - Math.atan2(y, x)) * orbita.r, R - orbita.r, z, px * c + py * s, pz, oko);
      W.wolno = wolno; W.wysokosc = oko.wysokosc; W.piksel = piksel;
      W.x = px * oko.droga; W.y = py * oko.droga; W.z = pz * oko.droga;
      ustawPlanOka(x, y, z, orbita, u);   // to samo oko biorą kernele (`grunt21`)
      mapa.ustawOko(x, y, z, L, W);
    },
    /** Pod kurtyną, po `ustawMiasto` i `ustawOko`: pipeline'y i całe okna. Dopiero potem materiały czytają mapę. */
    async wypiecz(renderer) {
      gotowe = false; brama();
      await mapa.przygotuj(renderer);
      const w = await mapa.zbierz(renderer);
      gotowe = true; brama();
      return w;
    },
    /** Przełącznik F2: nowe albo dawne cienie. „Dawne” zatrzymuje pracę karty. */
    ustawNowe(v) { nowe = v; brama(); },
    get gotowe() { return gotowe && mapa.gotowa; },
    dispose() { if (MAPA === mapa) MAPA = null; gotowe = false; brama(); mapa.dispose(); }
  };
}
