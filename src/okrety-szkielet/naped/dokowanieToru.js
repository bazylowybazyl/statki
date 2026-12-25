// DOKOWANIE NA PLATFORMIE TORU (moduł czysty rdzenia): zamówienie, naprowadzenie okrętu nad miejsce w wyrzutni, zejście na platformę
// i rezygnacja. Kolejkę liczy `kolejkaToru.js`, jazdę i zasilanie `tor.js`, który woła stąd `krokDokowania`, dopóki `t.stan` jest pusty.
//
// Fazy zamówienia (`t.zam.faza`): 'kolejka' (gracz lata sam, platforma czeka na swoją kolej) → 'naprowadza' (stacja prowadzi okręt nad
// miejsce, platforma wjeżdża pod niego) → 'opada' → okręt leży na platformie, dalej stan toru 'czeka' z zamykaniem uchwytów. Rezygnacja
// na platformie: rozruch, uchwyty, 'unosi' i stery wracają.
//
// Położenie liczy się w osiach toru: droga `s` w stronę jazdy, odejście `y` od osi (kosmos +), wysokość `z`, kurs `psi` względem kierunku jazdy, pochylenie,
// przechył. Stacja (`t.st`, `stacjeToru.js`) mówi, gdzie jest miejsce postoju i w którą stronę ringu się jedzie (`zwrot`).
import { dojedz, prawoPrzejazdu } from './kolejkaToru.js';
import { StrazScian } from '../ring/straz.js';
import { zajetaSzyna } from './stacjeToru.js';

export const DOKOWANIE = Object.freeze({
  bok: 1450, pion: 1500,  // [m] strefa stacji wokół miejsca postoju: skąd można zamówić i gdzie czekać (jej długość podaje stacja)
  widok: 16000,           // [m] od tylu przed stacją pokazuje się panel
  nad: 420, nadMaly: 300, // [m] nad miejscem postoju okręt czeka na platformę
  os: 160, wysokosc: 130, // [m] tyle może się od niej różnić przy wlocie
  vS: 420, aS: 175, vY: 210, aY: 95, vZ: 150, aZ: 80,     // [m/s, m/s²]
  obrot: 14, aObrot: 9,   // [°/s, °/s²]
  opada: 5.5,             // [s] zejście znad miejsca postoju na platformę
  wygasa: 20              // [s] poza strefą zamówienie przepada
});

const DEG = Math.PI / 180, D = DOKOWANIE;
const plynnie = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
const zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Początek modelu okrętu i jego ustawienie w osiach toru → wy { s, y, z, psi, kat, fi }. */
export function miejsceOkretu(t, g, wy) {
  const r = g.model.ramaM, R = r.R, c = g.d.com, o = t.T.o;
  const x = r.o[0] - R[0] * c[0] - R[1] * c[1] - R[2] * c[2] - t.x, y = r.o[1] - R[3] * c[0] - R[4] * c[1] - R[5] * c[2] - t.y, a = Math.atan2(y, x);
  const S = t.st; let s = (o.kat - a) * o.r;
  s += o.obwod * Math.round((S.naRing(S.slot) - s) / o.obwod);
  wy.s = S.zRingu(s); wy.y = Math.sqrt(x * x + y * y) - o.r; wy.z = r.o[2] - R[6] * c[0] - R[7] * c[1] - R[8] * c[2] - t.z;
  wy.psi = zawin(Math.atan2(R[3], R[0]) - (a - S.zwrot * Math.PI / 2)); wy.kat = Math.asin(Math.max(-1, Math.min(1, R[6]))); wy.fi = Math.atan2(R[7], R[8]);
  return wy;
}

export const wStrefie = (t, m) => m.s > t.st.slot - t.st.przed && m.s < t.st.slot + t.st.za && Math.abs(m.y) < D.bok && Math.abs(m.z) < D.pion;

const odmowa = (powod) => ({ ok: false, powod });

