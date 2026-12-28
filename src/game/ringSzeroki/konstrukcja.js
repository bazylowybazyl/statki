// KONSTRUKCJA RINGU TERRA NOVY: co stoi na obręczy i gdzie (czyste dane, bez three i DOM). Projekt i rendery: `scripts/blender/ring_tn/`.
// Układ jak w `wymiary.js`: s wzdłuż obwodu od R01 z ruchem w kanale, b (bok) od osi kanału ku kosmosowi, z ku portowi. Tu KILOMETRY, siatki i lista
// miejsc wychodzą w metrach. Rytm: jedno przęsło 29,3 km (żebro na plecach i kolumna na dolnej ścianie), co dwudzieste stoi klamra.
import { LICO, PLECY } from './wymiary.js';

export const ILE_KLAMER = 72, PRZESEL_KLAMRY = 20, ILE_PRZESEL = ILE_KLAMER * PRZESEL_KLAMRY;
/** Przewroty odnogi przez dolną krawędź [m] wypadają w połowie przęsła, gdzie grzbiet ściany jest najniższy: stąd faza rytmu. Powrót: 14 przęseł dalej. */
export const S_BRAMY = 2060030;
/** Odnoga: bok szyny na lądzie, promień i środek przewrotu, bok i z prostej na plecach [km]. */
export const ODNOGA = Object.freeze({ lad: -10.2, promien: 13.5, z: -152.4, plecy: 16.8, tor: -75 });

/** Rytm dla obręczy o osi `r` [m]: { krok — przęsło, s0 — droga przęsła 0 (klamra), klamra }. Przęsło `i` leży od żebra i do żebra i + 1. */
export function rytmKonstrukcji(r) {
  const obwod = 2 * Math.PI * r, krok = obwod / ILE_PRZESEL; return Object.freeze({ r, obwod, krok, klamra: krok * PRZESEL_KLAMRY, s0: S_BRAMY + 4.5 * krok, powrot: S_BRAMY + 14 * krok });
}
const modulo = (a, n) => a - Math.floor(a / n) * n;

/** Miasta szerokiego ringu (wzór: `docs/nowa-gra/KONTRAKT-miasta-ringu-2026-12-27.md`): środek i połowa długości [m drogi, przed R01 ujemna]. Wojskowe jest pierwsze: tam zacznie się
 *  gra, a na górnej krawędzi stanie stocznia. Miejsca są planowane i mogą się przesunąć:
 *  wystarczy zmienić listę, klamry i przerwy w dolnej ścianie policzą się same. AGENT: potem puść test `ringKonstrukcja` i `wypiek.mjs`. */
export const MIASTA_RINGU = Object.freeze([{ id: 'wojskowe', s: -900000, pol: 60000 }, { id: 'przemyslowe', s: 3000000, pol: 60000 }, { id: 'km-5500', s: 5500000, pol: 60000 }, { id: 'km-14900', s: 14900000, pol: 60000 }].map(Object.freeze));
/** Odcinki, na których nie stoi noga klamry: port z wyspami, Palma Nova i miasta. */
export const ZABUDOWA_RINGU = Object.freeze([{ id: 'port', od: -60000, do: 300000 }, { id: 'palma-nova', od: 1840000, do: 2010000 }, ...MIASTA_RINGU.map((m) => ({ id: m.id, od: m.s - m.pol, do: m.s + m.pol }))].map(Object.freeze));
/** Odcinki, na których dolna ściana robi miejsce na doki: [{ od, do }] [m]. Przerwa obejmuje każde przęsło, którego dotyka. Miasto wojskowe: pięć przęseł, od kolumny 75 km przed środkiem miasta do kolumny 71 km za nim. */
export const PRZERWY_SCIANY = Object.freeze([{ id: 'wojskowe', od: -962000, do: -842000 }].map(Object.freeze));
/** Baseny doków w przerwie [m drogi]: od 61,5 km przed środkiem miasta do 61,5 km za nim (`doki.js`: `BASENY_X`, pilnuje test). Między nimi czoło obręczy zajmuje grodź miasta, więc płaska grodź konstrukcji schodzi pod nią. */
export const BASENY_PRZERWY = Object.freeze({ od: -961790, do: -838790 });
/** Pół szerokości nogi klamry z zapasem [m] i promień jedynej obręczy, dla której liczy się rozstaw. */
export const NOGA_KLAMRY = 14000, PROMIEN_RINGU = 6721000;

