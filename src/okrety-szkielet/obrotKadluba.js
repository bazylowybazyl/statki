// Osie gracza w kosmosie i nad planetą. +X to dziób, +Y lewa burta.
// Pochylenie mierzymy od horyzontu, beczkę wokół aktualnego dziobu.
// Strzałki dziobu działają WZGLĘDEM KADŁUBA, jak drążek (prośba użytkownika
// 2026-12-21: „jak obrócę statek w lewo i kliknę strzałkę w dół, to powinien
// iść w lewo”): dziób idzie ku dachowi / spodowi okrętu. Przy przechyle φ
// pochylenie od horyzontu rośnie o cos φ tempa, resztę niesie skręt kursu
// −sin φ / cos(kąt) — po przechyle w lewo „dziób w górę” skręca w lewo,
// na plecach opuszcza dziób. Bez przechyłu — czyste pochylenie.
//
// DWA TRYBY (`s.trybObrotu`, przełącznik w grze F2 „Obrót strzałkami” — tymczasowy, czeka na ocenę użytkownika):
// - 'dysze' (domyślny; prośba użytkownika 2026-12-21: „czy to skręcanie strzałkami jest fizyczne — silnikowe? mam
//   wrażenie, że hardcoded i fake”): obrót ustawienia kadłuba to PRZYSPIESZENIE KĄTOWE z momentu dysz manewrowych
//   i bezwładności (`momentDysz.js` → `s.alfaDysz`, budżet osi kadłuba). Stabilizacja (domyślnie włączona — decyzja
//   użytkownika 2026-12-21: „to zależy czy będzie włączona stabilizacja. dzisiaj jej w grze nie ma, więc załóżmy, że JEST
//   domyślnie”) to komputer lotu: strzałka zadaje tempo obrotu (drążek), dysze je rozpędzają; po puszczeniu dysze
//   hamują i trzymają ustawienie. Bez stabilizacji strzałka to sam moment dysz wokół osi kadłuba, a puszczona —
//   okręt obraca się dalej, aż go wyhamujesz (Spacja wyrównuje i wtedy dysze też hamują).
// - 'dawny': tempo obrotu wpisane wprost w prędkość kątową ciała (regulator P), jak przed dyszami.
// KURS A/D (prośba użytkownika 2026-12-21: „przenieś też A/D na moment z dysz”): w trybie 'dysze' tempo kursu `s.omega`
// (wokół pionu) zmienia moment tych samych dysz (`lot.js`, `krokKursuDysz`; `s.alfaKursu`), a obrót ustawienia dostaje
// resztę budżetu. Bez stabilizacji A/D to pełny moment dysz zwrotu w osi kadłuba (Z). Tryb 'dawny' — tabela modelu lotu.
const DEG = Math.PI / 180;
const PI = Math.PI;
export const MAX_KAT = 76 * DEG;
const limit = (x, maks) => Math.min(maks, Math.max(-maks, x));
function zawin(a) {
  return a > PI ? a - 2*PI : a < -PI ? a + 2*PI : a;
}

/** Komputer lotu w trybie 'dysze' (stabilizacja): tempa zadane drążkiem i sufity trzymania [rad/s]. */
export const STER_OBROTU = Object.freeze({
  tempoDziobu: 23 * DEG,     // ↓ / ↑ (jak dawne tempo kąta zadanego)
  tempoBeczki: 90 * DEG,     // ← / →
  trzymajPochyl: 28 * DEG,   // trzymanie pochylenia przy kącie zadanym / w locie ręcznym nad planetą
  poziomujPochyl: 62 * DEG,  // trzymanie poziomu
  trzymajBeczke: 115 * DEG,
  zapas: 0.75,               // prawo trzymania hamuje tą częścią budżetu dysz (reszta — zapas na sprzężenia osi)
  spokoj: 0.003              // [rad, rad/s] koniec poziomowania Spacją bez stabilizacji
});

export function wyrownajKadlub(s) {
  s.zadanyKat = s.zadanyPrzechyl = s.tempoBeczki = s.skretDziobu = 0;
  s.cmdDziob = s.cmdBeczka = s.cmdKurs = 0;
  s.poziomowanie = true;
  s.zadanyKurs = NaN;          // kurs trzymany od nowa z bieżącego (Spacja, automat, przestawienie okrętu)
}

