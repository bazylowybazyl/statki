// Fala skanu na widocznej części kuli. Odcinamy równoleżnik na horyzoncie przed rzutem, dzięki czemu
// także z niskiej orbity wszystkie odcinki przypadają na bliski łuk i nie ma kreski przez wnętrze globu.
import { B, OBW, STRONA } from './barwy.js';
import { granice, odcinek, szerTekstu, tekst } from './rysik.js';
import { przedHoryzontem } from './skanPlanety.js';

const q = { x: 0, y: 0, depth: 0 };
const TAU = Math.PI * 2;

function punkt(g, v, s, x, h, z, trwa) {
  const b = s.baza;
  v.projectScene(s.k.x + s.R * (x * b[0] + h * b[3] + z * b[6]),
    -s.k.y + s.R * (x * b[1] + h * b[4] + z * b[7]), s.R * (x * b[2] + h * b[5] + z * b[8]), q);
  if (q.depth <= 0 || q.x < -v.W || q.x > v.W * 2 || q.y < -v.H || q.y > v.H * 2) return false;
  if (trwa) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y);
  return true;
}

/** Jeden łuk w bazie mapy. Środek widocznego łuku ma długość geograficzną oka. */
function rownoleznik(g, v, s, kat, az, odOsi, wysokosc, n) {
  const h = Math.cos(kat), r = Math.sin(kat), t = (s.R - h * wysokosc) / (r * odOsi || 1e-8);
  if (t >= 1 || kat <= 0 || kat >= Math.PI) return false;
  const pol = Math.acos(Math.max(-1, t)), krok = 2 * pol / n, c = Math.cos(krok), d = Math.sin(krok);
  let x = r * Math.cos(az - pol), z = r * Math.sin(az - pol), trwa = false, widac = false;
  for (let i = 0; i <= n; i++) {
    const jest = punkt(g, v, s, x, h, z, trwa);
    if (trwa && jest) widac = true;
    trwa = jest;
    const nx = x * c - z * d;
    z = x * d + z * c; x = nx;
  }
  return widac;
}

// Na południku warunek widoczności to A sin(kąt) + H cos(kąt) ≥ R. Przecinamy ten łuk
// z jednym pasem gasnącej siatki za falą.
function poludnik(g, v, s, az, a, h, f, pas) {
  const x = Math.cos(az), z = Math.sin(az), A = a * x + f * z, d2 = A * A + h * h;
  if (d2 <= s.R * s.R) return;
  let sr = Math.atan2(A, h);
  if (sr < -Math.PI / 2) sr += TAU;
  const pol = Math.acos(s.R / Math.sqrt(d2)), od = Math.max(pas.od, sr - pol), doKata = Math.min(pas.do, sr + pol);
  if (doKata <= od) return;
  const n = Math.max(2, Math.ceil(56 * (doKata - od) / (2 * pol)));
  const krok = (doKata - od) / n, c = Math.cos(krok), d = Math.sin(krok);
  let y = Math.cos(od), r = Math.sin(od), trwa = false;
  for (let i = 0; i <= n; i++) {
    trwa = punkt(g, v, s, x * r, y, z * r, trwa);
    const nowy = y * c - r * d;
    r = r * c + y * d; y = nowy;
  }
}

function siatkaGlobu(g, v, s, u, a, h, f, az, odOsi, d) {
  if (d <= s.R) return;
  const sr = Math.atan2(odOsi, h), pol = Math.acos(s.R / d);
  // Podział co 6°, zagęszczany na podejściu. Południki nie skupiają się w plamę nad biegunem.
  const wys = d / s.R - 1, n = wys < 0.07 ? 480 : wys < 0.2 ? 240 : wys < 0.5 ? 120 : wys < 1 ? 60 : 30;
  const krok = Math.PI / n, zakres = Math.abs(h) < s.R ? Math.acos(Math.sqrt(s.R * s.R - h * h) / odOsi) : Math.PI;
  let dl = krok;
  while (zakres / dl > 64) dl *= 2;
  for (let j = 0; j < s.pasy; j++) {
    const pas = s.slad[j];
    if (pas.do < sr - pol || pas.od > sr + pol) continue;
    g.beginPath();
    const koniec = Math.min(pas.do, sr + pol);
    for (let i = Math.max(Math.floor(pas.od / krok) + 1, Math.ceil((sr - pol) / krok)); i * krok <= koniec; i++) {
      rownoleznik(g, v, s, i * krok, az, odOsi, h, 80);
    }
    for (let i = Math.ceil((az - zakres) / dl); i * dl < az + zakres; i++) poludnik(g, v, s, i * dl, a, h, f, pas);
    const alfa = s.alfa * pas.alfa;
    g.strokeStyle = OBW; g.globalAlpha = 0.39 * alfa; g.lineWidth = 2.6 * u; g.stroke();
    g.strokeStyle = B.tarcza; g.globalAlpha = 0.82 * alfa; g.lineWidth = 1.25 * u; g.stroke();
  }
}

