// Ręczny lot z przepustnicą. Kierunek dzioba zostaje w świecie, na niskiej orbicie
// przenosimy go razem z lokalną styczną. Wszystkie odległości w metrach, czasy w sekundach.
import { HIPER_RECZNY as P, HYPERCRUISE_TUNE } from '../../data/driveModes.js';
import { HC_ACTIVE, HC_DROP, dropHypercruise } from '../../game/flight/hypercruise.js';
import { KRES } from '../../game/planeta21/uklad.js';
import { bazaLotuPrzyCiele } from '../../game/ringSzeroki/horyzont.js';
import { MAX_KAT } from '../obrotKadluba.js';
import { macierzNaKwat } from '../plyty/mocowania.js';
import { promienDoKuli } from './trasa.js';
import { nowePodejscieRingu, podejscieRingu } from './podejscieRingu.js';

const DEG = Math.PI / 180;
const ogranicz = (x, a) => Math.max(-a, Math.min(a, x));
const ku = (x, cel, zmiana) => x + ogranicz(cel - x, zmiana);
const wektor = () => ({ x: 0, y: 0, z: 0 });
const iloczyn = (a, b) => a.x*b.x + a.y*b.y + a.z*b.z;
function suma(out, a, fa, b, fb) {
  out.x = a.x*fa + b.x*fb; out.y = a.y*fa + b.y*fb; out.z = a.z*fa + b.z*fb;
}
function prostopadly(out, a, b) {
  const x = a.y*b.z - a.z*b.y, y = a.z*b.x - a.x*b.z, z = a.x*b.y - a.y*b.x;
  const r = Math.sqrt(x*x+y*y+z*z);
  if (r < 1e-8) return false;
  out.x = x/r; out.y = y/r; out.z = z/r;
  return true;
}

export function nowyHiperReczny() {
  return {
    dziob: wektor(), styczna: wektor(), lewa: wektor(), gora: wektor(), pion: wektor(), kierunek: wektor(),
    baza: new Float64Array(9), poza: new Float64Array(9), q: new Float64Array(4),
    ring: nowePodejscieRingu(), ray: { t: Infinity, kula: null, dysk: false, wyjscie: 0 },
    brama: { nr: 0, x: 0, y: 0, z: 0, odWewnatrz: false }, koniec: wektor(), droga: 0,
    kat: 0, przechyl: 0, skret: 0, pochyl: 0, beczka: 0, wznos: 0, pierwszy: true, wyrownaj: false,
    h: Infinity, r: 0, vPion: 0, cialo: null, lokalnie: false, orbita: false,
    zadana: 0, vmax: 0, gaz: 0, powod: '', limit: 0, prog: false, ponowF: false, zejscie: 0
  };
}

export function startHipera(p, hc, s) {
  hc.state = HC_ACTIVE; hc.t = 0; hc.target = null; hc.reason = ''; hc.interrupted = false;
  hc.speed = Math.sqrt(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz);
  p.zadana = Math.max(P.start, hc.speed);
  p.prog = p.ponowF = false; p.zejscie = 0;
  p.skret = p.pochyl = p.beczka = p.wznos = p.przechyl = 0;
  p.wyrownaj = !!s.przylot; p.pierwszy = true; p.lokalnie = false;
  const f = p.dziob, R = s.R, kat = s.kat || 0;
  f.x = R ? R[0] : Math.cos(s.yaw)*Math.cos(kat);
  f.y = R ? R[3] : Math.sin(s.yaw)*Math.cos(kat);
  f.z = R ? R[6] : Math.sin(kat);
}

// Podczas obrotu horyzontu obracamy osie sterów, nie kierunek swobodnego lotu.
function odniesienie(p, s, kule) {
  let k = null, h = Infinity;
  for (let i = 0; i < kule.length; i++) {
    const a = kule[i];
    if (!a.ladowanie) continue;
    const x = s.x-a.x, y = s.y-a.y, z = s.z-a.z, d = Math.sqrt(x*x+y*y+z*z);
    if (d-a.R < h) { k = a; h = d-a.R; p.r = d; }
  }
  const u = p.gora, n = p.pion, H = s.horyzont;
  const udzial = k && H?.k && H.k.id === k.id ? H.t : h < KRES ? 1 : 0;
  u.x = u.y = 0; u.z = 1;
  if (k) {
    const x = s.x-k.x, y = s.y-k.y, z = s.z-k.z;
    n.x = x/p.r; n.y = y/p.r; n.z = z/p.r;
    if (udzial !== 0) {
      bazaLotuPrzyCiele(k, x, y, z, p.baza, udzial);
      u.x = p.baza[6]; u.y = p.baza[7]; u.z = p.baza[8];
    }
  }
  const lokalnie = udzial === 1 && !H?.ring; // na plecach pion jest od osi, więc nie prowadzimy po wielkim kole
  if (!lokalnie || !p.lokalnie || k !== p.cialo) {
    p.kat = Math.asin(ogranicz(iloczyn(p.dziob, u), 1));
    if (lokalnie && (Math.abs(p.kat) < DEG || p.pierwszy && p.wyrownaj)) p.kat = 0;
  }
  p.cialo = k; p.h = h; p.lokalnie = lokalnie;
  // Limit małych globów rośnie z promieniem toru. Do 600 km/s można dojść dopiero na otwartej przestrzeni.
  const dalej = Math.min(1, Math.max(0, (h-KRES)/(P.odlot-KRES)));
  p.vmax = Math.min(P.orbita+(P.kosmos-P.orbita)*dalej, k ? p.r*P.oblot + dalej*P.kosmos : Infinity);
}

