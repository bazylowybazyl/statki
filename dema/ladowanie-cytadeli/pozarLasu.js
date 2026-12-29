// POŻAR LASU PO LĄDOWANIU — drzewa i grunt (TSL). Haki `ladowisko.pozar` czyta gęsty las (`planeta-seamless/gestyLas.js`), `spalone` trawa
// i runo, a `ziemia` barwa gruntu (`oddzialywanie.js`). Liczby i zegar: `pozarLasuLiczby.js`, płomienie i dym: `ogienLasu.js`.
//
// Kernel lasu liczy dla drzewa jedną liczbę (los + sekundy od zapłonu), a wierzchołek i piksel składają z niej resztę: liście brązowieją
// i znikają z żarzącym brzegiem, gałęzie giną od najcieńszych, pień czernieje, a potem się dopala, łamie, przewraca albo zostaje.
//
// AGENT: bez `ladowisko.pozar` (gra) kod shaderów lasu ma zostać co do znaku ten sam: `wgsl-planety.mjs --wzor`.
import { StorageBufferAttribute, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Discard, If, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, length, log, max, min, mix, normalize, pow, select, sign, sin, smoothstep, step,
  storage, texture, uint, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { GAS_FIRE_STOPS, gasFirePalette } from '../../src/3d/gas/gasCommon.js';
import { szum } from '../budowa-miasta/sladSilnikow.js';
import { WYSOKOSC } from '../../src/game/cityBuilder/wysokoscMiasta.js';
import { KOD, LOS, POZAR } from './pozarLasuLiczby.js';
import { KIKUT, kikuty } from './kikutyLasu.js';

const odw = x => float(1).sub(x);
/** Opadanie od `a` do `b` (a < b). `smoothstep` z odwróconymi progami to błąd shadera. */
const spada = (a, b, x) => odw(smoothstep(a, b, x));
const zm = (typ, wartosc) => { const z = typ(0).toVar(); z.assign(wartosc); return z; };
const STOPNIE = GAS_FIRE_STOPS.blackbody.map(c => vec3(...c));
/** Barwa ognia gry („jak wybuch rakiet”) o temperaturze 0…3. */
export const ogniowa = T => { const t = zm(float, max(T, 0)); return gasFirePalette(t, STOPNIE).mul(t.mul(t).mul(0.24).add(t.mul(0.70)).add(0.30)); };
/** Blask płonącego lasu na liściach, ziemi i kadłubie. */
export const BLASK = [1, 0.4, 0.115];
const WEGIEL = vec3(0.021, 0.0185, 0.0165), POPIOL = vec3(0.165, 0.155, 0.142);

/** `srodek` — uniform vec4: środek lądowiska w scenie, `mapa` — wysokości terenu z `pylNaStoku.js` ({ tekstura, zasieg, n }) albo null. */
export function pozarLasu(srodek, mapa = null) {
  // `odNocy`: gotową barwę planety mnoży nocą światło księżyca (`nocPlanety.js`), a ogień świeci sam, więc jego światło jest przez nie dzielone.
  const U = { czas: uniform(-1e4), start: uniform(-4), blask: uniform(new Vector4(0, 1, 0, 0)), odNocy: uniform(new Vector3(1, 1, 1)), strugi: uniform(new Vector2(0, 5000)), odrost: uniform(0) };
  const zar = T => ogniowa(T).mul(U.odNocy);
  const { strugi, front, skraj, blask, tempo, luz, brzeg } = POZAR;
  const czynny = () => U.czas.greaterThan(U.start.sub(0.5));
  const odSrodka = lok => lok.xy.sub(srodek.xy);
  /** Hak roślin lądowiska (z maską zabudowy), podpięty po utworzeniu: `podlacz`. */
  let ladowisko = null;
  /** Odległość od środka z postrzępionym brzegiem: wspólna dla drzew, trawy i popiołu, więc brzegi się zgadzają. */
  const poszarpany = xy => POZAR.szumy.reduce((r, [skala, przes, ile]) => r.add(szum(xy.mul(skala).add(przes)).sub(0.5).mul(ile)), length(xy));
  const zaplon = r => select(r.lessThan(strugi),
    U.start.add(float(brzeg).sub(U.start).mul(pow(max(r, 1).div(strugi), 1.5))),
    log(max(odw(r.sub(strugi).div(luz)), 0.02)).mul(-tempo).add(brzeg));
  // Mnożniki ziarna małe, bo drzewo z bliska ma ziarno zaokrąglone do 1/16000 (`gestyLas.js`), a obrazek nie.
  const losy = typ => [fract(typ.mul(53.7)), fract(typ.mul(29.3).add(0.31)), fract(typ.mul(83.1))];

  // ------------------------------------------------------------------------------------------------ stan drzewa

  /** Los i wiek ognia drzewa: LOS · KOD + sekundy. 0 — pożar go nie dotyczy (daleko albo jeszcze się nie zaczął). */
  function kodDrzewa(lok, typ) {
    const kod = float(0).toVar();
    kod.assign(0);
    const xy = zm(vec2, odSrodka(lok));
    If(czynny().and(dot(xy, xy).lessThan(blask * blask)), () => {
      const r = zm(float, poszarpany(xy)), [l1, l2, l3] = losy(typ).map(l => zm(float, l));
      const zapisz = (los, wiek) => kod.assign(los.mul(KOD).add(clamp(wiek, 0, KOD - 12)));
      If(r.lessThan(strugi), () => { zapisz(float(LOS.wChwili), U.czas.sub(zaplon(r)).sub(l2.mul(0.5))); })
        .ElseIf(r.lessThan(front), () => {
          // Większość drzew znika w popiele. Stoją nieliczne, każde innej wysokości, i leży kilka pni.
          const q = zm(float, r.sub(strugi).div(front - strugi)), a = zm(float, mix(0.74, 0.52, q)), b = zm(float, a.add(mix(0.13, 0.17, q)));
          const los = select(l1.lessThan(a), float(LOS.popiol), select(l1.lessThan(b), float(LOS.pniak), select(l1.lessThan(b.add(0.075)), float(LOS.upada), float(LOS.stoi))));
          zapisz(los, U.czas.sub(zaplon(r)).sub(l2.mul(1.7)));
        }).Else(() => {
          const q = zm(float, clamp(r.sub(front).div(skraj - front), 0, 1)), wolne = zm(float, odw(q));
          If(l1.lessThan(wolne.mul(wolne).mul(0.44)), () => {
            const los = select(l2.lessThan(0.3), float(LOS.popiol), select(l3.lessThan(0.22), float(LOS.pniak), select(l3.lessThan(0.34), float(LOS.upada), float(LOS.stoi))));
            // Samotne drzewo za frontem pali się wolniej niż w ścianie ognia, więc skraj dogasa jeszcze długo po lądowaniu.
            zapisz(los, U.czas.sub(l2.mul(31).add(q.mul(12)).add(7)).mul(0.6));
          }).Else(() => {
            // Drzewo ocalało: liście od strony ognia zbrązowiały.
            zapisz(float(LOS.zyje), wolne.mul(wolne.sqrt()).mul(l3.mul(0.6).add(0.4)).mul(smoothstep(1, 9, U.czas.sub(q.mul(5)))).mul(400));
          });
        });
      // Kikut przy ulicy albo działce sprzątają drony, a leżący pień także wtedy, gdy wpada na nie czubkiem.
      if (ladowisko) If(kod.greaterThan(LOS.popiol * KOD).and(kod.lessThan(LOS.zyje * KOD)), () => {
        const przy = zm(float, 0), sprawdz = (gdzie, zapas) => { const p = zm(vec3, gdzie); ladowisko.rosliny(p, zapas); przy.assign(max(przy, step(60, gdzie.z.sub(p.z)))); };
        sprawdz(lok, 13);
        If(jest(floor(kod.div(KOD)), LOS.upada), () => { const na = zm(vec2, kierunekUpadku(xy, l3)); for (const d of [5, 9]) sprawdz(vec3(lok.xy.add(na.mul(d)), lok.z), 3); });
        If(przy.greaterThan(0.5), () => { kod.assign(LOS.popiol * KOD + KOD - 12); });
      });
    });
    return kod;
  }
  /** Dokąd pada pień z miejsca `xy` od środka: na zewnątrz od cytadeli, każdy trochę inaczej. */
  const kierunekUpadku = (xy, l3) => { const a = l3.sub(0.5).mul(1.7), c = cos(a), s = sin(a), r = normalize(xy.add(vec2(0.01, 0))); return vec2(r.x.mul(c).sub(r.y.mul(s)), r.x.mul(s).add(r.y.mul(c))); };
  const rozloz = kod => { const los = zm(float, floor(kod.div(KOD))); return [los, zm(float, kod.sub(los.mul(KOD)))]; };
  const jest = (los, x) => los.sub(x).abs().lessThan(0.5);
  /** Jak długo płonie korona [s]. */
  const trwaKorona = (los, l3) => select(jest(los, LOS.wChwili), float(POZAR.chwila), l3.mul(POZAR.korona[1]).add(POZAR.korona[0]));

  /** 1 — drzewo jeszcze się rysuje, 0 — został po nim popiół. */
  function stoi(kod, typ) {
    const [los, w] = rozloz(kod), T = trwaKorona(los, losy(typ)[2]);
    return select(jest(los, LOS.wChwili).and(w.greaterThan(1.9)).or(jest(los, LOS.popiol).and(w.greaterThan(T.add(8)))), float(0), float(1));
  }
  /** 1 — z liści nic nie zostało, więc karta nie dostaje ich wcale. */
  function bezLisci(kod, typ) {
    const [los, w] = rozloz(kod);
    return select(los.greaterThan(0.5).and(los.lessThan(LOS.zyje - 0.5)).and(w.greaterThan(trwaKorona(los, losy(typ)[2]).mul(1.04))), float(1), float(0));
  }

  /**
   * Płomień drzewa: { sila 0…1, korona 1 (płonie korona) … 0 (tli się pień), ile (iskry) }. Pod strugami tylko krótki błysk, dalej ogień
   * narasta, obejmuje koronę i dogasa przy pniu, ale tylko przy co czwartym: inaczej pogorzelisko wygląda jak pole świeczek.
   */
  function plomien(kod, typ) {
    const [los, w] = rozloz(kod), [, l2, l3] = losy(typ).map(l => zm(float, l)), T = zm(float, trwaKorona(los, l3)), szybko = zm(float, select(jest(los, LOS.wChwili), float(1), float(0)));
    const korona = zm(float, spada(T.mul(0.8), T.mul(1.45), w)), dopala = exp(max(0, w.sub(T)).negate().div(l2.mul(17).add(8))).mul(0.55).sub(0.035).mul(step(fract(typ.mul(17.3)), 0.24));
    const sila = zm(float, smoothstep(0, mix(1.15, 0.14, szybko), w).mul(mix(max(korona, dopala), spada(0.5, 1.7, w), szybko)));
    return { sila, korona, ile: zm(float, mix(korona.mul(0.7).add(0.3), 0.5, szybko)) };
  }

  /** Blask pożaru w punkcie `xy` od środka, na powierzchni o normalnej `n`. */
  function swiatlo(xy, n, faza) {
    const r = zm(float, length(xy)), dr = zm(float, r.sub(U.blask.x)), x = dr.div(U.blask.y);
    // Ogień jest po obu stronach, a dalej już tylko od strony fali.
    const strona = dot(n.xy, xy.div(max(r, 1))).mul(sign(dr)).negate().mul(smoothstep(0, 0.8, x.abs())).mul(0.42).add(0.58);
    const migot = sin(U.czas.mul(7.3).add(faza.mul(61))).mul(sin(U.czas.mul(4.1).add(faza.mul(23)))).mul(0.16).add(0.94);
    return vec3(...BLASK).mul(U.odNocy).mul(exp(x.mul(x).negate()).mul(U.blask.z).mul(strona).mul(migot));
  }

  /** Światło na koronie i pniu: pożar i strugi hamulców, które z daleka świecą na las z boku, a z wysoka od góry. */
  function swiatloDrzewa(xy, n, faza) {
    const r = zm(float, max(length(xy), 1)), h = U.strugi.y.max(0).add(35), d2 = zm(float, r.mul(r).add(h.mul(h))), ku = vec3(xy.negate(), h).div(d2.sqrt());
    const strug = U.strugi.x.mul(clamp(dot(n, ku).mul(0.55).add(0.45), 0, 1)).div(d2.div(120 * 120).add(1)).mul(spada(blask * 0.5, blask * 0.95, r));
    return swiatlo(xy, n, faza).add(vec3(1, 0.79, 0.5).mul(U.odNocy).mul(strug.mul(5.4)));
  }

  /** To samo na kadłubie cytadeli: ogień stoi dookoła niej, więc świeci na ściany z zewnątrz i słabnie ku górze. Bez mnożnika nocy, bo kadłub go nie ma. */
  function swiatloKadluba(lok, n) {
    const xy = zm(vec2, odSrodka(lok)), r = zm(float, max(length(xy), 1)), d = U.blask.x.sub(r).abs().div(170);
    const padanie = clamp(dot(n.xy, xy.div(r)).mul(0.5).add(0.5).sub(n.z.mul(0.22)), 0, 1);
    return vec3(...BLASK).mul(U.blask.z.mul(padanie).mul(exp(max(0, lok.z.sub(srodek.z)).div(-150))).div(d.mul(d).add(1)).mul(sin(U.czas.mul(5.3)).mul(0.07).add(1.15)));
  }

  // ------------------------------------------------------------------------------------------------ liście

  const vLisc = varyingProperty('vec2', 'vPozarLiscia');
  /**
   * Kartka liści: `srodek` — jej miejsce w koronie [m], `ziarno` — los kartki. Zwraca { wielkosc, barwa } i zostawia pikselowi, ile liścia
   * zjadł ogień. Zaczyna od strony ognia i od dołu korony, więc drzewo nie znika naraz.
   */
  function kartka({ kod, typ, D0, srodek, ziarno }) {
    const wynik = { wielkosc: float(1).toVar(), barwa: vec3(1).toVar() };
    wynik.wielkosc.assign(1); wynik.barwa.assign(vec3(1)); vLisc.assign(vec2(0));
    If(kod.greaterThan(0.5), () => {
      const [los, w] = rozloz(kod), l3 = losy(typ)[2], na = normalize(odSrodka(D0).add(vec2(0.01, 0)));
      const strona = zm(float, clamp(dot(srodek.xy, na).div(-5), -1, 1)), lk = zm(float, fract(ziarno.mul(7.31)));
      const zjedzone = zm(float, 0), suche = zm(float, 0), tliSie = zm(float, 0);
      If(jest(los, LOS.zyje), () => {
        const os = w.div(400);
        suche.assign(clamp(os.mul(strona.mul(0.5).add(0.72)).mul(lk.mul(0.7).add(0.65)).mul(1.5), 0, 1));
        zjedzone.assign(smoothstep(0.62, 1.2, suche.mul(lk.mul(0.5).add(0.72))).mul(0.6));
      }).Else(() => {
        const u = zm(float, w.div(trwaKorona(los, l3)).mul(1.2)), od = zm(float, odw(strona).mul(0.13).add(clamp(srodek.z.sub(5).div(9), 0, 1).mul(0.2)).add(lk.mul(0.3)).add(0.04));
        zjedzone.assign(smoothstep(od, od.add(0.34), u));
        suche.assign(smoothstep(od.sub(0.3), od.add(0.06), u).mul(clamp(u.mul(5), 0, 1)));
        tliSie.assign(smoothstep(0.02, 0.2, zjedzone).mul(spada(0.86, 1, zjedzone)));
      });
      wynik.barwa.assign(mix(vec3(1), vec3(1.5, 0.47, 1.02), suche).mul(mix(1, 0.09, smoothstep(0.2, 0.9, zjedzone))));
      wynik.wielkosc.assign(step(zjedzone, 0.995).mul(odw(zjedzone.mul(0.25))));
      vLisc.assign(vec2(zjedzone, tliSie));
    });
    return wynik;
  }
  /** W pikselu liścia: próg krycia rośnie z tym, co zjadł ogień, więc liść kurczy się od brzegu. */
  const progLiscia = prog => mix(prog, 1.03, vLisc.x);
  /** Żar na brzegu znikającego liścia. */
  const zarLiscia = (alfa, prog) => zar(float(1.35)).mul(spada(prog, prog.add(0.3), alfa).mul(vLisc.y).mul(2.6));

  // ------------------------------------------------------------------------------------------------ kora

  const vKora = varyingProperty('vec4', 'vPozarKory');
  let bKikutow = null, czapka = null;
  /** Raz na scenę, przed budową shaderów: kształt spalonych drzew (`kikutyLasu.js`). */
  const przygotujKore = kora => { bKikutow = new StorageBufferAttribute(kikuty(kora), 4); };
  /** Na jakiej wysokości [m] łamie się pień. Pień rozwidla się na 6,2 m, więc wyższy zostaje cały. */
  const wysokoscPnia = (los, l2, l3) => select(jest(los, LOS.pniak), l3.mul(l3).mul(3.1).add(0.5), select(jest(los, LOS.upada), l3.mul(5).add(4.8), select(jest(los, LOS.stoi), l2.mul(6).add(2.6), float(-0.6))));
  /** Promień pnia [m] na wysokości `z`, dopasowany do modeli buka: nasada, prosty pień i część nad pierwszym rozwidleniem. */
  const promienPnia = z => select(z.lessThan(4.6), float(0.46).sub(z.mul(0.032)).add(exp(z.mul(-2.6)).mul(0.094)), float(0.277).sub(z.sub(4.6).mul(0.0538)));
  /**
   * Wierzchołek kory: `lokalnie` (zmienna) — miejsce w modelu, `n` — normalna, `promien` — numer wierzchołka + promień gałęzi (`kikuty`). Konary cofają się do nasady
   * od najcieńszych i zostawiają tępe końce, a pień łamie się na swojej wysokości.
   */
  function kora({ kod, typ, lokalnie, n, promien }) {
    vKora.assign(vec4(0));
    czapka = { ile: zm(float, 0), kier: zm(vec3, vec3(0, 0, 1)) };
    If(kod.greaterThan(0.5), () => {
      const [los, w] = rozloz(kod), [, l2, l3] = losy(typ).map(l => zm(float, l)), T = zm(float, trwaKorona(los, l3));
      If(jest(los, LOS.zyje), () => { vKora.assign(vec4(w.div(400).mul(0.6), 0, 0, 0)); }).Else(() => {
        const szybko = zm(float, select(jest(los, LOS.wChwili), float(1), float(0))), K = storage(bKikutow, 'vec4', bKikutow.count).toReadOnly(), nr = uint(floor(promien)).mul(uint(KIKUT / 4)).toVar();
        const A = zm(vec4, K.element(nr)), B = zm(vec4, K.element(nr.add(uint(1)))), R = zm(float, fract(promien));
        // Ile konarów zostaje: część pni jest goła, część ma kilka grubych, ułamanych. Każdy konar ma własny los, wspólny dla wszystkich swoich gałęzi.
        const prog = zm(float, select(jest(los, LOS.stoi), l3.mul(0.13).add(0.19), select(jest(los, LOS.upada), l3.mul(0.09).add(0.22), float(1))).add(fract(typ.mul(91.7).add(B.x.mul(0.377))).sub(0.5).mul(0.1)));
        const znika = sila => { const x = sila.div(prog), kiedy = T.mul(x.mul(0.95).add(mix(0.4, 0.1, szybko))); return step(x, 1).mul(smoothstep(kiedy, kiedy.add(mix(1.1, 0.3, szybko)), w)); };
        const pien = zm(float, step(B.x, -0.5)), spalony = zm(float, smoothstep(T.mul(0.4), T, w)), q = zm(float, mix(znika(A.w), spalony, pien));
        // Koniec konara, który został, jest tak gruby jak gałęzie, które z niego wyrastały.
        lokalnie.addAssign(n.mul(R.mul(max(B.z, 1).sub(1)).mul(spalony).mul(odw(pien))));
        lokalnie.assign(mix(lokalnie, A.xyz, q));
        // Spalony pień nie jest walcem: ma guzy, zapadnięte boki i lekko się krzywi.
        const wezel = sin(n.x.mul(3.1).add(n.y.mul(2.3)).add(lokalnie.z.mul(1.9)).add(typ.mul(70))).mul(0.09).add(sin(n.x.mul(5.7).sub(n.y.mul(6.9)).add(lokalnie.z.mul(3.3)).add(typ.mul(31))).mul(0.055));
        lokalnie.xy.addAssign(n.xy.mul(wezel.mul(R).mul(spalony)).mul(mix(0.6, 1, pien)));
        const od = T.add(mix(0.6, -0.3, szybko)), trwa = select(jest(los, LOS.popiol), float(7), l2.mul(1.5).add(1.8)), ciecie = zm(float, mix(float(16.5), wysokoscPnia(los, l2, l3), smoothstep(od, od.add(mix(trwa, 1.1, szybko)), w)));
        // Poszarpany brzeg złamania: ten sam wzór na każdym pierścieniu, więc nakładają się dokładnie.
        const kat = n.x.mul(6.1).add(n.y.mul(8.7)).add(typ.mul(50)), drzazga = sin(kat).mul(0.5).add(sin(kat.mul(2.3).add(1.7)).mul(0.35)).mul(l2.mul(0.11).add(0.08));
        If(B.x.lessThan(0), () => {
          If(lokalnie.z.greaterThan(ciecie), () => {
            const zamyka = zm(float, B.z.mul(step(ciecie, 4.6))), t = zm(float, clamp(lokalnie.z.sub(4.6).div(1.6), 0, 1).mul(zamyka)), brzeg = promienPnia(ciecie).div(max(R, 0.02));
            lokalnie.assign(vec3(lokalnie.xy.mul(brzeg.mul(mix(1, 0.97, zamyka)).mul(odw(t))), ciecie.add(drzazga.mul(odw(t))).sub(smoothstep(0, 0.5, t).mul(0.3))));
            czapka.ile.assign(max(zamyka, 0.35));
          });
        }).Else(() => {
          // Konar nad złamaniem i gałązka, której konar już się spalił, chowają się w pniu: inaczej wisiałyby w powietrzu.
          If(B.y.greaterThan(ciecie.sub(0.2)).or(znika(B.w).greaterThan(0.01)), () => { lokalnie.assign(vec3(0, 0, min(ciecie, B.y).sub(0.7))); })
            .Else(() => { czapka.ile.assign(q); czapka.kier.assign(normalize(lokalnie.sub(vec3(0, 0, B.y)).add(vec3(0, 0, 0.05)))); });
        });
        const po = zm(float, max(0, w.sub(T)));
        // Żar trzyma się najdłużej przy ziemi i na złamaniu, ale po dwóch minutach nie ma go już nigdzie.
        const gdzie = max(exp(max(0, lokalnie.z).mul(-0.55)), exp(ciecie.sub(lokalnie.z).abs().mul(-1.1)).mul(0.9)).mul(0.75).add(0.25);
        const swiezy = exp(po.negate().div(l2.mul(POZAR.zar[1]).add(POZAR.zar[0]))).mul(gdzie), tli = exp(po.div(-95)).mul(0.34).mul(exp(max(0, lokalnie.z).mul(-1.1))).mul(spada(80, 150, po));
        vKora.assign(vec4(smoothstep(T.mul(0.2), T, w), smoothstep(T.mul(0.35), T, w).mul(max(swiezy, tli)), lokalnie.z, czapka.ile));
      });
    });
  }
  /** Wysokość gruntu po lądowaniu w punkcie `xy` od środka, względem płyty. */
  const [plyta, koniecSkarpy] = WYSOKOSC.plyta;
  const poziom = xy => mapa ? texture(mapa.tekstura, xy.mul((mapa.n - 1) / (2 * mapa.zasieg * mapa.n)).add(0.5)).level(0).r.mul(smoothstep(plyta, koniecSkarpy, length(xy))) : float(0);
  /** Przewracający się pień: obrót gotowego położenia `pos` (zmienna) wokół nasady, na zewnątrz od cytadeli i aż do stoku. */
  function przewroc({ kod, typ, D0, pos, n }) {
    if (n && czapka) n.assign(normalize(mix(n, czapka.kier, czapka.ile.mul(0.8))));
    If(jest(floor(kod.div(KOD)), LOS.upada), () => {
      const [los, w] = rozloz(kod), [, l2, l3] = losy(typ), xy = zm(vec2, odSrodka(D0));
      const po = zm(float, w.sub(trwaKorona(los, l3).add(2.5).add(l2.mul(24)))), u = zm(float, clamp(po.div(2.7), 0, 1));
      If(u.greaterThan(0), () => {
        const na = zm(vec2, kierunekUpadku(xy, l3)), DL = 9, spadek = poziom(xy.add(na.mul(DL))).sub(poziom(xy)).div(DL);
        // Do ziemi brakuje kilku stopni: leżący pień opiera się na resztkach gałęzi. Po uderzeniu lekko odbija.
        const odbicie = sin(clamp(po.sub(2.7).div(0.45), 0, 1).mul(Math.PI)).mul(0.045);
        const kat = zm(float, float(1.5).sub(clamp(spadek, -0.6, 0.6)).mul(u.mul(u).mul(u.mul(-0.55).add(1.55)).sub(odbicie)));
        const obroc = v => { const wz = zm(float, dot(v.xy, na)), cz = cos(kat), sz = sin(kat); return vec3(v.xy.add(na.mul(wz.mul(cz.sub(1)).add(v.z.mul(sz)))), v.z.mul(cz).sub(wz.mul(sz))); };
        pos.assign(D0.xyz.add(obroc(zm(vec3, pos.sub(D0.xyz)))));
        if (n) n.assign(obroc(zm(vec3, n)));
      });
    });
  }
  /**
   * Barwa kory po ogniu: `sucha` — barwa ze światłem, `probka` — próbka tekstury kory, `swiatloKory` — światło gładkiego pnia, `teren` — { n, miejsce, swiatlo(n) }
   * do rzeźby popękanych płatów. Czerń w szczelinach, grafit na płatach, popiół tam, gdzie płat wystaje, i jasne drewno, z którego kora odpadła.
   */
  function barwaKory(sucha, probka, swiatloKory, teren = null) {
    // AGENT: na krawędzi trójkąta cieńszego od piksela (MSAA) wartości z wierzchołków wychodzą daleko poza swój zakres. Bez tych granic kurcząca się
    // gałąź dawała jeden piksel o jasności tysięcy i biały błysk na pół ekranu.
    const w = zm(vec3, clamp(sucha, 0, 1.5)), spalenie = zm(float, clamp(vKora.x, 0, 1)), zarzy = zm(float, clamp(vKora.y, 0, 1)), zlamane = zm(float, clamp(vKora.w, 0, 1)), h = zm(float, probka.r);
    // Pochodne przed warunkiem, bo w nim już nie wolno.
    const sx = teren && zm(vec3, dFdx(teren.miejsce)), sy = teren && zm(vec3, dFdy(teren.miejsce)), ux = teren && zm(vec2, dFdx(teren.uv)), uy = teren && zm(vec2, dFdy(teren.uv));
    If(vKora.x.greaterThan(0.004), () => {
      const osw = zm(vec3, clamp(swiatloKory, 0, 6));
      if (teren) {
        // Spadek wysokości z różnicy o teksel w obie strony. AGENT: pochodna samej próbki jest stała w całym tekselu, więc z bliska kora była mozaiką kwadratów.
        const krok = zm(float, max(1 / teren.bok, max(length(ux), length(uy)))), wys = (x, y) => teren.probka(vec2(x, y), ux, uy).r;
        const hu = zm(float, wys(krok, 0).sub(wys(krok.negate(), 0)).div(krok.mul(2))), hv = zm(float, wys(0, krok).sub(wys(0, krok.negate())).div(krok.mul(2)));
        const hx = zm(float, hu.mul(ux.x).add(hv.mul(ux.y))), hy = zm(float, hu.mul(uy.x).add(hv.mul(uy.y)));
        const N = teren.n, R1 = zm(vec3, cross(sy, N)), R2 = zm(vec3, cross(N, sx)), wyzn = zm(float, dot(sx, R1));
        const nowa = normalize(N.mul(wyzn.abs().add(1e-9)).sub(R1.mul(hx).add(R2.mul(hy)).mul(sign(wyzn).mul(0.16))));
        osw.assign(mix(osw, clamp(teren.swiatlo(nowa), 0, 6), spalenie));
      }
      // Kora ma w liniowej barwie średnio 0,23: niżej są szczeliny, wyżej wierzchy płatów.
      const szczelina = spada(0.035, 0.16, h), plat = smoothstep(0.09, 0.4, h), migot = sin(U.czas.mul(2.1).add(vKora.z.mul(3.7))).mul(0.25).add(0.8);
      const plamy = zm(float, teren ? szum(vec2(teren.miejsce.x.add(teren.miejsce.y).mul(1.7), teren.miejsce.z.mul(0.9))) : float(0.5)), drobne = zm(float, teren ? szum(vec2(teren.miejsce.x.sub(teren.miejsce.y).mul(7.3), teren.miejsce.z.mul(4.1)).add(31)) : float(0.5));
      const barwa = zm(vec3, mix(vec3(0.009, 0.0085, 0.008), vec3(0.058, 0.054, 0.05), plat));
      barwa.assign(mix(barwa, POPIOL.mul(1.2), smoothstep(0.4, 0.74, plamy.mul(0.6).add(plat.mul(0.4))).mul(plat).mul(drobne.mul(0.5).add(0.5))));
      // Miejscami kora odpadła i widać jasne drewno, najwięcej na złamaniach.
      const drewno = smoothstep(0.62, 0.78, plamy.mul(0.55).add(drobne.mul(0.45)).add(zlamane.mul(0.3)));
      barwa.assign(mix(barwa, mix(vec3(0.075, 0.046, 0.026), vec3(0.23, 0.15, 0.084), smoothstep(0.05, 0.35, h)), drewno.mul(mix(0.55, 0.8, zlamane))));
      w.assign(mix(w, barwa.mul(osw), spalenie).add(zar(zarzy.mul(0.9).add(0.55)).mul(szczelina.mul(0.92).add(0.08)).mul(zarzy).mul(migot).mul(2.6)));
    });
    return w;
  }

  // ------------------------------------------------------------------------------------------------ obrazki (daleki las)

  const vObr = varyingProperty('vec4', 'vPozarObrazka'), vPien = varyingProperty('vec4', 'vPozarPnia'), vBlask = varyingProperty('vec3', 'vPozarBlasku');
  /**
   * Obrazek drzewa: korona znika jak w drzewie z bliska, a zostający pień rysuje piksel, bo na obrazku zasłaniała go korona.
   * `lok` — nasada, `rog` — (−1…1, −1…1) w kadrze obrazka, `bok` — bok kadru w metrach modelu, `ku` — kierunek do oka. Zwraca mnożnik barwy.
   */
  function obrazek({ kod, typ, lok, rog, bok, ku }) {
    const barwa = vec3(1).toVar();
    barwa.assign(vec3(1)); vObr.assign(vec4(0)); vPien.assign(vec4(0)); vBlask.assign(vec3(0));
    If(kod.greaterThan(0.5), () => {
      const [los, w] = rozloz(kod), [, l2, l3] = losy(typ).map(l => zm(float, l)), T = zm(float, trwaKorona(los, l3));
      const zyje = jest(los, LOS.zyje), u = zm(float, w.div(T)), os = w.div(400);
      const zjedzone = zm(float, select(zyje, smoothstep(0.5, 1, os).mul(0.25), smoothstep(0.12, 1, u))), suche = select(zyje, clamp(os.mul(1.2), 0, 1), smoothstep(0, 0.35, u));
      barwa.assign(mix(vec3(1), vec3(1.5, 0.47, 1.02), suche).mul(mix(1, 0.12, smoothstep(0.35, 0.95, zjedzone))));
      const tliSie = select(zyje, float(0), smoothstep(0.02, 0.25, zjedzone).mul(spada(0.85, 1, zjedzone)));
      const pien = select(jest(los, LOS.pniak).or(jest(los, LOS.stoi)).or(jest(los, LOS.upada).and(w.lessThan(T.add(4).add(l2.mul(24))))), smoothstep(0.4, 1, u), float(0));
      const zarPnia = smoothstep(0.35, 1, u).mul(exp(max(0, w.sub(T)).negate().div(l2.mul(POZAR.zar[1]).add(POZAR.zar[0]))));
      vObr.assign(vec4(zjedzone, tliSie, pien, zarPnia));
      const xy = zm(vec2, odSrodka(lok));
      vBlask.assign(swiatloDrzewa(xy, normalize(vec3(xy.div(max(length(xy), 1)).mul(-0.8), 0.7)), typ).mul(1.5));
      // Oś pnia w kadrze idzie pionowo, skrócona o wysokość oka.
      vPien.assign(vec4(rog.x.mul(bok).mul(0.5), rog.y.mul(bok).mul(0.5).div(max(length(ku.xy), 0.12)).add(7.6),
        mix(float(15), wysokoscPnia(los, l2, l3), smoothstep(T.add(0.6), T.add(3), w)), typ));
    });
    return barwa;
  }
  /** Krycie zostającego pnia w pikselu 0…1: stożek z kilkoma kikutami konarów, nigdy cieńszy niż to, co widać. */
  function kikut() {
    const x = vPien.x, z = vPien.y, px = zm(float, max(fwidth(x), 0.01)), pz = zm(float, max(fwidth(z), 0.01)), krycie = zm(float, 0);
    If(vObr.z.greaterThan(0.01), () => {
      const odcinek = (od, r) => clamp(r.sub(od).div(px).add(0.5), 0, 1).mul(clamp(r.mul(2).div(px), 0.2, 1));
      const wPionie = clamp(z.div(pz).add(0.5), 0, 1).mul(clamp(vPien.z.sub(z).div(pz).add(0.5), 0, 1));
      krycie.assign(odcinek(x.abs(), mix(0.46, 0.24, clamp(z.div(6.2), 0, 1))).mul(wPionie).mul(step(z, 6.3)));
      for (const [h, kier, stromo] of [[4.7, 1, 1.35], [6.05, -1, 1.6], [6.15, 1, 1.2]]) {
        const los = fract(vPien.w.mul(31.7).add(h * 0.37)), dl = los.mul(0.75).add(0.3), t = clamp(x.mul(kier), 0, dl), od = z.sub(h).sub(t.mul(stromo));
        krycie.assign(max(krycie, clamp(float(0.15).sub(od.abs().mul(0.55)).div(px).add(0.5), 0, 1).mul(step(0, x.mul(kier))).mul(step(x.mul(kier), dl)).mul(step(h, vPien.z)).mul(step(0.35, los)).mul(clamp(float(0.3).div(px), 0.15, 1))));
      }
      krycie.mulAssign(vObr.z);
    });
    return krycie;
  }
  const piksel = {
    /** Krycie próbek obrazka po ogniu: korona z progiem i pień. `prog` — zwykły próg krycia. */
    krawedz: (alfa, prog, udzial, bezMsaa) => {
      const p = zm(float, mix(prog, 1.03, vObr.x)), ostra = zm(float, clamp(alfa.sub(p).div(max(fwidth(alfa), 0.004)).add(0.5), 0, 1)), pien = zm(float, kikut());
      const krycie = zm(float, max(ostra, pien).mul(udzial));
      Discard(krycie.lessThan(mix(0.06, 0.5, bezMsaa)));
      return { krycie, pien: zm(float, pien.sub(ostra).max(0)), prog: p };
    },
    /** Barwa piksela przed mgłą: `liscie` — korona bez światła, `slonce` — światło tego miejsca. */
    barwa: (liscie, alfa, { pien, prog }, slonce) => {
      const osw = zm(vec3, slonce.add(vBlask)), kolor = liscie.mul(osw);
      const zarKorony = zar(float(1.3)).mul(spada(prog, prog.add(0.3), alfa).mul(vObr.y).mul(2.2));
      const zarPnia = zar(vObr.w.mul(0.8).add(0.5)).mul(vObr.w).mul(exp(max(0, vPien.y).mul(-0.4)).mul(0.9).add(0.12));
      return mix(kolor.add(zarKorony), WEGIEL.mul(1.5).mul(osw).add(zarPnia), step(0.02, pien));
    }
  };

  // ------------------------------------------------------------------------------------------------ trawa i ziemia

  /**
   * Ile dób rośnie już młoda trawa w punkcie `xy`, ujemne: jeszcze nie wzeszła. Wschodzi płatami między 0,3 a 1,7 doby, najpierw tam, gdzie leży mniej
   * popiołu, a na wypalonej skorupie pod strugami jeszcze później.
   */
  const odrost = (xy, r, plamy) => {
    const n = szum(xy.mul(0.083).add(5.2)).mul(0.5).add(plamy.mul(0.32)).add(szum(xy.mul(0.29).add(11.3)).mul(0.18));
    return U.odrost.sub(smoothstep(0.24, 0.86, n).mul(1.5).add(0.25)).sub(spada(80, strugi + 20, r).mul(1.6));
  };
  /** Po sześciu dobach wszędzie jest już zwykła łąka, więc trawa i grunt nie liczą pożaru wcale. */
  const slady = () => czynny().and(U.odrost.lessThan(6));
  /** Trawa, runo i krzewy: w spalonym miejscu kładą się i znikają pod ziemią, a po dobie wschodzą od nowa. */
  function spalone(lok) {
    const xy = zm(vec2, odSrodka(lok));
    If(slady().and(dot(xy, xy).lessThan((skraj + 70) ** 2)), () => {
      const { r, wiek, spalona, plamy } = ziemiaW(xy), rosnie = zm(float, odrost(xy, r, plamy));
      // Młoda trawa jest z początku niska: źdźbła wystają coraz wyżej.
      lok.z.subAssign(mix(smoothstep(0.2, 2.6, wiek).mul(1.1).add(step(2.6, wiek).mul(60)), spada(0, 1.3, rosnie).mul(0.55), step(0.1, rosnie)).mul(step(0.35, spalona)));
    });
  }
  /** Wspólne dla trawy i gruntu: { r, wiek ognia [s], spalona 0…1 }. Za frontem palą się tylko plamy. */
  function ziemiaW(xy) {
    const r = zm(float, poszarpany(xy)), plamy = zm(float, szum(xy.mul(0.052).add(13.1)).mul(0.62).add(szum(xy.mul(0.17).add(4.7)).mul(0.38)));
    const q = zm(float, clamp(r.sub(front).div(skraj - front), 0, 1)), prog = zm(float, mix(0.42, 0.86, pow(q, 0.6)));
    const spalona = zm(float, mix(smoothstep(prog, prog.add(0.07), plamy), 1, spada(front - 26, front + 10, r)));
    return { r, q, plamy, spalona, wiek: zm(float, U.czas.sub(mix(zaplon(min(r, front)), 12, step(front, r))).sub(q.mul(22)).sub(plamy.mul(1.5))) };
  }

  /**
   * Barwa gruntu po ogniu. `barwa` (zmienna) — gotowy grunt planety ze światłem i mgłą, `dzien` — jasność miejsca w dzień,
   * `mikro` — drobny szum gruntu, `woda` — udział tafli.
   */
  function ziemia({ lok, barwa, dzien, woda, mikro }) {
    const xy = zm(vec2, odSrodka(lok)), px = zm(float, max(length(fwidth(xy)), 0.001));
    If(slady().and(dot(xy, xy).lessThan(blask * blask)), () => {
      const E = zm(vec3, swiatlo(xy, vec3(0, 0, 1), szum(xy.mul(0.02))));
      If(dot(xy, xy).lessThan((skraj + 90) ** 2), () => {
        const { r, q, plamy, spalona, wiek } = ziemiaW(xy), rosnie = zm(float, odrost(xy, r, plamy));
        // Po kilku dobach pogorzelisko jest znowu zwykłą łąką planety.
        const jest1 = zm(float, spalona.mul(smoothstep(0, 4.5, wiek)).mul(odw(woda)).mul(spada(1, 2.6, rosnie)));
        // Pod strugami wypalona, wygładzona skorupa ze smugami od środka, dalej ściółka: węgiel, a na niej jasne plamy popiołu.
        const d = zm(float, length(xy)), kier = xy.div(max(d, 1)), smugi = zm(float, szum(vec2(kier.x.mul(23).add(kier.y.mul(9)), kier.y.mul(23).sub(kier.x.mul(9))).add(d.mul(0.006))).mul(0.6).add(szum(kier.mul(71).add(d.mul(0.011))).mul(0.4)));
        // Obrót i wygięcie zdejmują z plam popiołu kratkę szumu.
        const krzywe = zm(vec2, vec2(xy.x.mul(0.8).sub(xy.y.mul(0.6)), xy.x.mul(0.6).add(xy.y.mul(0.8))).add(vec2(szum(xy.mul(0.47).add(3.9)), szum(xy.mul(0.53).add(17.2))).mul(3.4)));
        const drobne = zm(float, szum(krzywe.mul(0.31).add(2.3))), duze = zm(float, szum(krzywe.mul(0.075).add(9.1)));
        const skorupa = mix(vec3(0.026, 0.0225, 0.0195), vec3(0.105, 0.094, 0.079), smoothstep(0.42, 0.86, smugi.mul(0.75).add(duze.mul(0.25)))).mul(mix(0.8, 1.15, drobne));
        const popiol = smoothstep(0.56, 0.8, drobne.mul(0.55).add(duze.mul(0.45)).add(plamy.sub(0.5).mul(0.3)));
        const sciolka = mix(mix(vec3(0.03, 0.026, 0.0225), vec3(0.072, 0.052, 0.034), smoothstep(0.35, 0.75, plamy).mul(0.55).add(q.mul(0.35)).min(1)), POPIOL, popiol.mul(mix(0.62, 0.3, q)));
        const spalony = zm(vec3, mix(skorupa, sciolka, smoothstep(strugi - 46, strugi + 22, r)).mul(mikro.mul(1.5).add(1).max(0.25)));
        // Osmalony pas przed samym spaleniem i na skraju: trawa zżółkła, jeszcze nie popiół.
        const zolkle = spada(front - 10, front + 95, r).mul(smoothstep(1, 8, U.czas)).mul(odw(woda)).mul(spada(0.5, 1.8, U.odrost)), jas = dot(barwa, vec3(0.3, 0.59, 0.11));
        barwa.assign(mix(barwa, jas.mul(vec3(1.5, 1.02, 0.5)), zolkle.mul(0.72)));
        // Świeża zieleń: na brzegu płatu rzadka, popiół prześwituje między źdźbłami.
        const zielono = smoothstep(0, 0.55, rosnie.add(drobne.sub(0.5).mul(0.34)));
        spalony.assign(mix(spalony, vec3(0.056, 0.092, 0.022).mul(mikro.mul(1.2).add(1).max(0.4)).mul(drobne.mul(0.5).add(0.75)), zielono.mul(0.88)));
        // Blisko kamery popiół ma ziarno, a żar rozpada się na pojedyncze węgielki. Dalej tych szczegółów i tak nie widać.
        const ziarno = zm(float, 0.5), widacZiarno = zm(float, spada(0.03, 0.15, px));
        If(widacZiarno.greaterThan(0.01), () => { ziarno.assign(mix(0.5, szum(xy.mul(7.3).add(2.2)).mul(0.55).add(szum(xy.mul(19.7).add(9.4)).mul(0.45)), widacZiarno)); });
        spalony.mulAssign(ziarno.mul(1.1).add(0.45));
        barwa.assign(mix(barwa, spalony.mul(dzien.add(E.mul(1.25))), jest1));
        // Żar: świeży na całej powierzchni, potem tylko w szczelinach, coraz rzadszych. Pod strugami ziemia trzyma ciepło dłużej.
        const szczelina = (skala, przes, ostro) => { const p = xy.mul(skala).add(przes), s = szum(p.add(szum(p.mul(0.31)).mul(2.4))); return smoothstep(ostro, 1, odw(s.mul(2).sub(1).abs())); };
        // Z bliska żar to rozsypane węgle w przerywanych szczelinach, z daleka tylko ich średnia jasność.
        const wegle = zm(float, smoothstep(0.5, 0.86, szum(xy.mul(2.3).add(7.7)).mul(0.55).add(szum(xy.mul(0.9).add(1.3)).mul(0.45)))), blisko = zm(float, spada(0.35, 1.6, px));
        const cienkie = mix(szczelina(0.62, 5.1, 0.86), 0.09, smoothstep(0.5, 2.2, px)).mul(mix(1, wegle.mul(1.5).add(0.06), blisko)), grube = szczelina(0.17, 2.7, 0.9).mul(mix(1, wegle.add(0.1), blisko));
        const po = zm(float, max(wiek, 0)), stygnie = zm(float, exp(po.div(-8)).mul(0.6).add(exp(po.negate().div(mix(74, 50, smoothstep(strugi, front, r)))).mul(0.4))), falujeZar = szum(xy.mul(0.11).add(vec2(U.czas.mul(0.21), U.czas.mul(-0.13)))).mul(0.8).add(0.45);
        const swieze = exp(wiek.sub(1.2).div(2.6).mul(wiek.sub(1.2).div(2.6)).negate()).mul(step(0, wiek));
        const zarzy = zm(float, max(max(cienkie, grube.mul(0.85)), wegle.mul(wegle).mul(blisko).mul(0.5)).mul(stygnie).mul(falujeZar).mul(smoothstep(0.34, 0.6, plamy.add(stygnie.mul(0.32)))).add(swieze.mul(drobne.mul(0.7).add(0.35))).mul(mix(1, smoothstep(0.42, 0.7, ziarno).mul(2.1).add(0.1), widacZiarno)));
        barwa.addAssign(zar(zarzy.mul(0.85).add(0.42)).mul(zarzy).mul(jest1.mul(1.5)));
        E.mulAssign(odw(jest1));
      });
      barwa.addAssign(barwa.add(0.012).mul(E).mul(1.7));
    });
  }

  /** Co klatkę: czas pożaru, pierścień blasku z `pierscienBlasku`, światło nocy (Vector3 z `nocPlanety` albo null), moc hamulców 0…1,2, wysokość podstawy [m] i ile dób miasto już stoi. */
  function ustaw(czas, start, ring, noc = null, ham = 0, wys = 5000, dni = 0) {
    U.strugi.value.set(ham, wys); U.odrost.value = Math.min(dni, 9);
    U.czas.value = czas; U.start.value = start;
    U.blask.value.set(ring.r, ring.szer, ring.moc, 0);
    if (noc) U.odNocy.value.set(1 / noc.x, 1 / noc.y, 1 / noc.z);
  }
  /** Po utworzeniu haków lądowiska: `rosliny` z maską zabudowy. */
  const podlacz = l => { ladowisko = l; };
  return { U, podlacz, przygotujKore, ustaw, czynny, odSrodka, kodDrzewa, rozloz, losy, trwaKorona, jest, stoi, bezLisci, plomien, swiatlo, swiatloDrzewa, swiatloKadluba, kartka, progLiscia, zarLiscia, kora, przewroc, barwaKory, obrazek, piksel, spalone, ziemia };
}
