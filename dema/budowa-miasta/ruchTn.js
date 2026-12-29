// Budowa miasta — RUCH CZĘŚCI BUDOWLI tn-1: wirniki i głowice turbin, windy, wentylatory, bramy, panele słoneczne, wesołe
// miasteczko, dachy stadionów.
//
// Ruch liczy karta w funkcji wierzchołków wspólnego materiału (`materialTn.js`): sto turbin to nadal jeden rysunek, bez nowych
// tekstur i bez pracy procesora na budowlę. Model niesie numer ruchu na wierzchołek (atrybut `_ruch`, eksport
// `scripts/blender/budowle_osobne_tn.py`), opisy ruchów są w JSON-ie modelu (`ruch`), a przy wczytaniu trafiają do jednej tablicy.
// Numer dochodzi do pola roli jako wielokrotność 64 (rola do 31, +32 wnętrze loggii, ułamek — klucz tafli szkła), więc układ
// atrybutów się nie zmienia.
//
// TYPY (pole `typ` w JSON-ie):
//  - z zegara miasta: `obrot` (kręci się), `wahadlo` (kąt tam i z powrotem), `przesuw` (droga tam i z powrotem, `postoj` na końcach),
//  - z pogody: `wiatr` (głowica staje frontem −y pod wiatr i lekko myszkuje), `slonce` (rząd paneli wokół swojej osi),
//    `slonecznik` (panel na maszcie patrzy wprost w Słońce); po zachodzie jedne i drugie kładą się płasko,
//  - wesołe miasteczko (`parkiRuch.js`): `gondola` (kabiny koła wiszą pionowo), `tor` (wagony na torze kolejki),
//  - ze stanu budowli (stadiony): `stan-obrot`, `stan-przesuw` — położenie z rekordu (`iBmB.z`: 1 — otwarte, 0 — zamknięte), nie
//    z zegara. Pole `tylko` każe części słuchać położenia w jednym stanie (w innych stoi jak w modelu, a daleko od niego nie rzuca
//    cienia), a `nasycenie` 35 kończy jej ruch na 1/35 drogi (rampa promu chowa się tuż nad płytą). `stan-pochod` to ludzie idący rzędem po poziomej osi: co `krok` metrów jedna
//    osoba, `cofniecie` — skąd ruszają, `zakres` — ile idą, a za punktem `srodek` droga wznosi się przez `schody` metrów z `nachyleniem`.
//    `stoi` nie rusza się wcale, służy tylko do `maska`: część z maską widać, gdy trwa wydarzenie, którego bit w niej jest
//    (numer wydarzenia: `iBmC.y` modulo 8).
//
//  - CZAS jest zegarem miasta (`krokRuchuTn`, sekundy × prędkość): pauza zatrzymuje, 3× przyspiesza. Faza zawija się co `BAZA` s,
//    a każdy ruch mieści w niej całkowitą liczbę obiegów, dlatego nic nie skacze i nie traci dokładności po godzinach gry.
//  - Każdy egzemplarz ma własną fazę i trochę inne tempo (z ziarna rekordu): turbiny obok siebie nie kręcą się równo.
//  - CIEŃ: mapa cienia nie odświeża się co klatkę, więc część z `cien: false` do niej nie wchodzi. Cień trzech cienkich łopat
//    w ruchu to i tak kilka procent przyciemnienia, a zatrzymany w miejscu wyglądałby na błąd.
//  - DRUK budowli: do końca druku części stoją dokładnie tak, jak w chwili jego zakończenia, i ruszają bez skoku.
//
// Sprawdzenie: `node --test tests/ruchTn.test.mjs` liczy w Node prawdziwy kod karty dla każdego typu.
import * as THREE from 'three/webgpu';
import { If, abs, atan, attribute, clamp, cos, cross, dot, exp2, float, floor, fract, int, max, min, mix, select, sin, smoothstep, sqrt, step, uniform, uniformArray, vec3 } from 'three/tsl';
import { ruchGondoli, ruchPoTorze, wpiszTor } from './parkiRuch.js';

