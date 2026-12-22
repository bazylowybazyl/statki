// WSPÓLNE ŚWIATŁO RINGU 21 (etap 1 planu `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`). Materiał podaje normalną
// i miejsce, a natężenie liczą funkcje stąd — nowe źródło (odbicia, cienie) dopisuje się tutaj, nie w każdym materiale.
//   walka(N, rel)  — wybuchy, błyski luf, reflektory okrętów: siatka świateł gry (`Core3D.fx.grid`). Siatka dzieli
//                    płaszczyznę XY na słupy, a zasięg sprawdza w 3D, więc działa też na zawiniętym tarasie.
//   latarnie(...)  — latarnie ulic z listy na komórkę PLANU (`lampyUlic21.js`): bufor stały, zero pracy procesora.
//   posrednie(...) — zasłonięcie nieba i światło odbite (`odbiciaRingu.js`), dla gruntu `posrednieGruntu(...)`, bramka `gi`.
// Dwa pierwsze człony mają bramkę `moc` / `lampy` (przełącznik F2 „Światło ringu”) — zmiana w biegu bez przebudowy materiału.
//
// AGENT: źródła bierze się przy TWORZENIU materiału (`swiatloRingu()`), bo ciało `Fn` buduje się dopiero przy pierwszym
// rysunku. Siatkę gry ustaw przed budową materiałów (`ustawSiatkeRingu`, klej `src/gra/stocznia/modul.js`), latarnie
// zaraz po wczytaniu planu (`ustawLatarnieRingu`), a po nich odbicia (`ustawOdbiciaRingu`). Bez nich (testy Node) człon
// jest zerem i nie wchodzi do shadera.
import * as T from 'three/webgpu';
import { If, Loop, clamp, dot, float, floor, int, length, max, pow, renderGroup, round, smoothstep, step, storage, uint, uniform, vec2, vec3 } from 'three/tsl';
import { LATARNIA, SIATKA_LAMP, lampyPlanu21 } from '../../game/ringStocznia/lampyUlic21.js';
import { GAS_LIGHT_OWNER_BASE } from '../gas/gasVolume.js';

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
export const SWIATLO_RINGU = {
  moc: uniform(1),            // 0 — ring bez świateł walki
  lampy: uniform(1),          // 0 — elewacje bez latarni
  WALKA: .38,                 // jednostki siatki gry (materiały okrętów dzielą przez π) → natężenie materiałów ringu
  // Krzywa `scisnijWalke` i skupienie plamy. Siatka gry daje płaski środek: `ognisko` podnosi natężenie blisko źródła
  // (w `rdzen` zasięgu), dalej światło zostaje, jakie było. Reflektorów i lamp okrętów (mają właściciela) nie skupia.
  prog: wspolny(.8, 'ring21WalkaProg'), scisk: wspolny(.55, 'ring21WalkaScisk'), barwa: wspolny(.9, 'ring21WalkaBarwa'),
  ognisko: wspolny(6, 'ring21WalkaOgnisko'), rdzen: wspolny(.12, 'ring21WalkaRdzen'),
  BLISKO: 1000, DALEKO: 1500  // [m od oka] latarnie z listy przechodzą w uśrednioną poświatę ulicy
};
const BARWA_LATARNI = [1, .6, .27];

let siatkaGry = null, pudlo = null, latarnie = null, odbicia = null;
export function ustawSiatkeRingu(grid) {
  siatkaGry = grid || null;
  pudlo = grid ? ramkaSwiatel(grid) : null;
}
/** Prostopadłościan wszystkich świateł klatki [układ lokalny siatki], raz na render. Komórka siatki to słup w pionie:
 *  bez ramki miasto kilometr pod okrętem przeglądało wszystkie jego lampy (+0,65 ms karty w `CENTRUM`). */
