// Budowa miasta — WSPÓLNY MATERIAŁ budowli z naszego generatora (umowa `tn-1`, 2026-12-08; kontrakt w notatkach sesji:
// `kontrakt-budynkow-generatora.md`). Budowla nie ma tekstur: obraz liczy się z danych w wierzchołkach (eksporter
// `.tmp/blender/miasto-tn/eksport_tn.py`):
//   uv (TEXCOORD_0) — UV w METRACH (płyty okładziny, dachu, nawierzchni), uv1 (TEXCOORD_1) — UV modułu 0..1 (rama i szprosy okna,
//   skrzydła drzwi, ogniwa paneli, wentylator), color (COLOR_0) — barwa × barwa bazowa roli × 0,5 | AO, _rola — (rola z palety,
//   id lokalu), _par — par ściany (okno: W, H, N; światło: moc, udział za dnia, tint; urządzenia: rodzaj).
// JEDEN graf i jeden pipeline na wszystkie budowle (oba poziomy szczegółu) — partie instancji jak `materialCcg(…, { partia, giecie })`
// (rekord iBmA, iBmB, iBmC = (κ, yF, …)), gięcie po łuku jak `giecieBudynkow.js`. Noc: lokal świeci, gdy hasz(id lokalu, ziarno
// egzemplarza) < udział egzemplarza (40–70%) — każdy egzemplarz inaczej, okna jednego lokalu razem. Dzień / noc — `U.uNoc`.
// Drobne linie (rama 7 cm, szprosy 3 cm, fugi) wygładzane z `fwidth` — z daleka zlewają się w średnią barwę zamiast migotać.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, cameraWorldMatrix, frontFacing, clamp, cos, cross, dFdx, dFdy, dot, exp2, float, floor, fract, fwidth, length, log2, max, min, mix, modelViewMatrix, normalLocal, normalWorld,
  normalView, output, positionGeometry, positionView, positionViewDirection, property, reflect, select, sin, smoothstep, sqrt, step, uniform, varying, varyingProperty,
  vec2, vec3, vec4
} from 'three/tsl';
import { wygnijKarta } from '../budynki-miasta/giecieKarty.js';
import { JEZYK_BUDOWY as J } from './jezykBudowy.js';
import { drukWPunkcie, uCzasDruku } from './drukGlowica.tsl.js';
import { mocOkien, oknaDomu, zapalone } from './zapalanie.tsl.js';
import { bezRuchuTn, ruchTn } from './ruchTn.js';
import { POLE, ekranStadionuTn, ramaPolaTn, scenaTn, widowniaTn } from './stadionTn.js';
import { NIEBO, hasz31, szum3 } from '../budynki-miasta/material.js';
import { SZKLO_CCG } from '../budynki-miasta/ccg.js';
import { materialSzybMiasta, normalnaTafli, odbicieOkna } from './szkloMiasta.js';
import { blaskOkna, ogienTn, sadzaNa, wysokoscRuiny } from './ogienNaScianie.tsl.js';
import { fakturaTn } from './fakturaTn.js';
import { swiatloWneki, wnetrzeOkna } from './wnetrzaOkien.tsl.js';

/** Paleta ról (umowa tn-1, § 3a; handel 16–22 — § 9a) — numer = wartość `_rola.x`. */
export const PALETA_TN = Object.freeze(['okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia',
  'meble', 'panel-pv', 'swiatlo', 'szklo', 'drzwi', 'swietlik', 'zielen',
  'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna', 'okno-biuro',
  // przemysł (umowa § 10a, numery 24–30; `para` rysuje osobny materiał przezroczysty — `materialTnPara`)
  'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy',
  // szyba z wnętrzem: rysuje ją osobny materiał przezroczysty (`szkloMiasta.js`), a przy dawnym szkle ten, jak świetlik.
  // Ułamek przy numerze roli to klucz tafli (`oznaczTafle`), dlatego rolę porównuje się z tolerancją pół
  'szyba']);
/**
 * PRZEMYSŁ (umowa tn-1, § 10a; fabryki „mają animacje, ze cos sie w nich dzieje” — słowa użytkownika): wszystko z czasu
 * strony (`uCzasTn`) i id części / ziarna egzemplarza, bez kodu per budynek.
 *  - `zar` — żar pieców (emisja > 1 także w dzień: piec pracuje), powolny puls; palenisko migocze i jest jaśniejsze u dołu,
 *    ciekły metal — wolne smugi; barwa pomarańczowa bez wybielania (zielony ≤ 0,3 czerwonego);
 *  - `lampa-ostrz` — bursztyn w barwie ściany: tryb 0 krótki błysk (okres z `par.z`), 1 puls, 2 stale; faza z id;
 *  - `tasma` — progi taśmy przewijane wzdłuż biegu (metry = u × długość, prędkość `par.z`), jasne brzegi;
 *  - `szklo-hali` — dzień: blade cyjanowe szkło z ramą i szprosami; noc: ciepłe światło hali (część hal ciemna z haszu id),
 *    kwatery różnej jasności, wielkie kwatery ciemniej (bez białych plam bloomu);
 *  - `plama` — za dnia nawierzchnia; nocą krąg światła lampy (poniżej progu bloomu);
 *  - `pasy` — farba bursztyn / grafit na nawierzchni (rama, kreskowanie, pasy ukośne), nie świeci.
 */
export const PRZEMYSL_TN = Object.freeze({
  zar: { barwa: [1.0, 0.27, 0.05], metal: [1.0, 0.42, 0.09], moc: 2.6, puls: 0.16, okresPulsu: 7.0 },
  lampa: { moc: 4.0, zgaszona: 0.05, blysk: 0.16, dzien: 0.8 },
  tasma: { prog: 0.5, szerProgu: 0.05, guma: [0.035, 0.035, 0.04], listwa: [0.17, 0.17, 0.18], brzeg: [0.50, 0.47, 0.40] },
  szkloHali: { dzien: [0.30, 0.50, 0.55], noc: [1.0, 0.58, 0.27], moc: 0.85, pali: 0.8, rama: 0.09, szpros: 0.05 },
  plama: { ciepla: [1.0, 0.76, 0.46], zimna: [0.80, 0.90, 1.0], moc: 2.2 },
  pasy: { farba: [0.60, 0.40, 0.03], czern: [0.025, 0.025, 0.028], rama: 0.15, kreska: 0.2, okresKreski: 1.2, okresPasow: 0.6 }
});
/**
 * HANDEL (umowa tn-1, § 9): barwy reklam (liniowo) — cyjan, magenta, koral, złoto; jasność nocą (emisja > 1 tylko na
 * rurkach, piktogramach i grzbietach fal — poświata zostaje przy nich), udział za dnia (ekrany widoczne, nie oślepiają;
 * witryny — sklepy otwarte), czasy treści ekranów [s].
 */
export const HANDEL_TN = Object.freeze({
  // liniowo i głęboko nasycone (po sRGB: cyjan, magenta, koral, złoto — nie pastele); kolejność cyklu ekranów
  barwy: [[0.0, 0.62, 1.0], [1.0, 0.02, 0.45], [1.0, 0.16, 0.06], [1.0, 0.42, 0.04]],
  noc: { ekran: 1.35, szyld: 1.2, neon: 3.0, witryna: 1.15 }, dzien: { ekran: 0.6, szyld: 0.45, neon: 0.16, witryna: 0.8 },
  slajd: [7, 12], przejscie: 0.07
});
/** Czas reklam [s] — jeden uniform wszystkich materiałów tn-1 (strona: czas klatki; zrzuty — zamrożony). */
const uCzasTn = uniform(0);
export function ustawCzasTn(s) { uCzasTn.value = s; }
/**
 * DRUK BUDOWLI (stopniowy wzrost zabudowy, strona budowy — `wzrostBudowy.js`, 2026-12-09): WARIANT materiału
 * (`materialTn(U, { druk: true })` — osobny graf budowany raz, strona zakłada go tylko partiom, w których coś się drukuje;
 * reszta i miasto złożone — dawny materiał bit w bit). Rekord egzemplarza: `iBmB.z` = t0 [s czasu wzrostu], `iBmC.z` = numer
 * druku (0 — budynek gotowy). Budynek rośnie tylko POD GŁOWICĄ drukarki: czy punkt już stoi i kiedy powstał, mówi `drukWPunkcie`
 * (`drukGlowica.tsl.js`, ta sama funkcja prowadzi drukarkę). Fragmenty, do których głowica nie doszła, są odrzucane (`maskNode`, także w passie cienia — cień rośnie z budynkiem); materiał jest dwustronny: tył ścian budynku
 * w druku to PRZEKRÓJ (świeży materiał zamiast pustego wnętrza), tył gotowych budynków partii odrzucony (jak jednostronny).
 * Na linii świeci cienki pas (luminancja > 1), tuż pod nią świeży materiał (jaśniejszy, z warstwami druku) stygnie przez
 * `stygniecie` s do zwykłej barwy; światła budynku (okna, neony, żar, lampy) czekają na koniec druku.
 */
export const DRUK_TN = Object.freeze({
  swiezy: [0.74, 0.72, 0.67], przekroj: [0.60, 0.57, 0.52], warstwa: 0.3,
  // linia pracy, żar i stygnięcie — wspólne z budową dróg (`jezykBudowy.js`)
  stygniecie: J.stygniecie, linia: J.linia, mocLinii: J.mocLinii, szerLinii: J.szerLinii, zar: J.zar, mocZaru: J.mocZaru
});
/** Czas wzrostu [s] (czas symulacji strony budowy — pauza stoi, 3× biegnie szybciej). */
const uCzasWzrostu = uCzasDruku;
export function ustawCzasWzrostuTn(s) { uCzasWzrostu.value = s; }
const R = Object.fromEntries(PALETA_TN.map((n, i) => [n, i]));
/** Stałe wyglądu (Terra Nova): szkło okien, zasłony, udział świecących lokali, światło okien za dnia. */
export const WYGLAD_TN = Object.freeze({ szklo: [0.030, 0.105, 0.115], zaslona: [0.16, 0.40, 0.40], udzial: [0.40, 0.70], oknaDzien: 0.10, wagaAO: 0.6, wagaAODach: 0.3 });

/**
 * Bryła daleka: `okna` — ile światła daje zapalone okno nocą, `kratka` — najmniejsza szerokość kratki światła [piksele], `reklamy` — jasność neonów i ekranów, `cieple` / `chlodne` — barwy świateł, `szklo` — jaka część
 * szyby odbija niebo, `barwa` — ile własnej barwy szyby widać w dzień. `szeroko` — ile okien ma kratka wszerz (9 to prawie całe piętro), `pionowe` — część domów z pionowymi pasami zamiast pięter,
 * `udzial` — mnożnik liczby zapalonych kratek, `kontrast` 0…1 — ile zostaje z różnicy między zapaloną a ciemną. Średnie światło ściany nie zależy od `udzial` ani `kontrast`: mniej kratek świeci mocniej,
 * a ciemne dostają resztę. Miasto oglądane z lotu nadpisuje, co chce, w `materialTn(U, { zrodlo, daleka })`. Dobrane do dawnego rysowania w nocnej i dziennej panoramie. Barwę tafli niesie model (`scripts/grupy/tn.mjs`).
 */
export const DALEKA_TN = Object.freeze({ okna: 0.53, kratka: 2.0, reklamy: 1.2, cieple: [1.0, 0.80, 0.56], chlodne: [0.82, 0.93, 1.0], udzialCieplych: 0.82, szklo: 0.6, barwa: 0.75, szeroko: 1, pionowe: 0, udzial: 1, kontrast: 1 });

const _cache = new Map();

/** Pokrycie piksela linią o półszerokości `w` [m] w odległości `d` [m] od osi (wygładzone `fwidth`; z daleka → udział w = średnia). */
const linia = (d, w0, okres) => {
  const w = float(w0);
  const fw = max(fwidth(d), 1e-5);
  const ostra = clamp(w.sub(d).div(fw).add(0.5), 0.0, 1.0);
  return mix(ostra, clamp(float(w).mul(2.0).div(okres), 0.0, 1.0), smoothstep(w, float(w).mul(4.0), fw));
};

// — HANDEL: pomocniki budowane w miejscu (zwykłe funkcje JS składające węzły — bez `setLayout`, pułapki 1 i 35)
/** Barwa reklam z cyklu cyjan → magenta → koral → złoto → cyjan; `t` dowolne (okres 1). */
const paleta = (t) => {
  const [c0, c1, c2, c3] = HANDEL_TN.barwy.map((c) => vec3(...c));
  const t4 = fract(t).mul(4.0).toVar(), f = fract(t4).toVar();
  const k = floor(t4);
  const m0 = step(abs(k), 0.5), m1 = step(abs(k.sub(1.0)), 0.5), m2 = step(abs(k.sub(2.0)), 0.5), m3 = step(abs(k.sub(3.0)), 0.5);
  return mix(c0, c1, f).mul(m0).add(mix(c1, c2, f).mul(m1)).add(mix(c2, c3, f).mul(m2)).add(mix(c3, c0, f).mul(m3));
};
/** Odległość od odcinka a–b (vec2). */
const odc = (p, a, b) => {
  const bx = b[0] - a[0], by = b[1] - a[1];          // liczby JS (nie węzły) — długość odcinka do mianownika
  const pa = p.sub(vec2(...a)), ba = vec2(bx, by);
  const h = clamp(dot(pa, ba).div(bx * bx + by * by), 0.0, 1.0);
  return length(pa.sub(ba.mul(h)));
};
/** Odległość od okręgu (środek c, promień r). */
const okr = (p, c, r) => abs(length(p.sub(vec2(...c))).sub(r));
/** Odległość ze znakiem od prostokąta (środek c, półboki b). */
const prost = (p, c, b) => {
  const q = abs(p.sub(vec2(...c))).sub(vec2(...b));
  return length(max(q, vec2(0.0))).add(min(max(q.x, q.y), 0.0));
};
/**
 * PIKTOGRAM (bez napisów): odległość od linii rysunku w układzie p ∈ [−1, 1]² — 0 kubek, 1 butelka, 2 torba, 3 nuta,
 * 4 gwiazda, 5 strzałki »», 6 pierścienie, 7 kieliszek. Wszystkie liczone, wybór maską (tylko piksele handlu — blok `If`).
 */
