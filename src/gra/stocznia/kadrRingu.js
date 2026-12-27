// Wskazówki dla jednej kamery gry. Wszystkie odległości w metrach, pozycje w scenie (Y na północ).
// Korzystamy z planu stoczni, także poza zasięgiem szczegółowych siatek i po zmianie LOD.
import { lukBramy21, najblizszaBrama21, sektorBramy21, WLOT_21 } from '../../game/ringStocznia/bramy21.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { prowadzTor, wygasTor } from '../tor/kadrToru.js';
import { kadrZapadliska } from '../miastoB/kadr.js';
import { prowadzDok } from '../dok/stanDoku.js';
import { dworzecZKanalu } from '../dworzec/stanDworca.js';
import { panoramaRingu } from '../naped/probaRingu.js';

export const KADR_RINGU = {
  id: 'kadrRingu', nazwa: 'Kamera w ringu', krotko: 'kamera ringu', tryb: 'naZywo', domyslna: 'auto',
  opis: 'Automat prowadzi za rufą w bramach i wzdłuż kanału. Przekrój odsłania dach dworca R01 i hali C. W bramach G oba widoki schodzą pod strop. Alt przełącza na kamerę wolną i z powrotem.',
  opcje: [
    { wartosc: 'auto', etykieta: 'automatyczna' },
    { wartosc: 'przekroj', etykieta: 'przekrój z góry' },
    { wartosc: 'ujecia', etykieta: 'wolna · F9 przywraca ujęcie' }
  ]
};

// Ujęcia detali (np. z poziomu ulicy) pozostają wolne do rozpoczęcia lotu.
const LOT = new Set(['STACJA', 'STACJA_BRAMY', 'BRAMA', 'WLOTNOC', 'SLUZA', 'TUNEL', 'KANAL', 'MAGISTRALA', 'NOC', 'CIEN',
  'C01', 'C02', 'C03', 'R01', 'D01', 'H02', 'M03', 'P04', 'PALMA', 'LAGUNA']);
export function prowadzonePodejscie(r, id) {
  return r && r.tryb !== 'ujecia' && (LOT.has(id) || dworzecZKanalu(id));
}

export function utworzKadrRingu(u, tryb = 'auto') {
  return {
    u, tryb, promien: u.rim + u.droga.przekroj.os, dok: u.punkty.porty.find(p => p.id === 'R01'),
    // Wynik rozpoznania miejsca i stan wygładzany przez rig.
    sila: 0, ciasno: 0, skret: 0, strop: 0, kierunek: 0,
    sciana: 0, normalna: 0, bok: 0, polowa: 0,
    w: 0, axis: 0, az: 0, kat: 40, nad: 0, log: 0, logH: 0, start: null, podglad: false,
    // Dla reżysera kadru (`rezyserRingu.js`): kto prowadzi (0 nikt, 1 tor, 2 dok, 3 Zapadlisko, 4 ring), oś miejsca, waga wlotu, ciasność bez reszty kadru toru i sama ciasność kanału (bez bram i doków z boku).
    kto: 0, os: 0, wlot: 0, ciasnoTu: 0, ciasnoKanalu: 0, rezyser: null,
    // Przejazd torem szybkiego ruchu (`src/gra/tor/kadrToru.js`): stan prowadzenia i pochylenie ramienia razem z torem [°].
    tor: u.kadrToru ?? null, pochyl: 0, panorama: panoramaRingu(u.srodekRingu, u.droga.orbita),
    // Dok okrętu w R01 (`src/gra/dok/stanDoku.js`): kadr przy okręcie w uchwytach.
    obsluga: u.kadrDoku ?? null
  };
}

// Pełna waga wewnątrz, płynne wejście na odcinku zapasu.
function pas(od, pol, zapas) {
  const t = Math.max(0, Math.min(1, (pol + zapas - Math.abs(od)) / zapas));
  return t * t * (3 - 2 * t);
}

function odcinek(x, poczatek, koniec, zapas) {
  return pas(x - (poczatek + koniec) / 2, (koniec - poczatek) / 2, zapas);
}

// Zapas na oko za rufą przy największym oddaleniu pod dachem (FOV 50°, wysokość kadru 3030 m).
const ZA_RUFA = 3300;

