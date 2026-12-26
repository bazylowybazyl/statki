import { wPrzerwie21 } from '../tor21/przerwa21.js';
import { cofniecieLadu21, glebiaWyspy21, pozaWyspa21 } from './wyspy21.js';
export { glebiaWyspy21 };
// Terra Nova, metry. Rozwinięcie nawierzchni jest wspólne dla budynków,
// komunikacji, sylwety kadłuba i punktów inspekcji. +s wzdłuż kanału,
// +t w głąb dzielnicy, h nad lokalnym gruntem (także na pionowej części).
export const PLAN_TN = Object.freeze({
  L: 36864, W: 18432, brzeg: -2160, poziom: -419, zaplecze: 3900,
  zalom: 8800, dlugoscLuku: 3770, pancerz: -22100
});
const P = PLAN_TN;
const PI = Math.PI;
const pol = a => a - Math.floor(a + .5);
const gladko = a => a <= 0 ? 0 : a >= 1 ? 1 : a*a*(3-2*a);

// Wysokości i rzuty pozostają w metrach niezależnie od promienia planety.
// Pełne cykle zamykają się dokładnie na orbicie. Zmienna szerokość stref
// zapobiega nakładaniu tego samego fragmentu ulic na każde zamknięcie.
export function rozwiniecie21(o) {
  const powtorzenia = Math.round(o.obwod / P.L);
  const okres = o.obwod / powtorzenia;
  const zespoly = Math.max(1, Math.round(o.obwod / 146000));
  const u = { okres, skala: okres / P.L, powtorzenia, zespol: o.obwod / zespoly, zespoly };
  if (o.proba?.ksztalt === 'plaski') u.plaski = true;
  return u;
}

// Pierwsza wnęka przy R01, za nią otwarcie na planetę przy M03. Na dalszych
// odcinkach są także półamfiteatry i długie, całkiem płaskie ogrody.
export function zgiecie21(u, s) {
  if (u.plaski) return 0;
  return zgieciePlanu21(u, s);
}

// Dworce pozostają w swoich okresach planu, także gdy na potrzeby próby rozprostowano cały plan.
export function zgieciePlanu21(u, s) {
  const f = s / u.zespol, odc = Math.round(f);
  const nr = odc - u.zespoly * Math.floor(odc / u.zespoly);
  const x = Math.abs(pol(f) * u.zespol);
  const mix = Math.imul(nr ^ (nr >>> 5), 0x9e3779b1) >>> 0;
  const pocz = 5700 + (mix & 8191);
  const spad = 24300 + ((mix >>> 14) & 16383);
  const wysokosc = nr === 0 || mix % 5 < 3 ? 1 : mix % 5 === 3 ? .49 : 0;
  return wysokosc * (1 - gladko((x - pocz) / spad));
}

// Warianty mają wspólne gabaryty, więc nie zmieniają cienia dalekiego
// budynku, numeru działki, dojazdu ani wielkości pięter. Ulicę s,t liczymy
// w rozwinięciu. Strefy zachodzą na siebie, zwłaszcza wzdłuż węzłów.
const DRUGA_WIEZA = [262,264,263,266,265,267];
const UDZIAL = [
  [.78,.86,.75,.32,.94,.33], // oranżerie i tarasowe werandy
  [.89,.25,.83,.88,.32,.76], // wysokie centrum z iglicami
  [.22,.17,.28,.19,.24,.14], // starsze osiedla i kaskady
  [.73,.72,.69,.70,.64,.65]  // szklane aleje
];
export function typWiezy21(u,k,s,t,typ,dach=false) {
  const nr=k-u.powtorzenia*Math.floor(k/u.powtorzenia);
  // Zmiana wzdłuż ulicy wypada w innym miejscu przy ścianie i nad kanałem.
  const x=2*PI*s/P.L;
  const lob=Math.sin(3*x+t*.00054+nr*1.35)+.5*Math.cos(t*.0016-x*4);
  const a=Math.floor(s/5650+t*.00037+lob*.42);
  const b=Math.floor(t/3670+lob*.57);
  const grupa=Math.imul(nr+13,0x68e31da4)^Math.imul(a+4,0x45d9f3b)^Math.imul(b,0x9e3779b1);
  const strefa=dach ? 0 : t<1640 ? 3 : nr===0 && s>27800 && t>9900 ? 1 :
    ((grupa^(grupa>>>16)) & 3);
  const parcel=Math.imul((Math.round(s)*19+Math.round(t)*13)^grupa^(dach?0xfef103:0),0x6bb9837b)>>>0;
  return parcel/4294967296<UDZIAL[strefa][typ-256] ? DRUGA_WIEZA[typ-256] : typ;
}

// Analityczny łuk styczny do obu płaszczyzn. Nie skalujemy pięter ani
// głębokości działki. Przy zgięciu 1 normalna na końcu wskazuje +Y.
export function przekrojMiasta21(wynik, ugiecie, t, h = 0) {
  const m = t - P.zalom, k = ugiecie * (PI / 2 / P.dlugoscLuku);
  if (m <= 0 || k < 1e-10) {
    wynik.y = P.brzeg - t;
    wynik.z = P.poziom + h;
    wynik.c = 1; wynik.s = 0;
  } else {
    const d = Math.min(m,P.dlugoscLuku);
    const phi = d * k, c = Math.cos(phi), s = Math.sin(phi);
    wynik.y = P.brzeg - P.zalom - s/k - (m-d)*c + h*s;
    wynik.z = P.poziom + (1-c)/k + (m-d)*s + h*c;
    wynik.c = c; wynik.s = s;
  }
  return wynik;
}