/** O ile przęseł odsunięto każdą klamrę od jej miejsca w rytmie: zero poza tymi, które stanęłyby w zabudowie. Reszta rozstawu się nie rusza, bo jego faza trzyma bramy odnogi w połowie przęsła. */
export function odsuniecieKlamer(zabudowa = ZABUDOWA_RINGU) {
  const R = rytmKonstrukcji(PROMIEN_RINGU), t = new Int8Array(ILE_KLAMER), zajete = (i) => { const s = R.s0 + i * R.krok; return zabudowa.some((q) => { const sr = (q.od + q.do) / 2, d = s - sr; return Math.abs(d - Math.round(d / R.obwod) * R.obwod) < (q.do - q.od) / 2 + NOGA_KLAMRY; }); };
  for (let j = 0; j < ILE_KLAMER; j++) for (let d = 0; d < PRZESEL_KLAMRY / 2; d++) { const i = j * PRZESEL_KLAMRY; if (!zajete(i - d)) { t[j] = -d; break; } if (!zajete(i + d)) { t[j] = d; break; } if (d === PRZESEL_KLAMRY / 2 - 1) throw new Error('Konstrukcja ringu: klamra ' + j + ' nie ma dokąd odejść z zabudowy'); }
  return t;
}
export const ODSUNIECIE_KLAMER = odsuniecieKlamer();
/** Dla każdego przęsła: ile przęseł minęło od klamry i ile zostało do następnej. */
const OD_KLAMRY = new Uint8Array(ILE_PRZESEL), DO_KLAMRY = new Uint8Array(ILE_PRZESEL);
for (let j = 0; j < ILE_KLAMER; j++) { const a = j * PRZESEL_KLAMRY + ODSUNIECIE_KLAMER[j], b = (j + 1) * PRZESEL_KLAMRY + ODSUNIECIE_KLAMER[(j + 1) % ILE_KLAMER]; for (let i = a; i < b; i++) { OD_KLAMRY[modulo(i, ILE_PRZESEL)] = i - a; DO_KLAMRY[modulo(i, ILE_PRZESEL)] = b - i; } }
/** Numer przęsła w rytmie klamer 0…19: 0 — stoi na nim klamra, 19 — następna stoi zaraz za nim. Przy odsuniętej klamrze środek rytmu jest krótszy albo się powtarza. */
export const wRytmie = (i) => { const k = modulo(i, ILE_PRZESEL), n = OD_KLAMRY[k]; return n < 10 ? n : Math.max(10, PRZESEL_KLAMRY - DO_KLAMRY[k]); };
/** Numery żeber (0…1439) klamer przed przęsłem i i za nim. */
export const sasiednieKlamry = (i) => { const k = modulo(i, ILE_PRZESEL); return [modulo(k - OD_KLAMRY[k], ILE_PRZESEL), modulo(k + DO_KLAMRY[k], ILE_PRZESEL)]; };
/** Położenie między sąsiednimi klamrami 0…1, `u` — droga w przęsłach od przęsła 0. */
export const miedzyKlamrami = (u) => { const i = Math.floor(u), k = modulo(i, ILE_PRZESEL); return (OD_KLAMRY[k] + u - i) / (OD_KLAMRY[k] + DO_KLAMRY[k]); };
/** Czy na przęśle i dolna ściana ma przerwę. Przerwa obejmuje całe przęsła. Brama odnogi zostaje zawsze, bo niesie szynę. */
export function przerwaSciany(i, przerwy = PRZERWY_SCIANY) { return przerwy === PRZERWY_SCIANY ? (BEZ_SCIANY ??= tabelaPrzerw())[modulo(i, ILE_PRZESEL)] === 1 : !bramaPrzesla(i) && wPrzerwie(i, przerwy); }
// AGENT: pyta o to krok fizyki, więc przerwy gry stoją w tablicy: domknięcie z ułamkiem robi obiekt przy każdym wejściu do funkcji.
let BEZ_SCIANY = null;
const tabelaPrzerw = () => Uint8Array.from({ length: ILE_PRZESEL }, (_, i) => +(!bramaPrzesla(i) && wPrzerwie(i, PRZERWY_SCIANY)));
function wPrzerwie(i, przerwy) { const R = rytmKonstrukcji(PROMIEN_RINGU), sr = R.s0 + (i + .5) * R.krok; return przerwy.some((q) => { const d = sr - (q.od + q.do) / 2; return Math.abs(d - Math.round(d / R.obwod) * R.obwod) < (q.do - q.od + R.krok) / 2 - 1; }); }
/** Czy dolna ściana przęsła i niesie bramę odnogi (−5 i +9 od klamry przy 2192 km; numery w obrębie obwodu). */
export const bramaPrzesla = (i) => { const k = modulo(i, ILE_PRZESEL); return k === ILE_PRZESEL - 5 || k === 9; };
/** Żebra pod prostym odcinkiem odnogi na plecach. Na łukach zaraz za przewrotami szyna idzie skosem i rogi by ją przecięły: tam trzymają ją podpory bramy. */
export const ZEBRA_KOLEI = Object.freeze({ od: -3, ile: 12 });
export const zebroKolei = (i) => modulo(i - ZEBRA_KOLEI.od, ILE_PRZESEL) < ZEBRA_KOLEI.ile;