export function sterujKadlubem(s, w, dt) {
  if (s.trybObrotu === 'dawny') { sterujKadlubemDawny(s, w, dt); return; }
  // tryb 'dysze': tylko polecenia drążka; kąty zadane prowadzi `obrocKadlub` (zna budżet dysz i ustawienie)
  s.cmdDziob = Number(!!w.dziobGora) - Number(!!w.dziobDol);
  s.cmdBeczka = Number(!!w.beczkaP) - Number(!!w.beczkaL);
  s.cmdKurs = Number(!!w.lewo) - Number(!!w.prawo);
  if (s.cmdDziob || s.cmdBeczka) s.poziomowanie = false;   // strzałka przejmuje stery od wyrównywania (Spacja, Home)
}

function sterujKadlubemDawny(s, w, dt) {
  const pion = Number(!!w.dziobGora) - Number(!!w.dziobDol);
  const beczka = Number(!!w.beczkaP) - Number(!!w.beczkaL);
  // Dziób względem kadłuba: przechył zadany (regulator trzyma go przy
  // kadłubie) rozkłada tempo na pochylenie od horyzontu i skręt kursu.
  const tempo = pion * 23 * DEG, fi = s.zadanyPrzechyl;
  s.zadanyKat = limit(s.zadanyKat + tempo * Math.cos(fi) * dt, MAX_KAT);
  if (Math.abs(s.zadanyKat) < 1e-9) s.zadanyKat = 0;
  const skret = -tempo * Math.sin(fi) / Math.cos(s.zadanyKat);
  s.skretDziobu = Math.abs(skret) < 1e-9 ? 0 : skret;
  // Rozpędzenie i wyhamowanie w 1/3 s. Po puszczeniu zachowujemy
  // przechył, również po przekroczeniu pionu i po locie na plecach.
  const v = s.tempoBeczki;
  s.tempoBeczki += limit(beczka * 90 * DEG - v, dt * 270 * DEG);
  s.zadanyPrzechyl = zawin(s.zadanyPrzechyl + (v + s.tempoBeczki) * 0.5 * dt);
  if (Math.abs(s.zadanyPrzechyl) < 1e-9) s.zadanyPrzechyl = 0;
}

/**
 * Obrót kadłuba w kroku. Tryb 'dysze' potrzebuje budżetu dysz `s.alfaDysz` (scena: `liczMoment`); bez niego — dawny.
 * p — strefa planety (baza styczna, odczyty ustawienia) albo null (kosmos: R — macierz obrotu ciała).
 */
export function obrocKadlub(s, b, poziomuj, dt, p, R) {
  if (s.trybObrotu === 'dawny' || !s.alfaDysz) obrocKadlubDawny(s, b, poziomuj, dt, p, R);
  else obrocKadlubDysze(s, b, poziomuj, dt, p, R);
}

