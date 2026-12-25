// Dwa szeregi opraw na krawędziach toru. Liczymy światło w osiach sceny
// względem oka. Wspólny układ dla statków, ruchu cywilnego i płyt kanału.
import { Vector4 } from 'three/webgpu';
import { abs, atan, cos, dot, float, length, max, mix, renderGroup, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from './slonce/cienCial.js';
import { nieboRingu, posrednieRingu, slonceRingu } from './ringStocznia/cienPortu21.js';
import { zeZrodel } from './swiatloZrodel.js';

const srodek = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
const przesla = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
// Oko w osiach ringu, policzone w podwójnej precyzji: (kierunek od środka x, y; bok; z) i (promień osi, droga oka w jego przęśle, krok, numer przęsła × 2 ze znakiem).
const okoA = uniform(new Vector4(1, 0, 0, 0)).setGroup(renderGroup), okoB = uniform(new Vector4(1, 0, 1, 0)).setGroup(renderGroup);
export const kanalAktywny = () => srodek.w.greaterThan(0);

// PRZERWA W RINGU na tor szybkiego ruchu: kanału tam nie ma, więc jego lampy gasną za krawędzią miasta. (cos, sin) kierunku środka
// przerwy oraz cosinus i sinus jej połowy; null — pełny pierścień, a shadery zostają bez tych węzłów. Wołać przed budową materiałów.
let przerwa = null;
export function ustawPrzerweKanalu(orbita) {
  const p = orbita?.przerwa;
  if (!p) { przerwa = null; return; }
  const os = orbita.kat - (p.od + p.do) / 2 * orbita.krok / orbita.r, pol = (p.do - p.od) / 2 * orbita.krok / orbita.r;
  przerwa ??= uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
  przerwa.value.set(Math.cos(os), Math.sin(os), Math.cos(pol), Math.sin(pol));
}
// `promien` — kierunek od środka ringu, `r` — odległość od niego. Metry w głąb przerwy, zanik na pierwszych 700.
const pozaPrzerwa = (promien, r) => float(1).sub(smoothstep(0, 700, dot(promien, przerwa.xy).sub(przerwa.z).mul(r).div(przerwa.w)));

// Odrzuć odległe kadłuby przed wyliczeniem fazy opraw i dwóch odbić.
export function wZasieguKanalu(P) {
  const d = P.sub(srodek.xyz), r = srodek.w, pas = przesla.w.add(215);
  return kanalAktywny().and(abs(d.z).lessThan(1620))
    .and(abs(dot(d.xy, d.xy).sub(r.mul(r))).lessThan(pas.mul(r.mul(2).add(pas))));
}

export function ustawSwiatloKanalu(kamera, uklad) {
  const o = srodek.value, k = przesla.value;
  if (!kamera || !uklad?.droga) {
    if (o.w) o.set(0, 0, 0, 0);
    return;
  }
  const { przekroj, korpus } = uklad.droga;
  const oko = kamera.matrixWorld.elements, a = korpus.katLamp ?? uklad.luk.srodek;
  const r = uklad.rim + przekroj.os;
  o.set(uklad.srodekRingu.x - oko[12], uklad.srodekRingu.y - oko[13], -oko[14], r);
  const n = korpus.liczbaLamp ?? korpus.n;
  k.set(a, n, 2 * Math.PI * r / n, przekroj.polKanalu);
  const orb = uklad.droga.orbita; if (!orb) return;
  const x = oko[12] - uklad.srodekRingu.x, y = oko[13] - uklad.srodekRingu.y, R = Math.sqrt(x * x + y * y) || 1, luk = (orb.kat - Math.atan2(y, x)) * orb.r, s = luk - orb.obwod * Math.floor(luk / orb.obwod + .5), nr = Math.floor(s / orb.krok);
  okoA.value.set(x / R, y / R, R - orb.r, oko[14]); okoB.value.set(orb.r, s - nr * orb.krok, orb.krok, 2 * nr);
}
/**
 * Punkt `P` (względem oka) w osiach ringu 21, dokładny także daleko od środka świata: { s — droga od oka [m], bok, z, faza — droga od początku przęsła oka,
 * przeslo — numer połówki przęsła z ułamkiem, od R01 }. Działa w materiałach rysowanych kamerą, dla której zawołano `ustawSwiatloKanalu`.
 */
export function miejsceNaRingu(P) {
  const dn = dot(P.xy, okoA.xy).toVar(), dt = P.x.mul(okoA.y).sub(P.y.mul(okoA.x)).toVar(), Q = okoB.x.add(okoA.z).add(dn).toVar(), s = atan(dt, Q).mul(okoB.x).toVar(), faza = s.add(okoB.y).toVar();
  return { s, bok: okoA.z.add(dn).add(dt.mul(dt).div(length(vec2(Q, dt)).add(Q).max(1))), z: P.z.add(okoA.w), faza, przeslo: faza.div(okoB.z).mul(2).add(okoB.w) };
}

// Szeroka oprawa w połowie każdego przęsła. Sinus zaokrągla zmianę kierunku
// na styku sąsiednich pól. Na zamknięciu pierścienia faza ma całkowity okres.
export function poleKanalu(P) {
  const d = P.sub(srodek.xyz).toVar(), r = max(1, length(d.xy)).toVar();
  const promien = d.xy.div(r).toVar(), bok = r.sub(srodek.w).toVar();
  const faza = atan(d.y, d.x).sub(przesla.x).mul(przesla.y).toVar();
  const t = float(.5).sub(cos(faza).mul(.5)).toVar();
  const szer = przesla.w;
  const brzeg = abs(bok).sub(szer).toVar();
  const pas = float(1).sub(smoothstep(-90, 215, brzeg));
  const zasieg = pas.mul(float(1).sub(smoothstep(720, 1620, abs(d.z)))).toVar();
  const poza = przerwa ? pozaPrzerwa(promien, r).toVar() : null;
  const moc = (poza ? zasieg.mul(poza) : zasieg).mul(mix(2.5, 5.3, t)).toVar();
  const os = vec2(promien.y.negate(), promien.x).mul(sin(faza).mul(przesla.z).mul(.19));
  const doOprawy = (bokLampy, wys = 655) => vec3(os.add(promien.mul(szer.mul(.83 * bokLampy).sub(bok))), float(wys).sub(d.z));      // `wys` — wysokość oprawy [m]
  return { doOprawy, moc, t, brzeg, z: d.z, pas, bok, poza };
}

export const barwaOprawy = i => i === 0 ? vec3(1, .606, .292) : vec3(.42, .59, .87);

/** Metry od osi kanału, dodatnie ku kosmosowi; `P` względem oka. */
export const bokKanalu = (P) => length(P.xy.sub(srodek.xy)).sub(srodek.w);

// Światło na obu półkach i dnie. Niska emisja kierunkowa zostawia
// ciemne odcinki między kolejnymi plamami na blachach i ciężarówkach.
function oswietlenieTrasy(P, n) {
  const { t, brzeg, z, pas, bok, poza } = poleKanalu(P);
  const krawedz = float(1).sub(smoothstep(50, 885, abs(brzeg)));
  const oprawa = t.mul(t).toVar();
  const spadek = (x, y) => float(1).div(x.mul(x).add(y.mul(y)).add(1));
  const chlodne = spadek(brzeg.div(259), z.add(630).div(387)).mul(oprawa);
  const cieple = spadek(brzeg.div(420), z.add(1720).div(405)).mul(t);
  const pasma = vec3(.117, .58, 1).mul(chlodne.mul(1.34).add(.034))
    .add(vec3(1, .474, .154).mul(cieple.mul(1.68).add(.037)));
  const pod = float(1).sub(smoothstep(-2020, -1170, z));
  const wierzch = max(0, n.z);
  const wiazka = krawedz.mul(.89).mul(float(1).sub(smoothstep(580, 1360, z)));
  const dno = vec3(.43, .67, 1).mul(oprawa.mul(.45).add(.052))
    .mul(pas).mul(mix(.67, .31, pod)).mul(wierzch);
  // Galerie pod blokami od strony miasta. Taras od kosmosu nie ma tu stałej lampy: co na nim stoi, wie `lewa21.js`,
  // a światło pokładu, stacji i parkingów liczą materiały z `src/3d/lewa21/`.
  const okna = spadek(bok.add(4660).div(540), z.sub(95).div(490));
  const mostki = spadek(bok.add(3700).div(480), z.sub(1690).div(340));
  const zlote = vec3(1, .494, .17).mul(okna.add(mostki).mul(.53))
    .mul(oprawa.mul(.85).add(.15));
  const suma = pasma.mul(wiazka).add(dno).add(zlote)
    .mul(float(1).sub(smoothstep(2550, 4100, abs(z))))
    .mul(float(1).sub(smoothstep(4900, 6150, abs(bok))));
  return poza ? suma.mul(poza) : suma;
}

/** Samo światło lamp kanału, bez Słońca: keja stoi tuż pod nimi, więc jej materiał ściska je osobno (`src/3d/lewa21/material.js`). */
export const lampyKanalu = (P, n) => oswietlenieTrasy(P, n).mul(kanalAktywny().select(1, 0));
/** Dalej od osi [m, ku kosmosowi] lampy kanału już nie świecą: brzeg gaśnie 885 m za krawędzią, dno 215 m, a galerie od strony miasta dają tam mniej niż 0,01. */
export const KRES_LAMP_KANALU = 2430;

/**
 * Słońce w punkcie materiału ringu, w zmiennych (wołać na początku `colorNode`): P — punkt względem oka, V — widoczność zza planet (vec3),
 * s — zza brył ringu i okrętów, okolica — ile przestrzeni przed powierzchnią jest w Słońcu, niebo — ile zostaje z dawnych stałych „odbicia nieba”.
 * `n` — normalna bryły w osiach sceny (bez faktury), `wlasny` — materiał ma własną mapę cienia: `s` to wtedy sam cień okrętów.
 */
export function sloncePunktu(n, { wlasny = false } = {}) {
  const P = pozycjaWzglOka().toVar(), V = vec3(widocznoscSlonca3D(P)).toVar(), lum = float(0).toVar(), niebo = float(0).toVar();
  lum.assign(luminancjaWidocznosci(V));
  const { s, okolica } = slonceRingu(P, n, { bezposrednie: !wlasny, kiedy: lum.greaterThan(.002) });
  niebo.assign(nieboRingu(lum, okolica));
  return { P, V, lum, s, okolica, niebo };
}

// Oprawy i szyldy dodaje materiał po obliczeniu nasłonecznienia. n — normalna bryły w osiach sceny, moc — natężenie Słońca.
// `wlasny` — cień z własnej mapy materiału (dworzec, tor): kaskady ringu dają mu wtedy samą okolicę. `punkt` — gotowy wynik
// `sloncePunktu`, gdy materiał używa go także gdzie indziej albo woła tę funkcję dwa razy.
// `otoczenie` to dawna stała jasność bez źródła: działa tylko przy F2 „Światło tylko ze źródeł: dawne”.
export function swiatloPortu(n, L, moc, otoczenie, kanal, { wlasny = null, punkt = null } = {}) {
  const { P, V, s, okolica } = punkt ?? sloncePunktu(n, { wlasny: !!wlasny });
  const wprost = max(0, dot(n, L)).mul(moc).mul(wlasny ?? 1).toVar();
  const slonce = zeZrodel(V.mul(wprost.add(otoczenie.mul(.105))), V.mul(wprost).mul(s).add(posrednieRingu(P, n, okolica, V, moc)));
  return kanal ? slonce.add(oswietlenieTrasy(P, n).mul(kanalAktywny().select(1, 0))) : slonce;
}
