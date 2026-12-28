// ODBUDOWA SZKIELETU I PŁYT (moduł czysty rdzenia: bez three, DOM i okna). Podstawa naprawy w doku (`naprawa.js`).
//
// PRZESZCZEP: silnik belek umie tylko niszczyć. Magazyn po rozpadzie bywa zagęszczony, odłam ma własne ciało, a martwego węzła nikt nie
// ożywia. Przed naprawą ciało główne dostaje więc świeże magazyny z fabrycznego modelu, a w nie wpisane są DZISIEJSZE uszkodzenia: węzły stoją
// tam, gdzie stały, martwe są martwe, zerwane belki zerwane, zgniot zostaje w długości spoczynkowej. Od tej chwili numer węzła i belki w
// magazynie to numer w szkielecie, więc naprawa cofa uszkodzenia W MIEJSCU i fizyka w każdym kroku zgadza się z obrazem. Przerwanie
// naprawy niczego nie wymaga: okręt jest taki, jaki właśnie jest.
//
// Odcięte sekcje są rozbierane: ciało odłamu znika z okrętu, jego węzły wracają z wzorca, a płyty schodzą z niego i dryfują osobno.
import { ModelSilnik, CS } from '../fizyka/silnik.js';
import { computeStoreInertia } from '../../game/beamBody3D.js';
import { updateBeamBounds } from '../../game/beamBounds3D.js';
import { POZA_FLOAT, PRZYCZYNA, MAX_MOC } from '../plyty/mocowania.js';

const BRYLA_POZY = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
/** Części ukryte na stałe: konstrukcję rysują bryły belek fizyki (`OkretSzkieletu`). Inna płyta w stanie 2 wyparowała od bomby. */
export const ukrytaNaStale = (M, o) => /^czesc__kratownica/.test(M.nazwa[o]);

/** Zmiana kształtu ciała w tym kroku: siatka węzłów silnika, obraz belek i siatka trafień liczą się od nowa. */
function zmienione(ok) {
  const b = ok.model.bodies[0];
  b._hashTick = -1; b.structureDirty = b.meshDirty = true;
  ok.model.D._touchGeometry(b);
  ok.wymusBelki = true;
  if (ok.wn) ok.wn.kadlubBrudny = true;
}

/** Świeże magazyny ciała głównego z wpisanymi uszkodzeniami. Rama okrętu (miejsce i obrót) nie drgnie. */
export function przeszczep(ok) {
  const m = ok.model, D = m.D, sz = ok.sz, n = sz.n, stare = m.bodies, b0 = stare[0], s0 = b0.nodeStore;
  m.liczRame();
  m.pozycjeWRamie(ok.X);
  m.stanBelek(ok.zerw, ok.plast);
  const X = ok.X, r = m.ramaM, hp = new Float64Array(n), zywy = new Uint8Array(n), rest = new Float64Array(sz.a.length).fill(NaN);
  for (let k = 0; k < n; k++) if (m.indeksCiala(k) === 0) { zywy[k] = 1; hp[k] = s0.hp[m._gdzieI[k]]; }
  {
    const e = b0.beamStore, idxs = m._mapaBelekCiala(b0).idxs;
    for (let q = 0; q < e.count; q++) if (!e.broken[q] && idxs[q] >= 0) rest[idxs[q]] = e.rest[q];
  }
  const N = new ModelSilnik(sz, m.masy, { cfg: D.config, com: ok.d.com, wytrz: ok.wytrzBelek }), b = N.body, s = b.nodeStore, e = b.beamStore;
  // ciała starego modelu schodzą z kolejki rozpadów silnika, wspólnej dla wszystkich okrętów
  for (let i = D.splitQueue.length - 1; i >= 0; i--) if (stare.includes(D.splitQueue[i])) D.splitQueue.splice(i, 1);
  b.pos.x = r.o[0]; b.pos.y = r.o[1]; b.pos.z = r.o[2];
  Object.assign(b.quat, b0.quat); Object.assign(b.vel, b0.vel); Object.assign(b.angVel, b0.angVel);
  b._rotTick = -1; b.wakeHold = b0.wakeHold;
  m.fabryka = { masa: b.mass, tensor: b.invInertiaLocal.slice() };
  let martwe = 0;
  for (let k = 0; k < n; k++) {
    if (zywy[k]) {
      s.x[k] = s.px[k] = X[k * 3]; s.y[k] = s.py[k] = X[k * 3 + 1]; s.z[k] = s.pz[k] = X[k * 3 + 2]; s.hp[k] = hp[k];
    } else { s.active[k] = 0; s.hp[k] = 0; b.mass -= s.mass[k]; martwe++; }
  }
  if (martwe && b.invMass) { b.mass = Math.max(1, b.mass); b.invMass = 1 / b.mass; }
  let zerwane = 0;
  for (let q = 0; q < e.count; q++) {
    if (ok.zerw[q] || !zywy[e.a[q]] || !zywy[e.b[q]]) { e.broken[q] = 1; zerwane++; } else if (rest[q] === rest[q]) e.rest[q] = rest[q];
  }
  b.activeNodes = n - martwe; b.liveBeams = e.count - zerwane;
  m.body = b; m.bodies = [b];
  m._mapa();
  // Płyty odciętej sekcji zostają bez węzłów: schodzą z niej tak samo, jak przy każdym oderwaniu.
  if (stare.length > 1) {
    const st = ok.stan, M = st.M;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      let jest = 0;
      for (let j = 0; j < M.nRozne[o]; j++) jest += zywy[M.rozne[o * MAX_MOC + j]];
      if (!jest) st.oderwij(m, o, PRZYCZYNA.WEZLY, 0, 0, 0, st._czasLotu);
    }
  }
  m.liczRame();
  ok.hpBelek ??= new Float32Array(sz.a.length).fill(NaN);
  m.pozycjeWRamie(X); m.stanBelek(ok.zerw, ok.plast);
  updateBeamBounds(b);
  zmienione(ok);
  return { martwe, zerwane };
}