// Rozkład na zmianę kursu, obrót wokół poziomej osi poprzecznej
// i obrót wzdłuż kadłuba. W kosmosie bazą jest układ świata.
export function obrocKadlubDawny(s, b, poziomuj, dt, p, R) {
  const a = p?.stan;
  s.zadanyKurs = NaN; s.poziomowanie = false;
  // Skręt od dziobu działa tylko w kroku, w którym gracz trzymał strzałkę
  // (`sterujKadlubem` — bez niego: automat, grunt, rozbicie — brak skrętu).
  const skret = s.skretDziobu || 0;
  s.skretDziobu = 0;
  s.cmdDziob = s.cmdBeczka = 0;
  if (s.uDysz) s.uDysz.fill(0);
  if (a?.przylot) {
    b.angVel.x = b.angVel.y = b.angVel.z = s.omega = s.obrotZ = 0;
    return;
  }
  // Zwykły lot poziomy i automat skoku zachowują stabilizator +Z.
  // Odwrócony kadłub potrzebuje pełnego kąta, bo sin(π) = 0.
  if (!p && !s.zadanyKat && !s.zadanyPrzechyl && R[8] > 0.9999) {
    b.angVel.x = poziomuj * R[5];
    b.angVel.y = -poziomuj * R[2];
    return;
  }
  const kat = a ? a.kat : Math.asin(limit(R[6], 1));
  const przechyl = a ? a.przechyl : Math.atan2(R[7], R[8]);
  // Podczas zakrętu A/D dodaj łagodny przechył do zadanego przez gracza.
  const zakret = a?.reczny ? limit(-0.88 * s.omega + s.przechyl * 0.6, 0.58) : 0;
  const blad = zawin(zawin(s.zadanyPrzechyl + zakret - s.tempoBeczki * dt) - przechyl);
  const obrot = limit(s.tempoBeczki + blad * poziomuj, 115 * DEG);
  const tempo = a?.reczny || s.zadanyKat !== 0 ? 28 * DEG : 62 * DEG;
  const pochyl = limit((s.zadanyKat - kat) * poziomuj, tempo);
  // Osie z połowy kroku, by jednoczesne pochylenie i beczka nie
  // dopisywały skrętu. Silnik całkuje jeden wektor prędkości kątowej.
  const kurs = (a ? a.kurs : Math.atan2(R[3], R[0])) + 0.5*dt*(s.omega + skret);
  const nos = kat + 0.5*dt*pochyl;
  const c = Math.cos(kurs), f = Math.sin(kurs), poziom = Math.cos(nos)*obrot;
  const x = f*pochyl + c*poziom, y = -c*pochyl + f*poziom;
  // Przy pochylonym dziobie część beczki leży na osi pionowej, a przy
  // przechyle strzałka dziobu skręca kurs. Oba obroty wokół pionu zdejmujemy
  // z odczytu kursu modelu lotu na wejściu następnego kroku (A/D zostaje jego).
  s.obrotZ = Math.sin(nos)*obrot + skret;
  const z = s.omega + s.obrotZ;
  const v = b.angVel;
  if (!p) {
    v.x = x; v.y = y; v.z = z;
    return;
  }
  const m = p.baza;
  v.x = m[0]*x + m[3]*y + m[6]*z;
  v.y = m[1]*x + m[4]*y + m[7]*z;
  v.z = m[2]*x + m[5]*y + m[8]*z;
}

// Tempo ku celowi e przy budżecie hamowania alfa: rośnie z błędem jak regulator P (k), ale nie szybciej, niż dysze
// wyhamują przed celem (√(2 · zapas · α · |e|)), i nie ponad sufit. Bez dysz (α = 0) — 0: nie ma czym hamować.
function ku(e, k, alfa, sufit) {
  const ae = Math.abs(e);
  if (ae < 1e-12 || !(alfa > 0)) return 0;
  const v = Math.min(k * ae, sufit, Math.sqrt(2 * STER_OBROTU.zapas * alfa * ae));
  return e > 0 ? v : -v;
}
// Przyspieszenie wzdłuż osi a (składowe w osiach kadłuba) w stronę znaku sg: budżety osi A = [X+, X−, Y+, Y−, Z+, Z−]
// dzielone przez udział osi — najsłabsza oś ogranicza.
// Udział osi < 0,1 się nie liczy: oś z wybitymi dyszami (budżet 0) zerowałaby wszystko przy ułamku stopnia przechyłu.
export function alfaWzdluz(A, a0, a1, a2, sg) {
  let m = Infinity;
  if (a0 > 0.1 || a0 < -0.1) m = Math.min(m, A[sg * a0 > 0 ? 0 : 1] / Math.abs(a0));
  if (a1 > 0.1 || a1 < -0.1) m = Math.min(m, A[sg * a1 > 0 ? 2 : 3] / Math.abs(a1));
  if (a2 > 0.1 || a2 < -0.1) m = Math.min(m, A[sg * a2 > 0 ? 4 : 5] / Math.abs(a2));
  return m === Infinity ? 0 : m;
}
// Droga hamowania przy tempie w i przyspieszeniu hamującym alfa (ze znakiem w).
const droga = (w, alfa) => (alfa > 0 ? w * Math.abs(w) / (2 * alfa) : 0);

