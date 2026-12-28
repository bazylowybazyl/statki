// Podejście w ręcznym hipercruise. Położenie i kurs w osiach fizyki, z od płaszczyzny ringu.
import { HIPER_RECZNY, HYPERCRUISE_RING as P, HYPERCRUISE_TUNE } from '../../data/driveModes.js';
import { bramaWPrzerwie21, lukBramy21, najblizszaBrama21 } from '../../game/ringStocznia/bramy21.js';
import { wejscieWDysk } from './dysk.js';
import { doLaduRingu } from './trasaRingu.js';

const OSIE = { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };
const PROBEK = 128;

/** Jeden bufor na automat. Próbki łuku i odnośnik do pola nie wchodzą do migawki. */
export function nowePodejscieRingu() {
  const r = { limit: Infinity, droga: Infinity, odstep: Infinity, wyjdz: false, brama: 0, x: 0, y: 0, z: 0, odleglosc: Infinity };
  Object.defineProperty(r, '_pas', { value: {
    ring: null, od: 0, do: 0, dol: 0, gora: 0, promien: 0, luk: new Float64Array(3 * (PROBEK + 1)),
    punkt: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 }
  } });
  return r;
}

// Pas pola ze zwrotnicą sięga 200 km w stronę planety. Tak daleko wychodzi tylko łuk obwodu,
// więc obwiednia całego pola zamknęłaby niską orbitę. Łuk liczymy osobno z osi szyny w polu.
function przekroj(p, ring) {
  p.ring = ring;
  const k = ring.pole?.zabudowa?.kawalki, pas = ring.pole?.kanal?.pas || ring.pas;
  p.od = ring.r + pas.bokOd;
  p.do = ring.r + pas.bokDo;
  p.dol = pas.zOd;
  p.gora = pas.zDo;
  p.promien = 0;
  for (let i = 0; k && i < k.length; i++) {
    const b = k[i].pas;
    if (!k[i].trasa) {
      p.od = Math.min(p.od, ring.r + b.bokOd);
      p.do = Math.max(p.do, ring.r + b.bokDo);
      p.dol = Math.min(p.dol, b.zOd);
      p.gora = Math.max(p.gora, b.zDo);
      continue;
    }
    const o = k[i].trasa.obwod;
    if (!o) continue;
    // Pół kroku wzdłuż łuku plus skrajnia szyny. Pomiędzy próbkami nie zostają szczeliny.
    const krok = o.uPowrotu / PROBEK;
    p.promien = krok * .5 + 2000;
    for (let j = 0; j <= PROBEK; j++) {
      const a = o.poza(j * krok, 0, 0, p.punkt);
      p.luk[3 * j] = a.x; p.luk[3 * j + 1] = a.y; p.luk[3 * j + 2] = a.z;
    }
  }
}

// Wejście w otoczenie szyny po prostej lub po wielkim kole. W drugim przypadku rzut środka
// próbki na płaszczyznę orbity daje kierunek największego zbliżenia i półkąt przecięcia.
function przyTorze(r, p, x, y, z, D, orbita, R) {
  const A = p.luk, rad = p.promien + P.luz;
  let d2 = Infinity;
  for (let j = 0; j < A.length; j += 3) {
    const a = A[j] - x, b = A[j + 1] - y, c = A[j + 2] - z;
    const q = a*a + b*b + c*c, e = q - rad*rad;
    d2 = Math.min(d2, q);
    if (e <= 0) { r.droga = 0; continue; }
    const w = a * D.x + b * D.y + c * D.z;
    if (w <= 0) continue;
    if (orbita) {
      const u = R + (a*x + b*y + c*z) / R, cos = u + e / (2 * R);
      const delta = u*u + w*w - cos*cos;
      if (delta >= 0) r.droga = Math.min(r.droga, R * (Math.atan2(w, u) - Math.atan2(Math.sqrt(delta), cos)));
    } else if (w*w >= e) r.droga = Math.min(r.droga, w - Math.sqrt(w*w - e));
  }
  r.odstep = Math.min(r.odstep, Math.max(0, Math.sqrt(d2) - p.promien));
}

