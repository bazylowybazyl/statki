// dema/agenci-miasta/strona.js
//
// PODGLĄD RUCHU Z GÓRY (zwykła kanwa 2D): miasto i agenci liczą się w wątku `agenci.worker.js`, strona rysuje migawki. Położenie auta
// przechodzi płynnie między dwiema migawkami, dlatego ruch jest gładki przy każdej liczbie klatek.
//
// Adres (dla narzędzi zrzutów): ?miasto=male|srednie|duze|mosty & pora=0…1 & kadr=x,y,pxNaMetr & czysto=1 & korki=1 & predkosc=0|1|3|10
import { utworzSiecPasow, SKRZ } from '../../src/game/cityBuilder/agenciSiec.js';
import { POJAZDY, AGENCI } from '../../src/game/cityBuilder/agenciLiczby.js';
import { CELE_KOLEJNO } from '../../src/game/cityBuilder/agenciPodroze.js';
import { POLA, F, SW, GDZIE_JEST, CZYNNOSC } from '../../src/game/cityBuilder/agenciBufor.js';
import { ROBOTY, NR_ROBOTA } from '../../src/game/cityBuilder/agenciLiczby.js';
import { NAZWY_GRUP } from '../../src/game/cityBuilder/agenciOpis.js';
import { PRZEKROJE, krawedzJezdni, krawedzPasa } from '../../src/game/cityPlan/grunt/przekroje.js';
import { rodzajKrawedzi, zW } from '../../src/game/cityBuilder/poziomyDrog.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
const MIASTA = [['male', '1 tys. ludzi', 1000], ['srednie', '5 tys.', 5000], ['duze', '20 tys.', 20000], ['mosty', 'Dwa mosty', 2000]];
const PORY = [['Rano', 0.29], ['Południe', 0.5], ['Wieczór', 0.71], ['Noc', 0.08]];
const CELE = { praca: ['do pracy', '#4fa8ff'], dom: ['do domu', '#5fd68f'], zakupy: ['na zakupy', '#ffb04a'], dostawa: ['dostawy', '#e3d17a'], sluzba: ['służby', '#ff5b52'], rozrywka: ['rozrywka', '#d884ff'], roboty: ['roboty', '#ff8f6b'], wizyta: ['patrycjusze', '#fff2b8'], przesylka: ['kurierzy', '#7fe3d4'] };
const BARWY_CELU = CELE_KOLEJNO.map((c) => CELE[c][1]);
/** Barwy ośmiu rodzajów robotów (numer modelu 14–21) i tego, co noszą mechy (22 paleta, 23 kadź). */
const BARWY_ROBOTOW = { 14: '#ffcf4a', 15: '#ff8f6b', 16: '#7ff0c8', 17: '#ff9ad5', 18: '#9db8ff', 19: '#e0a35c', 20: '#ff6f91', 21: '#c9d36a', 22: '#c79a5e', 23: '#a9b0b8' };
/** Mech i jego ładunek stoją na placu, który tu jest częścią bryły budynku. */
const naPlacu = (nr) => nr > 0 && ROBOTY[nr].jak !== 'chodnik', rzecz = (nr) => nr > 0 && ROBOTY[nr].jak === 'ladunek';
const BARWY_BRYL = { mieszkaniowa: ['#5c8a69', '#74a783'], handlowa: ['#4d73a8', '#6790c8'], biurowa: ['#7d639c', '#9a7fbb'], przemyslowa: ['#9a8145', '#b99d5a'], rezydencja: ['#c9bb8a', '#efe3b8'] };
const NAZWY_TYPU = { mieszkaniowa: 'Dom', handlowa: 'Sklepy', biurowa: 'Biura', przemyslowa: 'Fabryka', rezydencja: 'Rezydencja', cytadela: 'Cytadela', usluga: 'Budowla miejska' };
const NAZWY_BUDOWLI = { elektrownia: 'Elektrownia', 'stacja-mediow': 'Stacja mediów', szpital: 'Szpital', komisariat: 'Komisariat', 'straz-pozarna': 'Straż pożarna', 'baza-robotow': 'Baza robotów', magazyn: 'Magazyn' };
const NAZWY_DROG = { dojazd: 'Droga jednopasmowa', ulica: 'Ulica', aleja: 'Aleja', arteria: 'Arteria' };

/** Rzeka w mieście z dwoma mostami: płynie pod obiema drogami i omija cytadelę (sam rysunek, miasto próbne nie ma wody). */
const RZEKA = new Path2D('M 20 -2200 C -30 -1500 60 -800 0 -390 C -45 -190 -330 -220 -330 0 C -330 220 -45 190 0 390 C 60 800 -30 1500 20 2200');

const cv = $('mapa'), c = cv.getContext('2d'), kam = { x: 0, y: 0, z: 0.4 };
const S = { miasto: null, siec: null, rys: null, bryly: [], zamkniete: [], korki: false, predkosc: 1, wybor: null, sledz: false, liczby: null, klatki: [], tRys: 0, msRys: 0, blad: null };
const w = new Worker(new URL('./agenci.worker.js', import.meta.url), { type: 'module' });

// ------------------------------------------------------------------------------------------------ geometria do rysowania (raz na sieć dróg)

function geometria(drogi) {
  const siec = utworzSiecPasow({ ...drogi, cytadela: S.miasto.cytadela }), W = drogi.wezly, K = drogi.krawedzie, { pkt, p0 } = siec;
  const warstwa = (rodzaj) => ({ rodzaj, chodnik: new Map(), jezdnia: new Map(), pas: new Map(), konce: [], narozaCh: new Path2D(), naroza: new Path2D(), kreski: new Path2D(), os: new Path2D(), stopy: new Path2D(), zebry: [] });
  const warstwy = [warstwa('tunel'), warstwa('grunt'), warstwa('most')], grunt = warstwy[1];
  const linia = (m, klucz) => { let q = m.get(klucz); if (!q) m.set(klucz, q = new Path2D()); return q; };
  const lamana = (cel, P) => P.forEach((q, i) => { if (i) cel.lineTo(q[0], q[1]); else cel.moveTo(q[0], q[1]); });
  const nr = (k) => { const r = rodzajKrawedzi(W, k); return r === 0 ? 1 : zW(W[k.a]) + zW(W[k.b]) > 0 ? 2 : 0; };
  const zebra = (J) => J.typ === SKRZ.zwykle || J.typ === SKRZ.swiatla;
  for (const o of siec.odcinki) {
    // cała droga między skrzyżowaniami jedną linią (gładkie krawędzie na łukach), osobno każdy kawałek w tunelu i na moście
    const q = PRZEKROJE[o.klasa], P = o.wez.map((n) => [W[n].x, W[n].y]);
    for (let i = 0; i < o.kr.length;) {
      const w0 = nr(K[o.kr[i]]); let j = i + 1;
      while (j < o.kr.length && nr(K[o.kr[j]]) === w0) j++;
      const kawalek = P.slice(i, j + 1);
      lamana(linia(warstwy[w0].chodnik, 2 * krawedzPasa(q)), kawalek); lamana(linia(warstwy[w0].jezdnia, 2 * krawedzJezdni(q)), kawalek);
      // pas zieleni kończy się przed przejściem
      if (q.m > 0) { const L = siec.luki[o.luki[0]], a = i === 0 ? o.r0 + (zebra(siec.skrz[L.z]) ? 7 + q.m : 0) : o.c[i], b = j === o.kr.length ? o.L - o.r1 - (zebra(siec.skrz[L.do]) ? 7 + q.m : 0) : o.c[j]; if (b > a + 2) lamana(linia(warstwy[w0].pas, 2 * q.m), wytnij(P, o.c, a, b)); }
      i = j;
    }
  }
  const warstwaPasa = (e) => { const z = pkt[p0[e] * 3 + 2] + pkt[p0[e + 1] * 3 - 1]; return z > 0.5 ? warstwy[2] : z < -0.5 ? warstwy[0] : grunt; };
  const punkty = (e) => { const P = []; for (let q = p0[e]; q < p0[e + 1]; q++) P.push([pkt[q * 3], pkt[q * 3 + 1]]); return P; };
  siec.laczniki.forEach((l, i) => { if (l.ukryty || l.ruch !== 1) return; const e = siec.nP + i, war = warstwaPasa(e), P = punkty(e); lamana(war.narozaCh, P); lamana(war.naroza, P); });
  for (const J of siec.skrz) if (J.typ === SKRZ.koniec) { const q = PRZEKROJE[siec.luki[J.wej[0]].klasa]; grunt.konce.push([J.x, J.y, krawedzPasa(q), krawedzJezdni(q)]); }
  // Linie: między pasami, oś, linia stopu i przejście. Przy skrzyżowaniu linie kończą się 7 m wcześniej, za przejściem.
  const skroc = (P, od, kon) => { const R = P.map((q) => q.slice()), n = R.length, cofnij = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, m = Math.min(7, l * 0.9); return [q[0] + ((r[0] - q[0]) / l) * m, q[1] + ((r[1] - q[1]) / l) * m]; }; if (od) R[0] = cofnij(P[0], P[1]); if (kon) R[n - 1] = cofnij(P[n - 1], P[n - 2]); return R; };
  const miedzy = (A, B) => A.map((q, i) => [(q[0] + B[i][0]) / 2, (q[1] + B[i][1]) / 2]);
  for (const L of siec.luki) {
    const war = warstwaPasa(L.pas0), q = PRZEKROJE[L.klasa], a0 = zebra(siec.skrz[L.z]), a1 = zebra(siec.skrz[L.do]);
    if (L.L > 20) for (let k = 0; k + 1 < L.n; k++) lamana(war.kreski, skroc(miedzy(punkty(L.pas0 + k), punkty(L.pas0 + k + 1)), a0, a1));
    if (!L.wstecz && !L.rondo && q.m === 0 && L.L > 20) { const B = siec.luki[siec.odcinki[L.odc].luki[1]]; lamana(war.os, skroc(miedzy(punkty(L.pas0), punkty(B.pas0).reverse()), a0, a1)); }
    if (!a1) continue;
    const A = punkty(L.pas0), C = punkty(L.pas0 + L.n - 1), n = A.length - 1, dx = A[n][0] - A[n - 1][0], dy = A[n][1] - A[n - 1][1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, h = q.w / 2, m = C.length - 1;
    war.stopy.moveTo(A[n][0] - uy * h - ux * 6.2, A[n][1] + ux * h - uy * 6.2); war.stopy.lineTo(C[m][0] + uy * h - ux * 6.2, C[m][1] - ux * h - uy * 6.2);
    const we = krawedzJezdni(q), t = q.m + q.mi + q.w / 2, x = A[n][0] - uy * t - ux * 3, y = A[n][1] + ux * t - uy * 3; war.zebry.push([x - uy * we, y + ux * we, x + uy * we, y - ux * we]);
  }
  return { warstwy, siec };
}
/** Część łamanej `P` (drogi narastające `c`) od `a` do `b` metrów. */
function wytnij(P, c, a, b) {
  const na = (s) => { let j = 1; while (j < P.length - 1 && c[j] < s) j++; const t = (s - c[j - 1]) / (c[j] - c[j - 1] || 1); return [P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t]; };
  return [na(a), ...P.filter((_, i) => c[i] > a + 0.5 && c[i] < b - 0.5), na(b)];
}