const piktogram = (p, typ) => {
  const d0 = min(min(abs(prost(p, [-0.12, -0.14], [0.40, 0.44])), okr(p, [0.36, -0.08], 0.2)), min(odc(p, [-0.26, 0.48], [-0.18, 0.78]), odc(p, [0.0, 0.48], [0.08, 0.78])));
  const d1 = abs(min(prost(p, [0.0, -0.32], [0.27, 0.48]), prost(p, [0.0, 0.42], [0.1, 0.3])));
  const d2 = min(abs(prost(p, [0.0, -0.26], [0.54, 0.44])), max(okr(p, [0.0, 0.18], 0.27), float(0.18).sub(p.y)));
  const d3 = min(okr(p, [-0.24, -0.5], 0.2), min(odc(p, [-0.04, -0.5], [-0.04, 0.66]), odc(p, [-0.04, 0.66], [0.38, 0.36])));
  const a = atan(p.y, p.x), r = length(p);
  const tri = abs(fract(a.mul(5.0 / (2.0 * Math.PI)).add(0.25)).mul(2.0).sub(1.0));
  const d4 = abs(r.sub(mix(0.36, 0.82, tri))).mul(0.7);
  const d5 = min(min(odc(p, [-0.62, 0.5], [-0.12, 0.0]), odc(p, [-0.12, 0.0], [-0.62, -0.5])), min(odc(p, [0.02, 0.5], [0.52, 0.0]), odc(p, [0.52, 0.0], [0.02, -0.5])));
  const d6 = min(okr(p, [0, 0], 0.72), min(okr(p, [0, 0], 0.4), okr(p, [0, 0], 0.1)));
  const d7 = min(min(odc(p, [-0.56, 0.56], [0.56, 0.56]), min(odc(p, [-0.56, 0.56], [0.0, 0.0]), odc(p, [0.56, 0.56], [0.0, 0.0]))),
    min(odc(p, [0.0, 0.0], [0.0, -0.56]), odc(p, [-0.3, -0.56], [0.3, -0.56])));
  const m = (i) => step(abs(typ.sub(i)), 0.5);
  return d0.mul(m(0)).add(d1.mul(m(1))).add(d2.mul(m(2))).add(d3.mul(m(3))).add(d4.mul(m(4))).add(d5.mul(m(5))).add(d6.mul(m(6))).add(d7.mul(m(7)));
};
/** Kreska piktogramu (półgrubość `w`, wygładzenie `aa` w jednostkach p) i miękka poświata wokół. */
/** Opadanie 1 → 0 na odcinku [0, a] (zamiast smoothstep(a, 0, x) — odwrócone stałe krawędzie to błąd WGSL, pułapka 6). */
const opad = (a, x) => float(1.0).sub(smoothstep(0.0, a, x));
const kreska = (d, w, aa) => clamp(float(w).add(aa).sub(d).div(aa.mul(2.0)), 0.0, 1.0);

/**
 * Materiał budowli `tn-1`. `U` — uniformy strony (`uNoc`, `uZasilanie`). `giecie` — rekord z `iBmC` (κ, yF) i gięcie po łuku.
 * `szyby` — zamiast ścian szyby z wnętrzem: ten sam rekord i ta sama pozycja, osobny rysunek przezroczysty (`szkloMiasta.js`).
 */