// Zmiana tempa osi d w granicach budżetu g (= α · dt w stronę d), z którego kurs A / D już wziął u.
function reszta(d, u, g) {
  if (d > 0) return Math.min(d, Math.max(0, g - u));
  return Math.max(d, Math.min(0, -g - u));
}
// Udział budżetu osi (−1 … 1) z łącznej zmiany tempa w tym kroku.
function udzial(q, plus, minus, dt) {
  const g = (q > 0 ? plus : minus) * dt;
  return g > 0 ? limit(q / g, 1) : 0;
}

/**
 * Tryb 'dysze'. Prędkość kątowa ciała = kurs modelu lotu (s.omega wokół pionu) + obrót USTAWIENIA. Ustawienie odczytujemy
 * z ciała (poziome składowe + pionowa z poprzedniego kroku `s.obrotZ0`, po tłumieniu silnika belek), w osiach kadłuba
 * zmieniamy je najwyżej o budżet dysz × dt i piszemy z powrotem (tłumienie silnika belek skompensowane — w próżni obrót
 * nie gaśnie sam). Udziały budżetu osi (−1…1) → `s.uDysz` (obraz dysz).
 */
function obrocKadlubDysze(s, b, poziomuj, dt, p, R) {
  const a = p?.stan, A = s.alfaDysz;
  const cp = s.cmdDziob || 0, cr = s.cmdBeczka || 0, ck = s.cmdKurs || 0;
  s.cmdDziob = s.cmdBeczka = s.cmdKurs = 0;
  s.skretDziobu = 0; s.tempoBeczki = 0;
  // osie kadłuba w układzie lokalnym (kosmos — świat; planeta — baza styczna, Z — pion planety)
  let nx, ny, nz, lx, ly, lz, ux, uy, uz;
  if (p) { nx = p.dx; ny = p.dy; nz = p.dz; lx = p.lx; ly = p.ly; lz = p.lz; ux = p.ux; uy = p.uy; uz = p.uz; }
  else { nx = R[0]; ny = R[3]; nz = R[6]; lx = R[1]; ly = R[4]; lz = R[7]; ux = R[2]; uy = R[5]; uz = R[8]; }
  const v = b.angVel, m = p ? p.baza : null;
  const wx = m ? m[0]*v.x + m[1]*v.y + m[2]*v.z : v.x;
  const wy = m ? m[3]*v.x + m[4]*v.y + m[5]*v.z : v.y;
  const wz = s.obrotZ0 || 0;
  // tempa w osiach kadłuba: beczka (X), pochylenie (Y — dodatnie: dziób w dół), zwrot (Z)
  let wp = wx*nx + wy*ny + wz*nz, wq = wx*lx + wy*ly + wz*lz, wr = wx*ux + wy*uy + wz*uz;
  const kat = a ? a.kat : Math.asin(limit(nz, 1));
  const fi = a ? a.przechyl : Math.atan2(lz, uz);
  const kurs = a ? a.kurs : Math.atan2(ny, nx);
  // oś „dziób w górę od horyzontu” (pozioma, poprzeczna do kursu) i jej składowe w osiach kadłuba
  const hx = Math.sin(kurs), hy = -Math.cos(kurs);
  const h0 = hx*nx + hy*ny, h1 = hx*lx + hy*ly, h2 = hx*ux + hy*uy;
  const wh = wx*hx + wy*hy;
  // tempo kursu od obrotu ustawienia: (ω · pion − (ω · dziób) · sin kąta) / cos² kąta — beczka wokół dziobu go nie zmienia
  const ck2 = Math.max(0.06, 1 - nz*nz);
  const ms = s.obrotMaksPostawa ?? 1, T = STER_OBROTU;
  const stab = !s.surowyObrot;
  // przyspieszenia wzdłuż osi h (pochylenie od horyzontu), dziobu (beczka) i pionu lokalnego (kurs) — bez domknięć
  // (krok fizyki bez alokacji): `alfaWzdluz(A, h0, h1, h2, sg)`, `A[sg > 0 ? 0 : 1]`, `alfaWzdluz(A, nz, lz, uz, sg)`
  // KURS (2026-12-21): stabilizacja trzyma też kurs — beczka zaczęta przy hamującym pochyleniu potrzebuje momentu zwrotu,
  // żeby oś obrotu nadążała za dziobem; słabe dysze zwrotu (Atlas 10°/s²) zostawiały skręt, którego nikt nie zdejmował
  // (~1,2° przy wyrównaniu z pleców). Kąt zadany kursu idzie za kadłubem, gdy kurs zmienia A/D (model lotu, s.omega),
  // drążek w przechyle albo okręt bez stabilizacji; Spacja i automat biorą go od nowa (`wyrownajKadlub`).
  const sledzKurs = !stab || cp !== 0 || Math.abs(s.omega) > 1e-4 || !!a?.przylot || !(s.zadanyKurs === s.zadanyKurs);
  let up = 0, uq = 0, ur = 0, koniecPoziomowania = false;
  // kąty zadane idą za kadłubem przy wciśniętej strzałce (i bez stabilizacji) — liczone PO kroku dysz: miejsce, w którym
  // okręt stanie, hamując pełnym budżetem krokami dt (w · dt / 2 + w² / 2α; z tempem sprzed kroku przestrzeliwał o ~3%,
  // z ciągłym w² / 2α stawał o w · dt / 2 przed kątem i regulator dochodził do niego ~0,5 s)
  let sledzKat = !stab, sledzPrzechyl = !stab, granica = 0;
  if (stab) {
    let Dx = 0, Dy = 0, Dz = 0;
    if (a?.przylot) {
      // po TRAVEL TO dziobem do planety: dysze hamują obrót i trzymają ustawienie do pierwszego polecenia
      s.zadanyKat = limit(kat, MAX_KAT); s.zadanyPrzechyl = fi;
    } else {
      // beczka wokół dziobu
      let rn;
      if (cr) {
        rn = cr * T.tempoBeczki * ms;
        sledzPrzechyl = true;
      } else {
        // w zakręcie A/D nad planetą (lot ręczny) łagodny przechył dochodzi do zadanego
        const zakret = a?.reczny ? limit(-0.88 * s.omega + s.przechyl * 0.6, 0.58) : 0;
        const e = zawin(zawin(s.zadanyPrzechyl + zakret) - fi);
        rn = ku(e, poziomuj, A[-e > 0 ? 0 : 1], T.trzymajBeczke * ms);
      }
      // pochylenie od horyzontu (oś h) i skręt kursu (pion) z drążka
      let kr, yr = 0;
      if (cp) {
        const tempo = cp * T.tempoDziobu * ms, c = Math.cos(fi), sn = Math.sin(fi);
        kr = tempo * c;
        yr = -tempo * sn / Math.max(0.25, Math.cos(kat));
        // granica ±MAX_KAT: dysze hamują przed nią (prawo trzymania ku granicy)
        const sg = kr > 0 ? 1 : -1;
        const lim = ku(sg * MAX_KAT - kat, poziomuj, alfaWzdluz(A, h0, h1, h2, -sg), Infinity);
        if (kr !== 0 && sg * kr >= sg * lim) { kr = lim; granica = sg; }
        sledzKat = true;
      } else {
        const tempo = (a?.reczny || s.zadanyKat !== 0 ? T.trzymajPochyl : T.poziomujPochyl) * ms;
        const e = s.zadanyKat - kat;
        kr = ku(e, poziomuj, alfaWzdluz(A, h0, h1, h2, -e), tempo);
      }
      // trzymanie kursu obrotem wokół pionu (nie zmienia kąta ani przechyłu)
      let yk = 0;
      if (!sledzKurs) { const e = zawin(s.zadanyKurs - kurs); yk = ku(e, poziomuj, alfaWzdluz(A, nz, lz, uz, -e), T.trzymajPochyl * ms); }
      Dx = rn*nx + kr*hx; Dy = rn*ny + kr*hy; Dz = rn*nz + yr + yk;
    }
    // koniec wyrównywania bez stabilizacji: ostatni krok dysz gasi obrót DO ZERA — resztki (do `spokoj`) nikt by potem nie
    // zdjął i okręt przechylałby się ~0,2°/s. Kurs A/D też ma stać (model lotu hamuje go w czasie wyrównywania).
    if (s.poziomowanie && s.stabilizacja === false && Math.abs(s.omega) < 1e-4 &&
      Math.abs(s.zadanyKat - kat) < T.spokoj && Math.abs(zawin(s.zadanyPrzechyl - fi)) < T.spokoj &&
      Math.abs(wp) + Math.abs(wq) + Math.abs(wr) < T.spokoj) { Dx = Dy = Dz = 0; koniecPoziomowania = true; }
    // zmiana w osiach kadłuba w granicach budżetu dysz (każda oś osobno — skalowanie całej zmiany do najciaśniejszej osi
    // dławiło korekty pochylenia i zwrotu w czasie beczki i skręt kursu rósł kilka razy bardziej)
    const dp = Dx*nx + Dy*ny + Dz*nz - wp, dq = Dx*lx + Dy*ly + Dz*lz - wq, dr = Dx*ux + Dy*uy + Dz*uz - wr;
    const ap = dp > 0 ? A[0] : A[1], aq = dq > 0 ? A[2] : A[3], ar = dr > 0 ? A[4] : A[5];
    // część budżetu, którą w tym kroku zużył kurs A / D (`s.dKurs` wokół pionu, rozłożone na osie kadłuba)
    const gp = s.dKurs * nz, gq = s.dKurs * lz, gr = s.dKurs * uz;
    const sp = reszta(dp, gp, ap * dt), sq = reszta(dq, gq, aq * dt), sr = reszta(dr, gr, ar * dt);
    wp += sp; wq += sq; wr += sr;
    up = udzial(sp + gp, A[0], A[1], dt); uq = udzial(sq + gq, A[2], A[3], dt); ur = udzial(sr + gr, A[4], A[5], dt);
  } else {
    // bez stabilizacji kąty zadane idą za kadłubem (włączenie stabilizacji hamuje płynnie); strzałka = pełny moment dysz wokół osi kadłuba; dziób ku dachowi to obrót wokół −Y
    if (s.tlumObrotu > 0) { const g = Math.exp(-s.tlumObrotu * dt); wp *= g; wq *= g; wr *= g; }   // powietrze hamuje obrót
    if (cr) { const al = A[cr > 0 ? 0 : 1]; wp += cr * al * dt; up = al > 0 ? cr : 0; }
    if (cp) { const al = A[cp > 0 ? 3 : 2]; wq -= cp * al * dt; uq = al > 0 ? -cp : 0; }
    if (ck) { const al = A[ck > 0 ? 4 : 5]; wr += ck * al * dt; ur = al > 0 ? ck : 0; }
  }
  // zapis: ustawienie i kurs A/D wokół pionu / tłumienie silnika (kompensata — hamują dysze, nie sztuczne tłumienie)
  const ox = wp*nx + wq*lx + wr*ux, oy = wp*ny + wq*ly + wr*uy, oz = wp*nz + wq*lz + wr*uz;
  const k = Math.exp((b.config?.angularDamping || 0) * dt);
  const X = ox * k, Y = oy * k, Z = (oz + s.omega) * k;
  if (sledzKat) {
    const whn = ox*hx + oy*hy;
    s.zadanyKat = granica ? granica * MAX_KAT : limit(kat + 0.5 * whn * dt + droga(whn, alfaWzdluz(A, h0, h1, h2, -whn)), MAX_KAT);
  }
  if (sledzPrzechyl) s.zadanyPrzechyl = zawin(fi + 0.5 * wp * dt + droga(wp, A[-wp > 0 ? 0 : 1]));
  if (sledzKurs) {
    const wkn = (oz - wp * nz) / ck2;
    s.zadanyKurs = a?.przylot ? kurs : zawin(kurs + (s.omega + 0.5 * wkn) * dt + droga(wkn, alfaWzdluz(A, nz, lz, uz, -wkn)));
  }
  s.obrotZ = oz * k;
  if (m) {
    v.x = m[0]*X + m[3]*Y + m[6]*Z;
    v.y = m[1]*X + m[4]*Y + m[7]*Z;
    v.z = m[2]*X + m[5]*Y + m[8]*Z;
  } else { v.x = X; v.y = Y; v.z = Z; }
  const u = s.uDysz;
  if (u) { u[0] = up; u[1] = uq; u[2] = ur; }
  // znacznik wyrównywania liczy się tylko bez stabilizacji (z nią kąt zadany 0 i tak trzyma) — nie zostaje na później
  if (s.stabilizacja !== false || (koniecPoziomowania && wp === 0 && wq === 0 && wr === 0)) s.poziomowanie = false;
}
