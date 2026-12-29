// LOT Z PĘDEM — model lotu gracza od 2026-12-29 (czysty moduł rdzenia: bez three, DOM i okna, bez alokacji w kroku).
//
// Prośba użytkownika: „strasznie drętwy jest model lotu. czuję to we wszystkich statkach — potrzebuję pełny audyt modelu lotu i jego remake”.
// `lot.js` zna tylko „wciśnięty / puszczony”: pełny ciąg, pełny obrót i limit od jednego kroku do drugiego. Tu każdy klawisz jest DŹWIGNIĄ, która dochodzi do
// oporu w czasie zależnym od okrętu, a siły dalej biorą się z tych samych silników, dysz i bezwładności:
//   CIĄG     narasta, najmocniejszy na starcie, słabnie ku limitowi (bez ściany), działa wzdłuż dzioba w 3D;
//   CHWYT    na ciągu komputer lotu ściąga prędkość do dzioba siłą silników, więc okręt skręca łukiem i wynosi go na zewnątrz tym bardziej, im jest cięższy.
//            Puszczony gaz: okręt leci dalej swoim torem, a dziób obraca się swobodnie i szybciej (strzał z dryfu). Bez stabilizacji (L) chwytu nie ma wcale;
//   OBRÓT    ster narasta i gaśnie łagodnie, w pełnym biegu zakręt jest szerszy, budżet z żywych dysz i wychylenia silników głównych (`budzetKursu`);
//   PRZECHYŁ okręt kładzie się w zakręt momentem dysz (kąt zadany dla `obrotKadluba.js`), a przy hamowaniu pochyla dziób.
// Liczby okrętów: `src/data/charakterLotu.js`. AI, autopilot podróży i dema zostają przy `krokLotu` (planują drogę z tabeli).
// Nad planetą w locie aerodynamicznym (`szybowanie`) siły boczne daje powietrze, więc stąd idzie tylko narastanie ciągu i steru.
import { updateDriveTransmission, driveBoostSpeed } from '../game/flight/driveTransmission.js';
import { STRUGA_LOTU, POZA_LOTU, PION } from './lot.js';
import { charakterLotu } from '../data/charakterLotu.js';

const DEG = Math.PI / 180;
const RETRO = Object.freeze({ wlacz: 22, zwolnij: 44 });      // automat retro jak w `lot.js`
const DOPALACZ = 1.5;                                         // o tyle więcej ciągu pod Shiftem (razem × 2,5 jak dotąd)
const ogr = (x, a, b) => (x < a ? a : x > b ? b : x);
const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const zawin = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
const zbliz = (v, cel, d) => (v < cel ? Math.min(cel, v + d) : Math.max(cel, v - d));
/** Dźwignia dochodzi do celu wykładniczo (~95% po `t` sekundach) i domyka się dokładnie. */
function dzwignia(x, cel, t, dt) { const y = x + (cel - x) * (1 - Math.exp(-3 * dt / t)); return Math.abs(cel - y) < 0.004 ? cel : y; }
/** Ile ciągu zostaje przy ułamku `u` limitu: pełny do 1/3, przy limicie tyle, żeby pokonać opór trybu bojowego. */
const krzywa = (u) => 0.14 + 1.01 * (1 - gladko((u - 0.33) / 0.67));

/** Stan dźwigni okrętu gracza (`lot.pedny`); K — charakter z tabeli. `czynny` — ten krok liczył `krokLotuZPedem`. */
export function nowyLotZPedem(spec) {
  return { K: charakterLotu(spec), czynny: false, moc: 0, dop: 0, ham: 0, wst: 0, bok: 0, pion: 0, ster1: 0, ster: 0, drDziob: 0, drBeczka: 0, zakret: 0, kiw: 0 };
}
/** Prowadzi ktoś inny (skok, tor, dok, autopilot): dźwignie gracza wracają do zera, więc po oddaniu sterów nic nie szarpnie. */
export function spocznijLot(C) {
  C.czynny = false;
  C.moc = C.dop = C.ham = C.wst = C.bok = C.pion = C.ster1 = C.ster = C.drDziob = C.drBeczka = C.zakret = C.kiw = 0;
}