export function materialTn(U, { giecie = true, druk = false, szyby = false, zrodlo = null, daleka = null } = {}) {
  const klucz = (giecie ? 'g' : 'p') + (druk ? '-druk' : '') + (szyby ? '-szyby' : '') + (zrodlo ? `-${zrodlo.nazwa}` : '') + (daleka ? `-${JSON.stringify(daleka)}` : ''), DAL = { ...DALEKA_TN, ...daleka };
  if (_cache.has(klucz)) return _cache.get(klucz);
  // Skąd wierzchołek i rekord: atrybuty partii albo wspólna pula grup (`grupyTn.js`). `atr` w wierzchołku, `atrP` w pikselu.
  const atr = zrodlo ? zrodlo.wierzcholek : attribute, atrP = zrodlo ? zrodlo.piksel : attribute, polozenie = zrodlo ? atr('position') : positionGeometry;
  const iA = atr('iBmA', 'vec4');
  const iB = atr('iBmB', 'vec4');
  const iC = giecie ? atr('iBmC', 'vec4') : null;
  // FLAGI EGZEMPLARZA (`iBmC.w`, poziomy szczegółu na egzemplarz — `budynki3D.js`): bit 0 — rysunek w passie sceny, bit 1 —
  // w mapie cienia; egzemplarz bez bitu zwija się do punktu (trójkąty zerowej powierzchni — bez rasteryzacji). Dzięki temu
  // jeden rekord niesie budynek poza kadrem tylko do cienia, a bliski budynek może rzucać cień tańszą bryłą daleką.
  const wysDruku = druk && iC ? varyingProperty('float', 'vTnWysDruku') : null;   // wysokość wierzchołka po ruchu — do linii druku
  const rA = iA, rB = iB, rC = iC;
  const pozycja = (bit) => Fn(() => {
    // rekord z puli raz do zmiennych: węzeł użyty najpierw w `If` byłby zerem poza gałęzią (`grupy.js`)
    const [iA, iB, iC] = zrodlo ? [rA, rB, rC].map((q) => q && vec4(q).toVar()) : [rA, rB, rC];
    const p = vec3(0.0).toVar();
    p.assign(polozenie);
    const nl = vec3(atr('normal', 'vec3')).toVar();
    // części ruchome (wirnik, głowica, winda): z zegara miasta, w układzie budowli (`ruchTn.js`)
    ruchTn(p, nl, { iA, iB, iC, cien: bit === 1, czasWzrostu: druk ? uCzasWzrostu : null, pole: zrodlo ? atr('_rola', 'vec2').x : null });
    if (druk && iC) wysDruku.assign(p.z);
    // gruz (stan 2): wysokość × 0,10…0,20 z haszu komórki 14 m — jak `materialCcg`
    // Stany od 8 to pożar (`ogienNaScianie.tsl.js`): osmalony budynek stoi cały, szkielet ma poszarpaną górę.
    const zn = step(1.5, iB.y).mul(step(iB.y, 4.0));
    if (iC) p.z.assign(wysokoscRuiny(iB.y, iC.z, p));
    const h = hasz31(vec3(floor(p.x.div(14.0)), floor(p.y.div(14.0)), iB.x.mul(53.0)));
    const k = mix(0.1, 0.2, h).add(step(0.93, h).mul(0.12));
    // + `iB.w` — podniesienie egzemplarza [m] (fabryki: plac 0,12 m nad gruntem pod płytą strefy 0,155 m; reszta 0)
    const z = p.z.mul(mix(1.0, k, zn)).add(iB.w);
    const c = iA.z, s = iA.w;
    if (iC) {
      const { bx, by, sa, ca } = wygnijKarta(p.x, p.y, iC.x, iC.y);      // łuk ulicy; prosto przy κ = 0 co do ułamka milimetra
      const nx = nl.x.mul(ca).sub(nl.y.mul(sa)).toVar(), ny = nl.x.mul(sa).add(nl.y.mul(ca)).toVar();
      normalLocal.assign(vec3(nx.mul(c).sub(ny.mul(s)), nx.mul(s).add(ny.mul(c)), nl.z));
      // flaga: w = 0…3 (całkowite); bit 0 = w mod 2, bit 1 = w ≥ 2
      const fl = bit === 0 ? iC.w.sub(floor(iC.w.mul(0.5)).mul(2.0)) : step(1.5, iC.w.sub(floor(iC.w.mul(0.25)).mul(4.0)));      // wyżej siedzi kod okien (`oknaDomu.js`)
      const jest = step(0.5, fl);
      const q = vec3(bx.mul(c).sub(by.mul(s)), bx.mul(s).add(by.mul(c)), z);
      return q.mul(jest).add(vec3(iA.x, iA.y, 0.0));
    }
    normalLocal.assign(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z));
    return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x), p.x.mul(s).add(p.y.mul(c)).add(iA.y), z);
  });
  const positionNode = pozycja(0)();
  const pozycjaCienia = iC ? pozycja(1)() : null;
  // `w` niesie pole flag z kodem okien: podniesienie egzemplarza potrzebne jest tylko wierzchołkom
  const inst = varying(iC ? vec4(iB.xyz, iC.w) : iB, 'vTnInst').setInterpolation('flat');
  const dane = varying(vec2(bezRuchuTn(atr('_rola', 'vec2').x), atr('_rola', 'vec2').y), 'vTnRola').setInterpolation('flat');
  const par = varying(atr('_par', 'vec3'), 'vTnPar').setInterpolation('flat');
  const pL = varying(polozenie, 'vTnLok');
  // stan budowli osobnej (stadion: scena i frekwencja, `stadionTn.js`); reszta budynków ma tu yF gięcia i ról stadionu nie używa
  const stanB = iC ? varying(iC.y, 'vTnStan').setInterpolation('flat') : float(0.0);
  const tlumTn = property('vec3', 'tnTlum');                      // światło widowni nocą: liczone z barwą, dokładane w `emisja`
  const kol = atrP('color', 'vec4');
  const t0 = atrP('uv', 'vec2');
  const t1 = atrP('uv1', 'vec2');
  // DRUK (wariant `druk`, `DRUK_TN`): numer druku z rekordu, metry za czołem warstwy i sekundy od przejścia głowicy
  const DR = druk && iC ? (() => {
    const nr = varying(iC.z, 'vTnDruk').setInterpolation('flat');
    const wBud = step(0.5, nr).toVar('tnWBudowie');
    const { pod, wiek, rosnie } = drukWPunkcie(nr, vec3(pL.xy, wysDruku));
    const swiezy = wBud.mul(rosnie).mul(float(1.0).sub(smoothstep(0.0, DRUK_TN.stygniecie, wiek))).toVar('tnSwiezy');
    const przod = float(frontFacing);
    return { wBud, pod, wiek, swiezy, przod };
  })() : null;
  // POŻAR: osmalenie, żar za szybami i odbudowa szkieletu, z ogniska i zasięgu zapisanych w rekordzie
  const PO = iC ? ogienTn({ stan: inst.y, druk: varying(iC.z, 'vTnPozar').setInterpolation('flat'), p: pL, gora: szyby ? float(0.0) : normalWorld.z, ziarno: inst.x, czas: uCzasTn }) : null;
  if (szyby) {
    const s = materialSzybMiasta(U, { rola: dane.x, ziarno: inst.x, stan: inst.y, par, uv: t1, z: pL.z, linia, druk: DR, pozar: PO });
    // Dom w bryle dalekiej ma okna w samej ścianie: szyba za `userData.szybyDo` metrów od oka zwija się w punkt (ustawia `grupyTn.js`, bez niego widać ją zawsze).
    const szybyDo = uniform(1e9).onObjectUpdate(({ object }) => object?.userData.szybyDo ?? 1e9);
    s.positionNode = Fn(() => { const p = vec3(positionNode).toVar(); return select(length(modelViewMatrix.mul(vec4(iA.xy, iB.w, 1.0)).xyz).greaterThan(szybyDo), vec3(0.0), p); })();
    _cache.set(klucz, s);
    return s;
  }

  // — wszystko na powierzchni: barwa (rgb), szorstkość, metaliczność, gładkość (szyby — odbicie nieba), emisja nocy (rgb), emisja dnia
  // (udział). Zwykła funkcja wołana WEWNĄTRZ każdego Fn (Fn TSL zwraca węzeł, nie obiekt) — kompilator scala powtórzone wyrażenia.
  const wynik = () => {
    const ziarno = inst.x, stan = inst.y;
    // _rola.x = rola + 32 × (wnętrze loggii: podłoga, meble, ściany wnęki — nocą ciepłe światło lampy sufitu)
    const wewn = step(31.5, dane.x).toVar();
    const rola = dane.x.sub(wewn.mul(32.0)).toVar(), id = dane.y.toVar();
    const jest = (n) => step(abs(rola.sub(R[n])), 0.5);
    const mOkl = jest('okladzina').toVar(), mWn = jest('wneka').toVar(), mGr = jest('grafit').toVar(), mZl = jest('zloto').toVar();
    const mOk = jest('okno').toVar(), mKl = jest('okno-klatka').toVar(), mDach = jest('dach').toVar(), mNaw = jest('nawierzchnia').toVar();
    const mUrz = jest('urzadzenia').toVar(), mMeb = jest('meble').toVar(), mPv = jest('panel-pv').toVar(), mSw = jest('swiatlo').toVar();
    const mSz = jest('szklo').toVar(), mDrz = jest('drzwi').toVar(), mSwl = jest('swietlik').add(jest('szyba')).toVar(), mZiel = jest('zielen').toVar();
    // okno biura (rola 23, § 9a): szkło i rama jak okno, nocą świeci prawie całe piętro (bez zasłon), równe światło sufitowe
    const mBi = jest('okno-biuro').toVar();
    const mOkna = mOk.add(mKl).add(mBi).toVar();
    // przemysł (§ 10a): `plama` i `pasy` rodzajów 0 / 1 mają tło nawierzchni (te same płyty, ta sama barwa ściany)
    const mZar = jest('zar').toVar(), mLo = jest('lampa-ostrz').toVar(), mTas = jest('tasma').toVar(), mSzh = jest('szklo-hali').toVar();
    const mPla = jest('plama').toVar(), mPas = jest('pasy').toVar();
    const rodzPas = floor(par.z.add(0.5)).toVar();
    const mPasTlo = mPas.mul(step(rodzPas, 1.5)).toVar();
    mNaw.assign(mNaw.add(mPla).add(mPasTlo));
    const barwa = kol.rgb.mul(2.0).toVar();
    const ao = kol.a.toVar();
    const u = t1.x.toVar(), v = t1.y.toVar();
    const W = max(par.x, 0.05).toVar(), H = max(par.y, 0.05).toVar(), N = max(par.z, 1.0).toVar();
    // pochodne przed rozgałęzieniami (pułapka 15) — wszystko dalej to maski, bez `If`
    const x = u.mul(W).toVar(), y = v.mul(H).toVar();
    const dRam = min(min(x, W.sub(x)), min(y, H.sub(y))).toVar();
    const pu = fract(u.mul(N)).toVar();
    const dSl = min(pu, float(1.0).sub(pu)).mul(W.div(N)).toVar();

    // — płyty (okładzina 2,4 × 1,2 m z przesunięciem pół płyty, dach 1,5 m, nawierzchnia 1,0 m): fuga i odcień płyty
    const pw = mOkl.mul(2.4).add(mDach.mul(1.5)).add(mNaw.mul(1.0)).add(float(1.0).sub(mOkl).sub(mDach).sub(mNaw).mul(1.0)).toVar();
    const ph = mOkl.mul(1.2).add(mDach.mul(1.5)).add(mNaw.mul(1.0)).add(float(1.0).sub(mOkl).sub(mDach).sub(mNaw).mul(1.0)).toVar();
    const rzad = floor(t0.y.div(ph)).toVar();
    const px = t0.x.div(pw).add(rzad.mul(0.5).mul(mOkl)).toVar();
    const fx = fract(px), fy = fract(t0.y.div(ph));
    const dFx = min(fx, float(1.0).sub(fx)).mul(pw).toVar(), dFy = min(fy, float(1.0).sub(fy)).mul(ph).toVar();
    const fuga = max(linia(dFx, 0.006, pw), linia(dFy, 0.006, ph)).toVar();
    const odcien = hasz31(vec3(floor(px), rzad, ziarno.mul(17.0))).sub(0.5).mul(0.05).add(1.0);
    const plyty = mOkl.add(mDach).add(mNaw).toVar();
    const brud = mix(float(1.0), szum3(pL.mul(vec3(0.35, 0.35, 0.06)).add(vec3(ziarno.mul(31.0), 2.1, 5.7))).mul(0.10).add(0.94), mOkl.add(mWn)).toVar();
    const albPlyt = barwa.mul(odcien).mul(mix(1.0, 0.80, fuga)).mul(brud);

    // — okno: rama 7 cm, szprosy 3,2 cm, ślemię 0,62 m pod górą (okna > 2 m); wnętrze: szkło, firanka / zasłony / roleta z haszu lokalu
    const rama = linia(dRam, 0.07, H).toVar();
    const slup = linia(dSl, 0.032, W.div(N)).toVar();
    const poprz = linia(abs(y.sub(H.sub(0.62))), 0.032, H).mul(step(2.0, H)).toVar();
    const kr = max(rama, max(slup, poprz)).toVar();
    const h1 = hasz31(vec3(id, 1.7, 3.1)).toVar(), h2 = hasz31(vec3(id, 5.3, 2.9)).toVar(), h3 = hasz31(vec3(id, 9.1, 7.3)).toVar();
    const firanka = step(0.33, h1).mul(step(h1, 0.50)).toVar();
    const zasl = step(0.50, h1).mul(step(h1, 0.76)).mul(max(step(u, h2.mul(0.28).add(0.10)), step(float(0.90).sub(h3.mul(0.28)), u))).toVar();
    const rol = step(0.76, h1).mul(step(float(0.85).sub(h2.mul(0.75)), v)).toVar();
    const tkan = max(zasl, rol).toVar();
    const ktk = mix(vec3(0.78, 0.76, 0.70), vec3(0.58, 0.28, 0.20), step(0.5, h3)).toVar();
    ktk.assign(mix(ktk, vec3(...WYGLAD_TN.zaslona), 0.8));
    const szyba = vec3(...WYGLAD_TN.szklo).toVar();
    szyba.assign(mix(szyba, vec3(0.50, 0.50, 0.47), firanka.mul(0.6)));
    szyba.assign(mix(szyba, ktk.mul(0.75), tkan.mul(0.92).mul(float(1.0).sub(mBi))));
    szyba.assign(mix(szyba, vec3(0.11, 0.15, 0.16), mKl));
    const albOkna = mix(szyba, barwa, kr);
    // noc: lokal świeci z haszu (id, ziarno egzemplarza); barwa światła z haszu lokalu; jaśniej pod sufitem, plama lampy, pas mebli
    const udzial = mix(float(WYGLAD_TN.udzial[0]), float(WYGLAD_TN.udzial[1]), hasz31(vec3(ziarno.mul(97.0), 4.4, 1.3)));
    // znani mieszkańcy (`oknaDomu`): wzór świeci wszędzie, a o tym, czyje okna naprawdę, decyduje `swoj` w `emisja`
    const D_ = iC ? oknaDomu(inst.w, ziarno) : null, dany = D_ ? D_.dany : float(0.0);
    const pali = max(step(hasz31(vec3(id, ziarno.mul(61.0), 2.2)), udzial), dany).mul(step(0.5, id)).toVar();
    const swCiepl = mix(vec3(1.0, 0.58, 0.26), vec3(1.0, 0.83, 0.60), smoothstep(0.0, 0.7, h2));
    const swiatloOkna = mix(swCiepl, vec3(0.82, 0.93, 1.0), step(0.86, h2)).toVar();
    const sufit = smoothstep(0.12, 0.95, v);
    const lampa = clamp(float(1.0).sub(abs(u.sub(h1.mul(0.6).add(0.2))).mul(1.1)), 0.35, 1.0);
    const mebel = mix(0.32, 1.0, step(h3.mul(0.16).add(0.10), v));
    const jasn = sufit.mul(0.70).add(0.30).mul(lampa).mul(mebel).mul(h3.mul(0.45).add(0.55)).toVar();
    jasn.assign(mix(jasn, jasn.mul(0.6).add(0.4), firanka));
    // wielka tafla (biuro, pas szyb handlu) nie świeci jak kilka okien mieszkania naraz: × 2,4 / szerokość (0,45…1)
    const emOkna = mix(swiatloOkna.mul(jasn), ktk.mul(swiatloOkna).mul(0.45), tkan).mul(pali).mul(float(1.0).sub(kr)).mul(2.6).mul(clamp(float(2.4).div(W), 0.45, 1.0));
    const emKlatki = vec3(1.0, 0.90, 0.75).mul(v.mul(0.07).add(0.07)).mul(float(1.0).sub(kr)).mul(2.6);
    // biuro: pali się ~93% pomieszczeń (hasz id i ziarna), światło ciepło-białe, jaśniej pod sufitem, przygaszone przy wielkiej tafli
    const paliBiuro = step(hasz31(vec3(id, ziarno.mul(67.0), 5.5)), 0.93).toVar();
    const emBiura = mix(vec3(1.0, 0.70, 0.40), vec3(1.0, 0.86, 0.66), step(0.8, h2)).mul(sufit.mul(0.35).add(0.65)).mul(paliBiuro).mul(float(1.0).sub(kr)).mul(1.5).mul(clamp(float(2.4).div(W), 0.5, 1.0));

    // — drzwi: N skrzydeł, szpara 1,8 cm, przeszklenie; nocą ciepłe światło
    const szpara = linia(dSl, 0.018, W.div(N)).toVar();
    const szybaD = step(0.16, pu).mul(step(pu, 0.84)).mul(step(0.28, v)).mul(step(v, 0.93)).toVar();
    const albDrzwi = mix(mix(barwa, vec3(0.03, 0.035, 0.04), szybaD), vec3(0.01, 0.01, 0.01), szpara);
    const emDrzwi = vec3(1.0, 0.80, 0.52).mul(szybaD.mul(float(1.0).sub(szpara)).mul(v.mul(0.55).add(0.45))).mul(1.6);

    // — świetlik: rama 6 cm + szprosy, szkło jasne; nocą jak okno (z lokalu). Wielkie tafle (pola sklepienia galerii między
    //   żebrami, kilkadziesiąt m²) świecą ciemniej — cała kolebka w pełnej mocy okna była jedną białą plamą bloomu
    //   — i dostają drobne szprosy co 1,25 m oraz szybki różnej jasności (nocą szkło z widocznym podziałem, nie gładki tynk)
    const taflaSwl = clamp(float(2.5).div(sqrt(max(W.mul(H), 0.01))), 0.3, 1.0).toVar();
    const duzaSwl = float(1.0).sub(smoothstep(0.6, 1.0, taflaSwl));
    const cS = vec2(x, y).div(1.25).toVar();
    const fS = fract(cS);
    const szprS = max(linia(min(fS.x, float(1.0).sub(fS.x)).mul(1.25), 0.025, 1.25), linia(min(fS.y, float(1.0).sub(fS.y)).mul(1.25), 0.025, 1.25));
    const jasSzyb = mix(float(1.0), hasz31(vec3(floor(cS), id.add(ziarno.mul(7.0)))).mul(0.6).add(0.4), duzaSwl);
    const krS = max(max(linia(dRam, 0.06, H), linia(dSl, 0.03, W.div(N))), szprS.mul(duzaSwl)).toVar();
    const albSwl = mix(vec3(...WYGLAD_TN.szklo).mul(3.5), vec3(0.42, 0.43, 0.44), krS);
    const emSwl = vec3(1.0, 0.80, 0.55).mul(float(1.0).sub(krS)).mul(pali).mul(1.1).mul(taflaSwl).mul(jasSzyb);

    // — panel PV: rama 5 cm, ogniwa 0,33 m, pola 1,65 × 0,99 m
    const ramaPv = linia(dRam, 0.05, H);
    const cxP = fract(x.div(0.33)), cyP = fract(y.div(0.33));
    const liniaPv = max(linia(min(cxP, float(1.0).sub(cxP)).mul(0.33), 0.008, 0.33), linia(min(cyP, float(1.0).sub(cyP)).mul(0.33), 0.008, 0.33));
    const albPv = mix(mix(barwa.mul(vec3(0.016, 0.020, 0.030)).add(vec3(0.012, 0.018, 0.04)), vec3(0.16, 0.18, 0.21), liniaPv.mul(0.35)), vec3(0.50, 0.51, 0.52), ramaPv);

    // — urządzenia: par.x 2 — żaluzje (listwy co 0,13 m), 3 — wentylator (koło z łopatkami z UV modułu)
    const zal = step(1.5, par.x).mul(step(par.x, 2.5)).mul(step(fract(pL.z.div(0.13)), 0.45));
    const du = u.sub(0.5), dv = v.sub(0.5), dk = sqrt(du.mul(du).add(dv.mul(dv)));
    const kolo = step(2.5, par.x).mul(step(dk, 0.42));
    const albUrz = mix(barwa.mul(mix(1.0, 0.32, zal)), vec3(0.04, 0.04, 0.045), kolo.mul(0.7));

    // — światło (lampy, woda basenów): barwa ściany = barwa światła; moc × 5 (było × 10 — latarnie chodników rozlewały się w białe kule bloomu), za dnia × udział (par.y); powierzchnia: jasna
    //   obudowa zmieszana z barwą w udziale `par.z` (jak `_swiatlo` generatora — woda basenu ma par.z = 1: turkus, nie biel;
    //   przy połowie barwy basen na dachu wychodził prawie biały i za dnia świecił plamą z poświatą)
    const emSwiatla = barwa.mul(par.x.mul(5.0));
    const albSwiatla = mix(vec3(0.85, 0.83, 0.78), barwa, clamp(par.z, 0.0, 1.0));
    // — wnęka: ciepła poświata lampy sufitu loggii — v2: par.x = 2 (generator zapalił lampę), v1: par.x = 1 (lampa może być) —
    //   zapalona w części loggii z haszu komórki 6 × 6 × 3,3 m i ziarna egzemplarza (udział jak okien)
    const komorka = vec3(floor(pL.x.div(6.0)), floor(pL.y.div(6.0)), floor(pL.z.div(3.3)));
    const loggiaPali = max(step(hasz31(komorka.add(vec3(ziarno.mul(43.0), 1.1, 0.0))), udzial), dany).toVar();
    const wnekaPali = max(step(1.5, par.x), step(0.5, par.x).mul(loggiaPali));
    // lampy sufitu na ścianie arkady i loggii (`wnetrzaOkien.tsl.js`): jedna barwa na całej ścianie wyglądała jak kartka
    const emWneki = barwa.mul(vec3(3.0, 2.1, 1.25)).mul(wnekaPali).mul(swiatloWneki({ t0, z: pL.z, parter: step(1.5, par.x).mul(step(pL.z, 4.4)), fw: max(fwidth(t0.x), fwidth(t0.y)) }));
    // wnętrze zapalonej loggii (podłoga, meble): światło lampy sufitu ∝ barwa powierzchni
    const emWnetrza = barwa.mul(vec3(1.0, 0.74, 0.44)).mul(wewn.mul(loggiaPali)).mul(0.5);

    // — HANDEL (§ 9): tanie składowe w maskach (barwa, połysk, udział dnia); treść świecąca — `emisjaHandlu` w bloku `If`
    const mEk = jest('ekran').toVar(), mSzy = jest('szyld').toVar(), mWit = jest('witryna').toVar();
    // widownia stadionu siedzi w roli ekranu jako rodzaj 4 i 5: zwykła powierzchnia z ludźmi, nie świecący ekran
    const mTry = mEk.mul(step(POLE.trybuna - 0.5, par.z)).mul(step(par.z, POLE.plyta + 0.5)).toVar();
    mEk.subAssign(mTry);
    const mNeon = step(17.5, rola).mul(step(rola, 21.5)).toVar();
    // handel = role 16–23 (przemysł 24–30 ma własne składowe niżej)
    const mH = step(15.5, rola).mul(step(rola, 23.5)).mul(float(1.0).sub(mTry)).toVar();
    const nk = (i) => step(abs(rola.sub(18 + i)), 0.5);
    const neonKol = vec3(...HANDEL_TN.barwy[0]).mul(nk(0)).add(vec3(...HANDEL_TN.barwy[1]).mul(nk(1))).add(vec3(...HANDEL_TN.barwy[2]).mul(nk(2)))
      .add(vec3(...HANDEL_TN.barwy[3]).mul(nk(3))).toVar();
    // szyld-flaga (odstający kaseton, par.z = 2): barwa płytki z generatora (cyjan / magenta / koral / złoto — ta sama w modelu
    // z bliska i w bryle dalekiej); zwykły szyld — barwa z haszu szyldu
    const flaga = mSzy.mul(step(1.5, par.z)).toVar();
    const barwaFlagi = barwa.div(max(max(barwa.x, max(barwa.y, barwa.z)), 0.05));
    const kolSzyld = mix(paleta(hasz31(vec3(id, ziarno.mul(19.0), 6.1))), barwaFlagi, flaga).toVar();
    const albHandlu = vec3(0.016, 0.019, 0.026).mul(mEk).add(kolSzyld.mul(0.22).add(0.04).mul(mSzy))
      .add(neonKol.mul(0.55).add(0.12).mul(mNeon)).add(vec3(0.025, 0.05, 0.055).mul(mWit));

    // — PRZEMYSŁ (§ 10a, `PRZEMYSL_TN`): maski jak reszta (bez `If`), czas z `uCzasTn`, faza z id części i ziarna egzemplarza
    const T = uCzasTn;
    const PZ = PRZEMYSL_TN;
    const hId = hasz31(vec3(id, ziarno.mul(23.0), 7.7)).toVar();
    // żar: rodzaj 0 szczelina / okno, 1 palenisko (migocze, jaśniej u dołu), 2 ciekły metal (wolne smugi)
    const rodzZar = floor(par.y.add(0.5));
    const zPal = step(abs(rodzZar.sub(1.0)), 0.5), zMet = step(1.5, rodzZar);
    const pulsZ = sin(T.mul(2.0 * Math.PI / PZ.zar.okresPulsu).add(hId.mul(6.283))).mul(PZ.zar.puls).add(1.0 - PZ.zar.puls);
    const migot = sin(T.mul(7.3).add(hId.mul(11.0)).add(v.mul(5.0))).mul(sin(T.mul(4.1).add(u.mul(7.0)))).mul(0.16).add(0.92)
      .mul(float(1.25).sub(v.mul(0.6)));
    const smugi = sin(u.mul(9.0).add(T.mul(0.7)).add(hId.mul(5.0))).mul(sin(v.mul(7.0).sub(T.mul(0.5)))).mul(0.15).add(0.9);
    const zmZar = mix(mix(float(1.0), migot, zPal), smugi, zMet);
    const emZar = mix(vec3(...PZ.zar.barwa), vec3(...PZ.zar.metal), zMet).mul(PZ.zar.moc).mul(max(par.x, 0.5)).mul(pulsZ).mul(zmZar);
    // lampa ostrzegawcza: tryb 0 krótki błysk, 1 puls, 2 stale; okres z `par.z` (1,6–3 s), faza z id
    const trybL = floor(par.y.add(0.5));
    const fazaL = fract(T.div(max(par.z, 0.5)).add(hId)).toVar();
    const blysk = opad(PZ.lampa.blysk, fazaL);
    const pulsL = sin(fazaL.mul(2.0 * Math.PI)).mul(0.45).add(0.55);
    const jasL = mix(mix(blysk, pulsL, step(abs(trybL.sub(1.0)), 0.5)), float(1.0), step(1.5, trybL));
    const emLampy = barwa.mul(max(par.x, 0.2)).mul(PZ.lampa.moc).mul(max(jasL, PZ.lampa.zgaszona));
    // taśma: progi co 0,5 m wzdłuż biegu (u × długość, przewijane z prędkością), jasne brzegi w poprzek
    const sTas = u.mul(max(par.x, 0.5)).sub(T.mul(par.z)).toVar();
    const fT = fract(sTas.div(PZ.tasma.prog));
    const progT = linia(min(fT, float(1.0).sub(fT)).mul(PZ.tasma.prog), PZ.tasma.szerProgu, PZ.tasma.prog);
    const brzegT = max(linia(v.mul(max(par.y, 0.5)), 0.18, max(par.y, 0.5)), linia(float(1.0).sub(v).mul(max(par.y, 0.5)), 0.18, max(par.y, 0.5)));
    const albTas = mix(mix(vec3(...PZ.tasma.guma), vec3(...PZ.tasma.listwa), progT), vec3(...PZ.tasma.brzeg), brzegT);
    // szkło hali: rama i szprosy (barwa ściany), dzień — blady cyjan; noc — ciepło od środka, kwatery różnej jasności
    const krH = max(linia(dRam, PZ.szkloHali.rama, H), linia(dSl, PZ.szkloHali.szpros, W.div(N))).toVar();
    const albSzh = mix(vec3(...PZ.szkloHali.dzien), barwa, krH);
    const kwatera = hasz31(vec3(floor(u.mul(N)), id, ziarno.mul(31.0))).mul(0.3).add(0.7);
    const paliHala = step(hasz31(vec3(id, ziarno.mul(53.0), 3.9)), PZ.szkloHali.pali);
    const taflaH = clamp(float(2.5).div(sqrt(max(W.div(N).mul(H), 0.01))), 0.45, 1.0);
    const emSzh = vec3(...PZ.szkloHali.noc).mul(PZ.szkloHali.moc).mul(kwatera).mul(paliHala).mul(taflaH).mul(float(1.0).sub(krH));
    // plama światła lampy: krąg (środek UV modułu 0,5; 0,5), gaśnie ku brzegowi; barwa: 0 ciepła, 1 zimna
    const rPl = length(vec2(u, v).sub(0.5)).mul(2.0);
    const spadPl = float(1.0).sub(smoothstep(0.0, 1.0, rPl));
    const emPlamy = barwa.mul(mix(vec3(...PZ.plama.ciepla), vec3(...PZ.plama.zimna), step(0.5, par.z))).mul(par.y).mul(PZ.plama.moc).mul(spadPl.mul(spadPl));
    // pasy: rodzaj 0 rama + kreskowanie ukośne, 1 sama rama, 2 pasy żółto-czarne (cała ściana)
    const ramaP = linia(dRam, PZ.pasy.rama, H);
    const fK = fract(x.add(y).div(PZ.pasy.okresKreski));
    const kresk = linia(min(fK, float(1.0).sub(fK)).mul(PZ.pasy.okresKreski), PZ.pasy.kreska * 0.5, PZ.pasy.okresKreski).mul(step(rodzPas, 0.5));
    const fP = fract(x.add(y).div(PZ.pasy.okresPasow));
    const pasyZC = linia(abs(fP.sub(0.5)).mul(PZ.pasy.okresPasow), PZ.pasy.okresPasow * 0.25, PZ.pasy.okresPasow);
    const farba = max(ramaP, kresk).mul(step(rodzPas, 1.5)).toVar();
    // ↑ tło rodzajów 0 / 1 — nawierzchnia (płyty, `mPasTlo`); rodzaj 2 — grafit z pasami farby
    const albPasow = mix(vec3(...PZ.pasy.czern), vec3(...PZ.pasy.farba), pasyZC);

    // — złożenie: barwa, szorstkość, metaliczność, gładkość
    const alb = barwa.toVar();
    alb.assign(mix(alb, albPlyt, plyty));
    alb.assign(mix(alb, barwa.mul(brud), mWn));
    alb.assign(mix(alb, albOkna, mOkna));
    alb.assign(mix(alb, albDrzwi, mDrz));
    alb.assign(mix(alb, albSwl, mSwl));
    alb.assign(mix(alb, albPv, mPv));
    alb.assign(mix(alb, albUrz, mUrz));
    alb.assign(mix(alb, albSwiatla, mSw));
    alb.assign(mix(alb, albHandlu, mH));
    // przemysł: żar — ciemny piec pod emisją, lampa — obudowa w barwie, taśma, szkło hali, farba pasów na nawierzchni
    alb.assign(mix(alb, vec3(0.05, 0.025, 0.012), mZar));
    alb.assign(mix(alb, barwa.mul(0.5), mLo));
    alb.assign(mix(alb, albTas, mTas));
    alb.assign(mix(alb, albSzh, mSzh));
    alb.assign(mix(alb, vec3(...PRZEMYSL_TN.pasy.farba), farba.mul(mPas)));
    alb.assign(mix(alb, albPasow, mPas.mul(step(1.5, rodzPas))));
    // albedo najwyżej 0,88 (skala barwy, bez zmiany odcienia): białe okładziny, dachy i łupiny handlu mają w danych barwę do 1,0
    // i w słońcu przepalały się w białe plamy z poświatą; mieszkaniówka ma najwyżej 0,88 — bez zmian
    alb.assign(alb.mul(min(float(1.0), float(0.88).div(max(max(alb.x, max(alb.y, alb.z)), 1e-3)))));
    const sz = float(0.62).toVar();
    sz.assign(mix(sz, mix(0.34, 0.6, fuga), mOkl));
    sz.assign(mix(sz, 0.70, mDach.add(mNaw)));
    sz.assign(mix(sz, 0.42, mGr));
    sz.assign(mix(sz, 0.34, mZl));
    sz.assign(mix(sz, mix(0.06, 0.5, kr), mOkna));
    sz.assign(mix(sz, mix(0.08, 0.45, max(szpara, float(1.0).sub(szybaD))), mDrz));
    sz.assign(mix(sz, mix(0.06, 0.45, krS), mSwl));
    sz.assign(mix(sz, mix(0.10, 0.40, ramaPv), mPv));
    sz.assign(mix(sz, 0.45, mUrz));
    sz.assign(mix(sz, 0.55, mMeb));
    sz.assign(mix(sz, 0.35, mSw));
    sz.assign(mix(sz, 0.08, mSz));
    sz.assign(mix(sz, 0.85, mZiel));
    sz.assign(mix(sz, 0.10, mEk.add(mWit))); sz.assign(mix(sz, 0.40, mSzy)); sz.assign(mix(sz, 0.28, mNeon)); sz.assign(mix(sz, 0.92, mTry));
    sz.assign(mix(sz, 0.9, mZar)); sz.assign(mix(sz, 0.35, mLo)); sz.assign(mix(sz, 0.75, mTas)); sz.assign(mix(sz, mix(0.06, 0.45, krH), mSzh));
    sz.assign(mix(sz, 0.6, farba.mul(mPas)));
    const met = mGr.mul(0.35).add(mZl.mul(0.55)).add(mUrz.mul(0.6)).add(mPv.mul(ramaPv).mul(0.8)).add(mDrz.mul(float(1.0).sub(szybaD)).mul(0.4));
    // szyby i szkło: gładkie (odbicie nieba za dnia)
    const gl = mOkna.mul(float(1.0).sub(kr)).mul(float(1.0).sub(tkan.mul(0.7))).add(mSz).add(mDrz.mul(szybaD)).add(mSwl.mul(float(1.0).sub(krS)))
      .add(mPv.mul(float(1.0).sub(ramaPv)).mul(0.7)).add(mEk.mul(0.45)).add(mWit.mul(0.35)).add(mNeon.mul(0.35))
      .add(mSzh.mul(float(1.0).sub(krH)).mul(0.8));
    // emisja nocna i jej udział za dnia
    const em = vec3(0.0).toVar(), dzien = float(0.0).toVar();
    em.addAssign(emOkna.mul(mOk)); em.addAssign(emKlatki.mul(mKl)); em.addAssign(emBiura.mul(mBi)); em.addAssign(emDrzwi.mul(mDrz)); em.addAssign(emSwl.mul(mSwl));
    // złoto: osobno (`emZl`) — moc × wąskość ściany w `emisja` (szerokie złote płaszczyzny: góra kasetonu, nakrywy)
    const emZl = vec3(1.0, 0.66, 0.26).mul(1.5).mul(mZl);
    em.addAssign(emSwiatla.mul(mSw)); em.addAssign(emWneki.mul(mWn)); em.addAssign(emWnetrza.mul(float(1.0).sub(mWn)));
    em.addAssign(emZar.mul(mZar)); em.addAssign(emLampy.mul(mLo)); em.addAssign(emSzh.mul(mSzh)); em.addAssign(emPlamy.mul(mPla));
    // BRYŁA DALEKA z puli grup (`grupyTn.js`): płaska ściana, a rzędy okien rysuje się tutaj z wysokości piętra tego domu: `par` = (−1 − udział okien, piętro, dół rzędu),
    // `id` = jaką część piętra zajmuje okno. Pokrycie liczy się dokładnie na szerokość piksela, więc z daleka rzędy przechodzą w średnią barwę bez migotania.
    const dal = zrodlo ? mOkl.mul(step(par.x, -0.5)).toVar() : null, szklaDalekie = zrodlo ? float(0.0).toVar() : null;
    if (dal) {
      // numer lokalu: ułamek — wysokość okna, reszta z 16 — udział biur i witryn, dalej udział reklam (`slowaDalekiej`)
      const nrD = floor(id).toVar(), rekl = floor(nrD.div(16.0)).toVar(), biur = nrD.sub(rekl.mul(16.0)).div(15.0);
      const f = max(par.x.negate().sub(1.0), 0.0), wOkna = clamp(fract(id), 0.2, 0.95), wzdluz = clamp(f.div(wOkna), 0.0, 1.0);
      const pas = (x, okres, udz) => { const w = max(fwidth(x).div(okres), 1e-4).toVar(), a = x.div(okres).sub(w.mul(0.5)).toVar(), b = a.add(w); const F = (t) => floor(t).mul(udz).add(min(fract(t), udz)); return F(b).sub(F(a)).div(w); };
      const szkla = clamp(pas(pL.z.sub(par.z), max(par.y, 2.0), wOkna).mul(pas(t0.x, float(3.6), wzdluz)), 0.0, 1.0).mul(step(0.02, f)).mul(dal);
      szklaDalekie.assign(szkla);
      const bity = t1.mul(65535).add(0.5).toVar(), szyba = vec3(floor(bity.x.div(256)), floor(bity.x.sub(floor(bity.x.div(256)).mul(256))), floor(bity.y.div(256))).div(255);      // barwa tafli tego domu z jego własnych okien
      alb.assign(mix(alb, szyba, szkla.mul(DAL.barwa))); sz.assign(mix(sz, 0.15, szkla));
      // Światło w kratkach: z bliska kratka to jedno okno, dalej 2, 4, 8… okien, zawsze szersza niż `kratka` pikseli. Równa średnia robiła z odległego miasta brązową plamę,
      // a pojedyncze okna mniejsze niż piksel mrugały. Kratki są przyczepione do ściany, a sąsiednie wielkości przechodzą jedna w drugą.
      const fwL = max(length(dFdx(pL)), length(dFdy(pL))), poz = max(log2(fwL.mul(DAL.kratka).div(3.6)), 0.0).toVar(), k0 = floor(poz).toVar(), pionowy = DAL.szeroko > 1 ? step(hasz31(vec3(ziarno.mul(37.0), 9.3, 2.7)), DAL.pionowe).toVar() : null, srednio = mix(udzial, float(0.93), biur).toVar();
      const barwyReklam = (n) => HANDEL_TN.barwy.reduce((w, b, i) => mix(w, vec3(...b), step(i - 0.5, n)), vec3(...HANDEL_TN.barwy[0]));
      const swiatlo = (k) => { const b = exp2(k), p = vec3(floor(t0.x.div(b.mul(3.6))), floor(pL.z.sub(par.z).div(max(par.y, 2.0).mul(b))), ziarno.mul(61.0).add(k.mul(7.0))).toVar();
        const q = pionowy ? vec3(floor(t0.x.div(b.mul(3.6).mul(mix(float(DAL.szeroko), 1.0, pionowy)))), floor(pL.z.sub(par.z).div(max(par.y, 2.0).mul(b).mul(mix(1.0, float(DAL.szeroko), pionowy)))), p.z).toVar() : p;
        const pali = DAL.udzial < 1 || DAL.kontrast < 1 ? step(hasz31(q), srednio.mul(DAL.udzial)).mul(DAL.kontrast / DAL.udzial).add(srednio.mul(1 - DAL.kontrast)) : step(hasz31(q), srednio);
        return mix(vec3(...DAL.cieple), vec3(...DAL.chlodne), step(DAL.udzialCieplych, hasz31(q.add(vec3(3.1, 5.7, 1.9)))))
          .mul(pali).mul(szkla).mul(DAL.okna)
          .add(barwyReklam(floor(hasz31(p.add(vec3(7.7, 2.3, 4.1))).mul(4.0))).mul(DAL.reklamy).mul(step(hasz31(p.add(vec3(1.3, 8.1, 6.2))), rekl.div(30.0)))); };
      em.addAssign(mix(swiatlo(k0), swiatlo(k0.add(1.0)), smoothstep(0.7, 1.0, fract(poz))).mul(dal));
    }
    // czyje to światło: okno i loggia są lokalu, a przejście na parterze, klatka, drzwi i lampy wspólne
    const lokalu = min(mOk.add(mBi).add(wewn).add(mWn.mul(step(4.4, pL.z))), 1.0).mul(step(0.5, id));
    const swoj = D_ ? mix(D_.ktos, D_.zajety(id), lokalu) : float(1.0);
    const D = HANDEL_TN.dzien;
    dzien.assign(mOkna.add(mDrz).add(mSwl).mul(WYGLAD_TN.oknaDzien).add(mSw.mul(par.y)).add(max(mWn, wewn).mul(0.35))
      .add(mEk.mul(D.ekran)).add(mSzy.mul(D.szyld)).add(mNeon.mul(D.neon)).add(mWit.mul(D.witryna))
      .add(mZar).add(mLo.mul(PRZEMYSL_TN.lampa.dzien)));
    // próba prądu zapala całe okno naraz: liczy się dół tafli, nie wysokość piksela
    return { alb, sz, met, gl: clamp(szklaDalekie ? gl.add(szklaDalekie.mul(DAL.szklo)) : gl, 0.0, 1.0), em, emZl, dzien, ao, ziarno, mTry, okna: D_, swoj, spod: pL.z.sub(y.mul(mOkna)),
      okno: { m: mOk.mul(pali), em: emOkna, kr, zaslony: max(tkan, firanka.mul(0.55)), sw: swiatloOkna, id, W, H, u, v },
      handel: { mH, mEk, mSzy, mNeon, mWit, rola, id, u, v, W, H, tryb: par.z, jasnosc: par.y, neonKol, kolSzyld, flaga } };
  };

  const stan = inst.y;
  const uszk = step(0.5, stan).mul(step(stan, 1.5));
  const zniszcz = step(1.5, stan).mul(step(stan, 4.0));
  // AO z wierzchołka, osmalenie (uszkodzony) i spalenie (zniszczony) — jak `materialCcg`
  // nierówności, płyty, metal i ślady użytkowania (`fakturaTn.js`): trzy miejsca, w których dokłada się do wyniku
  const faktura = fakturaTn({ R, rola: dane.x, ziarno: inst.x, par, pL, uv: t0, ao: kol.a, normalnaModelu: vec3(atr('normal', 'vec3')) });
  const powierzchnia = faktura.powierzchnia(Fn(() => {
    const W_ = wynik();
    // WIDOWNIA (`stadionTn.js`): ludzie na trybunach i na płycie; pochodne przed gałęzią, liczenie tylko na jej pikselach
    const poleW = ramaPolaTn(t1, pL);
    tlumTn.assign(vec3(0.0));
    If(W_.mTry.greaterThan(0.5), () => {
      const s = scenaTn(stanB);
      const w = widowniaTn({ u: W_.handel.u, v: W_.handel.v, W: max(par.x, 1.0), H: max(par.y, 1.0), plyta: step(POLE.plyta - 0.5, par.z), rama: poleW, slad: poleW.slad.mul(vec2(par.x, par.y)),
        ziarno: W_.ziarno, scena: s.scena, frekwencja: s.frekwencja, czas: uCzasTn });
      W_.alb.assign(w.barwa); tlumTn.assign(w.noc);
    });
    // AO z wierzchołków dużych ścian jest rozmyte po całej ścianie: na połaciach (dach, płyty) słabiej niż na ścianach
    const wagaAO = mix(float(WYGLAD_TN.wagaAO), float(WYGLAD_TN.wagaAODach), step(0.7, abs(normalWorld.z)));
    const baza = W_.alb.mul(mix(1.0, W_.ao, wagaAO)).toVar();
    const sadza = szum3(pL.mul(0.019).add(vec3(W_.ziarno.mul(29.0), 7.1, 2.3))).toVar();
    const plamaSadzy = smoothstep(0.5, 0.68, sadza).mul(uszk);
    const osmalona = baza.mul(0.74).mul(mix(1.0, 0.28, plamaSadzy));
    const spalona = mix(vec3(0.05, 0.045, 0.04), baza.mul(0.16), 0.35).mul(float(0.65).add(sadza.mul(0.7)));
    const koncowa = mix(mix(baza, osmalona, uszk), spalona, zniszcz), brudna = max(plamaSadzy, zniszcz);
    return vec4(PO ? sadzaNa(koncowa, PO.sadza) : koncowa, clamp(mix(W_.sz, 0.95, PO ? max(brudna, PO.sadza) : brudna), 0.04, 1.0));
  })());

  const metal = faktura.metal(Fn(() => wynik().met)());
  /**
   * TREŚĆ HANDLU (emisja nocna; za dnia × udział roli): ekran — fale w barwach reklam i piktogramy (pasmo płynie, plakat —
   * jeden duży znak, fryz — rząd znaków), zmiana treści co 7–12 s z przygaśnięciem; szyld — piktogram na płytce w barwie
   * z haszu; neon — rurka w barwie roli z łagodnym pulsem i (tryb 1) biegnącym światłem; witryna — oświetlone wnętrze
   * (sklep, bar, klub, supermarket). Wszystko z (id, ziarna egzemplarza, czasu) — bez napisów. `aa` = fwidth(uv modułu),
   * policzone PRZED blokiem `If` (pułapki 15 i 29).
   */
  const emisjaHandlu = (Hh, aa, ziarno, rama) => {
    const T = uCzasTn;
    const { v, id, mEk, mSzy, mNeon, mWit, neonKol, kolSzyld, flaga } = Hh;
    // treść czytelna z obu stron: lico, którego UV jest lustrem w oczach widza (tył szyldu-flagi, tył totemu), dostaje u → 1 − u
    // (skrętność ramy u, v, normalna z pochodnych — liczona przed `If`); ekran i szyld — witryna i neon bez zmian
    const lustro = step(dot(cross(rama.T, rama.B), rama.N), 0.0).mul(max(mSzy, mEk));
    const u = mix(Hh.u, float(1.0).sub(Hh.u), lustro).toVar();
    const W = max(Hh.W, 0.1), H = max(Hh.H, 0.1), tryb = Hh.tryb;
    const s1 = hasz31(vec3(id, ziarno.mul(13.0), 0.37)).toVar(), s2 = hasz31(vec3(id, ziarno.mul(7.0), 4.1)).toVar();
    const X = u.mul(W).toVar(), Y = v.mul(H).toVar();
    const BIEL = vec3(1.0, 0.97, 0.92);
    // — EKRAN: slajd (zmiana treści) z przygaśnięciem do 45% na przejściu
    const okres = mix(float(HANDEL_TN.slajd[0]), float(HANDEL_TN.slajd[1]), s2);
    const faza = T.div(okres).add(s1.mul(13.0)).toVar();
    const slajd = floor(faza).toVar(), fs = fract(faza);
    const przej = smoothstep(0.0, HANDEL_TN.przejscie, fs).mul(float(1.0).sub(smoothstep(1.0 - HANDEL_TN.przejscie, 1.0, fs))).mul(0.55).add(0.45);
    const rodzaj = floor(tryb.add(0.5));
    const pasmo = step(rodzaj, 0.5), plakat = step(abs(rodzaj.sub(1.0)), 0.5), fryz = step(1.5, rodzaj);
    // pole barw: cały ekran nasycony — barwy reklam płyną wzdłuż ekranu i w czasie, lekki skos w pionie; fale NAKŁADANE jak
    // farba (mix), nie sumowane — suma cyjanu, magenty i koralu dawała biel
    const fx = X.div(max(W, H.mul(2.0))).toVar();
    const tloE = paleta(fx.mul(0.9).add(v.mul(0.18)).add(T.mul(0.045)).add(s1).add(slajd.mul(0.37))).mul(0.42).toVar();
    const fk = mix(mix(1.0, 0.6, plakat), 0.45, fryz);
    for (let i = 0; i < 3; i++) {
      const yc = H.mul(sin(X.div(H).mul(0.45 + 0.2 * i).add(T.mul(0.5 + 0.22 * i)).add(s1.mul(6.28)).add(i * 2.1).add(slajd.mul(0.9))).mul(0.28 - 0.05 * i).add(0.5));
      const dd = abs(Y.sub(yc));
      const kolF = paleta(fx.mul(0.7).add(i * 0.27).add(T.mul(0.05)).add(slajd.mul(0.31)).add(s2).add(0.15));
      tloE.assign(mix(tloE, kolF.mul(0.85), opad(H.mul(0.30 - 0.06 * i), dd).mul(0.9).mul(fk)));
      tloE.addAssign(kolF.mul(opad(H.mul(0.05).add(aa.y.mul(H)), dd)).mul(0.45).mul(fk));
    }
    // piktogramy: pasmo / fryz — w komórkach przesuwanych wzdłuż ekranu, plakat — jeden duży na środku
    const kom = mix(mix(H.mul(1.8), H.mul(1.05), fryz), W, plakat).toVar();
    const Xs = X.add(T.mul(H).mul(mix(mix(0.22, 0.32, fryz), 0.0, plakat))).toVar();
    const nrKom = floor(Xs.div(kom)).toVar();
    const skala = mix(mix(H.mul(0.40), H.mul(0.36), fryz), min(W, H).mul(0.42), plakat).toVar();
    const pK = vec2(fract(Xs.div(kom)).sub(0.5).mul(kom), Y.sub(H.mul(0.5))).div(skala).toVar();
    const hk = hasz31(vec3(nrKom, id.add(slajd.mul(7.0)), ziarno.mul(3.0))).toVar();
    const typE = floor(hk.mul(8.0));
    const pokaz = mix(step(0.25, hk), float(1.0), max(plakat, fryz));
    // — SZYLD: piktogram na płytce (koło — par.z ≈ 1)
    const pS = vec2(u.sub(0.5).mul(W), v.sub(0.5).mul(H)).div(min(W, H).mul(0.40)).toVar();
    const typS = floor(hasz31(vec3(id, ziarno.mul(5.0), 8.8)).mul(8.0));
    // jeden piktogram na piksel: ekran albo szyld — gruba świecąca kreska z białym jądrem i poświatą (jak rurka neonu)
    const p = mix(pK, pS, mSzy).toVar();
    const d = piktogram(p, mix(typE, typS, mSzy)).toVar();
    const aaP = max(aa.x.mul(W), aa.y.mul(H)).div(mix(skala, min(W, H).mul(0.40), mSzy)).add(0.004).toVar();
    const kres = kreska(d, 0.11, aaP).toVar(), jadro = kreska(d, 0.04, aaP);
    const posw = opad(0.55, d).mul(0.45);
    const kolIk = paleta(hk.add(0.13));
    // znak: kreska w barwie znaku nałożona na tło (mix), poświata i jasne jądro — bez wybielania całej kreski
    const ekran = mix(tloE, kolIk.mul(1.35), kres.mul(pokaz)).add(kolIk.mul(posw).mul(0.35).mul(pokaz)).add(BIEL.mul(jadro).mul(0.35).mul(pokaz)).mul(przej);
    // ekrany stadionu (rodzaje 6–9): treść z wydarzenia
    const ekranS = vec3(0.0).toVar();
    ekranS.assign(ekran);
    If(rodzaj.greaterThan(5.5), () => { const s = scenaTn(stanB); ekranS.assign(ekranStadionuTn({ X, Y, W, H, rodzaj, scena: s.scena, czas: T, s1, aa })); });
    const kolo = step(abs(tryb.sub(1.0)), 0.5);
    const wKole = mix(float(1.0), step(length(vec2(u.sub(0.5).mul(W), v.sub(0.5).mul(H))), min(W, H).mul(0.5)), kolo);
    // znak szyldu w barwie z haszu szyldu (stała na płytce i w czasie), inna niż płytka
    const kolZnakuS = paleta(hasz31(vec3(id, ziarno.mul(11.0), 3.3)).add(0.5));
    const szyldZw = mix(kolSzyld.mul(0.45), mix(BIEL, kolZnakuS, 0.55), kres).add(kolZnakuS.mul(posw).mul(0.2)).add(BIEL.mul(jadro).mul(0.2)).mul(wKole);
    // szyld-flaga: płytka w barwie z generatora, jasny znak (biel z nutą barwy), świetlna rama przy krawędzi — z kamery gry
    // z góry flaga to wąski pasek, rama i jasne lico odcinają go od ściany (rama nie węższa niż ~1,2 px — z daleka cała
    // płytka zostaje barwnym punktem)
    const dRF = min(min(X, W.sub(X)), min(Y, H.sub(Y)));
    const ramaF = opad(max(float(0.09), max(aa.x.mul(W), aa.y.mul(H)).mul(1.2)), dRF);
    const szyldF = mix(mix(kolSzyld.mul(0.62), mix(BIEL, kolSzyld, 0.25).mul(1.15), kres).add(BIEL.mul(jadro).mul(0.25)).add(kolSzyld.mul(posw).mul(0.15)),
      kolSzyld.mul(1.3).add(BIEL.mul(0.35)), ramaF);
    const szyld = mix(szyldZw, szyldF, flaga);
    // — NEON: rurka (jaśniej w osi, białe jądro > 1 — bloom robi poświatę), puls, biegnące światło (tryb 1); u = 0..1 × L
    const Ln = max(Hh.W, 0.5), sN = u.mul(Ln);
    const rdzen = float(1.0).sub(abs(v.sub(0.5)).mul(2.0));
    const puls = sin(T.mul(1.6).add(s1.mul(6.28))).mul(0.12).add(0.88);
    const bieg = step(0.5, tryb);
    const pos = fract(T.mul(6.0).div(Ln).add(s2)).mul(Ln);
    const dB = abs(sN.sub(pos)), dB2 = min(dB, Ln.sub(dB));
    const jas = select(Hh.jasnosc.lessThan(0.01), float(1.0), Hh.jasnosc);
    // biegnące światło: szczyt × 1,3 na ~1,5 m (było × 1,85 na 2 m — nocą × 3 dawało wędrującą białą kulę bloomu)
    const neon = neonKol.mul(rdzen.mul(0.35).add(0.65)).mul(puls).mul(mix(float(1.0), float(0.6).add(opad(1.5, dB2).mul(0.7)), bieg)).mul(jas)
      .add(vec3(1.0).mul(rdzen.mul(rdzen).mul(0.35)).mul(smoothstep(1.5, 4.0, float(1.0).div(max(aa.y, 1e-4)))))
      .mul(clamp(float(0.12).div(max(rama.szerV, 0.001)), 0.4, 1.0));
    // ↑ białe jądro tylko na rurce szerszej niż ~2 px (1 / fwidth(v)): z daleka jądro zlewało się z barwą w biel (korony wież
    //   ze złotym i cyjanowym neonem wyglądały jak białe pasy)
    // ↑ szeroki pas neonu (pierścienie pylonów i posadzki placów, 0,3 m) świeci ciemniej niż cienka rurka: w pełnej mocy rurki
    //   każdy pylon był z daleka białą plamą bloomu (szerokość pasa = metry na jednostkę v z pochodnych, `rama.szerV`)
    // — WITRYNA: WNĘTRZE Z GŁĘBIĄ (promień przez pudło pokoju za szybą — szerokość W, wysokość H, głębokość D): tylna ściana
    //   i boki z regałami (sklep, supermarket) albo półką butelek (bar), podłoga, sufit z lampami; klub — magenta i ruchome
    //   plamy światła. Rama tafli (kierunki u, v) z pochodnych pozycji i UV — `rama`, liczona przed blokiem `If`.
    const wt = floor(tryb.add(0.5));
    const wSk = step(wt, 0.5), wBar = step(abs(wt.sub(1.0)), 0.5), wKl = step(abs(wt.sub(2.0)), 0.5), wSm = step(2.5, wt);
    // światło wnętrza: ciepłe (sklep z odcieniem z barw reklam — butiki różne), bar bursztyn, klub magenta, supermarket biel
    const swW = mix(vec3(1.0, 0.64, 0.32), paleta(s1.mul(4.0)).add(0.2), 0.25).mul(wSk).add(vec3(1.0, 0.52, 0.20).mul(wBar)).add(vec3(0.85, 0.12, 0.65).mul(wKl)).add(vec3(1.0, 0.93, 0.80).mul(wSm)).toVar();
    const a = dot(rama.V, rama.T).toVar(), b = dot(rama.V, rama.B).toVar();
    const c = max(dot(rama.V, rama.N).negate(), 0.08).toVar();
    const D = mix(float(4.0), float(7.0), wSm);
    const sa = step(0.0, a).mul(2.0).sub(1.0), sb = step(0.0, b).mul(2.0).sub(1.0);
    const tx = step(0.0, a).mul(W).sub(X).div(sa.mul(max(abs(a), 1e-4))).toVar();
    const ty = step(0.0, b).mul(H).sub(Y).div(sb.mul(max(abs(b), 1e-4))).toVar();
    const tz = D.div(c).toVar();
    const t = min(min(tx, ty), tz).toVar();
    const hx = X.add(a.mul(t)).toVar(), hy = Y.add(b.mul(t)).toVar(), hz = c.mul(t).toVar();
    const naZ = step(tz, min(tx, ty)).toVar(), naY = float(1.0).sub(naZ).mul(step(ty, tx)).toVar();
    const naX = float(1.0).sub(naZ).sub(naY);
    // OSTROŚĆ wzorów wnętrza: piksel na szybie [m] rośnie z głębokością — drobne wzory (paczki 0,32 m, butelki 0,11 m,
    // lampy) zlewają się w średnią barwę, zanim zaczną migotać
    const pxM = max(aa.x.mul(W), aa.y.mul(H)).mul(hz.mul(0.6).add(1.0)).toVar();
    const ostP = clamp(float(1.0).sub(pxM.div(0.10)), 0.0, 1.0), ostB = clamp(float(1.0).sub(pxM.div(0.035)), 0.0, 1.0);
    // regał: półki co 0,55 m, paczki towaru w barwach (współrzędna wzdłuż ściany s, wysokość y)
    const regal = (s, y) => {
      const hR = hasz31(vec3(floor(s.div(0.32)), floor(y.div(0.55)), id)).toVar();
      const fxR = fract(s.div(0.32)), fyR = fract(y.div(0.55));
      const paczka = step(0.10, fxR).mul(step(fxR, 0.90)).mul(step(0.12, fyR)).mul(step(fyR, hR.mul(0.4).add(0.5))).mul(step(0.4, y)).mul(step(y, H.sub(0.3))).mul(step(0.18, hR));
      const polka = step(0.4, y).mul(step(fyR, 0.07));
      const ostry = mix(vec3(0.34, 0.26, 0.19), mix(BIEL, paleta(hR.mul(3.0)), 0.92).mul(1.15), paczka).mul(float(1.0).sub(polka.mul(0.55)));
      return mix(vec3(0.46, 0.34, 0.26), ostry, ostP);
    };
    // bar: półka butelek (dwa rzędy) na tylnej ścianie, ciepłe drewno niżej
    const butelki = (s, y) => {
      const rz = step(1.25, y).mul(step(y, 1.85)).add(step(1.95, y).mul(step(y, 2.55)));
      const hb = hasz31(vec3(floor(s.div(0.11)), floor(y.div(0.6)), id));
      const but = mix(float(0.55), step(fract(s.div(0.11)), 0.55), ostB).mul(rz);
      return mix(vec3(0.30, 0.16, 0.08), mix(vec3(1.0, 0.62, 0.22), paleta(hb.mul(2.0)), 0.4).mul(1.3), but);
    };
    const sciana = mix(mix(regal(hx, hy), butelki(hx, hy), wBar), vec3(0.22, 0.05, 0.2), wKl);
    const bok = mix(regal(hz, hy), vec3(0.30, 0.18, 0.10), max(wBar, wKl));
    // lampy sufitu: miękkie plamy z iloczynu kosinusów (bez ostrych krawędzi), z odległością → średnia
    const cl = cos(hx.mul(2.0 * Math.PI / 1.2)).mul(0.5).add(0.5).mul(cos(hz.mul(2.0 * Math.PI / 1.2)).mul(0.5).add(0.5)).toVar();
    const cl2 = cl.mul(cl);
    const lampy = mix(float(0.14), cl2.mul(cl2), ostP);
    const sufit = mix(vec3(0.40, 0.34, 0.28), vec3(1.2, 1.05, 0.85), lampy);
    const podloga = vec3(0.22, 0.17, 0.13).add(vec3(0.10).mul(mix(float(0.25), cl2, ostP)));
    const pozioma = mix(podloga, sufit, step(0.0, b));
    const plamy = vec3(0.0).toVar();
    for (let i = 0; i < 3; i++) {
      const cxp = fract(T.mul(0.07 + 0.03 * i).add(s1).add(i * 0.33)).mul(W), cyp = sin(T.mul(0.9 + 0.4 * i).add(i * 1.7)).mul(0.25).add(0.55).mul(H);
      plamy.addAssign(paleta(s2.add(i * 0.3).add(T.mul(0.02))).mul(opad(1.2, length(vec2(hx.sub(cxp), hy.sub(cyp))))).mul(1.6));
    }
    const powierzchniaW = sciana.mul(naZ).add(pozioma.mul(naY)).add(bok.mul(naX));
    const glebia = mix(float(1.0), float(0.62), clamp(hz.div(D), 0.0, 1.0));
    const sufitBlask = smoothstep(0.0, 1.0, hy.div(H)).mul(0.25).add(0.85);
    const witryna = powierzchniaW.mul(swW).mul(glebia).mul(sufitBlask).add(plamy.mul(wKl).mul(naZ.add(naY.mul(0.6))));
    const N_ = HANDEL_TN.noc;
    return ekranS.mul(N_.ekran).mul(mEk).add(szyld.mul(N_.szyld).mul(mSzy)).add(neon.mul(N_.neon).mul(mNeon)).add(witryna.mul(N_.witryna).mul(mWit));
  };
  // emisja WŁASNA (okna, lampy, neony, ekrany, witryny) — osobno dla sufitu wyjścia (`outputNode`): po suficie dokłada się w całości
  const swiatlaTn = property('vec3', 'tnSwiatla');
  const emisja = Fn(() => {
    const W_ = wynik();
    // druk: piksel w metrach (szerokość pasa linii najmniej ~1,5 px) przed blokiem `If` handlu (pułapki 15 i 29)
    const fwZ = float(0.0).toVar();
    if (DR) fwZ.assign(max(fwidth(pL.x), max(fwidth(pL.y), fwidth(pL.z))));
    // treść handlu tylko na pikselach ról handlu (blok `If`): pochodne UV modułu i rama tafli (kierunki u, v w świecie,
    // normalna, kierunek patrzenia) PRZED nim — pułapki 15 i 29; pochodne y TSL z minusem (pułapka 26) skracają się w ilorazach
    const aaH = vec2(0.0).toVar();
    aaH.assign(vec2(fwidth(t1.x), fwidth(t1.y)));
    const dPx = vec3(0.0).toVar(), dPy = vec3(0.0).toVar(), dUx = vec2(0.0).toVar(), dUy = vec2(0.0).toVar();
    // przestrzeń WIDOKU (małe liczby przy kamerze): pochodne pozycji świata (tysiące metrów we float32) szumiały na każdym
    // pikselu — promień w pokoju witryny skakał (ziarno na podłodze i krawędziach ścian)
    dPx.assign(dFdx(positionView)); dPy.assign(dFdy(positionView)); dUx.assign(dFdx(t1)); dUy.assign(dFdy(t1));
    const det = dUx.x.mul(dUy.y).sub(dUx.y.mul(dUy.x));
    const detS = step(0.0, det).mul(2.0).sub(1.0).mul(max(abs(det), 1e-12));
    const kierU = dPx.mul(dUy.y).sub(dPy.mul(dUx.y)).div(detS), kierV = dPy.mul(dUx.x).sub(dPx.mul(dUy.x)).div(detS);
    const ramaT = vec3(0.0).toVar(), ramaB = vec3(0.0).toVar(), ramaN = vec3(0.0).toVar(), ramaV = vec3(0.0).toVar();
    ramaT.assign(kierU.div(max(length(kierU), 1e-6))); ramaB.assign(kierV.div(max(length(kierV), 1e-6)));
    ramaN.assign(normalView.normalize());
    ramaV.assign(positionView.normalize());
    const szerV = float(0.0).toVar();
    szerV.assign(length(kierV));
    // mniejszy wymiar ściany złota (UV modułu 0..1 na ścianę): linie do 0,35 m świecą pełną mocą (mieszkaniówka: najwyżej 0,3 m —
    // bez zmian), szersze płaszczyzny ∝ 0,35 / wymiar — góra kasetonu supermarketu (7,4 m) świeciła jak wielka biała tafla
    const waskZl = float(1.0).toVar();
    waskZl.assign(clamp(float(0.35).div(max(min(length(kierU), length(kierV)), 0.001)), 0.1, 1.0));
    const emH = vec3(0.0).toVar();
    If(W_.handel.mH.greaterThan(0.5), () => { emH.assign(emisjaHandlu(W_.handel, aaH, W_.ziarno, { T: ramaT, B: ramaB, N: ramaN, V: ramaV, szerV })); });
    // pokój za szybą zamiast gładkiej plamy: zasłona i roleta zostają, firanka go rozmywa
    const O_ = W_.okno, emPokoju = vec3(0.0).toVar(), wPokoju = O_.m.toVar();
    If(wPokoju.greaterThan(0.5), () => {
      const pokoj = wnetrzeOkna({ X: O_.u.mul(O_.W), Y: O_.v.mul(O_.H), W: O_.W, H: O_.H, id: O_.id, ziarno: W_.ziarno, sw: O_.sw, rama: { T: ramaT, B: ramaB, N: ramaN, V: ramaV }, pxM: max(aaH.x.mul(O_.W), aaH.y.mul(O_.H)) });
      emPokoju.assign(mix(pokoj.mul(float(1.0).sub(O_.kr)), min(O_.em, vec3(0.85)), O_.zaslony));
    });
    // noc pełna moc, dzień — udział roli (lampy loggii, słabe okna); uszkodzony — część lokali gaśnie, zniszczony — nic
    const mocPory = mix(W_.dzien, float(1.0), zapalone(U, hasz31(vec3(floor(pL.x.add(pL.y).div(3.0)), floor(pL.z.div(3.0)), W_.ziarno.mul(83.0)))));
    const moc = W_.okna ? mocOkien(W_.okna, mocPory, W_.swoj, W_.spod, U.uNoc) : mocPory;
    const gasnie = uszk.mul(step(0.45, hasz31(vec3(floor(pL.x.div(3.0)), floor(pL.z.div(3.0)), W_.ziarno.mul(61.0)))));
    const swiatla = mix(W_.em, emPokoju, wPokoju).add(W_.emZl.mul(waskZl)).add(emH).add(tlumTn).mul(moc).mul(U.uZasilanie).mul(step(-0.5, inst.z)).mul(float(1.0).sub(zniszcz)).mul(float(1.0).sub(gasnie)).mul(PO ? float(1.0).sub(PO.sadza) : 1.0);   // inst.z < 0: bez prądu (`zegarBudowli`)
    // dzień: odbicie nieba (szyby) i światło nieba na ścianach — wzór z `material.js` / `materialCcg`
    const n = vec3(0.0, 0.0, 1.0).toVar();
    n.assign(normalWorld.normalize());
    const v = vec3(0.0, 0.0, 1.0).toVar();
    v.assign(cameraWorldMatrix.mul(vec4(positionViewDirection, 0.0)).xyz.normalize());
    const r = reflect(v.negate(), n).toVar();
    const wDol = smoothstep(0.0, 0.9, r.z.negate());
    const doZenitu = smoothstep(-0.02, 1.0, r.z);
    const A = U.nieboMiasta;
    const niebo = mix(mix(A?.uHoryzont ?? vec3(...NIEBO.horyzont), vec3(...NIEBO.dol), wDol), A?.uZenit ?? vec3(...NIEBO.zenit), doZenitu);
    const xf = float(1.0).sub(clamp(dot(n, v), 0.0, 1.0)).toVar();
    const x2 = xf.mul(xf);
    const f0 = SZKLO_CCG.f0;
    const fresnel = f0.add(float(1.0).sub(f0).mul(x2.mul(x2).mul(xf)));
    const gladkie = W_.gl.mul(float(1.0).sub(zniszcz)).mul(float(1.0).sub(uszk.mul(0.5))).mul(PO ? float(1.0).sub(PO.sadza) : 1.0);
    // tafle z kluczem: niebo miasta, domy naprzeciwko i nocne okna, każda szyba pod trochę innym kątem (`szkloMiasta.js`)
    const dawne = min(niebo.mul(fresnel), vec3(SZKLO_CCG.maks)).mul(float(1.0).sub(U.uNoc));
    const odbicie = odbicieOkna(U, { dawne, R: r, rola: dane.x, uv: aaH, N: par.z, z: pL.z, fresnel, maks: SZKLO_CCG.maks, gladkie }).mul(gladkie);
    const irr = mix(mix(vec3(...NIEBO.otoczenieSciana), vec3(...NIEBO.otoczenieGora), max(n.z, 0.0)), vec3(...NIEBO.otoczenieDol), max(n.z.negate(), 0.0));
    // W budowie światło nieba jest już w mapie otoczenia. Zostaje słabe odbicie od otoczenia
    // przy ziemi, zabarwione jak horyzont. Neony i linia druku mają osobną moc.
    const wypelnienie = (A ? irr.mul(A.uHoryzont).mul(0.63) : irr).mul(U.widokNieba ?? 1);
    const otoczenie = powierzchnia.rgb.mul(wypelnienie).mul(float(1.0).sub(gladkie.mul(0.6)));
    let sw = swiatla;
    if (PO) {
      // ogień za szybą świeci tylko z okien, drzwi i witryn; odbudowa szkieletu ma tę samą linię co druk
      const rolaP = dane.x.sub(floor(dane.x.div(32.0)).mul(32.0)), otwor = [4, 5, 13, 22, 23, 28, 31].reduce((s, r) => s.add(step(abs(rolaP.sub(r)), 0.5)), float(0.0)).min(1.0);
      sw = sw.add(blaskOkna(PO.zar.mul(otwor))).add(vec3(...J.linia).mul(PO.linia.mul(1.6)));
    }
    if (DR) {
      // budynek w druku: bez świateł; pas linii druku (> 1 — lekki bloom) i żar świeżej warstwy (ostatnie ~1,5 s)
      const linia = DR.wBud.mul(float(1.0).sub(smoothstep(0.0, max(float(DRUK_TN.szerLinii), fwZ.mul(1.5)), DR.pod)));
      const zarDruku = DR.wBud.mul(float(1.0).sub(smoothstep(0.0, J.czasZaru, DR.wiek)));
      sw = sw.mul(float(1.0).sub(DR.wBud)).add(vec3(...DRUK_TN.linia).mul(DRUK_TN.mocLinii).mul(linia)).add(vec3(...DRUK_TN.zar).mul(DRUK_TN.mocZaru).mul(zarDruku));
    }
    swiatlaTn.assign(sw);
    return sw.add(odbicie).add(otoczenie.mul(float(1.0).sub(U.uNoc)));
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = `budowle tn-1 (wspólny materiał${giecie ? ', partia gięta' : ''}${DR ? ', druk' : ''})`;
  m.positionNode = positionNode;
  if (pozycjaCienia) m.castShadowPositionNode = pozycjaCienia;
  if (DR) {
    // świeży materiał pod linią (stygnie do zwykłej barwy, widać warstwy druku); tył ściany budynku w druku — przekrój
    const warstwy = step(0.5, fract(pL.z.div(DRUK_TN.warstwa)));
    const przodD = mix(powierzchnia.rgb, vec3(...DRUK_TN.swiezy), DR.swiezy.mul(0.5)).mul(float(1.0).sub(DR.swiezy.mul(warstwy).mul(0.12)));
    m.colorNode = vec4(mix(vec3(...DRUK_TN.przekroj), przodD, DR.przod), 1.0);
    // nad linią — nic (scena i cień); gotowy budynek partii w druku: tył odrzucony (jak materiał jednostronny)
    m.maskNode = mix(DR.przod, step(0.0, DR.pod), DR.wBud).greaterThan(0.5);
    m.maskShadowNode = mix(float(1.0), step(0.0, DR.pod), DR.wBud).greaterThan(0.5);
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.BackSide;            // cień jak materiał jednostronny (FrontSide → tył w mapie cienia)
  } else m.colorNode = vec4(powierzchnia.rgb, 1.0);
  m.roughnessNode = powierzchnia.a;
  m.metalnessNode = metal;
  m.normalNode = faktura.normalna(normalnaTafli({ rola: dane.x, ziarno: inst.x, uv: t1, N: par.z }));
  m.emissiveNode = emisja;
  m.setupLightingModel = modelSwiatlaTn;
  m.outputNode = sufitWyjsciaTn(swiatlaTn);
  _cache.set(klucz, m);
  // Materiał puli trzyma jej tablice (setki MB), więc po zwolnieniu puli nie może zostać w pamięci.
  if (zrodlo) m.addEventListener('dispose', () => _cache.delete(klucz));
  return m;
}

/**
 * PARA (umowa § 10a, rola 25): pióropusz nad kominem i w gardzieli chłodni — ZAMKNIĘTA bryła (stożek + czasza), u dookoła,
 * v wzdłuż wysokości, `_par` = (wysokość [m], promień wylotu [m], gęstość 0..1). Osobny materiał PRZEZROCZYSTY (bez zapisu
 * głębi, bez cienia), zbudowany RAZ (pamięć `_cache`) i rozgrzany na starcie strony (`budynki3D.js` — partia rozgrzewki
 * pary); trójkąty pary wycina z budowli `budowleTn.js` (te same atrybuty i rekordy partii — siatka pary dzieli bufor rekordów).
 * Wygląd: biel z szumem przewijanym w górę (pozycja w budowli — bez szwu u), słup rozszerza się i kołysze ku górze, alfa rośnie od
 * wylotu i gaśnie do zera przy v ≈ 0,9, brzeg sylwetki rwie się w kłęby (krycie jak grubość pary po drodze wzroku); dzień — światło nieba (jaśniej u góry obłoku), noc — przygaszona, podświetlona od dołu
 * ciepłym światłem zakładu (bez ciemnego dymu). Budynek zniszczony (stan 2) — bez pary. Poniżej progu bloomu.
 */
export const PARA_TN = Object.freeze({ krycie: 0.78, kryjeNoc: 0.45, wznoszenie: 1.6, skala: 0.13, szerzej: 0.85, kolysanie: 0.3, dzien: [0.80, 0.81, 0.82], cien: [0.50, 0.53, 0.58], noc: [0.10, 0.105, 0.115], poswiata: [0.24, 0.16, 0.09] });
export function materialTnPara(U, { giecie = true } = {}) {
  const klucz = giecie ? 'para-g' : 'para-p';
  if (_cache.has(klucz)) return _cache.get(klucz);
  const iA = attribute('iBmA', 'vec4');
  const iB = attribute('iBmB', 'vec4');
  const iC = giecie ? attribute('iBmC', 'vec4') : null;
  // położenie jak w `materialTn` (obrót, gięcie po łuku — fabryki stoją prosto, κ = 0; flaga rysunku: bit 0 `iBmC.w`)
  const positionNode = Fn(() => {
    const p = vec3(0.0).toVar();
    p.assign(positionGeometry);
    const c = iA.z, s = iA.w;
    // GŁADKA normalna pary z u (kąt dookoła osi wylotu: u = kąt / 2π od +x generatora): ściany stożka mają normalne płaskie
    // (8 / 6 ścian), więc miękki brzeg sylwetki szedł ścianami — bryła czytała się jak kanciasty balon. Budowle odbite
    // lustrzanie (parzyste ziarna) mają x odwrócone — kierunek z u zgodny z płaską normalną wybiera znak.
    const nf = attribute('normal', 'vec3');
    const ang = attribute('uv1', 'vec2').x.mul(2.0 * Math.PI);
    const rx = cos(ang).toVar(), ry = sin(ang).toVar();
    const rxs = select(rx.mul(nf.x).add(ry.mul(nf.y)).lessThan(0.0), rx.negate(), rx);
    const poziom = length(vec2(nf.x, nf.y));
    const nl = vec3(rxs.mul(poziom), ry.mul(poziom), nf.z).toVar();
    // bryła modelu to prawie walec: para rozchodzi się dopiero tutaj, im wyżej, tym szerzej; sam czubek zostaje zamknięty (i tak przezroczysty)
    const vW = attribute('uv1', 'vec2').y.toVar(), wylot = attribute('_par', 'vec3').y;
    const odchyl = wylot.mul(PARA_TN.kolysanie).mul(vW).mul(sin(uCzasTn.mul(0.55).sub(vW.mul(3.4)).add(iB.x.mul(40.0))));
    p.assign(p.add(vec3(rxs, ry, 0.0).mul(wylot.mul(PARA_TN.szerzej).mul(vW).mul(float(1.0).sub(smoothstep(0.9, 1.0, vW))))).add(vec3(odchyl, odchyl.mul(0.6), 0.0)));
    if (iC) {
      const { bx, by, sa, ca } = wygnijKarta(p.x, p.y, iC.x, iC.y);      // łuk ulicy; prosto przy κ = 0 co do ułamka milimetra
      const nx = nl.x.mul(ca).sub(nl.y.mul(sa)).toVar(), ny = nl.x.mul(sa).add(nl.y.mul(ca)).toVar();
      normalLocal.assign(vec3(nx.mul(c).sub(ny.mul(s)), nx.mul(s).add(ny.mul(c)), nl.z));
      const jest = step(0.5, iC.w.sub(floor(iC.w.mul(0.5)).mul(2.0)));
      const q = vec3(bx.mul(c).sub(by.mul(s)), bx.mul(s).add(by.mul(c)), p.z.add(iB.w));
      return q.mul(jest).add(vec3(iA.x, iA.y, 0.0));
    }
    normalLocal.assign(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z));
    return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x), p.x.mul(s).add(p.y.mul(c)).add(iA.y), p.z.add(iB.w));
  })();
  const inst = varying(iB, 'vTnParaInst').setInterpolation('flat');
  // budynek w druku (tempo linii `iBmC.z` ≠ 0, wariant `druk` materiału budowli) — bez pary do końca druku; gotowe (0) — bez zmian
  const wDrukuP = iC ? varying(iC.z, 'vTnParaDruk').setInterpolation('flat') : null;
  const par = varying(attribute('_par', 'vec3'), 'vTnParaPar').setInterpolation('flat');
  const id = varying(attribute('_rola', 'vec2').y, 'vTnParaId').setInterpolation('flat');
  const pL = varying(positionGeometry, 'vTnParaLok');
  const t1 = attribute('uv1', 'vec2');
  const P = PARA_TN;
  const wyglad = Fn(() => {
    const v = t1.y.toVar();
    const ziarno = inst.x;
    const faza = hasz31(vec3(id, ziarno.mul(29.0), 1.3)).mul(37.0);
    // szum przewijany w górę: dwie oktawy w pozycji budowli (bez szwu u), szybciej u wylotu, wolniej w obłoku
    const q = pL.mul(P.skala).sub(vec3(0.0, 0.0, uCzasTn.mul(P.wznoszenie * P.skala))).add(vec3(faza, faza.mul(0.7), 0.0)).toVar();
    const n = szum3(q).mul(0.62).add(szum3(q.mul(2.3).add(vec3(5.1, 1.7, uCzasTn.mul(0.05)))).mul(0.38)).toVar();
    // krycie: rośnie od wylotu, gaśnie do zera przy v ≈ 0,8; gęstość z danych; strzępy z szumu
    const wzdluz = smoothstep(0.0, 0.10, v).mul(float(1.0).sub(smoothstep(0.35, 0.9, v)));
    // strzępy: u wylotu zwarty strumień, wyżej obłok rwie się na kłęby (szum przesuwa próg w górę obłoku)
    // miękkie brzegi sylwetki (kąt patrzenia do powierzchni): `nv` to grubość walca po drodze wzroku, a szum zjada brzeg tym mocniej, im jest cieńszy.
    // Krycie pełne tuż przy krawędzi wyglądało jak ucięta szyba
    const nv = abs(dot(normalView.normalize(), positionViewDirection.normalize())).toVar();
    const strzepy = smoothstep(0.2, 0.62, n.sub(v.mul(0.35)).sub(float(1.0).sub(nv).mul(0.5)).add(0.3));
    const brzeg = smoothstep(0.1, 1.0, nv);
    const zniszczony = step(1.5, inst.y);
    const a = clamp(par.z, 0.0, 1.0).mul(mix(float(P.krycie), float(P.kryjeNoc), U.uNoc)).mul(wzdluz).mul(strzepy).mul(brzeg.mul(brzeg))
      .mul(float(1.0).sub(zniszczony)).mul(wDrukuP ? float(1.0).sub(step(1e-6, abs(wDrukuP))) : float(1.0));
    // barwa: dzień — biel w świetle nieba (spód obłoku i strona od dołu ciemniej), noc — ciemna z ciepłą poświatą od dołu
    const gora = clamp(normalWorld.z.mul(0.5).add(0.5), 0.0, 1.0);
    const dzien = mix(vec3(...P.cien), vec3(...P.dzien), gora.mul(0.6).add(n.mul(0.4)));
    const dol = float(1.0).sub(v).toVar();
    const noc = vec3(...P.noc).mul(n.mul(0.5).add(0.75)).add(vec3(...P.poswiata).mul(dol.mul(dol)).mul(n.mul(0.4).add(0.6)));
    return vec4(mix(dzien, noc, U.uNoc).mul(mix(float(1.0), U.uZasilanie.mul(0.3).add(0.7), U.uNoc)), a);
  })();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide });
  m.forceSinglePass = true;
  m.name = `budowle tn-1 (para${giecie ? ', partia gięta' : ''})`;
  m.positionNode = positionNode;
  m.colorNode = wyglad.rgb;
  m.opacityNode = wyglad.a;
  _cache.set(klucz, m);
  return m;
}