function steruj(p, s, w, v, dt) {
  const u = p.gora, t = p.styczna, l = p.lewa, f = p.dziob;
  // Gdy dziób pokrywa się z pionem, kurs wynika z burty (np. po przylocie).
  if (!prostopadly(l, u, f)) {
    if (s.R) { l.x = s.R[1]; l.y = s.R[4]; l.z = s.R[7]; }
    else { l.x = -Math.sin(s.yaw); l.y = Math.cos(s.yaw); l.z = 0; }
  }
  prostopadly(t, l, u);
  if (p.pierwszy && s.R) {
    p.przechyl = Math.atan2(u.x*s.R[1]+u.y*s.R[4]+u.z*s.R[7], u.x*s.R[2]+u.y*s.R[5]+u.z*s.R[8]);
  }
  p.pierwszy = false;
  const bok = Number(!!w?.lewo) - Number(!!w?.prawo);
  const nos = Number(!!w?.dziobGora) - Number(!!w?.dziobDol);
  const obrot = Number(!!w?.beczkaP) - Number(!!w?.beczkaL);
  // Przy dużej prędkości pełne wychylenie najpierw wytraca pęd, a potem zacieśnia zakręt.
  const tempo = 18*DEG / (1 + v/P.orbita);
  p.skret = ku(p.skret, bok*tempo, 16*DEG*dt);
  p.pochyl = ku(p.pochyl, nos*tempo, 22*DEG*dt);
  p.beczka = ku(p.beczka, obrot*75*DEG, 165*DEG*dt);
  if (p.wyrownaj) {
    p.kat = ku(p.kat, 0, 30*DEG*dt);
    p.przechyl = ku(p.przechyl, 0, 75*DEG*dt);
    p.pochyl = p.beczka = 0;
    p.wyrownaj = (p.kat !== 0 || p.przechyl !== 0) && !nos && !obrot;
  }
  p.przechyl += p.beczka*dt;
  if (Math.abs(p.przechyl) > Math.PI) p.przechyl -= Math.sign(p.przechyl)*2*Math.PI;
  if (p.pochyl) p.kat = ogranicz(p.kat + p.pochyl*Math.cos(p.przechyl)*dt, Math.max(Math.abs(p.kat), MAX_KAT));
  const skret = (p.skret - p.pochyl*Math.sin(p.przechyl)/Math.max(.25, Math.cos(p.kat)))*dt;
  suma(t, t, Math.cos(skret), l, Math.sin(skret));
  prostopadly(l, u, t);
  suma(f, t, Math.cos(p.kat), u, Math.sin(p.kat));
  // Kolumny pozy to dziób, lewa burta i dach. Przechył zakrętu dochodzi do beczki pilota.
  const R = p.poza, roll = p.przechyl - p.skret*.8, c = Math.cos(roll), a = Math.sin(roll);
  R[0] = f.x; R[3] = f.y; R[6] = f.z;
  R[1] = l.x*c + (f.y*l.z-f.z*l.y)*a;
  R[4] = l.y*c + (f.z*l.x-f.x*l.z)*a;
  R[7] = l.z*c + (f.x*l.y-f.y*l.x)*a;
  R[2] = f.y*R[7]-f.z*R[4]; R[5] = f.z*R[1]-f.x*R[7]; R[8] = f.x*R[4]-f.y*R[1];
}

