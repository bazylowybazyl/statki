import { szerokoscTarasu, KROK_TARASU } from './wyspy21.js';
import { planBram21, poleBramy21, lukBramy21, najblizszaBrama21 } from './bramy21.js';
import { rozwiniecie21 } from './dzielnice21.js';
import { sektorWPrzerwie21 } from '../tor21/przerwa21.js';
import { opisPrzerwy21, wierszePrzerwy21 } from './krawedziePrzerwy21.js';
import { LICZB_PROFILU, W_PELNY, brzegOrbity21 } from './brzeg21.js';
// Planeta 21. Położenia na osi zapisujemy w metrach, dodatni kierunek to lot
// przed siebie z dokami po lewej i miastem po prawej. Zmiana promienia planety
// wpływa na kąty między portami, a wszystkie wymiary lokalne pozostają w metrach.
const TAU = Math.PI * 2;
export const WYSOKOSC_C21 = 350000;
export const HALA_C21 = 49000;
export const PORTY_C21 = Object.freeze({ R01: 0, H02: -33000, M03: 27000, P04: 74000 });
export const PRZELADUNEK = 14 * 1892;

// Stały adres obiektu to numer przęsła po obwodzie i miejsce na przekroju.
// Nie zależy od położenia w oknie rysowania ani od wersji LOD. Zużyte
// miejsca zachowują numer po wymianie modelu. R01 jest początkiem układu.
const POLA = Object.freeze({
  zebra: 0,   // 0..3, dwa żebra po każdej stronie
  pasaz: 4, kil: 5, zasilanie: 6, zaklad: 7, ogrod: 8,  // 8..11 cztery odcinki promenady
  zatoka: 12, konsola: 13, estakada: 14  // 14..15 galerie na ścianie miasta
});
// Rozdzielona przestrzeń identyfikatorów dla działek i przęseł. Obiekty
// poruszające się po ulicy zachowują własne miejsce w symulacji ruchu.
const BAZA_MIASTA=0x1000000, MIEJSCA=0x80000;
export function montazOrbity21(orbita) {
  const wyjete = new Set();
  const liczba = orbita.liczba;
  const { powtorzenia } = rozwiniecie21(orbita);
  let dzialki=0;
  return {
    pola: POLA,
    rewizja: 0,
    adres(sektor, pole) {
      return (sektor - liczba * Math.floor(sektor / liczba)) * 16 + pole;
    },
    zarejestrujDzielnice(n) {
      if (!Number.isInteger(n) || n<=0 || n>MIEJSCA || (dzialki && dzialki!==n))
        throw new RangeError('Rozmiar dzielnicy');
      dzialki=n;
    },
    dzialka(okres, i) {
      return BAZA_MIASTA + (okres - powtorzenia * Math.floor(okres / powtorzenia)) * MIEJSCA + i;
    },
    // Miejsca przęseł z przerwy na tor szybkiego ruchu nie istnieją. Działki miasta odsiewa `wPorcie21`.
    obecny(id) { return !wyjete.has(id) && !(orbita.przerwa && id < liczba*16 && sektorWPrzerwie21(orbita, Math.floor(id/16))) && !(orbita.miastoB && id < liczba*16 && orbita.miastoB.bezMiejsca(id)); },
    // Odbudowa / odłączenie z rozkazu symulacji. Stan rzadki, bez rezerwacji
    // rekordów dla wszystkich obiektów na 38 tysiącach km pierścienia.
    ustaw(id, obecny) {
      const grzbiet = id < liczba*16;
      const nr = id-BAZA_MIASTA;
      const miasto = nr >= 0 && nr < powtorzenia*MIEJSCA && nr%MIEJSCA < dzialki;
      if (!Number.isInteger(id) || id < 0 || !(grzbiet || miasto))
        throw new RangeError('Nieznane miejsce na ringu');
      if (obecny === !wyjete.has(id)) return;
      if (obecny) wyjete.delete(id);
      else wyjete.add(id);
      this.rewizja++;
    },
    brakujace() { return [...wyjete].sort((a,b) => a-b); }
  };
}