/** Strzałki przez dźwignię: polecenia −1…1 dla `obrotKadluba.js`, które narastają i gasną, zamiast przeskakiwać. */
export function drazkiZPedem(C, s, dt) {
  const K = C.K, d = dt / K.drazek;
  C.drDziob = zbliz(C.drDziob, s.cmdDziob, d); C.drBeczka = zbliz(C.drBeczka, s.cmdBeczka, d);
  s.cmdDziob = C.drDziob; s.cmdBeczka = C.drBeczka;
}

/**
 * Budżet obrotu wokół pionu kadłuba A[4], A[5] (z żywych dysz, `momentDysz.js`): dokłada wychylenie silników głównych (moment = ciąg × ramię rufy / bezwładność)
 * i ścina do tego, czego potrzebuje ster okrętu. Rozbite dysze dalej osłabiają skręt w swoją stronę, a okręt bez nich skręca jeszcze samymi silnikami.
 */
export function budzetKursu(C, A, pelne, s, b, tylX) {
  const K = C.K, sp = s.spec, tempo = s.obrotMaksPostawa ?? 1, sufit = 1.15 * sp.turnRate * DEG / K.ster * s.obrotPostawa;
  const silniki = Math.min(0.5 * sufit, sp.accel * Math.sin(K.wychylenie * DEG) * Math.abs(tylX) * b.mass * (b.invInertiaLocal ? b.invInertiaLocal[8] : 0) * s.ciag * s.obrotPostawa);
  for (let i = 4; i < 6; i++) {
    const pel = pelne[i] * s.obrotPostawa, zywe = pel > 0 ? Math.min(1, A[i] / pel) : 0;
    A[i] = tempo > 0 ? Math.min(sufit, Math.min(A[i], sufit * zywe) + silniki) * (0.5 + 0.5 * zywe) : 0;
  }
}

/**
 * Jeden krok lotu gracza (zamiast `krokLotu`). Przed nim scena ustawia to samo co dla `krokLotu`: prędkość i kurs ciała, `ciag`, postawę, `alfaKursu`.
 * szybowanie — strefa planety w locie aerodynamicznym albo null; przyPlanecie — pion prowadzi `sterPionowy`; R — obrót kadłuba (dziób z podniesionym nosem) albo null.
 */