// W obrysie stoczni i hali C są już cokoły z bramami. Od strony
// planety ulice przechodzą nieprzerwanie za obydwoma budynkami.
// W przerwie na tor szybkiego ruchu nie ma miasta na żadnej głębokości.
export function wPorcie21(o, luk, t, r = 0) {
  if (o.przerwa && wPrzerwie21(o, luk, r)) return true;
  // Miasto rozrywki (`src/game/miastoB/wyciecia21.js`) zastępuje swój kawałek planu, a przy t ≤ 0 pas pasażu przy kanale.
  if (o.miastoB && o.miastoB.usuwa(luk, t, r)) return true;
  if (o.proba?.ksztalt === 'plaski' && pozaWyspa21(o, luk, t, r)) return true;
  if (t-r >= P.zaplecze) return false;
  const i = pol(luk / o.obwod) * o.liczba;
  const zapas = r / o.krok;
  return (i > -5 - zapas && i < 10 + zapas) ||
    (i > 21 - zapas && i < 31 + zapas);
}

// Ta sama krawędź co dla domów. Tylko przy portach, krawędziach toru i Palmie pokład dochodzi
// do wycięcia w lądzie nawet tam, gdzie nie ma domów. Pasy zachodzą na siebie, żeby nie było szczelin.
export function glebiaPlyty21(o, s) {
  const g = glebiaWyspy21(o, s), d = cofniecieLadu21(o, s);
  return d > 0 ? Math.max(g, Math.min(d * 1.4, d + 1100)) : g;
}


// Dwa wzdłużne pasaże techniczne nad miastem. Ich wspólny przekrój
// jest styczny do miejscowej powierzchni. Tory i latarnie są bliżej kanału
// niż dachy kamienic, także na ściance pionowej.
export function pasmo21(u, s, nr, wynik) {
  const x = 2*Math.PI*s/u.okres;
  if (nr===0) {
    wynik.t = 11023 + 284*Math.sin(x*2) + 99*Math.cos(x*5+.82);
    wynik.h = 383 + 52*Math.sin(x*4+.16) + 22*Math.cos(x*7);
    wynik.w = .68 + .092*Math.sin(x*4);
  } else {
    wynik.t = 16288 + 312*Math.sin(x-.57) + 154*Math.sin(x*3+1.251);
    wynik.h = 608 + 91*Math.cos(x*3+.07) + 37*Math.sin(x*8);
    wynik.w = 1.08 + .163*Math.cos(x*5);
  }
  return wynik;
}

const odcinekPasma={};
// Czy pasaż techniczny przechodzi przez miejsce (s,t) o promieniu r: tam nie stoi żaden dom. Pyta obraz i pole kolizji.
export function przejscie21(u,s,t,r) {
  if(t<10100 || t>17200 || (t>11900 && t<15210) || zgiecie21(u,s)<.095) return false;
  const g=pasmo21(u,s,t<14300?0:1,odcinekPasma);
  return Math.abs(g.t-t)<247*g.w+r;
}

// Jedna krawędź dla blachy, ogrodów i linii widoku nad wnęką.
// Dach jest poziomy w poprzek pierścienia, natomiast stopniowo opada
// wzdłuż orbity po wyjściu z wysokiej dzielnicy.
export function krawedzTarasu21(u,s,wynik) {
  const f=zgiecie21(u,s);
  przekrojMiasta21(wynik,f,P.W);
  wynik.f=f;
  wynik.h=.14+.86*f;
  wynik.okap=3030*Math.max(0,(f-.43)/.57)**2;
  wynik.przod=wynik.y-190+.95*wynik.okap;
  wynik.tyl=P.pancerz+192;
  wynik.dach=wynik.z+844*wynik.h;
  return wynik;
}

// Wysoki kompleks dostaje wydzielone miejsce na płaskiej półce.
// Metry mierzone w rozwinięciu stropu. Dolne poziomy mają własne numery.
export function miejsceKorony21(u,s) {
  return zgiecie21(u,s-1100)===1 && zgiecie21(u,s+1100)===1;
}

// Korona ma dwie zamknięte pętle na własnym poziomie. Bez kolejek
// pojazdów w pamięci, faza w metrach, nawroty styczne do obu prostych.
const BOK=-426.5, MODUL=945.54;
export function alejaKorony21(u,o,sc,plan) {
  const dach=krawedzTarasu21(u,sc,plan.dach);
  const x=1+(dach.przod+BOK)/o.r;
  const krok=MODUL/x;
  let n=0;
  if (dach.f===1) while (n<16 && zgiecie21(u,sc+(n+1)*krok)===1) ++n;
  plan.n=n;
  plan.krok=krok;
  plan.polowa=n*MODUL-27;
  plan.skala=x;
  plan.sc=sc;
  plan.okres=Math.round(sc/u.okres);
  return plan;
}

export function obiegKorony21(plan,m,r,wynik) {
  const L=2*plan.polowa, zakret=Math.PI*r;
  const obwod=2*(L+zakret);
  const s=m-obwod*Math.floor(m/obwod);
  const strona=s<L+zakret?1:-1;
  const t=strona===1?s:s-L-zakret;
  const kat=Math.max(0,(t-L)/r);
  const x=t<L?t-plan.polowa:plan.polowa+r*Math.sin(kat);
  const y=BOK-r*strona*Math.cos(kat);
  wynik.s=plan.sc+strona*x/plan.skala;
  wynik.q=y/(plan.dach.tyl-plan.dach.przod);
  wynik.kat=-(kat+(strona===1?0:Math.PI));
  wynik.i=Math.floor(strona*x/MODUL);
}
