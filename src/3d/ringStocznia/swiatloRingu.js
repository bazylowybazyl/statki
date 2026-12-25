// WSPÓLNE ŚWIATŁO RINGU 21 (etap 1 planu `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`). Materiał podaje normalną
// i miejsce, a natężenie liczą funkcje stąd — nowe źródło (odbicia, cienie) dopisuje się tutaj, nie w każdym materiale.
//   walka(N, rel, miejsce) — wybuchy, błyski luf, reflektory okrętów: siatka świateł gry (`Core3D.fx.grid`). Siatka dzieli
//                    płaszczyznę XY na słupy, a zasięg sprawdza w 3D, więc działa też na zawiniętym tarasie. `miejsce` w planie
//                    daje cień zabudowy; bez niego światło przechodzi przez domy.
//   latarnie(...)  — latarnie ulic z listy na komórkę PLANU (`lampyUlic21.js`): bufor stały, zero pracy procesora.
//   posrednie(...) — zasłonięcie nieba i światło odbite (`odbiciaRingu.js`), dla gruntu `posrednieGruntu(...)`, bramka `gi`.
// Dwa pierwsze człony mają bramkę `moc` / `lampy` (przełącznik F2 „Światło ringu”) — zmiana w biegu bez przebudowy materiału.
//
// AGENT: źródła bierze się przy TWORZENIU materiału (`swiatloRingu()`), bo ciało `Fn` buduje się dopiero przy pierwszym
// rysunku. Siatkę gry ustaw przed budową materiałów (`ustawSiatkeRingu`, klej `src/gra/stocznia/modul.js`), latarnie
// zaraz po wczytaniu planu (`ustawLatarnieRingu`), a po nich odbicia (`ustawOdbiciaRingu`). Bez nich (testy Node) człon
// jest zerem i nie wchodzi do shadera.
import * as T from 'three/webgpu';
import { If, Loop, clamp, dot, float, floor, int, length, max, mix, renderGroup, round, smoothstep, sqrt, storage, uint, uniform, vec2, vec3 } from 'three/tsl';
import { LATARNIA, SIATKA_LAMP, lampyPlanu21 } from '../../game/ringStocznia/lampyUlic21.js';
import { STROJENIE_WALKI, natezenieWalki } from '../swiatloWalki.js';
import { MIEJSC } from './cienWybuchow.js';

export { obejmijSwiatla, scisnijWalke, walkaNa } from '../swiatloWalki.js';

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
export const SWIATLO_RINGU = {
  moc: uniform(1),            // 0 — ring bez świateł walki
  lampy: uniform(1),          // 0 — elewacje bez latarni
  ...STROJENIE_WALKI,         // krzywa, ognisko, sufit farby: wspólne z planetami (`../swiatloWalki.js`)
  // Cień zabudowy: `zaslona` — siła (0: światło przechodzi przez domy), `odbita` — ile światła zostaje w cieniu z odbić.
  zaslona: wspolny(1, 'ring21WalkaZaslona'), odbita: wspolny(.32, 'ring21WalkaOdbita'),
  BLISKO: 1000, DALEKO: 1500  // [m od oka] latarnie z listy przechodzą w uśrednioną poświatę ulicy
};
const BARWA_LATARNI = [1, .6, .27];

let siatkaGry = null, latarnie = null, odbicia = null;
export function ustawSiatkeRingu(grid) { siatkaGry = grid || null; }
/** Siatka świateł gry albo null. */
export const siatkaRingu = () => siatkaGry;
/** `drogi`, `wygas` — plan miasta (`wczytajDzielnice21`); bez dróg materiały tworzone później nie mają latarni. */
export function ustawLatarnieRingu(drogi, wygas) {
  const siatka = drogi ? lampyPlanu21(drogi, wygas) : null;
  latarnie = siatka && siatka.n ? {
    lampy: storage(new T.StorageBufferAttribute(siatka.lampy, 4), 'vec4', siatka.n).toReadOnly().setName('latarnie21'),
    indeks: storage(new T.StorageBufferAttribute(siatka.indeks, 1), 'uint', siatka.indeks.length).toReadOnly().setName('latarnie21Indeks')
  } : null;
}
/** Zasłonięcie nieba i światło odbite (`odbiciaRingu`): { gi, posrednie, posrednieGruntu, wybuchy } dla materiałów tworzonych później.
 *  null — bez odbić: `gi` = 0, niebo pełne, odbicie zerowe, żadnych dodatkowych tekstur w shaderze. */