export function krokLotuZPedem(s, w, dt, szybowanie = null, przyPlanecie = false, R = null) {
  const C = s.pedny, K = C.K, sp = s.spec, p = s.p, N = s.naped;
  p.x = s.x; p.y = s.y; p.z = s.z; p.kurs = s.kurs; p.przechyl = s.przechyl; p.pochyl = s.pochyl; p.struga = s.struga;
  C.czynny = true;
  const cos = Math.cos(s.kurs), sin = Math.sin(s.kurs), sterowny = s.ciag > 0;
  const gaz = sterowny && !!w.naprzod && !w.wstecz, stop = sterowny && !!w.wstecz;
  if (!w.wstecz) s.hamowanieHipera = false;
  s.hamulec = stop; s.dopalacz = sterowny && !!w.dopalacz; s.ciagGlowny = gaz ? 1 : 0;
  // — dziób: poziomo z kursu, a podniesiony strzałką w 3D
  let nx = cos, ny = sin, nz = 0;
  const wPionie = !przyPlanecie && s.zadanyKat !== 0 && R !== null;
  if (wPionie) { nx = R[0]; ny = R[3]; nz = R[6]; }
  const vF = s.vx * nx + s.vy * ny + s.vz * nz, v0 = Math.sqrt(s.vx * s.vx + s.vy * s.vy + (szybowanie || wPionie ? s.vz * s.vz : 0));
  // — automat retro: S hamuje, a wsteczny daje dopiero po zatrzymaniu
  if (szybowanie || !stop || s.hamowanieHipera) s.wsteczny = false;
  else if (s.wsteczny) { if (vF > RETRO.zwolnij) s.wsteczny = false; }
  else if (v0 <= RETRO.wlacz) s.wsteczny = true;

  // — dźwignie
  C.moc = dzwignia(C.moc, gaz ? 1 : 0, gaz ? K.ciagWl : K.ciagWyl, dt);
  C.dop = dzwignia(C.dop, gaz && s.dopalacz ? 1 : 0, K.dopWl, dt);
  C.ham = dzwignia(C.ham, stop && !s.wsteczny ? 1 : 0, K.hamWl, dt);
  C.wst = dzwignia(C.wst, s.wsteczny ? 1 : 0, K.ciagWl, dt);
  const bok = (w.bokL ? 1 : 0) - (w.bokP ? 1 : 0), pion = (w.gora ? 1 : 0) - (w.dol ? 1 : 0);
  C.bok = dzwignia(C.bok, bok, K.bokWl, dt); C.pion = dzwignia(C.pion, pion, K.bokWl, dt);
  updateDriveTransmission(N, v0, s.ciagGlowny, dt);            // obroty rdzenia: dźwięk i przyrządy

  const postawa = Number(N.stanceLimit) || 1, limit = N.speedLimit * postawa, szczyt = Math.max(limit, driveBoostSpeed(N));
  const zPedem = s.ped > 0 && gaz;                             // prędkość wyniesiona znad planety zostaje na ciągu (`pedOdlotu`)
  let ax = 0, ay = 0, az = 0;
  // — ciąg główny
  if (C.moc > 0 && sterowny) {
    const kres = limit + (szczyt - limit) * C.dop, a = sp.accel * K.rozped * (Number(N.stanceThrust) || 1) * (1 + DOPALACZ * C.dop) * C.moc * s.ciag;
    if (szybowanie) {
      const t = a * ogr(((s.dopalacz ? 5100 : 1550) - v0) / 140, 0, 1);
      ax += t * szybowanie.dx; ay += t * szybowanie.dy; s.vz += t * szybowanie.dz * dt;
    } else {
      const u = vF / kres, t = a * (u >= 1 ? 0 : krzywa(u)) * (vF < 0 ? 1.35 : 1);
      ax += nx * t; ay += ny * t; az += nz * t;
    }
    // zniszczone silniki po jednej burcie: znos w bok i moment, jak w `krokLotu`
    if (s.znosCiagu !== 0) { const l = -a * s.znosCiagu; ax += -sin * l; ay += cos * l; }
    if (s.momentCiagu !== 0) { const m = s.momentMaks * (s.alfaKursu ? s.alfaKursuPelna : sp.turnAccel * DEG); s._alfaCiagu = ogr(-a * s.momentCiagu, -m, m); }
  }
  // — wsteczny i dysze boczne: słabną ku własnemu limitowi
  if (C.wst > 0) { const t = sp.reverseAccel * C.wst * s.ciag * ogr(1.6 * (1 + vF / (limit * (sp.reverseSpeedFrac || 0.4))), 0, 1); ax -= cos * t; ay -= sin * t; }
  if (C.bok !== 0) {
    const zn = C.bok > 0 ? 1 : -1, vb = (s.vy * cos - s.vx * sin) * zn, t = sp.strafeAccel * s.bokPowietrza * C.bok * ogr(3 * (1 - vb / (K.bok * postawa)), 0, 1);
    ax += -sin * t; ay += cos * t;
  }
  s.vx += ax * dt; s.vy += ay * dt; s.vz += az * dt;

  if (szybowanie) {
    if (s.hamulec && v0 > 0) { const k = Math.max(0, 1 - N.brakeAccel * s.ciag * dt / v0); s.vx *= k; s.vy *= k; s.vz *= k; }
  } else {
    // — chwyt: silniki zbierają prędkość w poprzek dzioba (nie przeciw Q / E ani R / F)
    if (C.moc > 0 && bok === 0 && s.stabilizacja !== false) {
      const f = s.vx * nx + s.vy * ny + s.vz * nz, zPion = wPionie && pion === 0;
      const px = s.vx - f * nx, py = s.vy - f * ny, pz = zPion ? s.vz - f * nz : 0, l = Math.sqrt(px * px + py * py + pz * pz);
      if (l > 1e-3) { const q = Math.min(l, Math.min(K.chwyt, l / K.tauChwyt) * s.bokPowietrza * C.moc * s.ciag * (1 + 0.6 * C.dop) * dt) / l; s.vx -= px * q; s.vy -= py * q; s.vz -= pz * q; }
    }
    // — opór trybu bojowego, hamulec, limit (wszystko wzdłuż całej prędkości, więc tor się nie łamie)
    let k = zPedem ? 1 : Math.pow(N.linearFriction, dt * 60);
    const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + (wPionie ? s.vz * s.vz : 0)) * k;
    if (v > 1e-4) {
      let n = v;
      if (C.ham > 0 && stop) n -= Math.min(n, sp.decel * K.hamuj * s.ciag * C.ham * Math.min(1, 0.2 + v / (0.14 * limit)) * dt);
      const kres = Math.max(limit, s.dopalacz ? szczyt : 0, zPedem ? s.pedPoziom : 0);
      // ponad limitem okręt zwalnia tym mocniej, im szybciej leci, i dochodzi do limitu miękko
      if (n > kres) n = Math.max(kres, n - sp.decel * ogr(1.5 * (n / kres - 1), 0.25, 1.4) * dt);
      k *= n / v;
    }
    s.vx *= k; s.vy *= k; if (wPionie) s.vz *= k;
  }

  // — obrót: ster narasta i gaśnie łagodnie; pełny bieg na ciągu poszerza zakręt
  const pelne = sp.turnRate * DEG * s.obrotMaksPostawa, bieg = gladko(v0 / limit) * C.moc, wmax = pelne * (1 - (1 - K.wBiegu) * bieg);
  C.ster1 = zbliz(C.ster1, (w.lewo ? 1 : 0) - (w.prawo ? 1 : 0), dt / K.ster);
  C.ster += (C.ster1 - C.ster) * (1 - Math.exp(-dt / K.sterGladko));
  if (C.ster1 === 0 && Math.abs(C.ster) < 1e-4) C.ster = 0;
  const zab = s._alfaCiagu * dt; s._alfaCiagu = 0; s.dKurs = 0;
  if (!s.surowyObrot) {
    const q = s.alfaKursu, d = C.ster * wmax - s.omega - zab;
    s.dKurs = q ? ogr(d, -q[1] * dt, q[0] * dt) : ogr(d, -sp.turnAccel * DEG * dt, sp.turnAccel * DEG * dt);
  }
  s.omega += zab + s.dKurs;
  s.kurs = zawin(s.kurs + s.omega * dt);

  // — przechył w zakręt i kiwnięcie dzioba: kąty zadane dla `obrotKadluba.js`. W miejscu prawie nic, bo w doku burta nie może zahaczyć o ścianę.
  const lad = szybowanie ? 0 : przyPlanecie ? s.luzPrzechylu ?? 0 : 1, wl = s.stabilizacja === false || s.poziomowanie ? 0 : lad;
  const celZ = wl * DEG * (-ogr(s.omega / pelne, -1, 1) * K.przechyl * (0.12 + 0.88 * gladko(v0 / (0.6 * limit))) - C.bok * K.przechylBok * gladko(v0 / (0.2 * limit)));
  C.zakret += (celZ - C.zakret) * (1 - Math.exp(-dt / K.tauPrzechyl));
  const celK = wl * K.kiw * DEG * (0.5 * C.moc * (1 - gladko(vF / limit)) - C.ham * gladko(v0 / (0.3 * limit)));
  C.kiw += (celK - C.kiw) * (1 - Math.exp(-dt / K.tauPrzechyl));

  // — pion R / F; puszczony: okręt trzyma wysokość, chyba że leci za podniesionym dziobem
  if (!przyPlanecie && !szybowanie) {
    if (pion !== 0) {
      const cel = K.pion * postawa, zn = s.vz * pion;
      if (zn < 0) s.vz += pion * K.pionTrzymaj * dt; else if (zn < cel) s.vz = pion * Math.min(cel, zn + K.pionA * Math.abs(C.pion) * ogr(3 * (1 - zn / cel), 0.1, 1) * dt);
    } else if (!wPionie) s.vz = zbliz(s.vz, 0, Math.min(K.pionTrzymaj, 0.6 * PION.trzymaj + 3 * Math.abs(s.vz)) * dt);
  }
  s.predkosc = Math.sqrt(s.vx * s.vx + s.vy * s.vy);

  // — obraz: struga i poza dla lotu nad planetą (`obrotKadluba.js` dokłada `przechyl` w locie aerodynamicznym)
  const S = STRUGA_LOTU, Z = POZA_LOTU, moc = gaz ? (s.dopalacz ? S.dopalacz : S.pelny) : S.jalowy;
  s.struga += (moc - s.struga) * (1 - Math.exp(-dt / (moc > s.struga ? S.narasta : S.opada)));
  s.przechyl += (ogr(-s.omega * Z.przechylObrotu - bok * Z.przechylBoku, -Z.przechylMaks, Z.przechylMaks) - s.przechyl) * (1 - Math.exp(-dt / Z.tau));
  s.kroki++;
  return s;
}