/** Zamówienie platformy. `dane` { wojskowy, reputacja } — okręt i nastawienie Terra Novy. */
export function zamowPlatforme(sc, t, dane = t.klient) {
  const g = sc.gracz, K = t.st?.kol;
  if (!K) return odmowa('Tor nie ma stacji');
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (t.stan || t.zam) return odmowa('Platforma jest już zamówiona');
  if (sc.naped?.zajety()) return odmowa('Najpierw zakończ skok albo hipercruise');
  if (!wStrefie(t, miejsceOkretu(t, g, t.gdzie))) return odmowa(t.st.id === 'B' ? 'Podleć do stacji przy Koronie' : 'Podleć do stacji przy Bramie');
  const P = prawoPrzejazdu(t.klient = dane ?? {});
  if (!P.wolno) return odmowa('Terra Nova odmawia przejazdu');
  t.prawo = P; t.priorytet = P.naTorze;
  if (!zajetaSzyna(t)) K.zamow(P);      // inaczej platforma wyjedzie, gdy szyna się zwolni (`krokDokowania`)
  t.zam = { faza: 'kolejka', okret: g, poza: 0, czas: 0, od: null, p: { s: 0, vs: 0, y: 0, vy: 0, z: 0, vz: 0, psi: 0, vpsi: 0, kat: 0, vkat: 0, fi: 0, vfi: 0 } };
  return { ok: true, przede: K.miejsce(), czas: K.czasDoWolnej(), priorytet: P.priorytet };
}

/** Rezygnacja przed jazdą. Na platformie okręt najpierw się włącza (robi to `tor.js`), w powietrzu stery wracają od razu. */
export function rezygnujZPlatformy(sc, t) {
  if (t.stan === 'czeka' && t.trzyma && t.st && t.s === t.st.slot) { t.odpina = true; return { ok: true }; }
  if (!t.zam) return odmowa('Nie ma czego odwołać');
  if (t.zam.faza === 'unosi') return { ok: true };
  if (t.zam.faza === 'opada') { unies(sc, t); return { ok: true }; }
  if (t.zam.faza === 'naprowadza' && sc.ring) sc.naped?.zatrzymaj?.();
  zwolnijZamowienie(sc, t);
  return { ok: true };
}

export function zwolnijZamowienie(sc, t) {
  t.st?.kol.zwolnij();
  t.zam = null; t.prawo = null; t.prowadzi = false;
}

/** Okręt odchodzi z platformy w górę: z miejsca postoju albo ze środka zejścia, z prędkością, którą właśnie ma. */
export function unies(sc, t) {
  const g = sc.gracz, m = miejsceOkretu(t, g, t.gdzie), p = t.zam?.p ?? { s: 0, vs: 0, y: 0, vy: 0, z: 0, vz: 0, psi: 0, vpsi: 0, kat: 0, vkat: 0, fi: 0, vfi: 0 };
  t.st.kol.zwolnij(); t.prawo = null;
  p.s = m.s; p.y = m.y; p.z = m.z; p.psi = m.psi; p.kat = m.kat; p.fi = m.fi;
  t.zam = { faza: 'unosi', okret: g, poza: 0, czas: 0, od: null, p, wPowietrzu: t.zam?.wPowietrzu };
  t.prowadzi = true; t.zam.bylo = [p.s, p.y, p.z, p.psi];
}

/** Zaczyna prowadzenie z prawdziwego położenia i prędkości okrętu. */
function przejmij(sc, t) {
  const Z = t.zam, p = Z.p, g = sc.gracz, b = g.model.bodies[0], m = miejsceOkretu(t, g, t.gdzie), zw = t.st.zwrot, a = t.T.o.kat - t.st.naRing(m.s) / t.T.o.r, c = Math.cos(a), n = Math.sin(a);
  p.s = m.s; p.y = m.y; p.z = m.z; p.psi = m.psi; p.kat = m.kat; p.fi = m.fi;
  p.vs = zw * (b.vel.x * n - b.vel.y * c) * t.T.o.r / (t.T.o.r + m.y); p.vy = b.vel.x * c + b.vel.y * n; p.vz = b.vel.z;
  // obrót ciała rozłożony na kurs, pochylenie i przechył: okręt przejęty w beczce wyhamowuje ją, zamiast stanąć w jednym kroku
  const o = b.angVel, kurs = a - zw * Math.PI / 2 + m.psi, ck = Math.cos(kurs), sk = Math.sin(kurs), ckat = Math.max(.2, Math.cos(m.kat));
  p.vfi = (o.x * ck + o.y * sk) / ckat; p.vkat = o.x * sk - o.y * ck; p.vpsi = o.z - p.vfi * Math.sin(m.kat);
  Z.faza = 'naprowadza'; t.prowadzi = true; Z.bylo = [p.s, p.y, p.z, p.psi]; (t.straz ??= new StrazScian()).od();
}