/** Węzeł wraca z wzorca na swoje miejsce, bez prędkości. Masa ciała rośnie o jego masę. */
export function ozywWezel(ok, k) {
  const m = ok.model, b = m.bodies[0], s = b.nodeStore, P0 = m.P0;
  if (s.active[k]) return false;
  s.x[k] = s.px[k] = s.ox[k] = P0[k * 3]; s.y[k] = s.py[k] = s.oy[k] = P0[k * 3 + 1]; s.z[k] = s.pz[k] = s.oz[k] = P0[k * 3 + 2];
  s.vx[k] = s.vy[k] = s.vz[k] = 0; s.act[k] = s.quiet[k] = 0; s.hp[k] = s.maxHp[k]; s.active[k] = 1;
  b.activeNodes++; b.mass += s.mass[k]; if (b.invMass) b.invMass = 1 / b.mass;
  return true;
}

/** Węzeł na drodze od miejsca `X0` (gdzie stał przy rozpoczęciu) do spoczynku, u 0…1. Belki obok jadą bez naprężeń. */
export function prostujWezel(ok, k, X0, u) {
  const m = ok.model, b = m.bodies[0], s = b.nodeStore, e = b.beamStore, P0 = m.P0, i = k * 3, w = 1 - u;
  s.x[k] = s.px[k] = P0[i] + (X0[i] - P0[i]) * w; s.y[k] = s.py[k] = P0[i + 1] + (X0[i + 1] - P0[i + 1]) * w; s.z[k] = s.pz[k] = P0[i + 2] + (X0[i + 2] - P0[i + 2]) * w;
  s.vx[k] = s.vy[k] = s.vz[k] = 0;
  if (u >= 1) s.hp[k] = s.maxHp[k];
  for (let q = s.adjStart[k]; q < s.adjStart[k + 1]; q++) {
    const bi = s.adj[q], A = e.a[bi], B = e.b[bi];
    if (e.broken[bi]) continue;
    const dx = s.x[A] - s.x[B], dy = s.y[A] - s.y[B], dz = s.z[A] - s.z[B], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    e.rest[bi] = Math.abs(L - e.restBase[bi]) < 1e-6 ? e.restBase[bi] : L;
    e.strain[bi] = e.fatigue[bi] = 0;
  }
}

/** Belka wraca, gdy oba jej końce żyją i stoją na swoich miejscach. */
export function spawajBelke(ok, e) {
  const b = ok.model.bodies[0], E = b.beamStore, s = b.nodeStore;
  if (!s.active[E.a[e]] || !s.active[E.b[e]]) return false;
  const nowa = E.broken[e] === 1;
  E.broken[e] = 0; E.rest[e] = E.restBase[e]; E.strain[e] = E.fatigue[e] = 0;
  if (nowa) b.liveBeams++;
  ok._zerwPop[e] = 0;
  if (ok.hpBelek) ok.hpBelek[e] = NaN;
  return nowa;
}

/** Po zmianach kroku (raz, niezależnie od ich liczby). `wezly` — ożył jakiś węzeł. */
export function poZmianach(ok, wezly) {
  if (wezly) ok.model._mapa();
  zmienione(ok);
}

/**
 * Masa i tensor po naprawie. Cały okręt dostaje liczby fabryczne co do bitu. Naprawiony częściowo — środek masy żywych węzłów, tak samo jak
 * silnik po rozpadzie (`_rebuildBody`). Punkty pośrednie styku i trafień liczą się od nowa.
 */
