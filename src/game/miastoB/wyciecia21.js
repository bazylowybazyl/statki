// PALMA NOVA W RINGU: CZEGO Z DAWNEGO MIASTA NIE MA (czyste). Jedno miejsce, które pytają listy ringu, tak jak o przerwę na tor
// (`src/game/tor21/przerwa21.js`). Bez miasta rozrywki `orbita.miastoB` nie istnieje, każde pytanie kończy się na jednym porównaniu,
// a ring jest bit w bit taki jak bez tego pliku (test `tests/miastoBWyciecia.test.mjs`).
//
//   domy, wieże, parki, ulice, auta, ekspres i pasaż   → `wPorcie21` (dzielnice21.js) woła `usuwa(luk, t, r)`
//   żebra, pasaż i ogrody przy krawędzi tarasu         → `montaz.obecny` (orbita21.js) woła `bezMiejsca(id)`
//   płyta tarasu                                       → `nawierzchnia21.js` woła `pasPlyty(…)`
//   kadłub ringu                                       → `src/3d/miastoB/kadlubUjscia.js`
import { PRZESLA_PASA, PRZESLA_UJSCIA } from './uklad.js';

const ZAPAS = 24;
/** Z takim promieniem listy ringu pytają o pałac przy bulwarze (`metropolia21.js`, `rzucajacy21.js`, `ukladCiagow.js`). */
const PROMIEN_PALACU = 905;
/** Pola przęsła w montażu (`POLA` w orbita21.js): żebra od strony miasta, pasaż, cztery ogrody. */
const ZEBRO_A = 1, ZEBRO_B = 3, PASAZ = 4, OGRODY = 8, OGRODY_DO = 12;
/** Ogród za ramą bastionu wschodniego (przęsło 1011) i dalej stoi jak na reszcie ringu. */
const OGROD_ZA_BASTIONEM = OGRODY + 2;

/** Włącza albo zdejmuje (`null`) miasto. Wołać po `planOrbity21` i przerwie toru, przed budową kadłuba i list miasta. */
export function ustawMiastoB(orbita, uklad, { bastiony = false } = {}) {
  if (!uklad) { delete orbita.miastoB; return orbita; }
  const { granica: G, s0, pas, dane: { zapadlisko: Z } } = uklad, obwod = orbita.obwod, [u0, u1] = PRZESLA_UJSCIA, [p0, p1] = PRZESLA_PASA;
  const wOkolicy = (luk) => { const d = luk - s0 - uklad.X0; return d - obwod * Math.round(d / obwod) + uklad.X0; };
  const X_MIN = -9000, X_MAX = 47000, pasy = new Map();
  /**
   * Czy cały płat leży co najmniej 12 m w głębi miasta. Pole odległości ma pochyłość 1, więc jedna próbka w środku rozstrzyga o wszystkim w
   * promieniu, który oddaje; reszta dzieli się na ćwiartki. Same rogi nie wystarczały: cypel pałacu między nimi zostawał bez płyty.
   */
  const calyWSrodku = (xa, xb, t0, t1, glebokosc) => {
    const a = (xb - xa) / 2, b = (t1 - t0) / 2, d = G.odleglosc(xa + a, Math.max(t0 + b, 1)), r = Math.sqrt(a * a + b * b);
    if (d > -12) return false;
    if (-d >= r + 12 || glebokosc > 5) return true;
    return calyWSrodku(xa, xa + a, t0, t0 + b, glebokosc + 1) && calyWSrodku(xa + a, xb, t0, t0 + b, glebokosc + 1) && calyWSrodku(xa, xa + a, t0 + b, t1, glebokosc + 1) && calyWSrodku(xa + a, xb, t0 + b, t1, glebokosc + 1);
  };
  orbita.miastoB = {
    uklad, bastiony,
    /** Czy rzecz ze środkiem w (luk, t) i promieniem `r` znika. t ≤ 0 — pas przy kanale: pasaż, torowisko, dojazd do dworców. */
    usuwa(luk, t, r = 0) {
      const x = wOkolicy(luk);
      if (x < X_MIN || x > X_MAX) return false;
      return t <= 0 ? x + r > pas[0] && x - r < pas[1] : r === PROMIEN_PALACU ? G.usuwaPalac(x, t) : G.usuwa(x, t, r);
    },
    /** Adres przęsła z montażu, pod którym nic nie stoi. Sąsiednie przęsła ujścia tracą żebro, które wchodzi w otwór, a z bastionem oba. */
    bezMiejsca(id) {
      const k = id >> 4, pole = id & 15;
      if (k < p0 || k >= p1) return false;
      if (pole === PASAZ || (pole >= OGRODY && pole < OGRODY_DO)) return k !== p1 - 1 || pole < OGROD_ZA_BASTIONEM;
      if (pole !== ZEBRO_A && pole !== ZEBRO_B) return false;
      return (k >= u0 && k < u1) || (k === u0 - 1 && (bastiony || pole === ZEBRO_B)) || (k === u1 && (bastiony || pole === ZEBRO_A));
    },
    /** Przycięty model pasażu w przęśle `i` (`src/3d/miastoB/pasazPrzyB.js`): przód przy lagunie, odcinek za bastionem albo nic. */
    pasaz(i) {
      const k = i - orbita.liczba * Math.floor(i / orbita.liczba);
      return k >= p0 && k < u0 - 1 ? 'Pasaz-Brzeg' : k === p1 - 1 ? 'Pasaz-Bastion' : null;
    },
    /**
     * Czy płat płyty tarasu między łukami a…b i rzędami t0…t1 zakrywa grunt miasta. Płat przecięty granicą zostaje: leży pod gruntem.
     * Płat, który dotyka Zapadliska, znika zawsze.
     */
    bezPlyty(a, b, t0, t1) {
      const xa = wOkolicy(a), xb = xa + (b - a);
      if (xb < X_MIN || xa > X_MAX) return false;
      if (xb > Z.x - Z.a - ZAPAS && xa < Z.x + Z.a + ZAPAS && t0 < Z.g + Z.b + ZAPAS) {
        // najbliższy środkowi elipsy punkt płata
        const x = Math.min(Math.max(Z.x, xa), xb);
        if (uklad.promienZapadu(x, t0) < 1.02) return true;
      }
      return calyWSrodku(xa, xb, t0, t1, 0);
    },
    /**
     * Cały pas płyty między dwoma wierszami siatki tarasu: 1 w kolumnie, której płat znika. `t` — rzędy kolumn (NaN — to nie grunt).
     * Wiersze mają bezwzględne klucze, więc pas liczy się raz i czeka w pamięci: zmiana sektora przepisuje te same.
     */
    pasPlyty(k0, k1, a, b, t) {
      const klucz = k0 * 4096 + (k1 - k0);
      let w = pasy.get(klucz);
      if (w) return w;
      if (pasy.size > 6000) pasy.clear();
      w = new Uint8Array(t.length);
      for (let k = 0; k + 1 < t.length; k++) if (t[k + 1] > t[k] && this.bezPlyty(a, b, t[k], t[k + 1])) w[k] = 1;
      pasy.set(klucz, w);
      return w;
    }
  };
  return orbita;
}

/** Czy rzecz ze środkiem w (luk, t) i promieniem `r` ustąpiła miastu rozrywki. */
export const wMiescieB = (o, luk, t, r = 0) => (o.miastoB ? o.miastoB.usuwa(luk, t, r) : false);