/** Cztery pasy pól między arteriami: [z od portu, z od dołu] km. Pas D jest szerszy, bierze te same modele rozciągnięte w z. */
export const PASY = Object.freeze([[-23.5, -43], [-50, -69.5], [-80.5, -100], [-107, -139]]);
export const ARTERIE = Object.freeze([-46.5, -103.5]);
/** Pola na dwudziestu przęsłach od klamry do klamry: . poszycie, c chłodnice, b baterie, d dok. Dwie trzecie to spokojne poszycie. */
export const POLA_PLECOW = Object.freeze(['b.d.c..d.cc.d..c..d.', 'b.c....c....c.....cb', 'b.c....c....c.....cb', 'b..dc...d..d...c...d']);

/** Klamra: (z, b lica wewnętrznego, odsunięcie pasa od osi, szerokość, grubość) po pętli od środka pleców przez port, ląd i dolną krawędź. */
export const TRASA_KLAMRY = Object.freeze([
  [-75, 4.05, 5.4, 4.2, 2.3], [-45, 4.05, 5.4, 4.2, 2.3], [-24, 4.6, 5.5, 4.2, 2.4], [-13.5, 8.2, 5.8, 4.1, 2.4], [-6.8, 14, 6.3, 3.9, 2.5], [-.6, 16.6, 6.9, 3.6, 2.5], [5.6, 15.2, 7.4, 3.4, 2.5], [9.6, 10, 7.9, 3.15, 2.5],
  [10.8, 2.8, 8.2, 3.1, 2.5], [9.4, -5.4, 8.2, 3.05, 2.5], [5, -14.2, 7.9, 2.95, 2.45], [-3.2, -23.2, 7.2, 2.8, 2.35], [-15, -31.6, 6.1, 2.55, 2.2], [-31, -39.6, 4.4, 2.25, 2], [-52, -46, 2.1, 1.85, 1.75], [-75, -48.2, .8, 1.6, 1.6],
  [-98, -46, 2.1, 1.85, 1.75], [-119, -39.6, 4.4, 2.25, 2], [-134.5, -31.4, 6.1, 2.55, 2.2], [-146, -21.8, 7.2, 2.8, 2.35], [-152.4, -11.8, 7.9, 2.95, 2.45], [-154, -3.4, 7.9, 3.3, 2.5], [-152.6, 1.6, 7.3, 3.7, 2.5], [-148.6, 4.4, 6.5, 4, 2.4], [-138, 4.7, 5.7, 4.2, 2.4], [-112, 4.05, 5.4, 4.2, 2.3]]);

/** Kolumna dolnej ściany: oś, promień trzonu i podłogi obu koron [km]; skala wież z portu. */
export const KOLUMNA = Object.freeze({ z: -152.45, r: 1.085, korona: -11.6, stopa: 6.3, skala: 1.55 });
/** Dolna warga ściany kończy się na tym boku, nad nią otwiera się arkada. */
export const WARGA = .4;
/** Krawędź arkady `e` i grzbiet ściany `c` (bok, km) w odległości `x` km od najbliższej kolumny; `pol` — pół przęsła. W bramie oba schodzą pod szynę. */
export function brzegSciany(x, pol, brama, wy) { const w = _BRZEG; w[0] = x; w[1] = pol; w[2] = brama ? 1 : 0; brzegScianyT(w); wy.e = w[3]; wy.c = w[4]; return wy; }
const _BRZEG = new Float64Array(5);
/** To samo dla kroku fizyki, bez pakowania ułamków: w = [x, pol, brama 0/1] → w[3] = e, w[4] = c. */
export function brzegScianyT(w) {
  const x = w[0] < 0 ? -w[0] : w[0], q = Math.min(1, x / w[1]), luk = 1 - (1 - q) ** 2.4; let e = -3 - 2.7 * luk, c = -10.7 + 2 * luk;
  if (w[2]) { const t = (w[1] - x - 1.2) / 7.3, k = t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t); e += 1.35 * k; c += 1.35 * k; }
  w[3] = e; w[4] = c;
}