export function zakoncz(ok) {
  const m = ok.model, D = m.D, b = m.bodies[0], s = b.nodeStore, F = m.fabryka;
  if (b.activeNodes === s.count) {
    b.mass = F.masa; b.invMass = 1 / F.masa; b.invInertiaLocal = F.tensor.slice();
    // cały i prosty: ostatnie setne części metra też znikają, więc szkielet jest dokładnie taki jak w nowym okręcie
    const P0 = m.P0, e = b.beamStore; let prosty = b.liveBeams === e.count;
    for (let k = 0; k < s.count && prosty; k++) prosty = Math.abs(s.x[k] - P0[k * 3]) + Math.abs(s.y[k] - P0[k * 3 + 1]) + Math.abs(s.z[k] - P0[k * 3 + 2]) < .1;
    if (prosty) {
      for (let k = 0; k < s.count; k++) { s.x[k] = s.px[k] = s.ox[k] = P0[k * 3]; s.y[k] = s.py[k] = s.oy[k] = P0[k * 3 + 1]; s.z[k] = s.pz[k] = s.oz[k] = P0[k * 3 + 2]; s.vx[k] = s.vy[k] = s.vz[k] = 0; s.act[k] = 0; }
      e.rest.set(e.restBase); e.strain.fill(0); e.fatigue.fill(0);
      // płyty też: ich pozy powstały, gdy węzły dojeżdżały na miejsce, i niosłyby ostatnie centymetry
      const st = ok.stan; for (let o = 0; o < st.n; o++) if (st.stan[o] === 0 && st.odgiecia.lok[o] < 0 && !ukrytaNaStale(st.M, o)) { wyprostujBlache(st, o); st.zapasPozy[o] = 0; }
      st._Xpop?.fill(NaN);
    }
  } else {
    const q = computeStoreInertia(s, CS), R = D._refreshRot(b), c = q.com;
    b.pos.x += R[0] * c.x + R[1] * c.y + R[2] * c.z; b.pos.y += R[3] * c.x + R[4] * c.y + R[5] * c.z; b.pos.z += R[6] * c.x + R[7] * c.y + R[8] * c.z;
    D._shiftStore(s, c.x, c.y, c.z);
    b.latticeMin.x -= c.x; b.latticeMin.y -= c.y; b.latticeMin.z -= c.z;
    b.mass = Math.max(1, q.mass); b.invMass = 1 / b.mass; b.invInertiaLocal = q.invInertia;
  }
  b._region = null; b._maxDisp = 0;
  updateBeamBounds(b);
  const st = ok.styk;
  if (st) { st._brylaGlowna = null; st._Xref = null; if (st.indeks?.przebuduj && ok.pk?.rest) st.indeks.przebuduj(ok.pk.rest); }
  m._mapa(); m.liczRame();
  ok.walka?.zapiszRame();
  zmienione(ok);
}

// ------------------------------------------------------------------------------------------------- płyty

/** Obiekt jest w drodze na swoje miejsce: leci z rekordu lotu, ale nic go nie trafia i z niczym się nie zderza. */
export function doMontazu(st, o) {
  st.montaz ??= new Uint8Array(st.n);
  if (st.montaz[o]) return;
  const byl = st.stan[o];
  st.montaz[o] = 1; st.stan[o] = 1;
  st.odgiecia.zdejmij(o); wyprostujBlache(st, o);
  if (byl === 3) st.licz.rozbite = Math.max(0, st.licz.rozbite - 1);
  if (byl !== 1 && !st.wolne.includes(o)) st.wolne.push(o);
  if (st.szklo !== null && st.szklo.jest[o]) noweSzklo(st, o);
  st.tOderwania[o] = -1e6;                  // nowa płyta nie ma żaru zerwania
  st.powroty[o] = 0; st.odbiciaO[o] = 0;
  st.wersjaStanu++; st.wersjaWolnych++;
}

/** Miejsce obiektu w drodze: `p` i `q` w świecie na chwilę `t`, `v` i `w` — ruch do następnego kroku (obraz jedzie nim między krokami). */
export function prowadzObiekt(st, model, o, p, q, v, w, t) {
  const a = o * 3, c = o * 4;
  for (let i = 0; i < 3; i++) { st.wp[a + i] = st.wpPrev[a + i] = p[i]; st.wv[a + i] = v[i]; st.ww[a + i] = w[i]; }
  for (let i = 0; i < 4; i++) st.wq[c + i] = st.wqPrev[c + i] = q[i];
  if (!st.kotwicaUst) { const O = model.ramaM.o; st.kotwica[0] = O[0]; st.kotwica[1] = O[1]; st.kotwica[2] = O[2]; st.kotwicaUst = true; st.tBazy = Math.floor(t / 300) * 300; }
  st._kotwicz(o, t);
}