export function falaNaGlobie(g, E, v, s) {
  // W hali i na szynie widok na planetę zasłania konstrukcja ringu. Zostają oba rzuty w HUD-zie.
  if (!s.pasy || v.kam.cam.naObwodzie || (v.tryb !== 'wolna' && v.kam.ring?.sila)) return;
  const b = s.baza, oko = v.kam.cam.position, x = oko.x - s.k.x, y = oko.y + s.k.y, z = oko.z;
  const a = x * b[0] + y * b[1] + z * b[2], h = x * b[3] + y * b[4] + z * b[5], f = x * b[6] + y * b[7] + z * b[8];
  const az = Math.atan2(f, a), odOsi = Math.sqrt(a * a + f * f), u = E.u;
  // Jasna krawędź, za nią rozchodzące się coraz słabsze echa. Gęściej przy niskim przelocie.
  const d = Math.sqrt(odOsi * odOsi + h * h), rozstaw = granice((d / s.R - 1) * 0.045, 0.001, 0.03);
  g.save(); g.lineJoin = 'round';
  siatkaGlobu(g, v, s, u, a, h, f, az, odOsi, d);
  for (let i = 3; s.postep < 1 && i >= 0; i--) {
    const kat = s.postep * Math.PI - rozstaw * i * (1 + i * 0.35);
    g.beginPath();
    if (!rownoleznik(g, v, s, kat, az, odOsi, h, 160)) continue;
    g.globalAlpha = s.alfa * (i ? 0.32 - i * 0.045 : 0.12);
    g.strokeStyle = B.tarcza;
    if (!i) { g.lineWidth = 30 * u; g.stroke(); g.globalAlpha = 0.42 * s.alfa; }
    g.lineWidth = (i ? 2 : 10) * u; g.stroke();
    if (!i) {
      g.globalAlpha = s.alfa; g.strokeStyle = B.tarcza; g.lineWidth = 5 * u; g.stroke();
      g.strokeStyle = B.kosc; g.lineWidth = 2 * u; g.stroke();
    }
  }
  g.restore();
}

export function kolorMiejsca(p) {
  if (p.typ === 'wrak') return STRONA.wrak;
  if (p.typ === 'sos') return B.zar;
  if (p.typ === 'sygnal') return B.kosc;
  return p.typ === 'surowiec' ? B.tarcza : B.plomien;
}

/** Błysk zamyka się wokół miejsca, gdy fala je mija. Numery wspólne z półkulami. */
export function znacznik(g, p, x, y, u, wiek, alfa) {
  const t = granice(wiek / 0.65, 0, 1), kolor = kolorMiejsca(p);
  if (t < 1) {
    g.beginPath(); g.arc(x, y, (12 + 19 * (1 - t) ** 2) * u, 0, TAU);
    g.lineWidth = 2 * u; g.strokeStyle = kolor; g.globalAlpha = (1 - t) * alfa; g.stroke();
  }
  if (p.typ === 'sos' || p.typ === 'sygnal') {
    const faza = wiek / (p.typ === 'sos' ? 0.9 : 1.7) % 1;
    g.beginPath(); g.arc(x, y, (12 + faza * 11) * u, 0, TAU);
    g.globalAlpha = (1 - faza) * alfa; g.strokeStyle = kolor; g.lineWidth = 2 * u; g.stroke();
  }
  g.globalAlpha = alfa;
  g.beginPath(); g.arc(x, y, 11 * u, 0, TAU);
  g.fillStyle = OBW; g.fill(); g.strokeStyle = kolor; g.lineWidth = 1.6 * u; g.stroke();
  tekst(g, p.nr, x, y + 5 * u, 14 * u, B.kosc, 700, 'center');
}

/** Rzut jest wspólny dla numeru, strzałki i kliknięcia PPM. */
export function rzutMiejsc(E, v, s) {
  const oko = v.kam.cam.position, r = 13 * E.u;
  for (let i = 0; i < s.odkryte; i++) {
    const p = s.punkty[i], n = p.kierunek;
    p.naEkranie = false;
    if (!przedHoryzontem(s, oko, n)) continue;
    v.projectScene(s.k.x + n[0] * s.R, -s.k.y + n[1] * s.R, n[2] * s.R, q);
    if (q.depth <= 0 || q.x < r || q.x > E.W - r || q.y < r || q.y > E.H - r) continue;
    p.gx = q.x; p.gy = q.y; p.naEkranie = true;
  }
}

export function miejscaNaGlobie(g, E, uklad, s) {
  const u = E.u, r = 13 * u;
  let ile = 0;
  g.save();
  for (let i = 0; i < s.odkryte; i++) {
    const p = s.punkty[i], x = p.gx, y = p.gy;
    if (!p.naEkranie || (!s.alfa && s.cel !== p) || !uklad.wolne(x - r, y - r, x + r, y + r)) continue;
    uklad.zajmij(x - r, y - r, x + r, y + r, p.nr);
    znacznik(g, p, x, y, u, s.wiek - p.od, s.cel === p ? 1 : s.alfa);
    ile++;
    const px = 17 * u, w = szerTekstu(g, p.podpis, px) + 6 * u, koniec = x + w + 32 * u;
    const znak = koniec < E.W - 6 && (x < w + 38 * u || uklad.wolne(x + 32 * u, y - 33 * u, koniec, y - 11 * u)) ? 1 : -1;
    const a = uklad.umiesc(w, 22 * u, x + znak * 32 * u, y - 22 * u, znak === 1 ? 'left' : 'right', -1, 2, p.pam, p.podpis);
    if (!a) continue;
    odcinek(g, x + znak * 12 * u, y, znak === 1 ? a.x : a.x + w, a.y, u, kolorMiejsca(p), 1.4);
    tekst(g, p.podpis, a.x + 3 * u, a.y + 6 * u, px, B.kosc, 600, 'left', 2.5 * u);
  }
  g.restore();
  return ile;
}
