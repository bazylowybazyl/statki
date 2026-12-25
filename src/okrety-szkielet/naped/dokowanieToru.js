// DOKOWANIE NA PLATFORMIE TORU (moduł czysty rdzenia): zamówienie, naprowadzenie okrętu nad miejsce w wyrzutni, zejście na platformę
// i rezygnacja. Kolejkę liczy `kolejkaToru.js`, jazdę i zasilanie `tor.js`, który woła stąd `krokDokowania`, dopóki `t.stan` jest pusty.
//
// Fazy zamówienia (`t.zam.faza`): 'kolejka' (gracz lata sam, platforma czeka na swoją kolej) → 'naprowadza' (stacja prowadzi okręt nad
// miejsce, platforma wjeżdża pod niego) → 'opada' → okręt leży na platformie, dalej stan toru 'czeka' z zamykaniem uchwytów. Rezygnacja
// na platformie: rozruch, uchwyty, 'unosi' i stery wracają.
//
// Położenie liczy się w osiach toru: droga `s` w stronę jazdy, odejście `y` od osi (kosmos +), wysokość `z`, kurs `psi` względem kierunku jazdy, pochylenie,
// przechył. Stacja (`t.st`, `stacjeToru.js`) mówi, gdzie jest miejsce postoju i w którą stronę ringu się jedzie (`zwrot`).
//
// STACJE NA POKŁADZIE (rodzaj 'poklad') wzywa się z całego kanału: `szukajMiejsca` pyta układ lewej strony o najbliższe miejsce (`t.wez`), zamówienie ustala `slot`, a okręt
// prowadzi od razu inna droga, bokiem nad krawędzią kanału (`dokowaniePokladu.js`). Reszta — fazy, zejście, uchwyty — jest wspólna.
//
// ŚCIANY RINGU: droga przy rampie idzie przez straż (`ring/straz.js`), a droga na pokład ma własne zasady, które trzymają kadłub 50 m od wszystkiego (test `tor21Port`).
import { StrazScian } from '../ring/straz.js';
import { kadlubDokowania, lotNaPoklad, odlotZPokladu, zejscieNaPoklad } from './dokowaniePokladu.js';
import { prawoPrzejazdu } from './kolejkaToru.js';
import { OS, dojedzMiejsce, nowyRuch, prostuj, sufityRuchu } from './ruchOsi.js';
import { poRingu, zajetaSzyna } from './stacjeToru.js';

export const DOKOWANIE = Object.freeze({
  bok: 1450, pion: 1500,  // [m] strefa stacji wokół miejsca postoju: skąd można zamówić i gdzie czekać (jej długość podaje stacja)
  widok: 16000,           // [m] od tylu przed stacją pokazuje się panel
  nad: 420, nadMaly: 300, // [m] nad miejscem postoju okręt czeka na platformę
  os: 160, wysokosc: 130, // [m] tyle może się od niej różnić przy wlocie
  vS: 420, aS: 175, vY: 210, aY: 95, vZ: 150, aZ: 80,     // [m/s, m/s²]; na pokładzie szybciej: `STACJA_POKLADU.ruch`
  obrot: 14, aObrot: 9,   // [°/s, °/s²]
  opada: 5.5,             // [s] zejście znad miejsca postoju na platformę
  wygasa: 20              // [s] poza strefą zamówienie przepada
});

const DEG = Math.PI / 180, D = DOKOWANIE, SUFITY = sufityRuchu(D), naPokladzie = (S) => S.rodzaj === 'poklad', ruch = (S) => S.ruch ?? D;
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

export const wKanale = (m) => Math.abs(m.y) < D.bok && Math.abs(m.z) < D.pion;
/** Czy stąd można zamówić platformę: przy rampie strefa wokół miejsca postoju, na pokładzie cały kanał, o ile w zasięgu jest dozwolone miejsce. */
export const wStrefie = (t, m) => (naPokladzie(t.st) ? wKanale(m) && t.wez.wolno && t.wez.odcinek === t.st.id : m.s > t.st.slot - t.st.przed && m.s < t.st.slot + t.st.za && wKanale(m));