/** Okres zawinięcia fazy [s czasu miasta], rozrzut tempa między egzemplarzami, najwięcej ruchów we wszystkich modelach. */
export const RUCH_TN = Object.freeze({ baza: 960, rozrzut: 0.08, maks: 384 });
/** Druk budowli osobnej: czas linii od gruntu po szczyt i zapas do gotowej budowli [s czasu wzrostu]. */
export const DRUK_BUDOWLI = Object.freeze({ s: 12, zapas: 0.2 });
/** Numer ruchu w polu roli: rola + 64 × numer. */
export const MNOZNIK_RUCHU = 64;
const STAN = 8;                                               // typ ze stanu budowli = zwykły typ + 8
const TYPY = Object.freeze({ obrot: 0, wahadlo: 1, przesuw: 2, stoi: 2, wiatr: 3, slonce: 4, slonecznik: 5, gondola: 6, tor: 7, 'stan-obrot': STAN + 1, 'stan-przesuw': STAN + 2, 'stan-pochod': 2 * STAN });

// trzy wiersze na ruch: (środek, obiegów na bazę), (oś, typ), (zakres [rad albo m], postój, rodzic, cień + 2 × maska wydarzeń);
// trzeci wiersz gondoli: (ile kabin, promień, numer ruchu obręczy, cień); części ze stanu mają nasycenie zamiast obiegów i 1 + `tylko`
// zamiast postoju; pochód: (środek, długość schodów), (oś x, oś y, nachylenie, typ), (zakres, krok, cofnięcie, 2 × maska)
const wiersze = Array.from({ length: RUCH_TN.maks * 3 }, () => new THREE.Vector4());
const uTablica = uniformArray(wiersze, 'vec4').setName('ruchTn');
const uFaza = uniform(0), uWiatr = uniform(new THREE.Vector2(1, 0)), uSlonce = uniform(new THREE.Vector3(0, 0, 1));
const modele = new Map();
let nastepny = 1, faza = 0;

/** Zegar ruchu: `dt` — sekundy czasu miasta od poprzedniej klatki. */
export function krokRuchuTn(dt) { faza = (faza + dt / RUCH_TN.baza) % 1; uFaza.value = faza; }
/** Stała chwila (zrzuty, serie klatek) [s]. */
export function ustawRuchTn(s) { faza = ((s / RUCH_TN.baza) % 1 + 1) % 1; uFaza.value = faza; }
/** Dokąd wieje wiatr w osiach miasta (x wschód, y północ). Domyślnie jak trawa i chmury (`trawa3D.js`, `pogoda3D.js`). */
export function ustawWiatrTn(x, y) {
  const kat = Math.atan2(-y, -x) + Math.PI / 2;               // front budowli (−y) patrzy pod wiatr
  uWiatr.value.set(Math.cos(kat), Math.sin(kat));
}
ustawWiatrTn(0.93, 0.36);
/** Wspólna faza ruchu 0…1 (`RUCH_TN.baza` sekund czasu miasta). */
export const fazaRuchuTn = () => faza;
/** Kierunek KU Słońcu w osiach miasta (x wschód, y północ, z w górę); `noc` 0…1 — wtedy świeci tam Księżyc, więc panele leżą. */
export function ustawSlonceRuchuTn(k, noc = 0) { uSlonce.value.set(k.x, k.y, k.z * (1 - noc)); }

/**
 * Ruchy modelu do wspólnej tablicy; zwraca przesunięcie numerów (numer w tablicy = przesunięcie + numer z modelu) albo null, gdy
 * model się nie rusza. Model z nieznanym typem ruchu albo ponad pojemność tablicy stoi, a konsola mówi dlaczego.
 */
