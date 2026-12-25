// WSPÓLNE ŚWIATŁO WALKI: wybuchy, błyski luf, pociski i reflektory okrętów na powierzchni, która liczy światło sama (ring Terra Novy,
// grunt, rośliny i ruiny planet). Źródłem jest siatka świateł gry (`Core3D.fx.grid`): dzieli płaszczyznę XY na słupy, a zasięg
// sprawdza w 3D, więc działa pod każdym kątem do powierzchni. Kadłuby okrętów mają własną drogę (`shipLight3D.tsl.js`).
//   natezenieWalki(grid, { N, rel, moc, … }) — natężenie do pomnożenia przez barwę powierzchni
//   walkaNa(barwa, walka, reszta, gi)        — sufit dla białej farby, lakieru i śniegu, żeby błysk nie robił z nich lamp
// Ring dokłada do tego cień zabudowy (`ringStocznia/swiatloRingu.js`), planety cień wzgórz (`dema/planeta-seamless/walkaTSL.js`).
//
// AGENT: strojenie jest JEDNO dla ringu i planet. Zmiana stałej zmienia oba światy, więc obejrzyj oba.
import * as T from 'three/webgpu';
import { If, clamp, dot, exp, float, length, max, min, mix, pow, renderGroup, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';
import { GAS_LIGHT_OWNER_BASE } from './gas/gasVolume.js';

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
export const STROJENIE_WALKI = {
  WALKA: .38,                 // jednostki siatki gry (materiały okrętów dzielą przez π) → natężenie materiałów powierzchni
  // Krzywa `scisnijWalke` i skupienie plamy. Siatka gry daje płaski środek: `ognisko` podnosi natężenie blisko źródła
  // (w `rdzen` zasięgu), dalej światło zostaje, jakie było. Reflektorów i lamp okrętów (mają właściciela) nie skupia.
  prog: wspolny(.8, 'walkaProg'), scisk: wspolny(.55, 'walkaScisk'), barwa: wspolny(.9, 'walkaBarwa'),
  ognisko: wspolny(6, 'walkaOgnisko'), rdzen: wspolny(.12, 'walkaRdzen'),
  // Błysk tuż przy oku (kamera na ulicy) zalewał cały kadr bielą, więc przygasa CAŁY, jak przysłona: `przyOku` — ile zostaje.
  // Kurczy się też ognisko. Przygaszenie liczone od powierzchni robiłoby ciemną dziurę pod samym wybuchem. Widok z góry (ponad 700 m) bez zmian.
  przyOku: wspolny(.14, 'walkaPrzyOku'),
  // Najjaśniej, jak błysk rozświetla białą farbę i lakier (`walkaNa`). Powyżej natężenia `oslepia` (bomba, wybuch tuż obok) sufit rośnie.
  sufit: wspolny(.86, 'walkaSufit'), oslepia: wspolny(3, 'walkaOslepia')
};

/** Jak daleko wzdłuż osi świeci reflektor o osi `os` (jej składowa) i cosinusie połowy kąta `c`: cała kula albo tylko wycinek. */
const siega = (os, c, r) => (c <= 0 || os >= c ? r : Math.max(1, r * (os * c + Math.sqrt(Math.max(0, (1 - os * os) * (1 - c * c))))));
/** Prostopadłościan wszystkich świateł klatki [układ lokalny siatki], raz na render. Komórka siatki to słup w pionie:
 *  bez ramki miasto kilometr pod okrętem przeglądało wszystkie jego lampy (+0,65 ms karty w `CENTRUM`). Reflektor świeci tylko w swoim
 *  stożku, więc skierowany w bok nie włącza członu na całym gruncie pod okrętem. */
export function obejmijSwiatla(grid, a, b) {
  a.set(1, 1, 1); b.set(-1, -1, -1);
  const L = grid.lights;
  for (let i = 0; i < grid.count; i++) {
    const o = i * 16, x = L[o], y = L[o + 1], z = L[o + 2], r = L[o + 3], c = L[o + 11], X = L[o + 8], Y = L[o + 9], Z = L[o + 10];
    const x0 = x - siega(-X, c, r), y0 = y - siega(-Y, c, r), z0 = z - siega(-Z, c, r), x1 = x + siega(X, c, r), y1 = y + siega(Y, c, r), z1 = z + siega(Z, c, r);
    if (i === 0) { a.set(x0, y0, z0); b.set(x1, y1, z1); continue; }
    if (x0 < a.x) a.x = x0; if (y0 < a.y) a.y = y0; if (z0 < a.z) a.z = z0;
    if (x1 > b.x) b.x = x1; if (y1 > b.y) b.y = y1; if (z1 > b.z) b.z = z1;
  }
}
/** Miejsce najsilniejszego błysku klatki (moc × zasięg²) → `v` [układ lokalny siatki]. Reflektorów i lamp okrętów nie liczy. */
export function najsilniejszyBlysk(grid, v) {
  const L = grid.lights;
  let naj = 0;
  v.set(0, 0, 1e9);
  for (let i = 0; i < grid.count; i++) {
    const o = i * 16, s = Math.max(L[o + 4], L[o + 5], L[o + 6]) * L[o + 3] * L[o + 3];
    if (s <= naj || L[o + 11] > -1.5 || (L[o + 15] >= .5 && L[o + 15] < GAS_LIGHT_OWNER_BASE - .5)) continue;
    naj = s; v.set(L[o], L[o + 1], L[o + 2]);
  }
}
const ramki = new WeakMap();
/** Uniformy klatki { od, po, naj } — jedne na siatkę, wspólne dla wszystkich materiałów. */
export function ramkaSwiatel(grid) {
  let r = ramki.get(grid);
  if (r) return r;
  const od = uniform(new T.Vector3(1, 1, 1)).setName('walkaSwiatlaOd').setGroup(renderGroup);
  const po = uniform(new T.Vector3(-1, -1, -1)).setName('walkaSwiatlaDo').setGroup(renderGroup);
  od.onRenderUpdate(() => { obejmijSwiatla(grid, od.value, po.value); });
  po.onRenderUpdate(() => { obejmijSwiatla(grid, od.value, po.value); });
  const naj = uniform(new T.Vector3(0, 0, 1e9)).setName('walkaNajsilniejsze').setGroup(renderGroup);
  naj.onRenderUpdate(() => { najsilniejszyBlysk(grid, naj.value); });
  ramki.set(grid, r = { od, po, naj });
  return r;
}

/** Moce świateł gry idą od 1 (błysk lekkiego działa) przez 6–26 (rakieta, Hexlance, Gungnir) do 90–120 (bomby, reaktor).
 *  Liniowo już Gungnir wybielał całą dzielnicę, więc powyżej `prog` natężenie rośnie potęgą 1 − `scisk`. Ściska się cały
 *  wektor, a `barwa` dosyca go tyle, ile zjada krzywa tonów gry. `calosc` — natężenie bez cienia: ściśnięte razem z nim
 *  światło w cieniu zachowuje swój udział, a krzywa liczona z samego cienia rozjaśniałaby go ponad dwa razy. */
export function scisnijWalke(E, calosc = null) {
  const U = STROJENIE_WALKI, m = max(E.x, max(E.y, E.z)).toVar(), s = m.div(pow((calosc ?? m).div(U.prog).add(1), U.scisk)).toVar();
  return pow(max(E.div(max(m, 1e-4)), 1e-4), vec3(s.div(s.add(1)).mul(U.barwa).add(1))).mul(s);
}

/** Światło walki na powierzchni o barwie `barwa`, `reszta` — jasność tej powierzchni bez walki. Biała farba i lakier przy błysku
 *  mijały próg bloomu (.9) i świeciły jak lampy, więc od połowy zapasu dochodzą do `sufit` łagodnie. Ciemniejsze powierzchnie
 *  leżą poniżej i się nie zmieniają. Bomba ma oślepiać: przy stałym suficie pasy wychodziły ciemniejsze od chodnika. */
export function walkaNa(barwa, walka, reszta, gi) {
  const U = STROJENIE_WALKI;
  // Barwa z atrybutu bywa na krawędzi trójkąta ujemna (MSAA): bez dolnej granicy iloraz niżej robił z niej pojedyncze białe piksele.
  const m = max(max(barwa.x.mul(walka.x), max(barwa.y.mul(walka.y), barwa.z.mul(walka.z))), 1e-4).toVar();
  const sufit = U.sufit.mul(max(max(walka.x, max(walka.y, walka.z)).div(U.oslepia), 1));
  const k = max(sufit.sub(max(reszta.x, max(reszta.y, reszta.z))), .1).mul(.5).toVar();
  return walka.mul(mix(1, k.mul(exp(min(0, k.sub(m)).div(k)).oneMinus()).add(min(m, k)).div(m), gi));
}

/** Światła klatki w punkcie `rel`: przygaszenie przy oku i skupiona plama, wspólne dla obu dróg niżej. */
function czlony(rel, bramka) {
  const U = STROJENIE_WALKI, r2 = U.rdzen.mul(U.rdzen);
  // `doL` — wektor od punktu do światła [m].
  const przyslona = (doL) => { const p = mix(U.przyOku, 1, smoothstep(60, 700, length(rel.add(doL)))); return bramka ? mix(1, p, bramka) : p; };
  /** Ile światła daje błysk: `p` — przysłona, która kurczy też ognisko, żeby z poziomu ulicy było widać spadek od wybuchu. */
  const blysk = (x, p) => { const r = r2.mul(p); return U.ognisko.mul(r).div(x.mul(x).add(r)).add(1).mul(p); };
  const dociera = ({ toL, att, col, x, owner, dist }) => {
    const okretu = step(.5, owner).mul(step(owner, GAS_LIGHT_OWNER_BASE - .5));
    return col.mul(att).mul(mix(blysk(x, przyslona(toL.mul(dist)).toVar()), 1, okretu));
  };
  return { przyslona, blysk, dociera };
}

const najwiecej = (e) => max(e.x, max(e.y, e.z));
/** Lekko zawinięty cosinus: duży błysk doświetla też ściany ustawione bokiem. `mu` — dot(normalna, kierunek do światła). */
export const naBryle = (mu) => clamp(mu.add(.12).div(1.12), 0, 1);

/**
 * Natężenie światła walki w punkcie (vec3). `N` — normalna w osiach sceny, `rel` — punkt względem oka w osiach sceny [m], `moc` —
 * bramka z przełącznika (0 = człon się nie liczy). Reszta opcjonalna:
 *   przyslona — uniform 0…1: ile działa przygaszanie błysku przy oku (ring: bramka `gi`); bez niego działa w pełni
 *   padanie   — (mu, toL) => udział światła zamiast `naBryle`, np. liście, które przepuszczają światło
 *   odbite    — ułamek pełnego światła, który dostaje też powierzchnia odwrócona (odbicie od oświetlonego otoczenia). Dodaje się po
 *               krzywej: 5% bomby dołożone przed nią świeciłoby prawie tak samo jak jej 100%
 *   odblask   — { kierunek, wykladnik, wynik }: promień odbity od oka [osie sceny] i zmienna vec3 na szeroki odblask tafli
 *   cien      — { start(punkt), swiatlo(e, toL, dist), koniec({ E, calosc, punkt, moc, blysk, przyslona, padanie }) }: `start` przed
 *               pętlą, `swiatlo` dla każdego światła, `koniec` zmienia E, zanim zadziała krzywa. `calosc` to natężenie bez cienia.
 *               Prościej: `przez(poz)` — ile światła z miejsca `poz` [układ siatki] dochodzi, 0…1. Cień obejmuje wtedy też światło
 *               odbite i odblask
 */
export function natezenieWalki(grid, { N, rel, moc, przyslona: bramka = null, padanie: wzor = naBryle, odbite = 0, odblask = null, cien = null }) {
  const E = vec3(0).toVar();
  if (!grid) return E;
  const U = STROJENIE_WALKI, ramka = ramkaSwiatel(grid);
  If(moc.greaterThan(.001), () => {
    const punkt = rel.add(grid.camLocal).toVar();
    If(punkt.greaterThan(ramka.od).all().and(punkt.lessThan(ramka.po).all()), () => {
      const { przyslona, blysk, dociera } = czlony(rel, bramka), zewszad = odbite ? vec3(0).toVar() : null;
      // Sumy sprzed cienia: krzywa liczy się z nich, inaczej rozjaśniałaby cień z powrotem.
      const przed = cien?.przez ? vec3(0).toVar() : null, zewszadPrzed = przed && odbite ? vec3(0).toVar() : null;
      cien?.start?.(punkt);
      const padanie = (toL) => wzor(dot(N, toL), toL);
      grid.loop(punkt, (l) => {
        const { toL, dist } = l, pelne = odblask || odbite || przed ? dociera(l).toVar() : dociera(l);
        const e = pelne.mul(padanie(toL)).toVar();
        if (przed) {
          const ile = cien.przez(l.poz).toVar();
          przed.addAssign(e); zewszadPrzed?.addAssign(pelne); e.mulAssign(ile); pelne.mulAssign(ile);
        }
        E.addAssign(e);
        if (odbite) zewszad.addAssign(pelne);
        if (odblask) odblask.wynik.addAssign(pelne.mul(pow(clamp(dot(odblask.kierunek, toL), 0, 1), odblask.wykladnik)));
        cien?.swiatlo?.(e, toL, dist);
      });
      const calosc = float(0).toVar();
      E.mulAssign(moc.mul(U.WALKA)); calosc.assign(max(E.x, max(E.y, E.z)));
      if (przed) calosc.assign(najwiecej(przed).mul(moc.mul(U.WALKA)));
      cien?.koniec?.({ E, calosc, punkt, moc: moc.mul(U.WALKA), blysk, przyslona, padanie });
      E.assign(scisnijWalke(E, calosc));
      if (odbite) E.addAssign(scisnijWalke(zewszad.mul(moc.mul(U.WALKA)).toVar(), zewszadPrzed && najwiecej(zewszadPrzed).mul(moc.mul(U.WALKA)).toVar()).mul(odbite));
      if (odblask) odblask.wynik.assign(scisnijWalke(odblask.wynik.mul(moc.mul(U.WALKA)).toVar()));
    });
  });
  return E;
}

/**
 * To samo światło policzone w WIERZCHOŁKU, dla gęstej siatki, która zajmuje cały kadr (grunt planety, las, ruiny): pętla po
 * światłach w pikselu kosztowała tam 0,3–0,6 ms przy trzech błyskach. `kierunkiWalki` zbiera w wierzchołku najsilniejszy błysk klatki
 * osobno i sumę pozostałych z ich średnim kierunkiem, a `walkaZKierunkow` składa z nich w pikselu światło na dokładnej normalnej.
 * Osobny kierunek na każdą składową barwy malował ściany na czerwono i niebiesko, a najsilniejsze światło wybierane w każdym
 * wierzchołku osobno zostawiało na wodzie pękniętą linię tam, gdzie dwa błyski zamieniały się miejscami.
 *   v    — cztery varyingi vec4: barwa i kierunek najsilniejszego, barwa i kierunek reszty; w pierwszego mówi, ile razy cień
 *          osłabił światło (krzywa liczy się sprzed cienia)
 *   cien — { start(punkt), przez(poz) } jak w `natezenieWalki`
 *   oko  — położenie oka w układzie siatki. Kernel podaje własne: `camLocal` ma w nim kamerę ostatniego rysunku
 */
export const ZMIENNYCH_WALKI = 4;
export function kierunkiWalki(grid, { rel, moc, cien = null, oko = grid.camLocal }, v) {
  const U = STROJENIE_WALKI, ramka = ramkaSwiatel(grid), zero = () => vec3(0).toVar();
  const barwa = zero(), kier = zero(), reszta = zero(), kierReszty = zero(), ile = float(1).toVar(), przed = zero(), wagi = float(0).toVar();
  If(moc.greaterThan(.001), () => {
    const punkt = rel.add(oko).toVar();
    If(punkt.greaterThan(ramka.od).all().and(punkt.lessThan(ramka.po).all()), () => {
      const { dociera } = czlony(rel, null), sila = moc.mul(U.WALKA);
      cien?.start?.(punkt);
      // Reflektor ma w zasięgu mnóstwo gruntu poza swoim stożkiem: tam reszta rachunku się nie liczy.
      grid.loop(punkt, (l) => If(l.att.greaterThan(1e-5), () => {
        const e = dociera(l).mul(sila).toVar();
        if (cien) { przed.addAssign(e); e.mulAssign(cien.przez(l.poz)); }
        const odNaj = l.poz.sub(ramka.naj).toVar(), to = step(dot(odNaj, odNaj), 1).toVar(), inne = e.mul(to.oneMinus()).toVar(), w = najwiecej(inne).toVar();
        barwa.addAssign(e.mul(to)); kier.addAssign(l.toL.mul(to));
        reszta.addAssign(inne); kierReszty.addAssign(l.toL.mul(w)); wagi.addAssign(w);
      }));
      // Dzielenie przez sumę wag, a nie przez jasność sumy: błyski różnych barw dawały kierunek dłuższy niż 1 i za jasną smugę na wodzie.
      kierReszty.divAssign(max(wagi, 1e-4));
      if (cien) ile.assign(najwiecej(przed).div(max(najwiecej(barwa.add(reszta)), 1e-4)));
    });
  });
  v[0].assign(vec4(barwa, ile)); v[1].assign(vec4(kier, 0)); v[2].assign(vec4(reszta, 0)); v[3].assign(vec4(kierReszty, 0));
}

/** Natężenie w pikselu z `kierunkiWalki`. `N`, `padanie`, `odbite`, `odblask` jak w `natezenieWalki`. */
export function walkaZKierunkow(v, { N, padanie: wzor = naBryle, odbite = 0, odblask = null }) {
  const E = vec3(0).toVar(), [barwa, kier, reszta, kierReszty] = v.map((x) => x.xyz);
  const razem = barwa.add(reszta).toVar();
  If(max(razem.x, max(razem.y, razem.z)).greaterThan(.002), () => {
    const toL = kier.div(max(length(kier), 1e-4)).toVar();
    E.assign(barwa.mul(wzor(dot(N, toL), toL)).add(reszta.mul(wzor(dot(N, kierReszty), kierReszty))));
    const przedCieniem = max(v[0].w, 1).toVar();
    E.assign(scisnijWalke(E, max(E.x, max(E.y, E.z)).mul(przedCieniem).toVar()));
    if (odbite) E.addAssign(scisnijWalke(razem, max(razem.x, max(razem.y, razem.z)).mul(przedCieniem).toVar()).mul(odbite));
    if (odblask) {
      const smuga = (e, k) => e.mul(pow(clamp(dot(odblask.kierunek, k), 0, 1), odblask.wykladnik));
      odblask.wynik.assign(scisnijWalke(smuga(barwa, toL).add(smuga(reszta, kierReszty)).toVar()));
    }
  });
  return E;
}