// M to te same wymiary hali co na małej Ziemi. Odwrócenie wzoru przekrojC
// daje dokładny promień osi kanału także na obu bramach prostej hali.
export function planOrbity21(k, slonce, M) {
  const srodek = { x: k.x, y: -k.y };
  const r = k.R + WYSOKOSC_C21, pol = (M.dlugosc + M.gruboscBramy) / 2;
  const rim = Math.sqrt(r * r - pol * pol) - M.odRingu;
  // R01 stoi po stronie dziennej. Światło pada zza lewej burty Atlasa.
  const kat = Math.atan2(slonce.y - srodek.y, slonce.x - srodek.x) - .92;
  const porty = [], zajete = [];
  for (const [id, metry] of Object.entries(PORTY_C21)) {
    const theta = kat - metry / r;
    porty.push({ id, kurs: theta - Math.PI / 2 });
    zajete.push({ theta, pol: (id === 'R01' ? 18100 : 9400) / r, nazwa: id });
  }
  const thetaStart = kat - HALA_C21 / r - Math.atan2(M.polowaObrysu, rim);
  const obwod = TAU * r;
  // W każdym zewnętrznym sektorze jest tyle samo przęseł. Zaokrąglenie na
  // pełnym obwodzie zamyka podział bez krótkiego ostatniego przęsła.
  const liczba = Math.round(obwod / 1892);
  const orbita = { r, kat, obwod, liczba, krok: obwod / liczba, wysokosc: WYSOKOSC_C21,
    przeladunek: PRZELADUNEK, hala: HALA_C21, porty: PORTY_C21,
    // AGENT: pole, które dochodzi później (`lewaOrbity21`, `brzegOrbity21`, `wiezeOrbity21`, `ladRingu` z `duzyUklad.js`), jest tu od razu. Dopisywane w biegu dawało orbitom piąty kształt, a wtedy V8 pakuje każdy odczyt `krok` (57 B na szukanie bramy).
    lewa21: null, brzeg21: null, wieze21: null, ladRingu: null };
  orbita.wloty=planBram21(orbita);
  return { srodek, rim, slonce, promienCiala: k.R, thetaStart, kierunek: 1, wariant: 'C',
    porty, zajete, orbita, katAurelii: kat - 19700 / r };
}

/** Liczby orbity, które przechodzą przez `postMessage` do workera fizyki: plan po stronie gry niesie też funkcje (`miastoB`). */
export function liczbyOrbity21(o) {
  const { r, kat, obwod, liczba, krok, wysokosc, przeladunek, hala, porty, wloty } = o;
  const dane = { r, kat, obwod, liczba, krok, wysokosc, przeladunek, hala, porty: { ...porty }, wloty: { osie: wloty.osie, pola: wloty.pola, ile: wloty.ile }, przerwa: o.przerwa ? { ...o.przerwa } : null, tunelA: !!o.tunelA, lewa21: null, brzeg21: null, wieze21: null };
  if (o.ladRingu) dane.ladRingu = o.ladRingu;
  return dane;
}

export function punktOrbity21(srodek, orbita, luk, bok = 0, z = 0) {
  const a = orbita.kat - luk / orbita.r, r = orbita.r + bok;
  return { x: srodek.x + r * Math.cos(a), y: srodek.y + r * Math.sin(a), z, kurs: a - Math.PI / 2 };
}

/** Wiersze kadłuba wzdłuż ringu [m]. W promieniu 100 km od portów co 946 m, poza nim błąd cięciwy < 3,2 m, a na skosach brzegu co ćwierć przęsła. Pyta o nie też pokład lewej strony, bo ma z kadłubem wspólną krawędź. */
export function wierszeKorpusu21(orbita) {
  const dziel = 3072, krok = orbita.obwod / dziel, luk = [];
  for (let i = 0; i < dziel; i++) {
    const n = Math.min(i, dziel - i - 1) * krok < 110000 ? 14 : 1;
    for (let j = 0; j < n; j++) luk.push((i + j / n) * krok);
  }
  if (orbita.ladRingu) {
    for (let s = -61200; s <= 2000400; s += KROK_TARASU) {
      if (orbita.przerwa && s >= orbita.przerwa.od * orbita.krok && s <= orbita.przerwa.do * orbita.krok) continue;
      // Na prostych wystarczą istniejące wiersze. Na obu końcach prostej zostaje węzeł.
      const w = szerokoscTarasu(orbita, s);
      if (w === szerokoscTarasu(orbita, s - KROK_TARASU) && w === szerokoscTarasu(orbita, s + KROK_TARASU)) continue;
      luk.push(s < 0 ? s + orbita.obwod : s);
    }
    luk.sort((a, b) => a - b);
    for (let i = luk.length - 1; i; i--) if (luk[i] - luk[i - 1] < .01) luk.splice(i, 1);
  }
  return orbita.przerwa ? wierszePrzerwy21(orbita, luk, brzegOrbity21(orbita).wiersze) : luk;
}