export function zarejestrujRuchyTn(raport) {
  const lista = Array.isArray(raport?.ruch) ? raport.ruch.filter((r) => r && typeof r === 'object') : [];
  if (!lista.length) return null;
  if (modele.has(raport.nazwa)) return modele.get(raport.nazwa);
  const obcy = lista.find((r) => TYPY[r.typ] === undefined);
  if (obcy || nastepny + lista.length > RUCH_TN.maks) {
    console.error(`ruch tn-1: „${raport.nazwa}” będzie stać, ${obcy ? `nieznany typ ruchu „${obcy.typ}”` : 'tablica ruchów jest pełna'}`);
    modele.set(raport.nazwa, null); return null;
  }
  const od = nastepny - 1;
  lista.forEach((r, k) => {
    const typ = TYPY[r.typ], w = (nastepny + k) * 3, cien = r.cien ? 1 : 0;
    wiersze[w].set(...r.srodek, r.okres > 0 ? Math.max(1, Math.round(RUCH_TN.baza / r.okres)) : 0);
    wiersze[w + 1].set(...r.os, typ);
    if (typ === TYPY.tor) wpiszTor(r);
    if (typ === TYPY.gondola) { wiersze[w + 2].set(r.n, r.promien, od + r.faza, cien); return; }
    if (typ === TYPY['stan-pochod']) { wiersze[w].w = r.schody; wiersze[w + 1].z = r.nachylenie; wiersze[w + 2].set(r.zakres, r.krok, r.cofniecie, 2 * (r.maska || 0)); return; }
    const zakres = r.typ === 'stoi' ? 0 : typ % STAN === TYPY.przesuw ? r.zakres : r.zakres * Math.PI / 180;
    if (typ >= STAN) wiersze[w].w = r.nasycenie || 1;
    wiersze[w + 2].set(zakres || 0, typ >= STAN ? (r.tylko === undefined ? 0 : 1 + r.tylko) : Math.min(0.45, r.postoj || 0), r.rodzic ? od + r.rodzic : 0, cien + 2 * (r.maska || 0));
  });
  nastepny += lista.length;
  modele.set(raport.nazwa, od);
  return od;
}

/**
 * ZEGAR BUDOWLI w polu stanu rekordu (`iB.z`, `ustawZegary` w `budynki3D.js`), gdy nic się nie drukuje: 1 — wspólny; 1 + s — spóźniony o s (ułamek
 * `RUCH_TN.baza`); −1 − p — faza p podana wprost, a światła zgaszone (budowla bez prądu). 0…1 to otwarcie dachu stadionu, zegar jest wtedy wspólny.
 */
const zegarBudowli = (iB, wPracy) => {
  const z = mix(iB.z, 1.0, wPracy);
  return mix(fract(uFaza.sub(max(z.sub(1.0), 0.0)).add(1.0)), z.negate().sub(1.0), step(z, -0.5));
};
/** Pole roli bez numeru ruchu (rola, +32, ułamek tafli). */
export const bezRuchuTn = (pole) => pole.sub(floor(pole.div(MNOZNIK_RUCHU)).mul(MNOZNIK_RUCHU));

/**
 * Faza startowa części `k` (numer ruchu) w egzemplarzu o ziarnie 0…1. Prosty wzór celowo: procesor (`robotyBudowli.js`, robot w windzie) i karta mają dostać
 * tę samą liczbę, a `hasz31` wzmacnia jedno zaokrąglenie do 0,004 obiegu. Reszta z 11, nie z 13, bo 13 · 0,618 to prawie całość i części odległe o 13 numerów
 * chodziłyby równo. Na karcie resztę liczy się z zapasem pół numeru: samo dzielenie potrafi dać 0,9999999 zamiast 1.
 */
export const fazaCzesci = (k, ziarno) => { const v = ziarno * (17 + 5.3 * (k % 11)) + k * 0.618034; return v - Math.floor(v); };

/**
 * Ruch wierzchołka w układzie budowli: przesuwa `p` i obraca `n` (zmienne vec3). Wołane w `Fn` funkcji wierzchołków, przed
 * obrotem i gięciem egzemplarza. `iA`, `iB`, `iC` — rekord partii, `cien` — pass mapy cienia, `czasWzrostu` — tylko wariant druku,
 * `pole` — pole roli (tylko test podaje własne).
 */