// R/F dodają prędkość w pionie. Na dole pierwsze F wyrównuje tor, do zejścia trzeba
// puścić i przytrzymać ponownie. Próg wyznacza ta sama strefa, która chroni planetę na kursie.
function sterPionu(p, hc, w, dt) {
  const pion = Number(!!w?.gora) - Number(!!w?.dol);
  const zapas = p.lokalnie ? p.r - p.cialo.rOmin - P.zapas : Infinity;
  if (pion > 0 || zapas > 2 || !p.lokalnie) {
    p.prog = p.ponowF = false; p.zejscie = 0;
  } else if (pion < 0 && !p.prog) p.prog = true;
  if (p.prog && hc.state === HC_ACTIVE) {
    p.kat = p.pochyl = 0;
    if (!w?.dol) { p.ponowF = true; p.zejscie = 0; }
    else if (p.ponowF) {
      p.zejscie += dt;
      if (p.zejscie + 1e-8 >= P.zejscie) dropHypercruise(hc, 'zejscie');
    }
  }
  const cel = hc.state === HC_DROP || p.prog ? 0 : pion*P.pion;
  const a = P.pionAccel;
  p.wznos = ku(p.wznos, cel, a*dt);
  if (p.lokalnie && (p.wznos < 0 || p.prog)) {
    // Ogranicz tylko składową skierowaną w grunt. Zapas uwzględnia cały bieżący krok.
    const d = Math.max(0, zapas), pol = .5*a*dt;
    const dol = Math.sqrt(pol*pol + 2*a*d) - pol;
    if (p.kat < 0) p.kat = Math.max(p.kat, -Math.asin(Math.min(1, dol/Math.max(1, hc.speed))));
    p.wznos = Math.max(p.wznos, -Math.max(0, dol + Math.min(0, Math.sin(p.kat)*hc.speed)));
  }
}

// Ruch po cięciwie łuku, bez dryfu wysokości od całkowania stycznej. R/F zmieniają
// promień toru, zachowując prędkość styczną. Ten sam łuk prowadzi do znacznika na HUD.
function przesuniecie(p, d, pion, out) {
  if (p.lokalnie && p.kat === 0) {
    const kat = d/(p.r + pion*.5), r = p.r + pion;
    suma(out, p.styczna, r*Math.sin(kat), p.pion, pion - 2*r*Math.sin(kat*.5)**2);
  } else suma(out, p.dziob, d, p.gora, pion);
}

// Suma prędkości na końcach kolejnych kroków hamowania.
function droga(v, b, dt) {
  const n = Math.floor(Math.abs(v)/(b*dt));
  return n*dt*(v - Math.sign(v)*.5*(n+1)*b*dt);
}