/**
 * Gdzie stanęłaby platforma wezwana teraz → `t.wez` (`wezwanie` z `lewa21.js`): liczy się miejsce, w którym okręt wyhamuje. `odleglosc` do najbliższego miejsca jest od okrętu,
 * dodatnia w stronę rosnącej drogi ringu. Bez alokacji.
 */
export function szukajMiejsca(t, g) {
  const W = t.wez, m = t.gdzie, o = t.T.o, b = g.model.bodies[0], s = t.st.naRing(m.s), a = o.kat - s / o.r, v = b.vel.x * Math.sin(a) - b.vel.y * Math.cos(a);
  t.T.siec.lewa.wezwanie(s + v * Math.abs(v) / (2 * D.aS), t.pol, W);
  W.najblizej.odleglosc = poRingu(W.najblizej.s - s, o.obwod); W.wKanale = wKanale(m);
  return W;
}

const odmowa = (powod) => ({ ok: false, powod });

/** Zamówienie platformy. `dane` { wojskowy, reputacja } — okręt i nastawienie Terra Novy. */
export function zamowPlatforme(sc, t, dane = t.klient) {
  const g = sc.gracz, K = t.st?.kol;
  if (!K) return odmowa('Tor nie ma stacji');
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (t.stan || t.zam) return odmowa('Platforma jest już zamówiona');
  if (sc.naped?.zajety()) return odmowa('Najpierw zakończ skok albo hipercruise');
  const m = miejsceOkretu(t, g, t.gdzie), S = t.st, W = t.wez;
  if (W) szukajMiejsca(t, g);
  if (!wStrefie(t, m)) return odmowa(!naPokladzie(S) ? (S.id === 'B' ? 'Podleć do stacji przy Koronie' : 'Podleć do stacji przy Bramie') : wKanale(m) ? `Tu platforma nie podjedzie: ${W.powod || 'za daleko do szyny'}` : 'Podleć nad kanał, do szyny kolei');
  const P = prawoPrzejazdu(t.klient = dane ?? {});
  if (!P.wolno) return odmowa('Terra Nova odmawia przejazdu');
  t.prawo = P; t.priorytet = P.naTorze;
  if (naPokladzie(S)) { S.slot = S.s0 + W.slot; t.kadlub = kadlubDokowania(g.d); }
  if (!zajetaSzyna(t)) K.zamow(P, S.slot);      // inaczej platforma wyjedzie, gdy szyna się zwolni (`krokDokowania`)
  t.zam = { faza: 'kolejka', okret: g, poza: 0, czas: 0, od: null, p: nowyRuch(), stop: 0, bylo: new Float64Array(8), ruch: 0 };
  return { ok: true, przede: K.miejsce(), czas: K.czasDoWolnej(), priorytet: P.priorytet };
}

/** Rezygnacja przed jazdą. Na platformie okręt najpierw się włącza (robi to `tor.js`), przy rampie w powietrzu stery wracają od razu, a przy pokładzie stacja najpierw odprowadza go nad kanał. */
export function rezygnujZPlatformy(sc, t) {
  if (t.stan === 'czeka' && t.trzyma && t.st && t.s === t.st.slot) { t.odpina = true; return { ok: true }; }
  if (!t.zam) return odmowa('Nie ma czego odwołać');
  if (t.zam.faza === 'unosi') return { ok: true };
  if (t.zam.faza === 'opada' || t.zam.faza === 'naprowadza' && naPokladzie(t.st)) { unies(sc, t); return { ok: true }; }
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
  const g = sc.gracz, m = miejsceOkretu(t, g, t.gdzie), p = t.zam?.p ?? nowyRuch();
  t.st.kol.zwolnij(); t.prawo = null;
  p[OS.s] = m.s; p[OS.y] = m.y; p[OS.z] = m.z; p[OS.psi] = m.psi; p[OS.kat] = m.kat; p[OS.fi] = m.fi;
  t.zam = { faza: 'unosi', okret: g, poza: 0, czas: 0, od: null, p, stop: p[OS.s] + p[OS.vs] * Math.abs(p[OS.vs]) / (1.3 * D.aS), bylo: new Float64Array(8), ruch: 0, wPowietrzu: t.zam?.wPowietrzu };
  t.kadlub ??= kadlubDokowania(g.d);
  t.prowadzi = true; zapamietaj(t.zam, p);
}