/** Położenie z gotowej krzywej i prędkość, która z niego wynika (przejmuje ją rezygnacja w połowie zejścia). */
function ustaw(p, x, v, wart, dt) { p[v] = (wart - p[x]) / dt; p[x] = wart; }
/** Dziób wzdłuż toru, kadłub w poziomie. */
function prostuj(p, dt) {
  dojedz(p, 'psi', 'vpsi', 0, D.obrot * DEG, D.aObrot * DEG, dt, 1e-5);
  dojedz(p, 'kat', 'vkat', 0, D.obrot * DEG, D.aObrot * DEG, dt, 1e-5);
  dojedz(p, 'fi', 'vfi', 0, 4 * D.obrot * DEG, 6 * D.aObrot * DEG, dt, 1e-5); p.fi = zawin(p.fi);
}

const _osie = [['s', 'vs', 0, D.vS, D.aS, .02], ['y', 'vy', 0, D.vY, D.aY, .02], ['z', 'vz', 0, D.vZ, D.aZ, .02],
  ['psi', 'vpsi', 0, D.obrot * DEG, D.aObrot * DEG, 1e-5, true], ['kat', 'vkat', 0, D.obrot * DEG, D.aObrot * DEG, 1e-5, true], ['fi', 'vfi', 0, 4 * D.obrot * DEG, 6 * D.aObrot * DEG, 1e-5, true]];
const _tor = { t: null }, _Q = [0, 0, 0];
/** Miejsce w osiach toru → poza początku modelu. */
function naCel(p, c) { const t = _tor.t, S = t.st, a = t.T.o.kat - S.naRing(p.s) / t.T.o.r, r = t.T.o.r + p.y; c.x = t.x + r * Math.cos(a); c.y = t.y + r * Math.sin(a); c.z = t.z + p.z; c.kurs = a - S.zwrot * Math.PI / 2 + p.psi; c.kat = p.kat; c.przechyl = p.fi; }

/**
 * Cel naprowadzania: nad miejscem postoju, a dopóki okręt nie jest na osi toru albo jest pod szyną — przed jarzmami. Oś, która weszłaby w ścianę, czeka (`ring/straz.js`). Gdy czekają
 * wszystkie, okręt leci objazdem: na inną wysokość, przed jarzma (w mieście B obok szyny) i dopiero tam na wysokość czekania.
 */
function lot(sc, t, dt) {
  const p = t.zam.p, slot = t.st.slot, zCel = wysokoscCzekania(t), brama = t.st.jarzma;
  const naOsi = Math.abs(p.y) < D.os && Math.abs(p.z - zCel) < D.wysokosc, wJarzmach = p.s > brama + 1200 && Math.abs(p.y) < 900 && p.z > zCel - 2.5 * D.wysokosc;
  _osie[0][2] = naOsi || wJarzmach ? slot : Math.min(slot, Math.max(brama, p.s - 1500)); _osie[2][2] = zCel; _tor.t = t; _Q[0] = Math.min(slot, brama); _Q[1] = t.st.zbiorka; _Q[2] = zCel;
  t.zam.droga = t.straz.krok(sc, p, _osie, naCel, dt, _Q); p.fi = zawin(p.fi);
  return Math.abs(p.s - slot) < 4 && Math.abs(p.y) < 4 && Math.abs(p.z - zCel) < 4 && Math.abs(p.vs) < 1 && Math.abs(p.vy) < 1 && Math.abs(p.vz) < 1 && Math.abs(p.psi) + Math.abs(p.kat) + Math.abs(p.fi) < .01;
}
export const wysokoscCzekania = (t) => t.T.os(t.st.slot, t.pomoc).z + t.nad + (t.nad < 0 ? D.nadMaly : D.nad);