export function ustawOdbiciaRingu(o) { odbicia = o || null; }

/** Bufory latarni ustawione w tej chwili (null — plan bez dróg). Kernel odbić bierze je przy tworzeniu, jak materiał. */
export const buforyLatarni = () => latarnie;
/** Suma latarni w punkcie planu p = (s, t) na wysokości h [m], n — normalna w osiach planu. Ten sam wzór dla fasad
 *  (człon `latarnie`) i dla ścian trafianych promieniami w kernelach światła odbitego (`odbiciaRingu.js`). */
export function lampyWPunkcie(p, h, n, L = latarnie) {
  const E = float(0).toVar();
  if (!L) return E;
  const { krok, nx, ny, zasieg } = SIATKA_LAMP;
  const wiersz = floor(p.y.div(krok)).toVar(), k = floor(p.x.div(krok)).toVar();
  If(h.lessThan(zasieg + 14).and(wiersz.greaterThanEqual(0)).and(wiersz.lessThan(ny)), () => {
    const kol = k.sub(floor(k.div(nx)).mul(nx));
    const c = uint(int(wiersz).mul(nx).add(int(kol))).mul(uint(2)).toVar();
    const start = L.indeks.element(c).toVar(), end = start.add(L.indeks.element(c.add(uint(1)))).toVar();
    Loop({ start, end, type: 'uint', condition: '<', name: 'nrLatarni' }, ({ nrLatarni }) => {
      const l = L.lampy.element(L.indeks.element(nrLatarni)).toVar();
      const ds = l.x.sub(p.x).toVar();
      const d = vec3(ds.sub(round(ds.div(SIATKA_LAMP.okres)).mul(SIATKA_LAMP.okres)), l.y.sub(p.y), l.z.sub(h)).toVar();
      const dl = max(length(d), .1).toVar(), x = clamp(dl.div(zasieg), 0, 1);
      const okno = float(1).sub(x.mul(x)), q = dl.div(LATARNIA.rdzen);
      If(dl.lessThan(zasieg), () => {
        E.addAssign(l.w.mul(LATARNIA.moc).mul(okno.mul(okno)).div(q.mul(q).add(1)).mul(max(0, dot(d, n).div(dl)))
          .mul(smoothstep(LATARNIA.stozekOd, LATARNIA.stozekDo, d.z.div(dl))));
      });
    });
  });
  return E;
}

const BEZ_ODBIC = Object.freeze({
  gi: float(0),
  posrednie: () => ({ niebo: float(1), v: float(1), odbite: vec3(0), kierunek: vec3(0, 0, 1) }),
  posrednieGruntu: () => ({ niebo: float(1), v: float(1), odbite: vec3(0), kierunek: vec3(0, 0, 1) }),
  wybuchy: null
});