/** Ustawienie i ruch okrętu w tej chwili → `p`. */
function stanOkretu(t, g, p) {
  const b = g.model.bodies[0], m = miejsceOkretu(t, g, t.gdzie), zw = t.st.zwrot, a = t.T.o.kat - t.st.naRing(m.s) / t.T.o.r, c = Math.cos(a), n = Math.sin(a);
  p[OS.s] = m.s; p[OS.y] = m.y; p[OS.z] = m.z; p[OS.psi] = m.psi; p[OS.kat] = m.kat; p[OS.fi] = m.fi;
  p[OS.vs] = zw * (b.vel.x * n - b.vel.y * c) * t.T.o.r / (t.T.o.r + m.y); p[OS.vy] = b.vel.x * c + b.vel.y * n; p[OS.vz] = b.vel.z;
  // obrót ciała rozłożony na kurs, pochylenie i przechył: okręt przejęty w beczce wyhamowuje ją, zamiast stanąć w jednym kroku
  const o = b.angVel, kurs = a - zw * Math.PI / 2 + m.psi, ck = Math.cos(kurs), sk = Math.sin(kurs), ckat = Math.max(.2, Math.cos(m.kat));
  p[OS.vfi] = (o.x * ck + o.y * sk) / ckat; p[OS.vkat] = o.x * sk - o.y * ck; p[OS.vpsi] = o.z - p[OS.vfi] * Math.sin(m.kat);
  return p;
}
/** Zaczyna prowadzenie z prawdziwego położenia i prędkości okrętu. */
function przejmij(sc, t) { stanOkretu(t, sc.gracz, t.zam.p); t.zam.faza = 'naprowadza'; t.prowadzi = true; zapamietaj(t.zam, t.zam.p); if (!naPokladzie(t.st)) (t.straz ??= new StrazScian()).od(); }

/**
 * Za ile sekund okręt zawiśnie nad miejscem na pokładzie: ta sama droga policzona naprzód, dużym krokiem, na próbnym stanie. Do zapowiedzi w panelu, raz na pół sekundy.
 * `slot` — miejsce, `null` — to z zamówienia.
 */
export function czasNadMiejsce(t, g, slot = null) {
  const S = t.st, p = t.probny, H = t.kadlub ??= kadlubDokowania(g.d), bylo = S.slot, zc = wysokoscCzekania(t); let c = 0;
  if (t.zam?.faza === 'naprowadza') p.set(t.zam.p); else stanOkretu(t, g, p);
  if (slot !== null) S.slot = slot;
  while (c < 60 && !lotNaPoklad(p, S, H, zc, PROBA)) c += PROBA;
  S.slot = bylo; return c;
}
const PROBA = 1 / 20;

/** Położenie z gotowej krzywej i prędkość, która z niego wynika (przejmuje ją rezygnacja w połowie zejścia). */
function ustaw(p, i, wart, dt) { p[i + 1] = (wart - p[i]) / dt; p[i] = wart; }

/** Osie drogi przy rampie dla straży ścian: [oś, prędkość, cel, najszybciej, przyspieszenie, siada z odległości, kąt]; cele wpisuje `lot`. */
const _osie = [[OS.s, OS.vs, 0, D.vS, D.aS, .02], [OS.y, OS.vy, 0, D.vY, D.aY, .02], [OS.z, OS.vz, 0, D.vZ, D.aZ, .02],
  [OS.psi, OS.vpsi, 0, D.obrot * DEG, D.aObrot * DEG, 1e-5, true], [OS.kat, OS.vkat, 0, D.obrot * DEG, D.aObrot * DEG, 1e-5, true], [OS.fi, OS.vfi, 0, 4 * D.obrot * DEG, 6 * D.aObrot * DEG, 1e-5, true]];