/**
 * ODBLASK SŁOŃCA (zgłoszenie użytkownika 2026-12-08: w dzień pod jednym kątem kamery 3D całe miasto zalewa bloom, lekki obrót
 * — gaśnie). Szyby, świetliki, przeszklenia drzwi mają szorstkość ~0,05 (three podnosi ją najwyżej do 0,0525): odblask GGX
 * słońca (moc 2,65) to w szczycie dziesiątki tysięcy razy jego natężenie, a wszystkie poziome tafle w mieście odbijają
 * słońce pod tym samym kątem — kamera w stronę słońca na wysokości ~35° zapalała dachy naraz (pomiar: 23 tys. px ponad progiem
 * bloomu 0,9 w kadrze 1280 × 720). Hak modelu oświetlenia: odblask światła BEZPOŚREDNIEGO dostaje miękki sufit jasności
 * (luminancja do `kolano` bez zmian, dalej kolano ku `sufit`; barwa bez zmian), odbicie otoczenia — łagodniejszy sufit.
 * Rozproszone światło, emisja (okna, neony, ekrany) i ręczne odbicie nieba (`odbicie` w `emisja`) bez zmian. Próg i siła
 * bloomu bez zmian. Pomiar: `.tmp/budowa-miasta/odblask.mjs` (przemiatanie kamery 3D i kamera gry).
 */