function brama(r, G, x, y, z) {
  const o = G.orbita, n = o.wloty.ile, luk = (o.kat - Math.atan2(y, x)) * o.r;
  let i = najblizszaBrama21(o, luk);
  if (bramaWPrzerwie21(o, i)) {
    let a = i, b = i;
    while (a > i - n && bramaWPrzerwie21(o, a)) a--;
    if (a === i - n) return;
    while (bramaWPrzerwie21(o, b)) b++;
    i = luk - lukBramy21(o, a) <= lukBramy21(o, b) - luk ? a : b;
  }
  const kat = o.kat - lukBramy21(o, i) / o.r, d = o.r + P.przedBrama;
  const bx = d * Math.cos(kat), by = d * Math.sin(kat);
  r.brama = i - n * Math.floor(i / n) + 1;
  r.x = G.x + bx; r.y = G.y + by;
  r.odleglosc = Math.sqrt((bx - x) ** 2 + (by - y) ** 2 + z*z);
}

/** D to jednostkowy kierunek ruchu łącznie z pionem. Limit [m/s] dotyczy całej prędkości.
 * Wywołuj również podczas hamowania. Punkt przed bramą służy wyłącznie do wskazania w HUD. */
export function podejscieRingu(r, ring, s, D, hamowanie, dt, orbita = false, kule = null) {
  r.limit = r.droga = r.odstep = r.odleglosc = Infinity;
  r.wyjdz = false; r.brama = r.x = r.y = r.z = 0;
  if (ring?.pas) przyPorcie(r, ring, s, D, orbita);
  else r._pas.ring = null;
  // Wielkie koło prowadzi tylko poniżej KRES. Jego styczna przecinałaby obręcz mimo wolnej orbity.
  if (!orbita && kule) for (let i = 0; i < kule.length; i++) {
    const k = kule[i];
    if (!k.ladRingu) continue;
    r.droga = Math.min(r.droga, doLaduRingu(k, s.x-k.x, s.y-k.y, s.z-k.z, D.x, D.y, D.z, P.luz, Infinity, true));
  }
  return limitPodejscia(r, hamowanie, dt);
}

function przyPorcie(r, ring, s, D, orbita) {
  const p = r._pas;
  if (p.ring !== ring) przekroj(p, ring);
  const x = s.x - ring.x, y = s.y - ring.y, z = s.z;
  const rho = Math.sqrt(x*x + y*y), R = Math.sqrt(x*x + y*y + z*z);
  const bok = Math.max(0, p.od - rho, rho - p.do), pion = Math.max(0, p.dol - z, z - p.gora);
  r.odstep = Math.sqrt(bok*bok + pion*pion);
  if (r.odstep <= P.zasiegBram && ring.orbita?.wloty?.ile) brama(r, ring, x, y, z);
  // Styczna do niskiej orbity może trafić w ring, podczas gdy łuk leży całkowicie pod nim.
  if (!orbita || R >= p.od - P.luz) {
    r.droga = wejscieWDysk(OSIE, x, y, z - (p.gora + p.dol) * .5, D.x, D.y, D.z,
      (p.gora - p.dol) * .5 + P.luz, p.od - P.luz, p.do + P.luz, Infinity);
  }
  if (p.promien && r.odstep <= HIPER_RECZNY.odlot) przyTorze(r, p, x, y, z, D, orbita, R);
}

function limitPodejscia(r, hamowanie, dt) {
  if (r.droga === Infinity) return r;
  // Zapas boczny kadłuba jest już w obwiedni. Do przejścia zostawiamy dodatkowo drogę na
  // wytracenie prędkości oraz czas na zmianę kursu. Dwa kroki pokrywają ruch dyskretny.
  const d = Math.max(0, r.droga - (P.wyjscie - P.luz)), v = HYPERCRUISE_TUNE.exitSpeed;
  const h = hamowanie * (P.czas + 2 * dt) + v;
  r.limit = v + 2 * hamowanie * d / (Math.sqrt(h*h + 2 * hamowanie * d) + h);
  r.wyjdz = d === 0;
  return r;
}