/** Drogi, ścieżki i podjazdy osiedli: [ścieżka rysunku, szerokość, barwa] w kolejności malowania. */
function drogiOsiedli(lista) {
  const wg = new Map(), linia = (barwa, szer) => { const k = barwa + '|' + szer.toFixed(1); let q = wg.get(k); if (!q) wg.set(k, q = { barwa, szer, p: new Path2D() }); return q.p; }, CH = '#77756c', AS = '#454950', SC = '#8d897b';
  const place = { ch: new Path2D(), as: new Path2D() };
  for (const O of lista || []) {
    for (const o of O.odcinki) for (const [barwa, szer] of o.sciezka ? [[SC, o.szer]] : [[CH, o.szer + 2 * o.chodnik], [AS, o.szer]]) { const q = linia(barwa, szer); o.pkt.forEach((r, i) => { if (i) q.lineTo(r[0], r[1]); else q.moveTo(r[0], r[1]); }); }
    for (const [ax, ay, bx, by, szer, auto] of O.dojscia) { const q = linia(auto ? '#5a5d61' : SC, szer); q.moveTo(ax, ay); q.lineTo(bx, by); }
    for (const [x, y, r] of O.place) { place.ch.moveTo(x + r + 1.5, y); place.ch.arc(x, y, r + 1.5, 0, 7); place.as.moveTo(x + r, y); place.as.arc(x, y, r, 0, 7); }
  }
  const l = [...wg.values()], kol = (b) => (b === CH ? 0 : b === SC ? 1 : b === AS ? 3 : 2);
  return { linie: l.sort((a, b) => kol(a.barwa) - kol(b.barwa)), place, CH, AS };
}
function rysujOsiedla() {
  const O = S.osiedla;
  if (!O || !O.linie.length) return;
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = O.CH; c.fill(O.place.ch);
  let plac = false;
  for (const q of O.linie) { if (q.barwa === O.AS && !plac) { c.fillStyle = O.AS; c.fill(O.place.as); plac = true; } c.strokeStyle = q.barwa; c.lineWidth = q.szer; c.stroke(q.p); }
}

/** Bryły budynków w grupach barw. */
function brylyDoRysunku(l) {
  const wg = new Map();
  for (const [x, y, k, dl, gl, typ] of l) {
    const cs = Math.cos(k), sn = Math.sin(k);
    let g = wg.get(typ); if (!g) wg.set(typ, g = { dol: new Path2D(), dach: new Path2D() });
    for (const [p, f] of [[g.dol, 0], [g.dach, 2.2]]) { const a = Math.max(1, dl / 2 - f), b = Math.max(1, gl / 2 - f), r = (u, v) => [x + u * cs - v * sn, y + u * sn + v * cs]; p.moveTo(...r(-a, -b)); p.lineTo(...r(a, -b)); p.lineTo(...r(a, b)); p.lineTo(...r(-a, b)); p.closePath(); }
  }
  return wg;
}

// ------------------------------------------------------------------------------------------------ rysunek

let dpr = 1;
function rozmiar() { dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); }
const naSwiat = (px, py) => [kam.x + (px - innerWidth / 2) / kam.z, kam.y - (py - innerHeight / 2) / kam.z];
const ukladMapy = () => c.setTransform(kam.z * dpr, 0, 0, -kam.z * dpr, cv.width / 2 - kam.x * kam.z * dpr, cv.height / 2 + kam.y * kam.z * dpr);
/** Noc 0…1 z pory doby. */
const noc = (d) => { const f = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return 1 - f(0.2, 0.28, d) + f(0.78, 0.88, d); };

function drogiWarstwy(L, tunel) {
  c.lineJoin = 'round'; c.lineCap = 'butt'; c.globalAlpha = tunel ? 0.28 : 1;
  c.strokeStyle = '#77756c'; c.fillStyle = '#77756c';
  for (const [szer, p] of L.chodnik) { c.lineWidth = szer; c.stroke(p); }
  for (const k of L.konce) { c.beginPath(); c.arc(k[0], k[1], k[2], 0, 7); c.fill(); }
  if (!tunel) { c.lineWidth = 15; c.stroke(L.narozaCh); }
  c.strokeStyle = c.fillStyle = L.rodzaj === 'most' ? '#4a4e56' : '#3d4148';
  for (const [szer, p] of L.jezdnia) { c.lineWidth = szer; c.stroke(p); }
  for (const k of L.konce) { c.beginPath(); c.arc(k[0], k[1], k[3], 0, 7); c.fill(); }
  c.lineWidth = 4.6; c.stroke(L.naroza);
  c.strokeStyle = '#4c6b4a'; c.lineCap = 'round';
  for (const [szer, p] of L.pas) { c.lineWidth = szer; c.stroke(p); }
  c.lineCap = 'butt';
  if (kam.z > 1.4 && !tunel) {
    c.strokeStyle = '#c9ccd0'; c.lineWidth = 0.16; c.setLineDash([3, 6]); c.stroke(L.kreski); c.setLineDash([]);
    c.strokeStyle = '#d9b65a'; c.lineWidth = 0.3; c.stroke(L.os);
    c.strokeStyle = '#d5d8dc'; c.lineWidth = 0.45; c.stroke(L.stopy);
    c.lineWidth = 4; c.setLineDash([0.5, 0.6]); c.globalAlpha = 0.75; c.beginPath(); for (const z of L.zebry) { c.moveTo(z[0], z[1]); c.lineTo(z[2], z[3]); } c.stroke(); c.setLineDash([]);
  }
  c.globalAlpha = 1;
}
const barwaKorka = (r) => { const t = Math.max(0, Math.min(1, (r - 1.15) / 2.2)); return t < 0.5 ? `rgb(${Math.round(70 + 330 * t)}, 200, 90)` : `rgb(235, ${Math.round(200 - 320 * (t - 0.5))}, 70)`; };