/** Dysze manewrowe w obrazie: udziały −1…1 z przyspieszenia, które nadaje prowadzenie, w osiach kadłuba. */
function dysze(Z, p, dt, wyj, zw) {
  const q = Z.bylo, v = [(p.s - q[0]) / dt, (p.y - q[1]) / dt, (p.z - q[2]) / dt, (p.psi - q[3]) / dt], u = (x) => Math.max(-1, Math.min(1, x)), d = wyj.dysze ??= { pion: 0, bok: 0, obrot: 0 };
  if (q.length > 4) {
    const as = (v[0] - q[4]) / dt, ay = zw * (v[1] - q[5]) / dt;      // „kosmos” to lewa burta przy jeździe z rosnącą drogą, przy powrocie prawa
    d.pion = u((v[2] - q[6]) / dt / D.aZ); d.bok = u((ay * Math.cos(p.psi) - as * Math.sin(p.psi)) / D.aY); d.obrot = u((v[3] - q[7]) / dt / (D.aObrot * DEG));
  } else d.pion = d.bok = d.obrot = 0;
  Z.bylo = [p.s, p.y, p.z, p.psi, ...v];
}

/**
 * Krok zamówienia przed lotem gracza. Zwraca true, gdy stacja prowadzi okręt: `t.cel` to jego poza na koniec kroku. `osiadl(t)` woła
 * `tor.js`, gdy okręt leży na platformie.
 */
export function krokDokowania(sc, t, dt, osiadl) {
  const Z = t.zam, g = sc.gracz, S = t.st, K = S.kol, T = t.T, p = Z.p;
  if (g !== Z.okret) { zwolnijZamowienie(sc, t); return false; }
  if (Z.faza === 'kolejka') {
    const jest = wStrefie(t, miejsceOkretu(t, g, t.gdzie)) && !sc.naped?.zajety();
    Z.poza = jest ? 0 : Z.poza + dt;
    if (Z.poza > D.wygasa) { zwolnijZamowienie(sc, t); return false; }
    if (!K.gracza() && !zajetaSzyna(t)) K.zamow(t.prawo);
    if (!jest || !K.wjezdza()) return false;
    przejmij(sc, t);
  }
  if (Z.faza === 'naprowadza') {
    const nad = lot(sc, t, dt); if (!Z.droga) { zwolnijZamowienie(sc, t); sc.naped?.zatrzymaj?.('Stacja nie ma stąd drogi na platformę. Podleć od strony kanału'); return false; }
    if (nad && K.gotowa()) { Z.faza = 'opada'; Z.czas = 0; Z.od = { s: p.s, y: p.y, z: p.z, psi: p.psi, kat: p.kat, fi: p.fi }; }
  } else if (Z.faza === 'opada') {
    const u = plynnie((Z.czas += dt) / D.opada), o = Z.od, k = 1 - u, z1 = T.os(S.slot, t.pomoc).z + t.nad;
    if (u >= 1) { t.zam = null; t.prowadzi = false; osiadl(t); return true; }
    ustaw(p, 's', 'vs', S.slot + (o.s - S.slot) * k, dt); ustaw(p, 'y', 'vy', o.y * k, dt); ustaw(p, 'z', 'vz', z1 + (o.z - z1) * k, dt);
    p.psi = o.psi * k; p.kat = o.kat * k; p.fi = o.fi * k;
  } else {
    const z1 = wysokoscCzekania(t);
    dojedz(p, 'z', 'vz', z1, D.vZ, D.aZ, dt); dojedz(p, 's', 'vs', S.slot, D.vS, D.aS, dt); dojedz(p, 'y', 'vy', 0, D.vY, D.aY, dt); prostuj(p, dt);
    if (Math.abs(p.z - z1) < 6 && Math.abs(p.vz) < 9) { t.zam = null; t.prowadzi = false; return false; }
  }
  dysze(Z, p, dt, t.wyj, S.zwrot);
  _tor.t = t; naCel(p, t.cel);
  return true;
}