/** Rogi pod szyną: (|z − oś|, bok środka, szerokość, grubość). Drugi zestaw to okrągły łuk klamry nad koleją, trzeci — podpory toru idącego w poprzek pleców. */
export const ROGI = Object.freeze([[27, 4.1, 3.4, 1.3], [17, 4.9, 3.4, 1.45], [9.6, 7.3, 3, 1.35], [5.4, 10.4, 2.35, 1.15], [3.4, 13.8, 1.75, .95], [2.62, 16.6, 1.35, .78], [2.55, 18.6, .95, .55], [2.95, 20.4, .25, .12]]);
export const LUK_NAD_KOLEJA = Object.freeze([[37, 4, 4, 1.9], [28, 4.9, 4.1, 2], [20.5, 8.2, 3.9, 2], [15.6, 12.8, 3.5, 1.9], [12.9, 18.4, 3.1, 1.75], [9.9, 23.8, 2.7, 1.6], [5.4, 27.6, 2.4, 1.5], [0, 28.9, 2.3, 1.5], [-.35, 28.9, 2.3, 1.5]]);
export const ROGI_PODPORY = Object.freeze([[9.5, 3.9, 3, .9], [6.6, 4.8, 2.8, 1.2], [4.7, 7.6, 2.4, 1.2], [3.6, 11, 2, 1.05], [2.85, 14.2, 1.6, .9], [2.62, 16.6, 1.35, .78], [2.55, 18.6, .95, .55], [2.95, 20.4, .25, .12]]);
/** Podpory pod prostymi odcinkami odnogi idącymi od krawędzi w głąb pleców: z [km], na obu przewrotach. */
export const PODPORY_Z = Object.freeze([-139, -121, -103]);

/** Pręty bramy odnogi: kąt na łuku szyny [°] (0 od lądu, 180 od pleców), stopa na wardze (b, z) i kierunek, w którym z niej wyrasta. */
export const PRETY_BRAMY = Object.freeze([[22, [-6.85, -151.4], [-.75, -.66]], [39, [-6.1, -152.2], [-.45, -.89]], [56, [-5.2, -152.5], [-.15, -.99]], [73, [.95, -152.2], [-.12, -.99]], [90, [1.9, -151.95], [.15, -.99]], [107, [2.9, -151.4], [.4, -.92]],
  [124, [3.8, -150.3], [.65, -.76]], [141, [4.5, -148.7], [.85, -.53]], [158, [4.9, -146.8], [.97, -.24]]]);

/** Dolna ściana z maszynownią i wieżami. false: obręcz kończy się wszędzie płaską grodzią, jak w przerwie na doki (do porównań i pomiaru kosztu). */
export const DOLNA_SCIANA = true;

/** Otwarty tor między miastami portu [m]: kadłub się tam urywa (`PRZERWA_21` w `src/game/tor21/przerwa21.js`), więc plecy kończą się gzymsem zamiast zatoką pod portem. */
export const OTWARTY_TOR = Object.freeze({ od: 302720, do: 1623320 });
export const otwartyTor = (i) => { const R = _RYTM, s = R.s0 + (i + .5) * R.krok, d = s - (OTWARTY_TOR.od + OTWARTY_TOR.do) / 2; return Math.abs(d - Math.round(d / R.obwod) * R.obwod) < (OTWARTY_TOR.do - OTWARTY_TOR.od + R.krok) / 2; };
const _RYTM = rytmKonstrukcji(PROMIEN_RINGU);
/** Ile metrów od kolumny do pierwszego basenu na obu końcach przerwy. */
export const BRZEG_GRODZI = (() => { const { s0, krok } = _RYTM, w = (s) => (s - s0) / krok, a = w(BASENY_PRZERWY.od), b = w(BASENY_PRZERWY.do); return Object.freeze({ od: (a - Math.floor(a)) * krok, do: (Math.ceil(b) - b) * krok }); })();
/** Dolna krawędź obręczy bez ściany [m]: płaska grodź, do której przylegają doki miast. */
export const GRODZ_Z = -146400;
/** Wierzch płaskiej grodzi [m, bok]: `przyKolumnie` sięga nad taras lądu, `podDokami` chowa się pod dnem basenów. `belki` — skąd zaczynają się pionowe belki: niżej niż grodź miasta. */
export const WIERZCH_GRODZI = Object.freeze({ przyKolumnie: -6680, podDokami: -5200, belki: -1400 });
/** Ustępstwa lądu dla konstrukcji (`ladKonstrukcji.js`) [m]: `taras` — wysokość lądu przy ścianie, `zejscie` — pas, w którym góry do niej schodzą, `prog` — tyle nad dolną
 *  krawędzią zaczyna się ląd, `spod` — głębokość jego spodu (schowany pod plecami). null: ląd rysuje własną burtę. */
export const BURTA_KONSTRUKCJI = Object.freeze({ taras: 650, zejscie: Object.freeze([3200, 11500]), prog: 4200, spod: LICO - PLECY + 1000 });