export const ODBLASK_TN = Object.freeze({ kolano: 0.2, sufit: 0.45, kolanoOtoczenia: 0.45, sufitOtoczenia: 0.8, kolanoWyjscia: 0.7, sufitWyjscia: 0.86 });
const sufitJasnosci = (s, kolano, sufit) => {
  const L = dot(s, vec3(0.2126, 0.7152, 0.0722));
  const nad = max(L.sub(kolano), 0.0);
  // poniżej kolana mnożnik dokładnie 1 (także przy ujemnej luminancji — wielorozpraszanie three daje drobne ujemne wartości,
  // a dzielenie przez nie dawało piksele o jasności ~10⁴)
  return s.mul(mix(float(1.0), float(kolano).add(nad.div(nad.div(sufit - kolano).add(1.0))).div(max(L, kolano)), step(kolano, L)));
};

// `this` = materiał; model z prototypu (MeshStandardNodeMaterial → PhysicalLightingModel), własne pole to ten hak (wzór
// `moonLightingModel`, src/3d/moonSurface.tsl.js)
function modelSwiatlaTn(builder) {
  const model = Object.getPrototypeOf(this).setupLightingModel.call(this, builder);
  if (!model || typeof model.direct !== 'function') return model;
  const direct = model.direct, otoczenie = model.indirectSpecular;
  model.direct = function odblaskTn(wej, b) {
    const rl = wej.reflectedLight;
    const dd = vec3(0.0).toVar(), ds = vec3(0.0).toVar();
    direct.call(this, { ...wej, reflectedLight: { directDiffuse: dd, directSpecular: ds, indirectDiffuse: rl.indirectDiffuse, indirectSpecular: rl.indirectSpecular } }, b);
    rl.directDiffuse.addAssign(dd);
    rl.directSpecular.addAssign(sufitJasnosci(ds, ODBLASK_TN.kolano, ODBLASK_TN.sufit));
  };
  if (typeof otoczenie === 'function') {
    model.indirectSpecular = function odbicieOtoczeniaTn(b) {
      otoczenie.call(this, b);
      const rl = b.context.reflectedLight;
      rl.indirectSpecular.assign(sufitJasnosci(rl.indirectSpecular, ODBLASK_TN.kolanoOtoczenia, ODBLASK_TN.sufitOtoczenia));
    };
  }
  return model;
}