export function krokHiperaRecznego(p, hc, s, w, dt, kule, ring, o) {
  hc.t += dt;
  const v = hc.speed, b = P.hamowanie*(hc.interrupted ? HYPERCRUISE_TUNE.interruptDecelMul : 1);
  const D = p.kierunek, pierwszy = p.pierwszy;
  odniesienie(p, s, kule);
  sterPionu(p, hc, w, dt);
  steruj(p, s, w, v, dt);
  // Równy czas W i S cofa zmianę niezależnie od częstotliwości fizyki. Baza pozwala zejść do zera.
  const manetka = w?.wstecz ? -1 : w?.naprzod ? 1 : 0;
  if (manetka) p.zadana = Math.max(0, (p.zadana + P.baza)*Math.exp(manetka*P.manetka*dt) - P.baza);
  p.zadana = Math.min(p.vmax, p.zadana);
  if (hc.state === HC_ACTIVE && p.zadana <= .01) dropHypercruise(hc, 'brake');
  if (hc.state === HC_DROP) p.zadana = 0;
  p.limit = p.vmax; p.powod = '';
  const ster = Math.max(Math.abs(p.skret),Math.abs(p.pochyl));
  if (ster > 0) {
    const zakret = P.zakret*18*DEG / (ster*(1+v/P.orbita));
    if (zakret < p.limit) { p.limit = zakret; p.powod = 'Skręt'; }
  }
  if (p.prog && hc.state === HC_ACTIVE)
    p.powod = p.ponowF ? 'Przytrzymaj F, aby zejść' : 'Ponów i przytrzymaj F, aby zejść';
  const cel = Math.min(p.zadana, p.limit);
  const rozped = P.rozped*Math.min(1, hc.t/P.rozruch);
  let nowa = ku(v, cel, (cel < v ? b : rozped)*dt);
  p.orbita = p.lokalnie && p.kat === 0 && p.wznos === 0;
  suma(D, p.dziob, nowa, p.gora, p.wznos);
  const laczna = Math.sqrt(iloczyn(D, D));
  if (laczna > 0) { D.x /= laczna; D.y /= laczna; D.z /= laczna; }
  else suma(D, p.dziob, 1, p.gora, 0);
  const r = podejscieRingu(p.ring, ring, s, D, b, dt, p.orbita, kule);
  if (r.brama) p.brama.odWewnatrz = (s.x-ring.x)**2 + (s.y-ring.y)**2 < ring.r*ring.r;
  const a = promienDoKuli(s.x,s.y,s.z,D.x,D.y,D.z,kule,p.ray);
  // Na stycznej z F pion hamuje osobno. Prosta wbiegająca w kulę nie jest torem orbity.
  const chronionyPion = p.lokalnie && a.kula === p.cialo && !a.dysk && p.kat === 0;
  const wolne = chronionyPion ? Infinity : Math.max(0, a.t - P.zapas);
  const limitKuli = wolne <= b*dt*dt ? 0 : Math.sqrt(2*b*wolne) - b*dt;
  const blokada = r.wyjdz ? 'HIPERCRUISE: ściana ringu na kursie' :
    limitKuli === 0 ? (a.dysk ? 'HIPERCRUISE: pierścienie na kursie' : 'HIPERCRUISE: ciało na kursie') : '';
  if (pierwszy && blokada) return blokada;
  if (r.limit < p.limit) { p.limit = r.limit; p.powod = 'Ring'; }
  if (limitKuli < p.limit) { p.limit = limitKuli; p.powod = a.dysk ? 'Pierścienie' : a.kula.nazwa || 'Planeta'; }
  // Kontrola przeszkód obejmuje cały wektor także w czasie wyjścia.
  const doRingu = Math.max(0, Math.sqrt(2*b*Math.max(0, r.droga-1000)) - b*dt);
  const bezpieczna = blokada ? 0 : Math.min(Math.max(r.limit, laczna - b*dt), doRingu, limitKuli);
  const mnoz = laczna > bezpieczna ? bezpieczna/laczna : 1;
  nowa *= mnoz; p.wznos *= mnoz;
  hc.speed = nowa; hc.vcap = p.limit;
  p.gaz = nowa < v-.01 || !nowa ? 0 : nowa > v+.01 ? 1 : .3 + .45*nowa/p.vmax;
  p.vPion = (p.cialo ? iloczyn(D, p.pion) : D.z)*laczna*mnoz;
  o.kinematyka = true; o.duch = laczna*mnoz > P.bezStyku; o.reczny3D = p;
  o.kat = Math.asin(ogranicz(p.dziob.z,1)); o.omega = p.skret;
  const koniec = p.koniec;
  przesuniecie(p, nowa*dt, p.wznos*dt, koniec);
  o.vx = koniec.x/dt; o.vy = koniec.y/dt; o.vz = koniec.z/dt;
  const d = droga(nowa, b, dt), dz = droga(p.wznos, P.pionAccel, dt);
  p.droga = Math.sqrt(Math.max(0, d*d + dz*dz + 2*d*dz*Math.sin(p.kat)));
  przesuniecie(p, nowa*dt + d, p.wznos*dt + dz, koniec);
  koniec.x += s.x; koniec.y += s.y; koniec.z += s.z;
  if (nowa > 0 || p.wznos !== 0) return '';
  return blokada || 'manual';
}

// Silnik belek całkuje prędkość kątową w świecie. Śledzenie pełnej pozy jest ciągłe
// także przy pionowym dziobie, gdzie z samego kursu i pochylenia ginie obrót burty.
export function obrotHipera(p, b, config, dt) {
  const lin = Math.exp(config.linearDamping*dt);
  b.vel.x *= lin; b.vel.y *= lin; b.vel.z *= lin;
  const q = b.quat, a = macierzNaKwat(p.poza, p.q, 0);
  const x = a[1]*q.w - a[0]*q.x - a[2]*q.z + a[3]*q.y;
  const y = a[2]*q.w - a[0]*q.y - a[3]*q.x + a[1]*q.z;
  const z = a[3]*q.w - a[0]*q.z - a[1]*q.y + a[2]*q.x;
  const znak = a[0]*q.w+a[1]*q.x+a[2]*q.y+a[3]*q.z < 0 ? -1 : 1;
  const k = znak*Math.min(15, 85*DEG/Math.max(1e-9,Math.sqrt(x*x+y*y+z*z)));
  b.angVel.x = k*x; b.angVel.y = k*y; b.angVel.z = k*z;
}

export function odczytHipera(p, h) {
  h.reczny3D = !!p;
  h.brama = h.koniecHamowania = null;
  h.orbita = !!p?.orbita;
  h.h = null; h.vPion = h.gaz = h.zadana = h.limit = h.drogaHamowania = 0; h.powod = '';
  if (!p) return;
  h.vmax = p.vmax; h.gaz = p.gaz; h.zadana = p.zadana; h.limit = p.limit; h.powod = p.powod;
  h.h = p.cialo && p.h < 2*p.cialo.R ? p.h : null;
  h.vPion = p.vPion; h.drogaHamowania = p.droga; h.koniecHamowania = p.koniec;
  if (p.ring.brama) {
    const g = p.brama;
    g.nr = p.ring.brama; g.x = p.ring.x; g.y = p.ring.y; g.z = p.ring.z; h.brama = g;
  }
}