export function rozpoznajRing(r, x, y, z, kurs) {
  r.sila = r.ciasno = r.skret = r.sciana = r.kto = r.wlot = r.ciasnoTu = 0;
  if (r.tor && prowadzTor(r, x, y, z, kurs)) { r.kto = 1; return; }
  if (prowadzDok(r)) { r.kto = 2; return; }
  if (r.tryb === 'ujecia' || z > 2700) return;
  const u = r.u, dx = x - u.srodekRingu.x, dy = y - u.srodekRingu.y, B = u.droga.orbita?.miastoB;
  if (B && kadrZapadliska(r, B.uklad, dx, dy, z, kurs)) { r.kto = 3; return; }
  if (z < -2250) return;
  const bok = Math.sqrt(dx * dx + dy * dy) - r.promien;
  if (bok < PLAN_TN.pancerz || bok > 22200) return;
  const a = Math.atan2(dy, dx), o = u.droga.orbita;
  if (o?.przerwa && wPrzerwie21(o, (o.kat - a) * o.r)) return;   // odkryty tor: ani kanału, ani miasta, ani bram
  const kanal = pas(bok, u.droga.przekroj.polKanalu, 1400);
  const miasto = o && bok < 0 ? pas(bok, -PLAN_TN.pancerz - 2500, 2500) : 0;
  let sila = Math.max(kanal, miasto), os = a - Math.PI / 2;
  let ciasno = 0, wlot = 0, brama = 0;
  // Pod dworcem kadr musi się zmieścić także wtedy, gdy dziób już wyjechał, a oko wciąż jest pod sklepieniem.
  const p = r.dok;
  if (p && kanal) {
    const da = p.kurs + Math.PI / 2 - a;
    const luk = Math.atan2(Math.sin(da), Math.cos(da)) * r.promien;
    ciasno = odcinek(luk, 9700 - ZA_RUFA, 14200 + ZA_RUFA, 2400) * kanal;
    r.sciana = ciasno;
    r.normalna = a;
    r.bok = bok;
    r.polowa = u.droga.przekroj.polKanalu;
  }
  // Hala C jest prostą cięciwą, jej poprzeczny wlot C03 i bramy G mają skrzyżowanie w kształcie T.
  const h = u.punkty.srodek, M = u.wymiary;
  const c = Math.cos(h.kurs), s = Math.sin(h.kurs), hx = x - h.x, hy = y - h.y;
  const w = hx * c + hy * s, v = hy * c - hx * s;
  const hala = pas(w, M.dlugosc / 2 + M.gruboscBramy + ZA_RUFA, 2600) * pas(v, 4300, 1200);
  const c03 = pas(w, M.wlotS / 2, 1000) * odcinek(v, -3000, M.doBramy + ZA_RUFA, 2300);
  if (hala || c03) {
    sila = Math.max(sila, hala, c03);
    ciasno = Math.max(ciasno, hala, c03);
    wlot = c03;
    os = h.kurs;
    if (v > M.wlotS / 2 && c03) {
      r.sciana = c03 * (1 - pas(v, M.wlotS / 2, 1600));
      r.normalna = os;
      r.bok = w;
      r.polowa = M.wlotS / 2;
    }
  }
  r.ciasnoKanalu = ciasno;
  if (o && bok > -4000) {
    const i = najblizszaBrama21(o, (o.kat - a) * o.r);
    const b = o.kat - lukBramy21(o, i) / o.r;
    const cb = Math.cos(b), sb = Math.sin(b), m = u.droga.montaz;
    const od = dx * cb + dy * sb - o.r, szer = dx * sb - dy * cb;
    const g = pas(szer, WLOT_21.polSzerokosci, 1100) * odcinek(od, -1400, WLOT_21.koniec + ZA_RUFA, 2600);
    if (g && m.obecny(m.adres(sektorBramy21(o, i) + 1, m.pola.zaklad))) {
      wlot = g;
      sila = Math.max(sila, g);
      ciasno = Math.max(ciasno, g);
      os = b - Math.PI / 2;
      // Na skrzyżowaniu jest miejsce na ramię w obu osiach. Samo minięcie
      // bocznej bramy w trybie przekroju nie powinno obracać całego kadru.
      const wewnatrz = 1 - pas(Math.max(0, od), 0, WLOT_21.kanal);
      brama = g * Math.max(wewnatrz, 1 - pas(Math.sin(kurs - os), .05, .45));
      r.sciana = g * wewnatrz;
      r.normalna = os;
      r.bok = szer;
      r.polowa = WLOT_21.polSzerokosci;
    }
  }
  // Pochylnie D01/D02 i osie pozostałych portów.
  if (bok > -1600) for (let i = 0; i < u.punkty.porty.length; i++) {
    const d = u.punkty.porty[i], ex = x - d.x, ey = y - d.y;
    if (ex * ex + ey * ey > 20000 ** 2) continue;
    const ca = Math.cos(d.kurs), sa = Math.sin(d.kurs);
    const od = ey * ca - ex * sa, szer = Math.abs(ex * ca + ey * sa) - (d === p ? 3110 : 0);
    const dok = pas(szer, 1300, 1000) * odcinek(od, -1300, 14500, 2400);
    sila = Math.max(sila, dok);
    ciasno = Math.max(ciasno, dok);
    wlot = Math.max(wlot, dok);
  }
  // W G dach jest połączony z nawierzchnią i ścianami. Widok z góry zasłoniłby okręt.
  if (r.tryb === 'przekroj') sila = Math.max(brama, r.tor?.waga ?? 0);
  if (!sila) return;
  r.sila = sila * odcinek(z, -1025, 1475, 1225);
  r.ciasno = r.ciasnoTu = ciasno;
  r.kto = 4; r.os = os; r.wlot = wlot;
  r.strop = WLOT_21.gora - 125 - z;
  wygasTor(r);
  // Kierunek dzioba określa zwrot także przy hamowaniu i cofaniu. Na prostym odcinku
  // lekkie odchylenia od stycznej nie przenoszą się w całości na kamerę.
  const roznica = kurs - os;
  const odchylenie = Math.atan2(Math.sin(2 * roznica), Math.cos(2 * roznica)) / 2;
  r.kierunek = kurs - Math.PI / 2 - odchylenie * .8 * pas(odchylenie, .06, .30) * (1 - wlot);
  // Skracamy ramię już przed narożnikiem i trzymamy je aż do wyprostowania
  // w kanale. Podczas zakrętu rufa może nadal wystawać z bramy.
  r.skret = wlot * (1 - pas(Math.sin(2 * roznica), .04, .56));
}