/** Wysokości przekroju wariantu C (`przekrojC`) dla kolizji, które nie budują całego układu stoczni. */
export const PRZEKROJ_KADLUBA21 = Object.freeze({ polKanalu: 1540, dno: -2700, poklad: -842, spod: -4350 });
/** Hala C stoi niżej: na tym odcinku łuku od jej środka pokład kadłuba po stronie kanału schodzi pod jej podłogę. */
export const POD_HALA21 = 8450;
export const zPodHala21 = (bok, z) => (bok > -6000 && z >= -1080 ? z - (z === -1050 ? 60 : 180) : z);

// Pełny zamknięty kadłub. Po profilu obiegamy wnętrze od strony planety,
// wspinamy się przez tarasy miasta, schodzimy do kanału, potem przez nabrzeże
// przemysłu wracamy kilem. Współrzędne poprzeczne są liczone od osi kanału.
export function profilKadluba21(P = PRZEKROJ_KADLUBA21) {
  const h = P.poklad, l = -P.polKanalu, d = P.dno, r = P.polKanalu;
  return [
    [-20500, -4100, 'szynaC'], [-21690,-2900,'pancerzC'], [-22100,-2050,'ramaC'],
    [-22100,-972,'metalC'], [-21800,-842,'metalC'],
    [-6050,h, 'metalC'], [l - 410, h, 'ramaC'], [l - 240, h + 130, 'pancerzC'],
    [l - 64, h + 130, 'ramaC'], [l, h + 52, 'szynaC'], [l, -1050, 'metalC'],
    [l - 134, -1170, 'pancerzC'], [l - 134, -1490, 'szynaC'], [l, -1620, 'metalC'],
    [l, -2110, 'pancerzC'], [l + 360, d, 'glebiaC'], [r - 360, d, 'pancerzC'],
    [r, -2110, 'metalC'], [r, -1620, 'szynaC'], [r + 134, -1490, 'pancerzC'],
    [r + 134, -1170, 'metalC'], [r, -1050, 'szynaC'], [r, h + 52, 'ramaC'],
    [r + 64, h + 130, 'pancerzC'], [r + 240, h + 130, 'ramaC'], [r + 410, h, 'metalC'],
    [10600, h, 'pancerzC'], [11200, -1090, 'ramaC'], [11480, -1090, 'pancerzC'],
    [11800, -1360, 'szynaC'], [11800, -1740, 'bursztynC'], [11800, -1760, 'pancerzC'],
    [11800, -2540, 'szynaC'], [10400, -3900, 'metalC'], [8230, -3900, 'pancerzC'],
    [7020, P.spod, 'szynaC'], [-3100, P.spod, 'pancerzC'], [-5000, -5540, 'ramaC'],
    [-12920, -5540, 'pancerzC'], [-18200, -4610, 'szynaC']
  ];
}

