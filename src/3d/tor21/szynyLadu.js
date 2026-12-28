// Struna na wewnętrznej stronie obręczy. Przęsła toru głównego na stałej wysokości mają jedno wspólne wygięcie, a na podjazdach każde własne.
// Numery przęseł liczymy tylko w pobliżu oka. Dla łączników o zmiennej krzywiźnie miejsca w buforze łuku powstają raz przy budowie.
import { CZESCI_MOSTU, wygnijPunkt } from './luk21.js';
import { zmieniaWysokosc } from '../../game/tor21/profilToru.js';

const DL = 1892, ZASIEG = 440000, PROMIEN = 1600;
// Odrębny zakres drogi w materiale Struny. Cień i blask platformy nie padają na sąsiedni tor.
export const DROGA_LADU = 6e6;

/** Jeden model od −946 do 946 m. Oś X leży na cięciwie i ma jej długość. Zgięcie dobrane z końców
 * i środka krzywej, skręcenie z obrotu lewej burty względem góry. Działa też przy pionowej stycznej. */
function wygiecie(q, od, dl) {
  const u = od + dl / 2;
  const a = q.poza(od, 0, 0, {}), b = q.poza(od + dl, 0, 0, {}), m = q.poza(u, 0, 0, {});
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
  const h = Math.sqrt(x*x + y*y + z*z) / 2, kurs = Math.atan2(y, x), kat = Math.atan2(z, Math.sqrt(x*x + y*y));
  const c = Math.cos(kurs), s = Math.sin(kurs), ck = Math.cos(kat), sk = Math.sin(kat);
  const lewo = (x, y) => -s * x + c * y, gora = (x, y, z) => ck * z - sk * (c * x + s * y);
  function obrot(p, u) {
    const l = q.poza(u, 1, 0, {}), x = l.x - p.x, y = l.y - p.y, z = l.z - p.z;
    return Math.atan2(gora(x, y, z), lewo(x, y));
  }
  const roll = obrot(m, u), cr = Math.cos(roll), sr = Math.sin(roll), d = obrot(b, od + dl) - obrot(a, od);
  const X = (a.x + b.x) / 2 - m.x, Y = (a.y + b.y) / 2 - m.y, Z = (a.z + b.z) / 2 - m.z;
  const L = lewo(X, Y), G = gora(X, Y, Z), wzdluz = (c * X + s * Y) * ck + sk * Z;
  return {
    q, u, dl, x: m.x + x * wzdluz / (2*h), y: m.y + y * wzdluz / (2*h), z: m.z + z * wzdluz / (2*h),
    kurs, kat, roll, skret: Math.atan2(Math.sin(d), Math.cos(d)) / (2*h),
    ky: 2 * (cr * L + sr * G) / (h*h), kz: 2 * (cr * G - sr * L) / (h*h),
    skala: 2*h / DL, bok: 0, dy: 0, dz: 0, nr: -1, tryb: 0, rura: 0
  };
}

// Przy szybkiej zmianie krzywizny wystarcza krótsza szyna. Sprawdzenie na krańcach przekroju
// modelu po tym samym wygięciu, które wykonuje karta, wyłącznie w trakcie budowy.
function dopasuj(q, od, dl, lista) {
  const e = wygiecie(q, od, dl);
  if (dl > 500) for (const znak of [-1, 1]) for (const bok of [-520, 520]) {
    const p = q.poza(e.u + znak * dl / 2, bok, -840, {}), w = wygnijPunkt(e, [znak * e.skala * DL / 2, bok, -840]);
    if ((w[0]-p.x)**2 + (w[1]-p.y)**2 + (w[2]-p.z)**2 > .5**2) {
      dopasuj(q, od, dl/2, lista);
      dopasuj(q, od + dl/2, dl/2, lista);
      return;
    }
  }
  lista.push(e);
}