/**
 * SUFIT WYJŚCIA (jak `sufitWyjscia` materiałów statków, dema/statki-3d/obraz/materialy.js): światło ODBITE (słońce, niebo,
 * odbicia, ręczne odbicie nieba i otoczenie) ma miękki sufit po najjaśniejszej składowej — do `kolanoWyjscia` bez zmian,
 * wyżej łagodnie do `sufitWyjscia` pod progiem bloomu 0,9; emisja własna (`tnSwiatla`: okna, lampy, neony, ekrany, witryny)
 * dokłada się po suficie w całości (nocne emitery świecą jak dotąd). Sam sufit odblasku zostawiał jasne ściany (okładzina,
 * szorstkość 0,34) pod słońce na 0,9–1,5 — tysiące pikseli w kadrze ponad progiem (pomiar `odblask.mjs`, wariant
 * „bez odblasku” — 12 px).
 */
function sufitWyjsciaTn(swiatlaTn) {
  return Fn(() => {
    const c = max(output.rgb, vec3(0.0)).toVar();
    const sw = clamp(swiatlaTn, vec3(0.0), c).toVar();
    const odb = c.sub(sw).toVar();
    const m = max(max(odb.x, odb.y), max(odb.z, 1e-5)).toVar();
    const K = ODBLASK_TN.kolanoWyjscia, zakres = ODBLASK_TN.sufitWyjscia - ODBLASK_TN.kolanoWyjscia;
    const t = max(m.sub(K), 0.0).div(zakres);
    const m2 = min(m, K).add(t.div(t.add(1.0)).mul(zakres));
    return vec4(odb.mul(m2.div(m)).add(sw), output.a);
  })();
}