/** Blacha bez fałdu, wgniotu i reszt szkieletu. */
function wyprostujBlache(st, o) {
  const G = st.odgiecia;
  G.kat[o] = G.wgniot[o] = G.czas[o] = 0;
  st.ugiecie[o] = 0; st.przeciazenie[o] = 0;
  st._zapiszPoze(o, BRYLA_POZY, null);
  const b = o * POZA_FLOAT;
  st.poza.fill(0, b + 36, b + POZA_FLOAT);
  st.kwat[o * 4] = 1; st.kwat[o * 4 + 1] = st.kwat[o * 4 + 2] = st.kwat[o * 4 + 3] = 0;
  st._qOst.fill(NaN, o * MAX_MOC * 3, (o + 1) * MAX_MOC * 3);
  st._brud(o);
}
function noweSzklo(st, o) {
  const S = st.szklo;
  if (S.rysa[o] > 0) { if (S.rysa[o] >= 1) S.stluczone = Math.max(0, S.stluczone - 1); else S.zarysowane = Math.max(0, S.zarysowane - 1); }
  S.rysa[o] = 0; S.cisnienie[o] = 0;
  for (let q = 0; q < 3; q++) S.punkt[o * 3 + q] = st.M.srodek[o * 3 + q];
  S.wpisz(st.poza, o); st._brud(o);
}

/** Obiekt siada na swoim miejscu jak nowy. */
export function zamontuj(ok, o) {
  const st = ok.stan;
  st.odgiecia.zdejmij(o); wyprostujBlache(st, o);
  if (st.szklo !== null && st.szklo.jest[o]) noweSzklo(st, o);
  st.stan[o] = 0; st.przyczyna[o] = 0; st.hp[o] = st.hpMax[o]; st.krokOderw[o] = -1; st.dziury?.napraw(o); st.rzazy?.napraw(o);
  if (st.montaz) st.montaz[o] = 0;
  const i = st.wolne.indexOf(o);
  if (i >= 0) { st.wolne.splice(i, 1); st.wersjaWolnych++; }
  st.licz.oderwane = Math.max(0, st.licz.oderwane - 1);
  st.wersjaStanu++;
  st._zapiszLot(o);
  // sąsiednie węzły mogą stać krzywo (naprawa samych układów): poza liczy się z nich w tym samym kroku
  if (st._Xpop) for (let j = 0; j < st.M.nRozne[o]; j++) st._Xpop[st.M.rozne[o * MAX_MOC + j] * 3] = NaN;
  // stężenia niesione przez obiekt (rzadki szkielet) znowu od niego zależą
  const L = ok.sz.stezOb;
  if (L) for (let j = 0; j < L.length; j++) if (L[j] === o) { ok._stezZerw[j] = 0; break; }
  if (ok.wn) ok.wn.kadlubBrudny = true;
}

/** Prostowanie blachy na miejscu: fałd i wgniot z chwili początku (`p` = { kat, wgniot, hp, u, rysa }) w drodze do nowych, u 0…1. HP rośnie przyrostami, więc trafienie w czasie pracy nie znika. */
export function prostujPlyte(st, o, p, u) {
  const G = st.odgiecia, w = 1 - u;
  if (p.u === 0) st.hp[o] = Math.max(0, st.hp[o]);
  st.hp[o] = Math.min(st.hpMax[o], st.hp[o] + (st.hpMax[o] - p.hp) * (u - p.u)); p.u = u; if (st.hpMax[o] - st.hp[o] < 1e-3) st.hp[o] = st.hpMax[o];
  if (u >= 1) { G.zdejmij(o); bezFaldu(st, o); if (st.szklo !== null && st.szklo.jest[o]) noweSzklo(st, o); return; }
  if (G.lok[o] >= 0) { G.kat[o] = p.kat * w; G.wgniot[o] = p.wgniot * w; G.czas[o] = 0; G.naloz(st, o, o * POZA_FLOAT); }
  if (p.rysa && st.szklo !== null) { st.szklo.rysa[o] = p.rysa * w; st.szklo.wpisz(st.poza, o); }
  st._brud(o);
}
/** Koniec prostowania: znika sam fałd, poza niesiona przez szkielet zostaje (węzły obok mogą być jeszcze krzywe). */
function bezFaldu(st, o) {
  const G = st.odgiecia, b = o * POZA_FLOAT;
  G.kat[o] = G.wgniot[o] = G.czas[o] = 0;
  st.poza[b + 19] = 0; st.poza.fill(0, b + 36, b + POZA_FLOAT);
  st.zapasPozy[o] = Math.max(0, st.ugiecie[o]);
  st._brud(o);
}