/** Barwa każdego kierunku jazdy: zielona — bez korka. `most` — tylko kawałki ponad ziemią, rysowane na wierzchu mostów. */
function rysujKorki(most) {
  const o = S.liczby?.obciazenie, Z = S.rys.siec;
  if (!o) return;
  c.lineCap = most ? 'butt' : 'round'; c.lineJoin = 'round'; c.globalAlpha = 0.85;
  Z.odcinki.forEach((d, nr) => d.luki.forEach((a, k) => {
    if (a < 0) return;
    const L = Z.luki[a], i0 = Z.p0[L.pas0], j0 = Z.p0[L.pas0 + L.n - 1], n = Z.p0[L.pas0 + 1] - i0;
    c.strokeStyle = barwaKorka(o[nr * 2 + k]); c.lineWidth = Math.max(L.n * 2.6, 3.2 / kam.z); c.beginPath();
    for (let q = 0; q < n; q++) { const i = (i0 + q) * 3, j = (j0 + q) * 3, x = (Z.pkt[i] + Z.pkt[j]) / 2, y = (Z.pkt[i + 1] + Z.pkt[j + 1]) / 2; if (q && (!most || Z.pkt[i + 2] > 0.3 || Z.pkt[i - 1] > 0.3)) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
  }));
  c.globalAlpha = 1;
}
function rysujSwiatla(sw) {
  const Z = S.rys.siec;
  for (const K of Z.skrz) {
    if (!K.fazy) continue;
    const f = sw[K.id];
    for (const a of K.wej) { const L = Z.luki[a]; for (let k = 0; k < L.n; k++) {
      const e = L.pas0 + k, q = (Z.p0[e + 1] - 1) * 3, dx = Z.pkt[q] - Z.pkt[q - 3], dy = Z.pkt[q + 1] - Z.pkt[q - 2], l = Math.hypot(dx, dy) || 1;
      const zielone = f >= 0 && K.fazy[f].some((x) => Z.laczniki[x].z === e);
      c.fillStyle = zielone ? '#48e07b' : f === -1 ? '#ffc93d' : '#ff4b43'; c.beginPath(); c.arc(Z.pkt[q] - (dx / l) * 5.2, Z.pkt[q + 1] - (dy / l) * 5.2, Math.max(0.55, 1.6 / kam.z), 0, 7); c.fill();
    } }
  }
}

const wAute = [], POWIETRZE = GDZIE_JEST.powietrze, CHODNIK = GDZIE_JEST.chodnik, OSIEDLE = GDZIE_JEST.osiedle;
/** Agent `i` między migawkami A i B: wpisuje położenie do `_g` = [x, y, kurs, wysokość]. False — nie ma go na mapie. */
const _g = [0, 0, 0, 0];
function miedzy(A, B, f, i) {
  if (!B.klasa[i] || B.ukryty[i]) return false;
  const o = i * POLA, b = B.teraz, a = A.teraz;
  _g[0] = b[o]; _g[1] = b[o + 1]; _g[2] = b[o + 3]; _g[3] = b[o + 2] === b[o + 2] ? b[o + 2] : 0;
  if (i < A.n && A.numer[i] === B.numer[i] && !A.ukryty[i]) { const dk = b[o + 3] - a[o + 3]; _g[0] = a[o] + (b[o] - a[o]) * f; _g[1] = a[o + 1] + (b[o + 1] - a[o + 1]) * f; _g[2] = a[o + 3] + Math.atan2(Math.sin(dk), Math.cos(dk)) * f; }
  if (S.wybor?.rodzaj === 'agent' && S.wybor.nr === B.numer[i]) { S.wybor.x = _g[0]; S.wybor.y = _g[1]; }
  return true;
}
const naPojazd = (x, y, cs, sn) => { const z = kam.z * dpr; c.setTransform(z * cs, -z * sn, -z * sn, -z * cs, cv.width / 2 + (x - kam.x) * z, cv.height / 2 - (y - kam.y) * z); };
const wKadrze = (x, y) => Math.abs(x - kam.x) < innerWidth / 2 / kam.z + 14 && Math.abs(y - kam.y) < innerHeight / 2 / kam.z + 14;
/**
 * ŚLADY KÓŁ z ostatnich ok. 40 m: pomarańczowe przednie, niebieskie tylne. Na zakręcie tylne idą po mniejszym łuku, bo auto toczy się na kołach (`agenciKola.js`). Tylko z bliska.
 */
const ILE_SLADU = 90, slady = new Map();
function rysujSlady(B) {
  if (kam.z < 4) { slady.clear(); return; }
  for (let i = 0; i < B.n; i++) {
    const o = i * POLA, T = POJAZDY[B.teraz[o + F.model]], x = B.teraz[o], y = B.teraz[o + 1];
    if (B.klasa[i] !== 1 || B.ukryty[i] || !T?.osie || !wKadrze(x, y)) { slady.delete(i); continue; }
    let q = slady.get(i);
    if (!q || q.numer !== B.numer[i]) slady.set(i, q = { numer: B.numer[i], n: 0, droga: -9, P: new Float32Array(ILE_SLADU * 8) });
    const droga = B.teraz[o + F.droga];
    if (Math.abs(droga - q.droga) > 0.45) {
      const cs = Math.cos(B.teraz[o + F.kurs]), sn = Math.sin(B.teraz[o + F.kurs]), w = T.szer / 2 - 0.15, k = (q.n % ILE_SLADU) * 8;
      for (let z = 0; z < 4; z++) { const u = T.osie[z >> 1], v = z & 1 ? w : -w; q.P[k + z * 2] = x + cs * u - sn * v; q.P[k + z * 2 + 1] = y + sn * u + cs * v; }
      q.n++; q.droga = droga;
    }
  }
  c.lineWidth = Math.max(0.12, 1.2 / kam.z); c.lineJoin = 'round';
  for (let os = 0; os < 2; os++) {
    c.strokeStyle = os ? 'rgba(80,200,255,.9)' : 'rgba(255,176,64,.9)'; c.beginPath();
    for (const q of slady.values()) for (let z = 0; z < 2; z++) for (let j = Math.max(0, q.n - ILE_SLADU), pierwszy = j; j < q.n; j++) { const k = (j % ILE_SLADU) * 8 + (os * 2 + z) * 2; if (j === pierwszy) c.moveTo(q.P[k], q.P[k + 1]); else c.lineTo(q.P[k], q.P[k + 1]); }
    c.stroke();
  }
}
/** Pojazdy jednej warstwy (`od`…`kon` wysokości jezdni): `osiedle` — te na drogach wewnętrznych, rysowane pod budynkami. Mech chodzi po placu, który tu jest częścią bryły, więc idzie na wierzch. */
function rysujAuta(A, B, f, od, kon, n, tunel, osiedle = false) {
  const z = kam.z, minDl = 5 / z, minSz = 2.6 / z;
  for (let i = 0; i < B.n; i++) {
    const g = B.gdzie[i];
    if (g === CHODNIK || g === POWIETRZE || (g === OSIEDLE && !naPlacu(B.rodzaj[i])) !== osiedle || !miedzy(A, B, f, i)) continue;
    const [x, y, k, h] = _g;
    if (h < od || h >= kon || !wKadrze(x, y)) continue;
    const o = i * POLA, T = POJAZDY[B.teraz[o + F.model]], sw = B.teraz[o + F.swiatla], dl = Math.max(T.dl, minDl), sz = Math.max(T.szer, minSz);
    naPojazd(x, y, Math.cos(k), Math.sin(k));
    c.globalAlpha = tunel ? 0.35 : 1;
    if (z > 2.5) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(-dl / 2 + 0.3, -sz / 2 - 0.35, dl, sz); }
    if (z > 5 && T.osie) { c.fillStyle = '#15181c'; const w = B.teraz[o + F.skret]; for (const s of [1, -1]) { c.save(); c.translate(T.osie[0], s * sz * 0.44); c.rotate(w); c.fillRect(-0.36, -0.13, 0.72, 0.26); c.restore(); } }
    c.fillStyle = B.rodzaj[i] ? BARWY_ROBOTOW[B.rodzaj[i]] : BARWY_CELU[B.cel[i]];
    if (z > 2) { c.beginPath(); c.roundRect(-dl / 2, -sz / 2, dl, sz, 0.55); c.fill(); } else c.fillRect(-dl / 2, -sz / 2, dl, sz);
    if (z > 3 && !rzecz(B.rodzaj[i])) {
      c.fillStyle = 'rgba(12,18,26,.82)'; c.fillRect(dl * 0.12, -sz * 0.4, dl * 0.14, sz * 0.8); c.fillRect(-dl * 0.36, -sz * 0.38, dl * 0.09, sz * 0.76);
      c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(-dl * 0.24, -sz * 0.36, dl * 0.34, sz * 0.72);
      const praca = B.ladunek[i] ? AGENCI.pracaMecha[ROBOTY[B.rodzaj[i]]?.id] : null;
      if (praca) { const l = ROBOTY[praca.ladunek]; c.fillStyle = BARWY_ROBOTOW[praca.ladunek]; c.fillRect(praca.przod - l.dl / 2, -l.szer / 2, l.dl, l.szer); } else if (B.ladunek[i]) { c.fillStyle = '#3d7fb8'; c.fillRect(-dl * 0.3, -sz * 0.34, dl * 0.6, sz * 0.68); }
      if (sw & SW.stop) { c.fillStyle = '#ff2f26'; c.fillRect(-dl / 2, -sz * 0.45, 0.28, sz * 0.26); c.fillRect(-dl / 2, sz * 0.19, 0.28, sz * 0.26); }
      if (sw & (SW.kierL | SW.kierP) && (B.czas * 1.5 + i * 0.37) % 1 < 0.55) { const s = sw & SW.kierL ? 1 : -1; c.fillStyle = '#ffa51f'; c.fillRect(dl / 2 - 0.4, s * sz * 0.36 - 0.18, 0.4, 0.36); c.fillRect(-dl / 2, s * sz * 0.36 - 0.18, 0.4, 0.36); }
    }
    if (n > 0.25 && !tunel && !B.rodzaj[i]) wAute.push(x, y, k, dl);
  }
  c.globalAlpha = 1;
}
/** Wozy i karetki na sygnale: niebieski i czerwony błysk na zmianę, z daleka widać je jako pulsujący krąg. */
function rysujSygnaly(A, B, f) {
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < B.n; i++) {
    if (!(B.teraz[i * POLA + F.swiatla] & SW.sygnal) || !B.klasa[i] || !miedzy(A, B, f, i)) continue;
    const [x, y, k] = _g; if (!wKadrze(x, y)) continue;
    const u = (B.czas * 2.6 + i * 0.31) % 1, b = u < 0.5, r = Math.max(5, 7 / kam.z), moc = 0.75 - Math.abs((u % 0.5) - 0.25) * 1.6;
    naPojazd(x, y, Math.cos(k), Math.sin(k));
    const g = c.createRadialGradient(0.6, b ? 0.6 : -0.6, 0, 0.6, b ? 0.6 : -0.6, r); g.addColorStop(0, b ? `rgba(70,140,255,${moc})` : `rgba(255,60,50,${moc})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r);
  }
  c.globalCompositeOperation = 'source-over';
}
/** Nocą: stożki reflektorów i tylne światła. */
function rysujSwiatlaAut(n) {
  const z = kam.z;
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < wAute.length; i += 4) {
    const dl = wAute[i + 3];
    naPojazd(wAute[i], wAute[i + 1], Math.cos(wAute[i + 2]), Math.sin(wAute[i + 2]));
    if (z > 1) { c.fillStyle = `rgba(255,238,190,${0.16 * n})`; c.beginPath(); c.moveTo(dl / 2, 0.8); c.lineTo(dl / 2 + 17, 4.2); c.lineTo(dl / 2 + 17, -4.2); c.lineTo(dl / 2, -0.8); c.fill(); }
    const r = Math.max(0.5, 1.3 / z);
    c.fillStyle = `rgba(255,244,214,${0.9 * n})`; c.fillRect(dl / 2 - r, -r, r * 1.4, r * 2); c.fillStyle = `rgba(255,50,38,${0.8 * n})`; c.fillRect(-dl / 2, -r, r, r * 2);
  }
  c.globalCompositeOperation = 'source-over'; wAute.length = 0;
}
/** Kto idzie chodnikiem: ludzie to kropki, roboty kwadraty w barwie rodzaju. Robot przy pracy iskrzy. */
function rysujPieszych(A, B, f) {
  if (kam.z < 0.35) return;
  const r = Math.max(0.42, 1.25 / kam.z), wg = new Map(), iskry = new Path2D(), linia = (k) => wg.get(k) || (wg.set(k, new Path2D()), wg.get(k));
  for (let i = 0; i < B.n; i++) {
    if (B.gdzie[i] !== CHODNIK || !miedzy(A, B, f, i) || !wKadrze(_g[0], _g[1])) continue;
    const x = _g[0], y = _g[1], R = B.rodzaj[i], p = linia(R ? BARWY_ROBOTOW[R] : BARWY_CELU[B.cel[i]]);
    if (R) p.rect(x - r, y - r, 2 * r, 2 * r); else { p.moveTo(x + r, y); p.arc(x, y, r, 0, 7); }
    if (B.teraz[i * POLA + F.skret] === CZYNNOSC.pracuje && (B.czas * 7 + i) % 1 < 0.6) { const u = x + Math.cos(_g[2]) * r * 1.6, v = y + Math.sin(_g[2]) * r * 1.6; iskry.moveTo(u + r * 0.7, v); iskry.arc(u, v, r * 0.7, 0, 7); }
  }
  for (const [barwa, p] of wg) { c.fillStyle = barwa; c.fill(p); }
  c.fillStyle = '#e8f6ff'; c.fill(iskry);
}
/** Latający nad miastem: cień na ziemi, kadłub i cztery gondole. */
function rysujLoty(A, B, f) {
  const z = kam.z, sk = Math.max(1, 9 / z / 5.5);
  for (const cien of [true, false]) for (let i = 0; i < B.n; i++) {
    if (B.gdzie[i] !== POWIETRZE || !miedzy(A, B, f, i)) continue;
    const [x, y, k, h] = _g, d = cien ? h * 0.35 : 0;
    if (!wKadrze(x, y)) continue;
    naPojazd(x + d, y - d, Math.cos(k), Math.sin(k)); c.scale(sk, sk);
    c.fillStyle = cien ? 'rgba(0,0,0,.35)' : '#2a2f36';
    for (const u of [1.5, -1.6]) for (const v of [2, -2]) { c.beginPath(); c.arc(u, v, 0.85, 0, 7); c.fill(); }
    c.fillStyle = cien ? 'rgba(0,0,0,.35)' : BARWY_CELU[B.cel[i]]; c.beginPath(); c.roundRect(-2.8, -1.05, 5.6, 2.1, 1); c.fill();
    if (!cien && z > 2) { c.fillStyle = 'rgba(12,18,26,.8)'; c.beginPath(); c.roundRect(-0.2, -0.75, 1.9, 1.5, 0.6); c.fill(); }
  }
}
// ------------------------------------------------------------------------------------------------ pożary

const _los = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };
/** Bryła budynku, w którym się pali (z tego samego spisu, z którego rysują się domy). */
const brylaOgnia = (o) => { const m = S.miasto.poMiejscu || (S.miasto.poMiejscu = new Map(S.miasto.bryly.map((b) => [`${Math.round(b[0])} ${Math.round(b[1])}`, b]))); return m.get(`${Math.round(o.x)} ${Math.round(o.y)}`) || [o.x, o.y, 0, o.r * 2, o.r * 2]; };
/** Osmalone dachy pod autami i ludźmi. */
function rysujSpalone(B) {
  for (const o of B.ogien) { const [x, y, k, dl, gl] = brylaOgnia(o); c.save(); c.translate(x, y); c.rotate(k); c.fillStyle = `rgba(16,11,8,${o.ruina ? 0.86 : 0.2 + 0.6 * o.spalone})`; c.fillRect(-dl / 2, -gl / 2, dl, gl); c.restore(); }
}
/** Ogień, dym i woda z wozów, na samym wierzchu. */
function rysujOgien(B) {
  const T = B.czas;
  for (const o of B.ogien) {
    if (!(o.sila > 0) || !wKadrze(o.x, o.y)) continue;
    const [x, y, k, dl, gl] = brylaOgnia(o), ile = Math.min(26, 4 + Math.round((dl * gl) / 90)), cs = Math.cos(k), sn = Math.sin(k);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ile; i++) {
      const u = (_los(i, 1) - 0.5) * dl * 0.86, v = (_los(i, 2) - 0.5) * gl * 0.86, m = o.sila * (0.55 + 0.45 * Math.sin(T * (5 + 4 * _los(i, 3)) + i * 2.1)); if (m < 0.06 || _los(i, 4) > 0.25 + o.sila) continue;
      const px = x + u * cs - v * sn, py = y + u * sn + v * cs, r = Math.max(2, (3 + 8 * o.sila) * (0.7 + 0.5 * _los(i, 5))), g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(255,226,140,${0.85 * m})`); g.addColorStop(0.35, `rgba(255,128,30,${0.6 * m})`); g.addColorStop(1, 'rgba(160,20,0,0)'); c.fillStyle = g; c.fillRect(px - r, py - r, 2 * r, 2 * r);
    }
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 9; i++) { const f = (T * 0.09 + i / 9) % 1, r = (4 + 16 * f) * (0.6 + o.sila); c.fillStyle = `rgba(38,36,38,${0.34 * o.sila * (1 - f)})`; c.beginPath(); c.arc(x + 10 * f * _los(i, 7) + 22 * f, y + 60 * f * (0.6 + 0.6 * o.sila), r, 0, 7); c.fill(); }
  }
  c.lineCap = 'round';
  for (const [ax, ay, bx, by] of B.woda) {
    // strumień dosięga najbliższej części budynku i rozbija się na nim
    const d = Math.hypot(bx - ax, by - ay) || 1, l = Math.min(d, 26), kx = ax + ((bx - ax) / d) * l, ky = ay + ((by - ay) / d) * l;
    c.strokeStyle = 'rgba(214,238,255,.85)'; c.lineWidth = Math.max(0.35, 1.6 / kam.z); c.setLineDash([2.2, 0.9]); c.lineDashOffset = -T * 26; c.beginPath(); c.moveTo(ax, ay); c.lineTo(kx, ky); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 5; i++) { const f = (T * 1.4 + i / 5) % 1; c.fillStyle = `rgba(226,240,250,${0.5 * (1 - f)})`; c.beginPath(); c.arc(kx + (_los(i, 8) - 0.5) * 6 * f, ky + (_los(i, 9) - 0.5) * 6 * f, 0.8 + 2.8 * f, 0, 7); c.fill(); }
  }
}
/** Trasa wybranego auta albo pieszego — pod autami. */
function rysujTrase() {
  const v = S.wybor;
  if (!v) return;
  if (v.rodzaj === 'agent' && v.opis) {
    const Z = S.rys.siec;
    c.strokeStyle = '#ffffff'; c.globalAlpha = 0.8; c.lineWidth = Math.max(1.6, 3.5 / kam.z); c.lineCap = c.lineJoin = 'round'; c.beginPath();
    let pierwszy = true;
    const T = v.opis.trasa, kier = (i, k) => { const dx = Z.pkt[(i + k) * 3] - Z.pkt[i * 3], dy = Z.pkt[(i + k) * 3 + 1] - Z.pkt[i * 3 + 1], l = Math.hypot(dx, dy) || 1; return [(dx / l) * k, (dy / l) * k]; };
    let kon0 = -1;
    const punkt = (x, y) => { if (pierwszy) c.moveTo(x, y); else c.lineTo(x, y); pierwszy = false; };
    /** Skręt na skrzyżowaniu: łuk styczny do końca jednej ulicy i początku drugiej. */
    const skret = (i, j) => {
      const [ux, uy] = kier(i, -1), [wx, wy] = kier(j, 1), dx = Z.pkt[j * 3] - Z.pkt[i * 3], dy = Z.pkt[j * 3 + 1] - Z.pkt[i * 3 + 1], w = ux * wy - uy * wx;
      if (Math.abs(w) < 0.2) return;
      const s = (dx * wy - dy * wx) / w; if (s > 0 && s < 80) c.quadraticCurveTo(Z.pkt[i * 3] + ux * s, Z.pkt[i * 3 + 1] + uy * s, Z.pkt[j * 3], Z.pkt[j * 3 + 1]);
    };
    if (v.x !== undefined) punkt(v.x, v.y);
    const wew = (l) => { for (let i = 0; i < (l?.length || 0); i += 2) punkt(l[i], l[i + 1]); };
    wew(v.opis.przed);
    T.forEach((a, nr) => {
      const L = Z.luki[a]; if (!L) return;
      const e = L.pas0 + (L.n >> 1), od = nr === 0 ? v.opis.trasaOd : -1, kon = nr === T.length - 1 ? v.opis.trasaDo : Infinity;
      if (kon0 >= 0 && !pierwszy) skret(kon0, Z.p0[e]);
      kon0 = Z.p0[e + 1] - 1;
      for (let q = Z.p0[e]; q < Z.p0[e + 1]; q++) {
        const s = Z.kum[q]; if (s < od) { if (q + 1 < Z.p0[e + 1] && Z.kum[q + 1] > od) { const f = (od - s) / (Z.kum[q + 1] - s); punkt(Z.pkt[q * 3] + (Z.pkt[q * 3 + 3] - Z.pkt[q * 3]) * f, Z.pkt[q * 3 + 1] + (Z.pkt[q * 3 + 4] - Z.pkt[q * 3 + 1]) * f); } continue; }
        if (s > kon) { const f = q > Z.p0[e] ? (kon - Z.kum[q - 1]) / (s - Z.kum[q - 1] || 1) : 0; if (f > 0) punkt(Z.pkt[q * 3 - 3] + (Z.pkt[q * 3] - Z.pkt[q * 3 - 3]) * f, Z.pkt[q * 3 - 2] + (Z.pkt[q * 3 + 1] - Z.pkt[q * 3 - 2]) * f); break; }
        punkt(Z.pkt[q * 3], Z.pkt[q * 3 + 1]);
      }
    });
    if (v.opis.po) wew(v.opis.po); else if (v.opis.jak === 'jedzie' && v.opis.dokad && T.length && v.opis.trasaDo < 1e8) punkt(v.opis.dokad.x, v.opis.dokad.y);
    c.stroke(); c.globalAlpha = 1;
    const d = v.opis.dokad; if (d) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(d.x, d.y, 7 / kam.z, 0, 7); c.fill(); c.fillStyle = '#1b1b1b'; c.beginPath(); c.arc(d.x, d.y, 3.5 / kam.z, 0, 7); c.fill(); }
  }
}
/** Wybrany budynek, droga albo kółko wokół auta — na wierzchu. */
function rysujWybor() {
  const v = S.wybor;
  if (!v) return;
  if (v.rodzaj === 'budynek' && v.opis) {
    c.lineCap = 'round';
    for (const p of v.opis.pary) { c.strokeStyle = CELE[v.opis.mieszkan > 0 ? 'praca' : 'dom'][1]; c.globalAlpha = 0.55; c.lineWidth = Math.max(1, Math.min(9, 1 + p.osob / 8)) / kam.z; c.beginPath(); c.moveTo(v.opis.x, v.opis.y); c.lineTo(p.x, p.y); c.stroke(); }
    c.globalAlpha = 1;
  }
  if (v.rodzaj === 'droga') { const Z = S.rys.siec, d = Z.odcinki[v.odc]; if (d) { c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, 3 / kam.z); c.setLineDash([12 / kam.z, 8 / kam.z]); c.beginPath(); d.wez.forEach((n, i) => { const W = Z.stan.wezly[n]; if (i) c.lineTo(W.x, W.y); else c.moveTo(W.x, W.y); }); c.stroke(); c.setLineDash([]); } }
  if (v.x !== undefined) { c.strokeStyle = '#fff'; c.lineWidth = 2.2 / kam.z; c.beginPath(); c.arc(v.x, v.y, Math.max(4.5, 11 / kam.z), 0, 7); c.stroke(); }
}