/** N daje te same listy poziomów, stożek widoku i rysunek cewek co na obwodzie. */
export function utworzSzynyLadu({ trasa, czesci, LUK, N }) {
  const { glowny, zjazd, odcinki, rondo, odnoga } = trasa.siec.lad;
  const { D, R, E, PR, stan, wKadrze, poziomy, TRYB, RODZAJ, PROGI_TORU, cewki } = N;
  const szyna = czesci.get(CZESCI_MOSTU.szyna), kil = czesci.get(CZESCI_MOSTU.kil);
  const liczba = Math.round(glowny.dl / DL), krok = glowny.dl / liczba;
  const glowne = wygiecie(glowny, 0, krok), boczne = [];
  // Podjazdy i zjazdy toru głównego: miejsca w tablicy `wzniesienia` pokazują na własne wygięcie przęsła, −1 — wspólne.
  const wzniesienia = new Int32Array(liczba).fill(-1), wlasne = [];
  for (let i = 0; i < liczba; i++) if (zmieniaWysokosc(glowny.naRing(i * krok) - 50, glowny.naRing((i + 1) * krok) + 50)) { wzniesienia[i] = wlasne.length; wlasne.push(wygiecie(glowny, i * krok, krok)); }
  // Miejsce każdego przęsła toru głównego (x, y, kurs) i czy leży w tunelu: liczone raz, bo w klatce szło na to kilka kilobajtów śmieci.
  const miejsca = new Float64Array(3 * liczba), wRurze = new Uint8Array(liczba), W = {};
  for (let i = 0; i < liczba; i++) { const u = (i + .5) * krok; glowny.poza(u, 0, 0, W); miejsca[3 * i] = W.x; miejsca[3 * i + 1] = W.y; miejsca[3 * i + 2] = W.kurs; wRurze[i] = glowny.wTunelu(u) ? 1 : 0; }
  function podziel(q, od, doMetra) {
    const n = Math.ceil((doMetra - od) / DL), dl = (doMetra - od) / n;
    for (let i = 0; i < n; i++) dopasuj(q, od + i*dl, dl, boczne);
  }
  for (const q of odcinki) if (q !== glowny) {
    // Ćwiartka ronda jest wspólna. Przęsło kończy się dokładnie na rozjeździe i na styku prostej z łukiem.
    if (q === rondo) for (let i=0; i<4; i++) podziel(q, i*q.dl/4, (i+1)*q.dl/4);
    else if (q === odnoga) {
      for (let i=1; i<q.wezly.length; i++) podziel(q, q.wezly[i-1], q.wezly[i]);
    } else podziel(q, 0, q.dl);
  }
  let nr = LUK.bufor.length / 8;
  LUK.powieksz(1 + boczne.length + wlasne.length);
  for (const e of [glowne, ...boczne, ...wlasne]) {
    e.nr = nr++; e.tryb = TRYB.wiraz + e.nr; LUK.wpiszMiejsce(e);
  }
  let naLad = false, naPlecy = false;
  function kierunek(st) {
    naLad = st?.trzyma && st.wybor === 'lad';
    naPlecy = st?.trzyma && st.wyjscie === 'odnoga';
  }

  function przeslo(e, G) {
    D.x = e.x - E.x; D.y = e.y - E.y; D.z = e.z - E.z;
    const d2 = D.x * D.x + D.y * D.y + D.z * D.z;
    if (d2 > zasieg2 || !wKadrze(PROMIEN)) return;
    // Pierwsze kilometry wznoszą się nad starą Struną. Na przejeździe do Palma Nova iglica jest schowana.
    const zjazdZPortu = e.q === zjazd && e.u < 25000;
    if (zjazdZPortu && !naLad && !(G.jest && G.nr === zjazd.nr)) return;
    const wspolna = G.nr === odnoga.nr && e.q === rondo;
    const czynna = G.jest && (G.nr === e.q.nr || wspolna);
    let ds = G.u - e.u;
    if (e.q === glowny) ds -= glowny.dl * Math.round(ds / glowny.dl);
    // Cewki pod platformą i po obu stronach styku pełnego okrążenia ze wspólną ćwiartką.
    if (wspolna && e.u > odnoga.wspolne) ds += rondo.dl;
    if (naPlecy && G.nr === rondo.nr && e.q === rondo && ds > rondo.dl/2) ds -= rondo.dl;
    R.x = e.x - E.x0; R.y = e.y - E.y0; R.z = e.z; R.kurs = e.kurs;
    R.s = czynna ? DROGA_LADU - ds : DROGA_LADU + 1e6;
    R.kat = 0; R.warstwa = e.rura ? -2 : -1; R.xp = R.bok = 0; R.skala = e.skala; R.tryb = e.tryb;
    const d = Math.sqrt(d2);
    D.min = Math.max(0, d - PROMIEN); D.max = d + PROMIEN;
    D.a = PROGI_TORU.szyny * PR.q; D.b = PROGI_TORU.sredni * PR.q; D.c = ZASIEG;
    // Numer świateł 16 — listwy na otwartym torze, 32 — linie w rurze tunelu (`lampyToru.js`). Czyta to materiał toru.
    const lampy = e.q === glowny ? 8 * (e.rura ? 32 : 16) : 0;
    R.rodzaj = RODZAJ.szyny + lampy; poziomy(szyna);
    if (!zjazdZPortu) { D.a = PR.a; R.rodzaj = RODZAJ.zwykly + lampy; poziomy(kil); }
    if (czynna && G.swieci && Math.abs(ds) < dalFali) cewki(szyna.dodatki.fala);
    stan.przesla++;
  }

  const zasieg = ZASIEG * (1 + PROGI_TORU.pas) + PROMIEN, zasieg2 = zasieg * zasieg;
  // Zapas na różnicę między łukiem a cięciwą i odległość oka od walca.
  const pol = Math.ceil(1.05 * zasieg / krok);
  let dalFali = 0;
  function klatka(G, fala) {
    dalFali = fala;
    const s = glowny.zRingu(E.s), i0 = Math.floor(s / krok);
    if (Math.abs(E.z - glowne.z) <= zasieg) for (let k = 0; k <= 2 * pol; k++) {
      const i = k & 1 ? i0 - ((k + 1) >> 1) : i0 + (k >> 1), u = (i + .5) * krok;
      const j = ((i % liczba) + liczba) % liczba, w = wzniesienia[j], e = w >= 0 ? wlasne[w] : glowne; e.rura = wRurze[j];
      if (w < 0) { e.x = miejsca[3 * j]; e.y = miejsca[3 * j + 1]; e.kurs = miejsca[3 * j + 2]; e.u = u; }
      przeslo(e, G);
    }
    for (let i = 0; i < boczne.length; i++) przeslo(boczne[i], G);
  }
  return { kierunek, klatka, boczne, glowne, wlasne, liczba, krok };
}