export function ruchTn(p, n, { iA, iB, iC = null, cien = false, czasWzrostu = null, pole = null }) {
  const nr = floor((pole ?? attribute('_rola', 'vec2').x).div(MNOZNIK_RUCHU)).toVar();
  If(nr.greaterThan(0.5), () => {
    const wPracy = iC ? step(1e-6, abs(iC.z)) : float(0.0);   // trwa druk albo rozbiórka: pole stanu niesie wtedy chwilę startu
    const f = zegarBudowli(iB, wPracy).mul(step(iB.y, 1.5)).toVar();   // budowla zniszczona stoi
    if (czasWzrostu && iC) f.addAssign(max(iB.z.add(DRUK_BUDOWLI.s + DRUK_BUDOWLI.zapas).sub(czasWzrostu), 0.0).div(RUCH_TN.baza).mul(wPracy));
    const zamkniete = iC ? smoothstep(0.0, 1.0, float(1.0).sub(clamp(iB.z, 0.0, 1.0)).mul(float(1.0).sub(wPracy))).toVar() : float(0.0);
    const scena = iC ? iC.y.sub(floor(iC.y.div(8.0)).mul(8.0)).toVar() : float(0.0);
    /** Która część obiegu (0…1) trwa: `k` — numer ruchu (z niego faza i tempo egzemplarza), `cykli` — obiegów na `BAZA`. */
    const obieg = (k, cykli) => {
      const h = fract(iB.x.mul(k.sub(floor(k.add(0.5).div(11.0)).mul(11.0)).mul(5.3).add(17.0)).add(k.mul(0.618034))).toVar();      // `fazaCzesci`
      return fract(f.mul(cykli.add(floor(h.mul(2.0).sub(1.0).mul(floor(cykli.mul(RUCH_TN.rozrzut).add(0.5))).add(0.5)))).add(h));
    };
    /** 1 — część widać w tym stanie; `c` — trzeci wiersz ruchu. Zapas 0,002, bo exp2 na karcie bywa o włos za duże. */
    const widacW = (c) => { const m = floor(c.w.mul(0.5)).toVar(); return select(m.lessThan(0.5), 1.0, step(0.25, fract(floor(m.div(exp2(scena)).add(0.002)).mul(0.5)))); };
    /** Jeden ruch z łańcucha; zwraca numer rodzica (0 — brak). */
    const jeden = (k) => {
      const w = int(k.mul(3.0).add(0.5)).toVar();
      const a = uTablica.element(w).toVar(), b = uTablica.element(w.add(1)).toVar(), c = uTablica.element(w.add(2)).toVar();
      const zeStanu = step(STAN - 0.5, b.w).toVar(), typ = b.w.sub(zeStanu.mul(STAN)).toVar();
      const cykl = obieg(k, a.w).toVar();
      const slucha = select(c.y.lessThan(0.5), 1.0, step(abs(scena.add(1.0).sub(c.y)), 0.5));     // `tylko`: w innym stanie część stoi jak w modelu
      const tam = mix(smoothstep(c.y, float(1.0).sub(c.y), float(1.0).sub(abs(cykl.mul(2.0).sub(1.0)))), min(zamkniete.mul(slucha).mul(a.w), 1.0), zeStanu).toVar();
      If(typ.sub(TYPY.przesuw).abs().lessThan(0.5), () => { p.addAssign(b.xyz.mul(tam.mul(c.x))); }).Else(() => {
        const pelny = cykl.mul(2.0 * Math.PI);
        const kat = select(typ.lessThan(0.5), pelny, select(typ.lessThan(1.5), tam.mul(c.x), cien ? float(0.0) : sin(pelny).mul(c.x))).toVar();
        const os = b.xyz.toVar();
        If(typ.greaterThan(3.5), () => {                      // do Słońca: tylko składowa w poprzek osi, nocą płasko
          const sx = uSlonce.x.mul(iA.z).add(uSlonce.y.mul(iA.w)), sy = uSlonce.y.mul(iA.z).sub(uSlonce.x.mul(iA.w)), h = uSlonce.z;
          const bok = sx.mul(b.y).sub(sy.mul(b.x));            // (ku Słońcu) · (oś × pion)
          const dal = sqrt(sx.mul(sx).add(sy.mul(sy))).toVar();
          If(typ.greaterThan(4.5), () => { os.assign(vec3(sy.negate(), sx, 0.0).div(max(dal, 1e-4))); });   // oś w poprzek kierunku Słońca
          kat.assign(clamp(atan(select(typ.greaterThan(4.5), dal, bok), max(h, 0.02)), c.x.negate(), c.x).mul(smoothstep(0.0, 0.12, h)));
        });
        const cs = cos(kat).toVar(), sn = sin(kat).toVar();
        If(typ.sub(TYPY.wiatr).abs().lessThan(0.5), () => {   // do wiatru: kierunek świata minus obrót działki
          const c0 = uWiatr.x.mul(iA.z).add(uWiatr.y.mul(iA.w)).toVar(), s0 = uWiatr.y.mul(iA.z).sub(uWiatr.x.mul(iA.w)).toVar();
          const cc = c0.mul(cs).sub(s0.mul(sn)).toVar();
          sn.assign(s0.mul(cs).add(c0.mul(sn))); cs.assign(cc);
        });
        const q = p.sub(a.xyz).toVar(), j = float(1.0).sub(cs).toVar();
        p.assign(a.xyz.add(q.mul(cs)).add(cross(os, q).mul(sn)).add(os.mul(dot(os, q).mul(j))));
        n.assign(n.mul(cs).add(cross(os, n).mul(sn)).add(os.mul(dot(os, n).mul(j))));
      });
      // część innego wydarzenia, bez cienia albo daleko w locie zwija się do punktu
      const daleko = step(0.5, c.y).mul(slucha).mul(step(0.25, zamkniete));
      p.assign(mix(a.xyz, p, cien ? widacW(c).mul(c.w.sub(floor(c.w.mul(0.5)).mul(2.0))).mul(float(1.0).sub(daleko)) : widacW(c)));
      return c.z;
    };
    const typ = uTablica.element(int(nr.mul(3.0).add(1.5))).w.toVar();
    If(typ.sub(6.5).abs().lessThan(1.0), () => {              // wesołe miasteczko: kabiny koła i wagony kolejki
      const w = int(nr.mul(3.0).add(0.5)).toVar(), a = uTablica.element(w).toVar(), c = uTablica.element(w.add(2)).toVar(), kabina = typ.lessThan(6.5);
      const cykl = obieg(select(kabina, c.z, nr), a.w).toVar();   // kabiny biorą fazę obręczy, inaczej rozjechałyby się ze szprychami
      If(kabina, () => { p.addAssign(ruchGondoli(p, { srodek: a.xyz, promien: c.y, n: c.x, obieg: cykl })); }).Else(() => { ruchPoTorze(p, n, cykl); });
      if (cien) p.assign(mix(a.xyz, p, step(0.5, c.w)));
    }).ElseIf(typ.greaterThan(TYPY['stan-pochod'] - 0.5), () => {   // ludzie schodzą po schodach i idą dalej; do mapy cienia nie wchodzą
      const w = int(nr.mul(3.0).add(0.5)).toVar(), a = uTablica.element(w).toVar(), b = uTablica.element(w.add(1)).toVar(), c = uTablica.element(w.add(2)).toVar();
      if (cien) { p.assign(a.xyz); return; }
      const osoba = floor(p.x.sub(a.x).mul(b.x).add(p.y.sub(a.y).mul(b.y)).div(c.y)).add(0.5).mul(c.y).toVar();   // środek osoby wzdłuż drogi: idzie cała, bez ścinania
      const gdzie = osoba.sub(c.z).add(zamkniete.mul(c.x)).toVar();
      p.addAssign(vec3(b.xy.mul(gdzie.sub(osoba)), clamp(gdzie.negate(), 0.0, a.w).mul(b.z).add(abs(sin(gdzie.mul(Math.PI / 0.75))).mul(0.04))));
      p.assign(mix(a.xyz, p, widacW(c)));
    }).Else(() => {
      const rodzic = jeden(nr).toVar();
      If(rodzic.greaterThan(0.5), () => { jeden(rodzic); });
    });
  });
}