export function obejmijSwiatla(grid, a, b) {
  a.set(1, 1, 1); b.set(-1, -1, -1);
  const L = grid.lights;
  for (let i = 0; i < grid.count; i++) {
    const o = i * 16, x = L[o], y = L[o + 1], z = L[o + 2], r = L[o + 3];
    if (i === 0) { a.set(x - r, y - r, z - r); b.set(x + r, y + r, z + r); continue; }
    if (x - r < a.x) a.x = x - r; if (y - r < a.y) a.y = y - r; if (z - r < a.z) a.z = z - r;
    if (x + r > b.x) b.x = x + r; if (y + r > b.y) b.y = y + r; if (z + r > b.z) b.z = z + r;
  }
}
function ramkaSwiatel(grid) {
  const od = uniform(new T.Vector3(1, 1, 1)).setName('ring21SwiatlaOd').setGroup(renderGroup);
  const po = uniform(new T.Vector3(-1, -1, -1)).setName('ring21SwiatlaDo').setGroup(renderGroup);
  od.onRenderUpdate(() => { obejmijSwiatla(grid, od.value, po.value); });
  po.onRenderUpdate(() => { obejmijSwiatla(grid, od.value, po.value); });
  return { od, po };
}
/** `drogi`, `wygas` — plan miasta (`wczytajDzielnice21`); bez dróg materiały tworzone później nie mają latarni. */
export function ustawLatarnieRingu(drogi, wygas) {
  const siatka = drogi ? lampyPlanu21(drogi, wygas) : null;
  latarnie = siatka && siatka.n ? {
    lampy: storage(new T.StorageBufferAttribute(siatka.lampy, 4), 'vec4', siatka.n).toReadOnly().setName('latarnie21'),
    indeks: storage(new T.StorageBufferAttribute(siatka.indeks, 1), 'uint', siatka.indeks.length).toReadOnly().setName('latarnie21Indeks')
  } : null;
}
/** Zasłonięcie nieba i światło odbite (`odbiciaRingu`): { gi, posrednie, posrednieGruntu } dla materiałów tworzonych później.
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

/** Moce świateł gry idą od 1 (błysk lekkiego działa) przez 6–26 (rakieta, Hexlance, Gungnir) do 90–120 (bomby, reaktor).
 *  Liniowo już Gungnir wybielał całą dzielnicę, więc powyżej `prog` natężenie rośnie potęgą 1 − `scisk`. Ściska się cały
 *  wektor, a `barwa` dosyca go tyle, ile zjada krzywa tonów gry. */
export function scisnijWalke(E) {
  const U = SWIATLO_RINGU, m = max(E.x, max(E.y, E.z)).toVar(), s = m.div(pow(m.div(U.prog).add(1), U.scisk)).toVar();
  return pow(max(E.div(max(m, 1e-4)), 1e-4), vec3(s.div(s.add(1)).mul(U.barwa).add(1))).mul(s);
}

const BEZ_ODBIC = Object.freeze({
  gi: float(0),
  posrednie: () => ({ niebo: float(1), v: float(1), odbite: vec3(0), kierunek: vec3(0, 0, 1) }),
  posrednieGruntu: () => ({ niebo: float(1), v: float(1), odbite: vec3(0), kierunek: vec3(0, 0, 1) })
});

export function swiatloRingu() {
  const grid = siatkaGry, ramka = pudlo, L = latarnie, U = SWIATLO_RINGU, O = odbicia || BEZ_ODBIC;
  return {
    /** Światło pośrednie (etap 2): `gi` — bramka 0…1 (0 = dawne człony materiału), odczyty — `odbiciaRingu.js`. */
    gi: O.gi, posrednie: O.posrednie, posrednieGruntu: O.posrednieGruntu,
    /** N — normalna w osiach sceny, rel — punkt względem oka (`pozycjaWzglOka`). */
    walka(N, rel) {
      const E = vec3(0).toVar();
      if (!grid) return E;
      If(U.moc.greaterThan(.001), () => {
        const punkt = rel.add(grid.camLocal).toVar();
        If(punkt.greaterThan(ramka.od).all().and(punkt.lessThan(ramka.po).all()), () => {
          // Lekko zawinięty cosinus: duży błysk doświetla też ściany ustawione bokiem.
          const r2 = U.rdzen.mul(U.rdzen);
          grid.loop(punkt, ({ toL, att, col, x, owner }) => {
            const okretu = step(.5, owner).mul(step(owner, GAS_LIGHT_OWNER_BASE - .5));
            const blisko = U.ognisko.mul(okretu.oneMinus()).mul(r2).div(x.mul(x).add(r2)).add(1);
            E.addAssign(col.mul(att).mul(blisko).mul(clamp(dot(N, toL).add(.12).div(1.12), 0, 1)));
          });
          E.mulAssign(U.moc.mul(U.WALKA));
          E.assign(scisnijWalke(E));
        });
      });
      return E;
    },
    /** Miejsce w planie [m] i normalna w osiach planu (wzdłuż s, wzdłuż t, w górę); `poswiata()` — średnia ulicy z dali
     *  (funkcja: liczy się w gałęzi). Punkt może leżeć setki metrów POD gruntem (podpory tarasu) — bez exp(−h). */
    latarnie({ s, t, h, n, odl, dzien, poswiata = null }) {
      const E = float(0).toVar();
      if (!L) return vec3(0);
      // Za dnia latarnie są zgaszone — cała gałąź odpada.
      const noc = dzien.oneMinus().mul(U.lampy).toVar();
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