/** Cień zabudowy dla `natezenieWalki`: `M` — `miejsce` z materiału, `W` — mapy najsilniejszych świateł (`cienWybuchow.js`). */
function cienZabudowy(M, W) {
  const U = SWIATLO_RINGU;
  let jasne, niebo, granica;
  // Światło bliższe niż dachy stoi w tej samej ulicy: niebo nic o nim nie mówi.
  const zeStozka = (toL, dist) => mix(1, smoothstep(-.35, .05, dot(niebo, toL).sub(granica)), smoothstep(40, 160, dist));
  return {
    start() {   // widoczne niebo jako stożek: na gruncie udział v = sin², ściana widzi najwyżej pół nieba
      jasne = vec3(0).toVar(); niebo = vec3(0).toVar(); granica = float(0).toVar();
      const g = max(0, M.n.z), k = M.o.kierunek;
      niebo.assign(M.es.mul(k.x).add(M.et.mul(k.y)).add(M.Z.mul(k.z)));
      granica.assign(sqrt(max(0, M.o.v.mul(g.mul(g).sub(2)).add(1))));
    },
    swiatlo(e, toL, dist) { jasne.addAssign(e.mul(zeStozka(toL, dist))); },
    koniec({ E, calosc, punkt, moc, blysk, przyslona, padanie }) {
      const sila = U.zaslona.mul(M.gi).toVar();
      If(sila.greaterThan(.001).and(calosc.greaterThan(.004)), () => {
        sila.mulAssign(smoothstep(.004, .012, calosc));   // bez skoku na granicy zasięgu: w cieniu zostawałaby jasna obwódka
        // Światło z mapą: ten sam wzór co w pętli siatki, ze stożkiem zamienionym na cień z mapy.
        const p = M.odsun ? vec2(M.s, M.t).add(M.n.xy.mul(M.odsun)) : vec2(M.s, M.t);
        for (let k = 0; k < MIEJSC; k++) {
          const S = W.swiatlo(k), d = S.poz.sub(punkt).toVar(), dist = max(length(d), 1e-3).toVar(), x = dist.div(max(S.zasieg, 1)).toVar();
          If(dist.lessThan(S.zasieg), () => {
            const toL = d.div(dist).toVar(), x2 = x.mul(x).toVar(), okno = x2.oneMinus();
            const e = S.barwa.mul(okno.mul(okno).div(x2.mul(4).add(1))).mul(blysk(x, przyslona(d).toVar())).mul(padanie(toL)).toVar();
            // Ściana odwrócona od światła i miejsce na skraju jego zasięgu mapy nie czytają.
            If(max(e.x, max(e.y, e.z)).greaterThan(.02), () => {
              const c = W.odczyt(k, { s: p.x, t: p.y, h: M.h });
              jasne.addAssign(e.mul(c.widac.sub(zeStozka(toL, dist))).mul(c.ile));
            });
          });
        }
        jasne.assign(max(jasne, 0).mul(moc));
        E.assign(mix(E, mix(jasne, E, U.odbita), sila));
      });
    }
  };
}

export function swiatloRingu() {
  const grid = siatkaGry, L = latarnie, U = SWIATLO_RINGU, O = odbicia || BEZ_ODBIC;
  return {
    /** Światło pośrednie (etap 2): `gi` — bramka 0…1 (0 = dawne człony materiału), odczyty — `odbiciaRingu.js`. */
    gi: O.gi, posrednie: O.posrednie, posrednieGruntu: O.posrednieGruntu,
    /** N — normalna w osiach sceny, rel — punkt względem oka (`pozycjaWzglOka`). `miejsce` — cień zabudowy: { s, t, h, n, f } jak
     *  w `posrednie`, `es`, `et`, `Z` — osie planu w scenie, `o` — odczyt `posrednie`, `gi` — bramka miejsca, `odsun` — ile metrów
     *  przed powierzchnią czyta się cień (ściana domu stoi w planie co do paru metrów).
     *  Najsilniejsze światła mają mapę cienia (`cienWybuchow.js`). O reszcie decyduje stożek widocznego nieba: gasi światło
     *  nisko nad zabudową, ale nie rysuje cienia pojedynczego domu. */
    walka(N, rel, miejsce = null) {
      return natezenieWalki(grid, { N, rel, moc: U.moc, przyslona: O.gi, cien: O.wybuchy && miejsce ? cienZabudowy(miejsce, O.wybuchy) : null });
    },
    /** Miejsce w planie [m] i normalna w osiach planu (wzdłuż s, wzdłuż t, w górę); `poswiata()` — średnia ulicy z dali
     *  (funkcja: liczy się w gałęzi), `udzial` — 0…1, przy zerze listy się nie czyta. Punkt może leżeć setki metrów POD
     *  gruntem (podpory tarasu) — bez exp(−h). */
    latarnie({ s, t, h, n, odl, dzien, poswiata = null, udzial = float(1) }) {
      const E = float(0).toVar();
      if (!L) return vec3(0);
      // Za dnia latarnie są zgaszone — cała gałąź odpada.
      const noc = dzien.oneMinus().mul(U.lampy).mul(udzial).toVar();
      If(noc.greaterThan(.02).and(h.greaterThan(-4)), () => {
        const dal = smoothstep(U.BLISKO, U.DALEKO, odl).toVar();
        If(dal.lessThan(1), () => { E.assign(lampyWPunkcie(vec2(s, t), h, n, L).mul(dal.oneMinus())); });
        if (poswiata) If(dal.greaterThan(0), () => { E.addAssign(poswiata().mul(dal)); });
        E.mulAssign(noc);
      });
      return vec3(...BARWA_LATARNI).mul(E);
    }
  };
}