/** Pierwszy punkt profilu, który przesuwa się z szerokością brzegu (krawędź pokładu od kosmosu); dalej idzie dziewięć następnych (`PROFILE_BRZEGU`). */
export const BRZEG_PROFILU = 26;
// Na ścięciu kil i skosy pancerza kończą się na przecięciu z nowym licem.
// Samo przesunięcie boku punktu bez poprawki z zmienia kąt dna względem pola kolizji.
function wysokoscNaCieciu(profil, j, bok) {
  const [y, z] = profil[j];
  if (y >= bok) return z;
  const a = profil[(j + profil.length - 1) % profil.length], b = profil[(j + 1) % profil.length];
  const q = a[0] > bok ? a : b;
  return q[0] > bok ? z + (q[1] - z) * (bok - y) / (q[0] - y) : z;
}
/** Siatka punktów kadłuba: profil powtórzony w wierszach wzdłuż ringu, z lewym brzegiem tak szerokim, jak każe `brzeg21.js`. `profil` w wyniku jest wzorem o pełnej szerokości. */
export function korpusOrbity21(P, R, orbita, kurs) {
  const profil = profilKadluba21(P);
  const luk = wierszeKorpusu21(orbita), n = luk.length, punkty = new Float32Array(3 * profil.length * n);
  const cx = R * Math.sin(kurs), cy = -R * Math.cos(kurs);
  let o = 0;
  const brzeg = orbita.przerwa ? brzegOrbity21(orbita) : null, B = new Float64Array(LICZB_PROFILU), lewe = LICZB_PROFILU / 2;
  for (const s of luk) {
    const a = orbita.kat - s / orbita.r;
    const c = Math.cos(a), t = Math.sin(a);
    const granica = orbita.ladRingu ? -szerokoscTarasu(orbita, s) : -Infinity;
    const podHala = Math.abs(s - orbita.hala) <= POD_HALA21;
    const wezszy = brzeg !== null && brzeg.szer(s) < W_PELNY; if (wezszy) brzeg.profil(s, B);
    for (let j = 0; j < profil.length; j++) {
      const b = j - BRZEG_PROFILU, swoj = wezszy && b >= 0 && b < lewe, bok = swoj ? B[2 * b] : Math.max(granica, profil[j][0]);
      const z = swoj ? B[2 * b + 1] : wysokoscNaCieciu(profil, j, granica);
      punkty[o++] = cx + (orbita.r + bok) * c;
      punkty[o++] = cy + (orbita.r + bok) * t;
      punkty[o++] = podHala ? zPodHala21(bok, z) : z;
    }
  }
  const korpus = { profil, punkty, n, liczbaLamp: 2 * orbita.liczba, katLamp: orbita.kat };
  // Końce tarasu miasta na granicach portów R01 i hali C (`wPorcie21`): ściana patrzy w stronę portu (`src/3d/ringStocznia/czolaTarasu21.js`).
  korpus.tarasy = { cx, cy, r: orbita.r, kat: orbita.kat, krok: orbita.krok, konce: [[-5, 1], [10, -1], [21, 1], [31, -1]] };
  // Z przerwą pierścień jest otwarty: wiersze idą od krawędzi miasta B do krawędzi miasta A (`kadlubPrzerwy21.js`).
  if (orbita.przerwa) korpus.przerwa = { ...opisPrzerwy21(orbita), luk, cx, cy, r: orbita.r, kat: orbita.kat };
  // Miasto rozrywki wycina w kadłubie ujście Zapadliska (`src/3d/miastoB/kadlubUjscia.js`).
  if (orbita.miastoB) korpus.miastoB = { uklad: orbita.miastoB.uklad, cx, cy };
  return korpus;
}
// 0 elektrownia ORC, 1 wolna pochylnia, 2 pochylnia z jednostką TN-L.
// Identycznie przy podejściu, zbliżeniu kamery i przejściu przez szew.
export function zakladOrbity21(o,k) {
  const i=k-o.liczba*Math.floor(k/o.liczba+.5);
  // Para zajętych stanowisk zamyka nabrzeże tuż przed śluzą.
  if(poleBramy21(o,i+2)>0 || poleBramy21(o,i+3)>0) return 2;
  return skrotPrzesla(i)%5>=3 ? 0 : jednostkaWDoku21(i);
}
const skrotPrzesla=i=>Math.imul(i^(i>>>13),0x7feb352d)>>>0;
/** Kto stoi w doku przęsła `i` (numer ze znakiem): 1 wolna pochylnia, mniej więcej co piąta, 2 frachtowiec. Pyta też układ lewej strony (`lewa21.js`). */
export const jednostkaWDoku21=i=>(skrotPrzesla(i)>>>15)%5===0 ? 1:2;

export function nocneDoki21(o,s) {
  return lukBramy21(o,najblizszaBrama21(o,s))-3*o.krok;
}