function klatka(t) {
  requestAnimationFrame(klatka);
  if (!S.rys || !S.klatki.length || S.film) return;
  const dt = Math.min(0.1, (t - (S.t || t)) / 1000); S.t = t;
  // czas obrazu idzie równo, o krok za najnowszą migawką
  const K = S.klatki, ost = K[K.length - 1].czas, v = S.predkosc;
  S.tRys = Math.min(ost, Math.max(ost - 0.35 * Math.max(1, v), S.tRys + dt * v));
  if (S.tRys < ost - 0.12 * Math.max(1, v)) S.tRys += dt * v * 0.1;
  rysuj(dt);
}
/** Część doby 0…1 w chwili `t` według zegara miasta. */
const poraDoby = (t) => (((t - S.polnoc) / AGENCI.doba) % 1 + 1) % 1;
/** Obraz w chwili `S.tRys` czasu gry; `dt` — sekundy od poprzedniego (płynna kamera). */
function rysuj(dt) {
  const t0 = performance.now(), K = S.klatki;
  let i = K.length - 1;
  while (i > 0 && K[i - 1].czas > S.tRys) i--;
  const B = K[i], A = K[Math.max(0, i - 1)], f = B.czas > A.czas ? Math.max(0, Math.min(1, (S.tRys - A.czas) / (B.czas - A.czas))) : 1;
  if (S.sledz && S.wybor?.x !== undefined) { kam.x += (S.wybor.x - kam.x) * Math.min(1, dt * 6); kam.y += (S.wybor.y - kam.y) * Math.min(1, dt * 6); }
  const n = noc(poraDoby(S.tRys));
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#2f3b31'; c.fillRect(0, 0, cv.width, cv.height);
  ukladMapy();
  const [tunel, grunt, most] = S.rys.warstwy;
  if (S.miasto.nazwa === 'mosty') { c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#8f8a6b'; c.lineWidth = 176; c.stroke(RZEKA); c.strokeStyle = '#2f5f7d'; c.lineWidth = 158; c.stroke(RZEKA); }
  rysujOsiedla(); drogiWarstwy(grunt);
  const cyt = S.miasto.cytadela; c.fillStyle = '#6d7480'; c.fillRect(cyt.x - cyt.bok / 2, cyt.y - cyt.bok / 2, cyt.bok, cyt.bok); c.fillStyle = '#8b93a1'; c.beginPath(); c.arc(cyt.x, cyt.y, 62, 0, 7); c.fill();
  rysujTrase();
  rysujAuta(A, B, f, -99, 99, n, false, true); ukladMapy();
  for (const [typ, g] of S.bryly) { const [a, b] = BARWY_BRYL[typ] || ['#96564f', '#b36d64']; c.fillStyle = a; c.fill(g.dol); c.fillStyle = b; c.fill(g.dach); }
  if (B.ogien.length) rysujSpalone(B);
  drogiWarstwy(tunel, true);
  if (S.korki) rysujKorki(false);
  if (S.zamkniete.length) { c.strokeStyle = '#ff5b52'; c.lineWidth = Math.max(2, 4 / kam.z); c.setLineDash([14 / kam.z, 9 / kam.z]); c.beginPath(); for (const q of S.zamkniete) for (const [ax, ay, bx, by] of q.odc || []) { c.moveTo(ax, ay); c.lineTo(bx, by); } c.stroke(); c.setLineDash([]); }
  rysujAuta(A, B, f, -99, -0.6, n, true); ukladMapy();
  if (kam.z > 0.7) rysujSwiatla(B.swiatla);
  rysujPieszych(A, B, f); ukladMapy();
  if (S.slady) rysujSlady(B);
  rysujAuta(A, B, f, -0.6, 2.2, n, false); ukladMapy();
  drogiWarstwy(most); if (S.korki) rysujKorki(true);
  rysujAuta(A, B, f, 2.2, 99, n, false);
  rysujLoty(A, B, f);
  if (n > 0) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(6,10,26,${0.52 * n})`; c.fillRect(0, 0, cv.width, cv.height); rysujSwiatlaAut(n); }
  rysujSygnaly(A, B, f);
  ukladMapy(); if (B.ogien.length) rysujOgien(B);
  rysujWybor();
  if (S.tytul) rysujPodpisy();
  S.msRys += (performance.now() - t0 - S.msRys) * 0.05;
}
/** Podpisy na obrazie filmu (`S.tytul`): miasto i godzina w rogu, przy wybranym aucie kto to i dokąd jedzie. */
function rysujPodpisy() {
  const k = cv.height / 720, r = S.liczby?.ruch, h = poraDoby(S.tRys) * 24, godz = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = 'alphabetic';
  const ramka = (x, y, linie, sz) => {
    c.font = '600 19px "Segoe UI", sans-serif'; let s = c.measureText(linie[0]).width; c.font = '15px "Segoe UI", sans-serif'; for (const l of linie.slice(1)) s = Math.max(s, c.measureText(l).width);
    if (sz) { x = Math.max(12, Math.min(cv.width / k - s - 40, x)); y = Math.max(12, Math.min(708 - linie.length * 22 - 16, y)); }
    c.fillStyle = 'rgba(20,25,31,.9)'; c.beginPath(); c.roundRect(x, y, s + 28, linie.length * 22 + 14, 9); c.fill();
    linie.forEach((l, i) => { c.font = i ? '15px "Segoe UI", sans-serif' : '600 19px "Segoe UI", sans-serif'; c.fillStyle = i ? '#c3cdd6' : '#ffffff'; c.fillText(l, x + 14, y + 25 + i * 22); });
  };
  ramka(18, 18, [S.tytul, `godzina ${godz}`, ...(r ? [`auta na drogach: ${liczba(r.auta)}, piesi: ${liczba(r.piesi)}`] : [])]);
  const v = S.wybor, o = v?.opis;
  if (o?.kto && v.x !== undefined) ramka((cv.width / 2 + (v.x - kam.x) * kam.z * dpr) / k + 26, (cv.height / 2 - (v.y - kam.y) * kam.z * dpr) / k - 96, [o.kto + (o.razem.length && o.grupa !== 'sluzby' && o.grupa !== 'roboty' ? ` i ${o.razem[0]}` : ''), `${o.skad.nazwa} → ${o.dokad.nazwa}, ${o.poCo}`, `zostało ${czasT(o.zostalo)}`], true);
}
/** NAGRANIE klatka po klatce: czas gry idzie o `dt` s, a obraz czeka na wątek miasta, więc film nie zależy od tego, jak szybki jest komputer. */
let czekaNaRuch = null;
async function krokFilmu(dt, dtKamery = dt) {
  if (!S.film) { S.film = true; ustawPredkosc(0); await new Promise((r) => setTimeout(r, 120)); S.tRys = S.klatki[S.klatki.length - 1].czas; }
  const cel = S.tRys + dt;
  while (S.klatki[S.klatki.length - 1].czas < cel - 1e-6) { const p = new Promise((r) => { czekaNaRuch = r; }); w.postMessage({ co: 'krok' }); await p; }
  S.tRys = cel; rysuj(dtKamery);
}

// ------------------------------------------------------------------------------------------------ panel

const liczba = (v) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '), czasT = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, przec = (v, m = 1) => v.toFixed(m).replace('.', ',');
const odmiana = (n, a, b, d) => { const q = n % 10, s = n % 100; return n === 1 ? a : q >= 2 && q <= 4 && (s < 12 || s > 14) ? b : d; };
function guziki(id, lista, klik) { const g = $(id); g.replaceChildren(...lista.map(([tekst, wart]) => { const b = document.createElement('button'); b.textContent = tekst; b.dataset.w = wart; b.onclick = () => klik(wart, b); return b; })); return g; }
const zaznacz = (id, wart) => { for (const b of $(id).children) b.classList.toggle('wl', b.dataset.w === String(wart)); };
const nazwaPory = (d) => (d < 0.2 || d > 0.92 ? 'noc' : d < 0.42 ? 'ludzie jadą do pracy' : d < 0.6 ? 'środek dnia' : d < 0.84 ? 'powroty do domu' : 'wieczór');

function pokazLiczby(l) {
  S.liczby = l;
  const r = l.ruch, h = r.doba * 24;
  let korek = 1; S.rys?.siec.odcinki.forEach((d, i) => { if (d.L > 120) korek = Math.max(korek, l.obciazenie[i * 2] || 0, l.obciazenie[i * 2 + 1] || 0); });
  $('s-godzina').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; $('s-pora').textContent = `dzień ${l.dzien}, ${nazwaPory(r.doba)}`;
  const W = [['Pracujący w domu', liczba(r.wDomu)], ['W pracy', liczba(r.wPracy)], ['Auta na drogach', liczba(r.auta)], ['Osoby w autach', liczba(r.osobWAutach)], ['Piesi', liczba(r.piesi)], ...(r.roboty || r.loty ? [['Roboty w pracy', liczba(r.roboty)], ['W powietrzu', liczba(r.loty)]] : []), ...(l.sluzby ? [['Służby w terenie', liczba(r.sluzby)], ['Karetka dojeżdża w', l.sluzby.szpital ? `${przec(l.sluzby.szpital)} min` : '—']] : []), ...(l.zapas === null ? [] : [['Zapas w sklepach', `${Math.round(l.zapas * 100)}%`]]), ['Auta stojące', liczba(r.stoi)], ['Średni dojazd', `${przec(l.dojazd)} min`], ['Zadowolenie', l.zadowolenie ?? '—'], ['Największy korek', korek < 1.4 ? 'brak' : `${przec(korek)}× dłużej`], ['Obliczenia ruchu', `${przec(l.msKroku, 2)} ms na krok`]];
  $('liczby').replaceChildren(...W.flatMap(([a, b]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; return [x, y]; }));
  $('uwaga').hidden = !l.zamkniete; if (l.zamkniete) $('uwaga').textContent = `${l.zamkniete === 1 ? 'Zamknięta droga: 1' : `Zamknięte drogi: ${l.zamkniete}`}. Kliknij ją jeszcze raz, żeby otworzyć.`;
}
function legenda() {
  const K = S.klatki[S.klatki.length - 1];
  if (!K) return;
  const n = new Array(CELE_KOLEJNO.length).fill(0), r = {};
  for (let i = 0; i < K.n; i++) if (K.klasa[i] && !K.ukryty[i]) if (K.rodzaj[i]) r[K.rodzaj[i]] = (r[K.rodzaj[i]] || 0) + 1; else n[K.cel[i]]++;
  $('legenda').innerHTML = CELE_KOLEJNO.map((k, i) => (n[i] || i < 4 ? `<div><i style="background:${CELE[k][1]}"></i>${CELE[k][0]}<b>${n[i]}</b></div>` : '')).join('') + Object.keys(r).filter((k) => !rzecz(+k)).map((k) => `<div><i style="background:${BARWY_ROBOTOW[k]}"></i>${ROBOTY[k].nazwa}<b>${r[k]}</b></div>`).join('') + '<hr>' + [['domy', 'mieszkaniowa'], ['sklepy', 'handlowa'], ['biura', 'biurowa'], ['fabryki', 'przemyslowa'], ...(S.bryly.has?.('rezydencja') ? [['rezydencje', 'rezydencja']] : [])].map(([t, k]) => `<div><i class="dom" style="background:${BARWY_BRYL[k][1]}"></i>${t}</div>`).join('');
}
setInterval(legenda, 700);

function karta() {
  const v = S.wybor, k = $('karta');
  if (!v || (v.rodzaj !== 'droga' && !v.opis)) { k.hidden = true; return; }
  const el = (t, tekst, kl) => { const e = document.createElement(t); if (tekst !== undefined) e.textContent = tekst; if (kl) e.className = kl; return e; }, x = el('button', '×', 'zamknij'); x.title = 'Zamknij'; x.onclick = () => wybierz(null);
  const wiersze = (l) => { const d = el('dl'); for (const [a, b] of l) d.append(el('dt', a), el('dd', b)); return d; };
  const miejsce = (b) => (b ? `${b.nazwa || NAZWY_TYPU[b.typ] || b.typ}` : '—'), tresc = [x];
  if (v.rodzaj === 'agent') {
    const o = v.opis, T = el('div', undefined, 'trasa');
    tresc.push(el('h2', o.kto));
    if (o.robi) tresc.push(el('p', `${o.robi}.`));
    if (o.sygnal && !o.naMiejscu) tresc.push(el('p', 'Na sygnale. Auta robią mu miejsce.', 'cichy'));
    if (o.grupa !== 'ludzie' && !o.robi) tresc.push(el('p', NAZWY_GRUP[o.grupa][0].toUpperCase() + NAZWY_GRUP[o.grupa].slice(1), 'cichy'));
    if (o.razem?.length) tresc.push(el('p', o.grupa === 'sluzby' ? `Załoga: ${o.razem.join(', ')}.` : o.osob > 4 ? `Na mapie to jeden znak, a naprawdę osób jest ${o.osob}.` : `Razem z: ${o.razem.join(', ')}.`, 'cichy'));
    for (const [a, b] of o.jak === 'placem' ? [['Gdzie', `${miejsce(o.skad)}, plac`]] : [['Skąd', miejsce(o.skad)], ['Dokąd', miejsce(o.dokad)], ['Po co', o.poCo]]) T.append(el('span', a), el('span', b));
    tresc.push(T, o.jak === 'stoi' ? wiersze([['Od wyjazdu', czasT(o.jedzie)]]) : o.jak === 'placem' ? wiersze([['Prędkość', o.v ? `${o.v} km/h` : 'stoi']]) : wiersze([['W drodze', czasT(o.jedzie)], ['Zostało', czasT(o.zostalo)], ...(o.jak === 'jedzie' ? [['Spóźnienie przez ruch', o.spoznienie < 5 ? 'brak' : czasT(o.spoznienie)], ['Prędkość', o.v < 2 ? (o.stoi > 2 ? `stoi ${o.stoi} s` : 'stoi') : `${o.v} km/h`]] : [[o.jak === 'leci' ? 'Do przelotu' : 'Do przejścia', `${liczba(o.metrow)} m`], ['Prędkość', `${o.v} km/h`]])]));
    const s = el('button', S.sledz ? 'Nie śledź' : 'Śledź kamerą', S.sledz ? 'wl' : ''); s.onclick = () => { S.sledz = !S.sledz; karta(); }; tresc.push(s);
  } else if (v.rodzaj === 'budynek') {
    const o = v.opis, g = o.gdzie; tresc.push(el('h2', NAZWY_BUDOWLI[o.kl] || NAZWY_TYPU[o.typ] || o.typ));
    if (o.mieszkan > 0) tresc.push(wiersze([['Mieszkańcy', `${liczba(o.mieszka)} z ${liczba(o.mieszkan)}`], ['Zadowolenie', o.zadowolenie], ['Średni dojazd', o.minuty === null ? '—' : `${przec(o.minuty)} min`]])); else tresc.push(wiersze([['Pracuje', `${liczba(o.pracuje)} z ${liczba(o.etaty)}`], ...(o.roboty ? [['Roboty', liczba(o.roboty)]] : []), ...(o.zapas >= 0 ? [['Zapas towaru', o.zapas > 0 ? `${Math.round(o.zapas * 100)}%` : 'pusto']] : []), ...(o.wozy ? [['Wozy w terenie', liczba(o.wozy)]] : [])]));
    if (g.dom + g.praca + g.doPracy + g.doDomu) tresc.push(el('p', o.mieszkan > 0 ? 'Pracujący z tego domu są teraz:' : 'Załoga jest teraz:', 'cichy'), wiersze([['w domu', liczba(g.dom)], ['w drodze do pracy', liczba(g.doPracy)], ['w pracy', liczba(g.praca)], ['w drodze do domu', liczba(g.doDomu)]]));
    const O = o.ogien;
    if (O) tresc.push(el('p', O.plonie ? `Pali się: ${Math.round(O.sila * 100)}% siły, spłonęło ${Math.round(O.spalone * 100)}%. Wozy: ${O.wozy} gasi, ${O.wDrodze} w drodze.` : O.ruina ? (O.faza === 'odbudowa' ? 'Drukarki odbudowują budynek.' : 'Ruina czeka na sprzątanie.') : 'Naprawa po pożarze.'));
    else if (o.typ !== 'cytadela') { const z = el('button', 'Podpal'); z.onclick = () => w.postMessage({ co: 'podpal', nr: o.nr }); tresc.push(z); }
    if (o.osoby.length) tresc.push(el('p', `Między innymi: ${o.osoby.join(', ')}.`, 'cichy'));
  } else {
    const Z = S.rys.siec, d = Z.odcinki[v.odc]; if (!d) { k.hidden = true; return; }
    const o = S.liczby?.obciazenie, r = o ? Math.max(o[v.odc * 2], o[v.odc * 2 + 1]) : 1;
    tresc.push(el('h2', d.rondo ? 'Rondo' : NAZWY_DROG[d.klasa] || d.klasa), wiersze([['Długość', `${liczba(d.L)} m`], ['Przejazd', r < 1.15 ? 'bez korka' : `${przec(r)}× dłużej`]]));
    const b = el('button', 'Zamknij drogę'); b.onclick = () => { w.postMessage({ co: 'droga', x: v.px, y: v.py }); wybierz(null); }; tresc.push(b);
  }
  k.replaceChildren(...tresc); k.hidden = false;
}

// ------------------------------------------------------------------------------------------------ wybór i mysz

function wybierz(v) {
  S.wybor = v; if (v?.rodzaj !== 'agent') S.sledz = false;
  w.postMessage(v?.rodzaj === 'budynek' ? { co: 'budynek', nr: v.nr } : { co: 'kto', nr: v?.rodzaj === 'agent' ? v.nr : 0 });
  karta();
}
/** Co leży pod punktem mapy. */
function pod(x, y) {
  const K = S.klatki[S.klatki.length - 1], z = kam.z;
  if (!K) return null;
  // najpierw to, co jedzie i leci, potem piesi
  let v = null;
  for (const pieszo of [false, true]) {
    let naj = pieszo ? Math.max(1.5, 8 / z) : Math.max(4, 11 / z);
    if (v || (pieszo && z < 0.35)) break;
    for (let i = 0; i < K.n; i++) { if (!K.klasa[i] || K.ukryty[i] || (K.gdzie[i] === CHODNIK) !== pieszo) continue; const d = Math.hypot(K.teraz[i * POLA] - x, K.teraz[i * POLA + 1] - y); if (d < naj) { naj = d; v = { rodzaj: 'agent', nr: K.numer[i] }; } }
  }
  if (v) return v;
  for (const q of S.zamkniete) for (const [ax, ay, bx, by] of q.odc || []) if (odOdcinka(x, y, ax, ay, bx, by) < Math.max(10, 9 / z)) return { rodzaj: 'zamknieta', px: x, py: y };
  const Z = S.rys.siec;
  for (let nr = 0; nr < Z.odcinki.length; nr++) { const d = Z.odcinki[nr], g = krawedzJezdni(PRZEKROJE[d.klasa]) + 1; for (let i = 1; i < d.wez.length; i++) { const A = Z.stan.wezly[d.wez[i - 1]], B = Z.stan.wezly[d.wez[i]]; if (odOdcinka(x, y, A.x, A.y, B.x, B.y) < Math.max(g, 6 / z)) return { rodzaj: 'droga', odc: nr, px: x, py: y }; } }
  for (const [bx, by, k, dl, gl, , nr] of S.miasto.bryly) { const dx = x - bx, dy = y - by, u = dx * Math.cos(k) + dy * Math.sin(k), t = -dx * Math.sin(k) + dy * Math.cos(k); if (Math.abs(u) < dl / 2 && Math.abs(t) < gl / 2 && nr !== undefined) return { rodzaj: 'budynek', nr }; }
  const cyt = S.miasto.cytadela; return Math.max(Math.abs(x - cyt.x), Math.abs(y - cyt.y)) < cyt.bok / 2 ? { rodzaj: 'budynek', nr: 0 } : null;
}
const odOdcinka = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y); };

let mysz = null;
cv.addEventListener('pointerdown', (e) => { mysz = { x: e.clientX, y: e.clientY, kx: kam.x, ky: kam.y, ruch: false }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  if (!mysz) { if (S.rys) cv.classList.toggle('trafiony', !!pod(...naSwiat(e.clientX, e.clientY))); return; }
  const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y;
  if (!mysz.ruch && Math.hypot(dx, dy) < 5) return;
  mysz.ruch = true; S.sledz = false; cv.classList.add('ciagnie'); kam.x = mysz.kx - dx / kam.z; kam.y = mysz.ky + dy / kam.z;
});
cv.addEventListener('pointerup', (e) => { const m = mysz; mysz = null; cv.classList.remove('ciagnie'); if (!m || m.ruch || !S.rys) return; const v = pod(...naSwiat(e.clientX, e.clientY)); if (v?.rodzaj === 'zamknieta') { w.postMessage({ co: 'droga', x: v.px, y: v.py }); wybierz(null); } else wybierz(v); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = naSwiat(e.clientX, e.clientY); kam.z = Math.max(0.08, Math.min(14, kam.z * Math.exp(-e.deltaY * 0.0014))); const [x1, y1] = naSwiat(e.clientX, e.clientY); if (!S.sledz) { kam.x += x - x1; kam.y += y - y1; } }, { passive: false });
addEventListener('keydown', (e) => { if (e.key === 'Escape') wybierz(null); else if (e.key === ' ') { e.preventDefault(); ustawPredkosc(S.predkosc ? 0 : 1); } });
addEventListener('resize', rozmiar);

// ------------------------------------------------------------------------------------------------ rozmowa z wątkiem

const odbierz = {
  miasto(d) {
    S.miasto = d; S.zamkniete = []; S.rys = geometria(d.drogi); S.bryly = brylyDoRysunku(d.bryly); S.osiedla = drogiOsiedli(d.osiedla); S.klatki = []; S.tRys = 0; S.wybor = null; karta();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const n of d.drogi.wezly) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    const k = Q.get('kadr'); if (k) [kam.x, kam.y, kam.z] = k.split(',').map(Number); else { const lewy = innerWidth > 900 ? 320 : 0; kam.z = Math.min((innerWidth - lewy) / (x1 - x0 + 300), innerHeight / (y1 - y0 + 420)); kam.x = (x0 + x1) / 2 - lewy / 2 / kam.z; kam.y = (y0 + y1) / 2; }
    $('kurtyna').hidden = true; zaznacz('g-miasto', d.nazwa); ustawPredkosc(S.predkosc);
  },
  drogi(d) { S.zamkniete = d.zamkniete; S.rys = geometria(d.drogi); },
  ruch(d) { S.polnoc = d.polnoc; S.klatki.push(d); if (S.klatki.length > 8) S.klatki.shift(); if (S.klatki.length === 1 || (!S.film && d.czas - S.tRys > 5)) S.tRys = d.czas; if (czekaNaRuch) { const r = czekaNaRuch; czekaNaRuch = null; r(); } },
  liczby: pokazLiczby,
  opis(d) { if (S.wybor?.rodzaj === 'agent' && S.wybor.nr === d.nr) { if (d.opis) { S.wybor.opis = d.opis; karta(); } else wybierz(null); } },
  opisBudynku(d) { if (S.wybor?.rodzaj === 'budynek') { if (d.opis) { S.wybor.opis = d.opis; S.wybor.x = d.opis.x; S.wybor.y = d.opis.y; karta(); } else wybierz(null); } },
  blad(d) { S.blad = d.tekst; console.error(d.tekst); $('uwaga').hidden = false; $('uwaga').textContent = d.tekst.split('\n')[0]; }
};
w.onmessage = ({ data }) => odbierz[data.co](data);
w.onerror = (e) => odbierz.blad({ tekst: e.message || 'wątek miasta nie działa' });

function ustawPredkosc(v) { S.predkosc = v; w.postMessage({ co: 'predkosc', v }); zaznacz('czas', v); }
function wczytaj(nazwa, od) { $('kurtyna').hidden = false; S.rys = null; w.postMessage({ co: 'miasto', nazwa, ludzi: MIASTA.find((m) => m[0] === nazwa)[2], od }); }
guziki('g-miasto', MIASTA.map(([n, t]) => [t, n]), (n) => wczytaj(n, 0.29));
guziki('g-pora', PORY, (p) => { w.postMessage({ co: 'przewin', t: p * AGENCI.doba }); });
const widok = $('g-widok'), bk = document.createElement('button'); bk.textContent = 'Pokaż korki'; bk.onclick = () => { S.korki = !S.korki; bk.classList.toggle('wl', S.korki); }; widok.append(bk);
const bs = document.createElement('button'); bs.textContent = 'Ślady kół'; bs.title = 'Z bliska: przednie koła pomarańczowe, tylne niebieskie'; bs.onclick = () => { S.slady = !S.slady; slady.clear(); bs.classList.toggle('wl', S.slady); }; widok.append(bs);
guziki('czas', [['Pauza', 0], ['1×', 1], ['3×', 3], ['10×', 10]], (v) => ustawPredkosc(+v));
if (Q.has('czysto')) document.body.classList.add('czysto');
if (Q.has('korki')) bk.click();
if (Q.has('predkosc')) S.predkosc = +Q.get('predkosc');
rozmiar(); wczytaj(MIASTA.some((m) => m[0] === Q.get('miasto')) ? Q.get('miasto') : 'srednie', +(Q.get('pora') || 0.29)); requestAnimationFrame(klatka);

/** Dla narzędzi zrzutów i testu w przeglądarce. */
window.__agenci = { S, kam, get gotowe() { return !!S.rys && S.klatki.length > 1 && !!S.liczby; }, get blad() { return S.blad; }, kadr: (x, y, z) => { kam.x = x; kam.y = y; kam.z = z; }, predkosc: ustawPredkosc, przewin: (p) => w.postMessage({ co: 'przewin', t: p * AGENCI.doba }), droga: (x, y) => w.postMessage({ co: 'droga', x, y }), wybierz, pod, wczytaj, krokFilmu, korki: (v) => { if (S.korki !== v) bk.click(); } };