const _tor = { t: null }, _Q = [0, 0, 0];
/** Miejsce w osiach toru → poza początku modelu. */
function naCel(p, c) { const t = _tor.t, S = t.st, a = t.T.o.kat - S.naRing(p[OS.s]) / t.T.o.r, r = t.T.o.r + p[OS.y]; c.x = t.x + r * Math.cos(a); c.y = t.y + r * Math.sin(a); c.z = t.z + p[OS.z]; c.kurs = a - S.zwrot * Math.PI / 2 + p[OS.psi]; c.kat = p[OS.kat]; c.przechyl = p[OS.fi]; }

/**
 * Cel naprowadzania przy rampie: nad miejscem postoju, a dopóki okręt nie jest na osi toru albo jest pod szyną — przed jarzmami. Oś, która weszłaby w ścianę, czeka
 * (`ring/straz.js`). Gdy czekają wszystkie, okręt leci objazdem: na inną wysokość, przed jarzma (w mieście B obok szyny) i dopiero tam na wysokość czekania.
 */
function lot(sc, t, dt) {
  const p = t.zam.p, slot = t.st.slot, zCel = wysokoscCzekania(t), brama = t.st.jarzma;
  const naOsi = Math.abs(p[OS.y]) < D.os && Math.abs(p[OS.z] - zCel) < D.wysokosc, wJarzmach = p[OS.s] > brama + 1200 && Math.abs(p[OS.y]) < 900 && p[OS.z] > zCel - 2.5 * D.wysokosc;
  _osie[0][2] = naOsi || wJarzmach ? slot : Math.min(slot, Math.max(brama, p[OS.s] - 1500)); _osie[2][2] = zCel; _tor.t = t; _Q[0] = Math.min(slot, brama); _Q[1] = t.st.zbiorka; _Q[2] = zCel;
  t.zam.droga = t.straz.krok(sc, p, _osie, naCel, dt, _Q); p[OS.fi] = zawin(p[OS.fi]);
  return Math.abs(p[OS.s] - slot) < 4 && Math.abs(p[OS.y]) < 4 && Math.abs(p[OS.z] - zCel) < 4 && Math.abs(p[OS.vs]) < 1 && Math.abs(p[OS.vy]) < 1 && Math.abs(p[OS.vz]) < 1 && Math.abs(p[OS.psi]) + Math.abs(p[OS.kat]) + Math.abs(p[OS.fi]) < .01;
}
export const wysokoscCzekania = (t) => t.T.os(t.st.slot, t.pomoc).z + t.nad + (t.nad < -100 ? D.nadMaly : D.nad);      // Aquila leży 33 m pod osią na dużej platformie

/** Dysze manewrowe w obrazie: udziały −1…1 z przyspieszenia, które nadaje prowadzenie, w osiach kadłuba. */
function dysze(Z, p, dt, wyj, S) {
  const q = Z.bylo, v0 = (p[OS.s] - q[0]) / dt, v1 = (p[OS.y] - q[1]) / dt, v2 = (p[OS.z] - q[2]) / dt, v3 = (p[OS.psi] - q[3]) / dt, d = wyj.dysze ??= { pion: 0, bok: 0, obrot: 0 }, R = ruch(S);
  if (Z.ruch) {
    const as = (v0 - q[4]) / dt, ay = S.zwrot * (v1 - q[5]) / dt;      // „kosmos” to lewa burta przy jeździe z rosnącą drogą, przy powrocie prawa
    d.pion = udzial((v2 - q[6]) / dt / R.aZ); d.bok = udzial((ay * Math.cos(p[OS.psi]) - as * Math.sin(p[OS.psi])) / R.aY); d.obrot = udzial((v3 - q[7]) / dt / (R.aObrot * DEG));
  } else d.pion = d.bok = d.obrot = 0;
  zapamietaj(Z, p); q[4] = v0; q[5] = v1; q[6] = v2; q[7] = v3; Z.ruch = 1;
}
const udzial = (x) => Math.max(-1, Math.min(1, x));
/** Położenie z tego kroku: z różnicy dwóch liczą się prędkości, a z nich praca dysz. */
function zapamietaj(Z, p) { const q = Z.bylo; q[0] = p[OS.s]; q[1] = p[OS.y]; q[2] = p[OS.z]; q[3] = p[OS.psi]; Z.ruch = 0; }

/**
 * Krok zamówienia przed lotem gracza. Zwraca true, gdy stacja prowadzi okręt: `t.cel` to jego poza na koniec kroku. `osiadl(t)` woła
 * `tor.js`, gdy okręt leży na platformie.
 */
export function krokDokowania(sc, t, dt, osiadl) {
  const Z = t.zam, g = sc.gracz, S = t.st, K = S.kol, T = t.T, p = Z.p;
  if (g !== Z.okret) { zwolnijZamowienie(sc, t); return false; }
  if (Z.faza === 'kolejka') {
    const jest = (naPokladzie(S) ? wKanale(miejsceOkretu(t, g, t.gdzie)) : wStrefie(t, miejsceOkretu(t, g, t.gdzie))) && !sc.naped?.zajety();
    Z.poza = jest ? 0 : Z.poza + dt;
    if (Z.poza > D.wygasa) { zwolnijZamowienie(sc, t); return false; }
    if (!K.gracza() && !zajetaSzyna(t)) K.zamow(t.prawo, S.slot);
    if (!jest || !K.wjezdza()) return false;
    przejmij(sc, t);
  }
  if (Z.faza === 'naprowadza') {
    const pokl = naPokladzie(S), nad = pokl ? lotNaPoklad(p, S, t.kadlub, wysokoscCzekania(t), dt) : lot(sc, t, dt);
    if (!pokl && !Z.droga) { zwolnijZamowienie(sc, t); sc.naped?.zatrzymaj?.('Stacja nie ma stąd drogi na platformę. Podleć od strony kanału'); return false; }
    if (nad && K.gotowa()) { Z.faza = 'opada'; Z.czas = 0; Z.od = { s: p[OS.s], y: p[OS.y], z: p[OS.z], vz: p[OS.vz], psi: p[OS.psi], kat: p[OS.kat], fi: p[OS.fi] }; }
  } else if (Z.faza === 'opada') {
    const u = plynnie((Z.czas += dt) / D.opada), o = Z.od, k = 1 - u, z1 = T.os(S.slot, t.pomoc).z + t.nad;
    if (u >= 1) { t.zam = null; t.prowadzi = false; osiadl(t); return true; }
    if (naPokladzie(S)) zejscieNaPoklad(p, S, o, z1, Z.czas / D.opada, Z.czas, dt);
    else {
      ustaw(p, OS.s, S.slot + (o.s - S.slot) * k, dt); ustaw(p, OS.y, o.y * k, dt); ustaw(p, OS.z, z1 + (o.z - z1) * k, dt);
      p[OS.psi] = o.psi * k; p[OS.kat] = o.kat * k; p[OS.fi] = o.fi * k;
    }
  } else if (naPokladzie(S)) {
    if (odlotZPokladu(p, S, t.kadlub, wysokoscCzekania(t), Z.stop, dt)) { t.zam = null; t.prowadzi = false; return false; }
  } else {
    const z1 = wysokoscCzekania(t);
    p[OS.celS] = S.slot; p[OS.celY] = 0; p[OS.celZ] = z1; dojedzMiejsce(p, SUFITY, dt); prostuj(p, SUFITY, dt);
    if (Math.abs(p[OS.z] - z1) < 6 && Math.abs(p[OS.vz]) < 9) { t.zam = null; t.prowadzi = false; return false; }
  }
  dysze(Z, p, dt, t.wyj, S);
  _tor.t = t; naCel(p, t.cel);
  return true;
}
