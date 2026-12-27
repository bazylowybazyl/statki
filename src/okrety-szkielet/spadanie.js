// SPADANIE NA PLANETĘ — zestrzelony okręt (gracza i każdy inny) traci wysokość, wpada w powietrze i rozpada się po drodze.
// Czysty rdzeń: liczy worker, strona dostaje migawkę (`zbierzSpadki`).
//
// Kto spada: okręt, który nie działa (zniszczony, rozbity, bez żadnego silnika), poniżej `KRES` nad planetą z danymi terenu.
// Wyżej wrak dryfuje jak dotąd, więc walka przy ringu (350 km) się nie zmienia.
// Lot ciał, grunt i wodę prowadzi `wrakPlanety.js` (`krokWraku`), tak samo dla gracza i dla reszty. Tu jest to, co dzieje się
// w powietrzu:
//   - NAPÓR odrywa poszycie: najpierw od strony, w którą bije powietrze, i tam, gdzie płyty są już postrzelane;
//   - NAPÓR ZGINA KADŁUB: ponad nośność kadłub męczy się, a potem pęka w najsłabszym przekroju. Części lecą dalej osobno,
//     lżejsze hamują mocniej, więc szczątki rozciągają się na wiele kilometrów;
//   - ŻAR każdej części liczy ten sam wzór co żar okrętu (`grzaniePowietrza`), tylko z mniejszym promieniem czoła. Przy ziemi
//     i przy małej prędkości nic się nie żarzy, bez osobnego warunku;
//   - POŻAR to ogień rozprutego kadłuba, który podsyca pęd powietrza. Wrak pali się nim do samej ziemi i gaśnie, gdy stanie.
//     Sprawny okręt nigdy go nie ma.
// Losowość ma własne ziarno z numeru okrętu, więc nie przesuwa losowania płyt ani broni.
import { KRES, bazaLotu } from '../game/planeta21/uklad.js';
import { gestoscOdczuwalna, powietrzeCiala } from '../game/planeta21/powietrzeCial.js';
import { grzaniePowietrza } from './aerodynamika.js';
import { strefaPlanety } from './lotPlanetarny.js';
import { Stepka } from './osrodek/stepka.js';
import { PRZYCZYNA } from './plyty/mocowania.js';
import { TYP_WN } from './wnetrznosci/wnetrznosci.js';
import { krokPlytWraku, krokWraku, osrodekStrefy } from './wrakPlanety.js';

/**
 * naporKadluba — napór [Pa], przy którym cały, nienaruszony kadłub zaczyna się męczyć; meczenie — ile sekund podwójnego naporu
 * łamie przekrój; pekniec — ile razy okręt może pęknąć, zanim zostaną części, których napór już nie złamie; naporPlyty — średni napór, który odrywa zdrową płytę od strony naporu; nity — o ile mocniej trzyma się najlepiej
 * przynitowana połowa płyt (bez niej do ziemi dolatywał goły szkielet); zawietrzna — ile naporu czuje płyta
 * schowana za kadłubem; plytNaKrok, oderwanNaKrok — ile płyt sprawdza i najwyżej odrywa jeden krok; obrot, obrotCzesci — do
 * jakiego tempa powietrze rozkręca kadłub i odłamaną część [rad/s]; wtorne — odstęp wybuchów w środku [s]; upadkow — ile części najwyżej wybucha przy upadku; kula — rozmiar wybuchu
 * przy upadku w promieniach ciała [kadłub, część]; ziemia — prędkość wyrzuconej ziemi w prędkościach upadku [kadłub, część]; czolo — promień czoła
 * części do wzoru na żar, w udziale promienia; maks — ile okrętów naraz rozpada się w powietrzu (reszta tylko spada).
 */
export const SPADANIE = { naporKadluba: 60000, meczenie: 2.4, przekroj: [0.2, 0.8], pekniec: 6, naporPlyty: 190000, nity: 8, zawietrzna: 0.25, plytNaKrok: 48,
  oderwanNaKrok: 3, obrot: 0.09, obrotCzesci: 0.4, wtorne: [0.7, 2.2], wtornych: 10, upadkow: 8, kula: [0.75, 0.6], ziemia: [1.6, 1.25],
  czolo: 0.12, maks: 6 };
const K = 14, CIAL = 8;
/** Część w migawce: x, y, z, vx, vy, vz (świat fizyki), promień, żar 0…1, pożar 0…1, napór [Pa], numer ciała w `model.bodies`. */
export const CZESC_SPADKU = 11;

const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
const _p = [0, 0, 0], _a = { temp: 0, rho: 0, cis: 0, dzwiek: 0 }, _ile = new Float64Array(K), _sy = new Float64Array(K), _sz = new Float64Array(K);

/** Okręt nie utrzyma się nad planetą: nie działa albo nie został mu żaden silnik. */
function bezwladny(sc, ok) {
  if (ok.zniszczony || !ok.dzialajacy) return true;
  return sc.wnetrznosci.wl && !!ok.wn && ok.wn.W.silniki.n > 0 && ok.wn.silZywe === 0;
}

class Spadek {
  constructor(sc, ok, p) {
    const o = ok.d.obrys;
    this.ok = ok; this.p = p; this.t = 0;
    this.ziarno = (ok.id*48271 + 1013904223) >>> 0;
    this.stepka = new Stepka();
    this.czesci = new Map();                              // ciało silnika → żar, zmęczenie, oś obrotu, trwające pęknięcie
    this.R0 = ok.model.bodies[0].radius;
    this.pol = [Math.max(1, (o.x1 - o.x0)/2), Math.max(1, (o.y1 - o.y0)/2), Math.max(1, (o.z1 - o.z0)/2)];
    this.sr = [(o.x0 + o.x1)/2 - ok.d.com[0], (o.y0 + o.y1)/2 - ok.d.com[1], (o.z0 + o.z1)/2 - ok.d.com[2]];
    this.plyta = 0; this.wtorny = 0.4; this.wtornych = 0; this.pekniec = 0; this.oderwanych = 0; this.pole = false; this.koniec = false; this.lecial = false; this.wybuchow = 0; this.cisza = 0; this.lezy = 0; this.spi = false;
    this.belek = 0; for (const e of ok.zerw) this.belek += 1 - e;
    this.belek = Math.max(1, this.belek); this.bylo = ok.zerw.length;
  }
  los() { return (this.ziarno = Math.imul(this.ziarno, 1664525) + 1013904223 >>> 0)/4294967296; }
  czesc(b, dziecko) {
    let c = this.czesci.get(b);
    if (!c) {
      const u = 2*this.los() - 1, f = 2*Math.PI*this.los(), s = Math.sqrt(1 - u*u);
      c = { zar: 0, pozar: 0, q: 0, zmecz: 0, akt: { pek: null }, leci: false, V: 0, x: s*Math.cos(f), y: s*Math.sin(f), z: u };
      this.czesci.set(b, c);
      if (dziecko) {
        // Część odłamana w powietrzu: dostaje obrót i odchodzi na bok, dalej rozdziela je już sam opór.
        const w = SPADANIE.obrotCzesci*(0.25 + 0.5*this.los())*Math.min(1, 120/Math.max(30, b.radius)), v = 5 + 9*this.los();
        b.angVel.x += c.x*w; b.angVel.y += c.y*w; b.angVel.z += c.z*w;
        b.vel.x += c.y*v; b.vel.y += c.z*v; b.vel.z += c.x*v;
        c.zmecz = 0.35*this.los();
      }
    }
    return c;
  }
}

export class Spadanie {
  constructor(sc) { this.sc = sc; this.wl = false; this.lista = []; this.licz = { okrety: 0, pekniecia: 0, plyty: 0, uderzenia: 0 }; }

  ustaw(t) { this.wl = t === 'rozpad'; if (!this.wl) this.wyczysc(); return this.wl ? 'rozpad' : 'dawne'; }
  wyczysc() {
    for (const S of this.lista) if (S.ok !== this.sc.gracz) this._oddajPole(S);
    this.lista.length = 0;
  }
  /** Czy okręt spada (scena nie wygasza wtedy jego ruchu jak dryfującej kukle). */
  spada(ok) { for (const S of this.lista) if (S.ok === ok) return true; return false; }
  _spadek(ok) { for (const S of this.lista) if (S.ok === ok) return S; return null; }

  /** Przed krokiem silnika: kto spada, ciążenie, opór, żar, pękanie, grunt. Wrak gracza prowadzi scena, tu dochodzi rozpad. */
  krok(dt) {
    const sc = this.sc, P = sc.planeta21;
    if (!this.wl || !P) { if (this.lista.length) this.wyczysc(); return; }
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const S = this.lista[i], gracz = S.ok === sc.gracz;
      if (sc.okrety.includes(S.ok) && S.p.pole === P.pole && S.p.k === P.k && (!gracz || P.stan.rozbity)) continue;
      if (!gracz) this._oddajPole(S);
      this.lista.splice(i, 1);
    }
    const k = P.k, kres2 = (k.R + KRES)**2;
    for (const ok of sc.okrety) {
      const gracz = ok === sc.gracz, b = ok.model.bodies[0];
      if (gracz ? !P.stan.rozbity : b.dead || !bezwladny(sc, ok)) continue;
      if (this._spadek(ok)) continue;
      const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z;
      if (!gracz && x*x + y*y + z*z >= kres2) continue;
      this._zacznij(ok, gracz, x, y, z);
    }
    let n = 0;
    for (const S of this.lista) {
      S.t += dt;
      if (S.p.spada && S.t > 0.5) S.lecial = true;
      if (S.ok === sc.gracz) { this._powietrze(S, dt, n++ < SPADANIE.maks); this._uderzenie(S); continue; }
      if (this._spi(S, dt)) continue;
      this._pole(S);
      krokWraku(S.p, S.ok, dt);
      this._powietrze(S, dt, n++ < SPADANIE.maks);
      this._uderzenie(S);
    }
  }

  /** Po kroku: oderwane płyty lecą z ciążeniem i oporem (płyty gracza prowadzi scena). */
  poKroku(dt, nr) {
    for (const S of this.lista) if (S.ok !== this.sc.gracz) krokPlytWraku(S.p, S.ok.stan, this.sc.czas, dt, nr);
  }

  _zacznij(ok, gracz, x, y, z) {
    const sc = this.sc, P = sc.planeta21, k = P.k;
    let p = P;
    if (!gracz) {
      if (ok.dzialajacy) { ok.dzialajacy = false; ok.wrakPowod = 'bez silników nad planetą'; }
      p = strefaPlanety(k, P.pole);
      // Pion liczony jak nisko nad ziemią, także gdy spadanie zaczyna się w strefie przejściowej.
      const r = Math.sqrt(x*x + y*y + z*z), s = (k.R + 1000)/r;
      bazaLotu(x*s, y*s, z*s, k.R, p.baza);
      p.wrak.start();
      p.aktywna = p.spada = p.stan.rozbity = true;
    }
    p.wPowietrzu = true;
    p.kruche = sc.zderzenia === 'kruche';
    this.lista.push(new Spadek(sc, ok, p));
    this.licz.okrety++;
  }

  // Wrak, który leży, przestaje się liczyć: inaczej po zabraniu mu wykopu sztywny grunt wypchnąłby go do góry. Budzi go uderzenie.
  _spi(S, dt) {
    let v2 = 0;
    const B = S.ok.model.bodies;
    for (const b of B) if (!b.dead) v2 = Math.max(v2, b.vel.x*b.vel.x + b.vel.y*b.vel.y + b.vel.z*b.vel.z);
    if (S.spi) {
      if (v2 > 9) { S.spi = false; S.cisza = 0; return false; }
      for (const b of B) { const v = b.vel, w = b.angVel; v.x = v.y = v.z = w.x = w.y = w.z = 0; }
      return true;
    }
    if (S.p.spada) return false;
    S.lezy += dt;
    S.cisza = v2 < 4 ? S.cisza + dt : 0;
    // Zatopiony kadłub nabiera wody przez trzy kwadranse minuty, wcześniej wolno mu tylko dryfować.
    if (S.cisza < 8 || S.p.stan.kontaktWoda && S.lezy < 60) return false;
    for (const c of S.czesci.values()) c.zar = c.pozar = c.q = 0;
    S.p.stan.predkosc = S.p.stan.v = S.p.stan.q = S.p.stan.zar = 0;
    return (S.spi = true);
  }

  // Ustępujący grunt jest jeden na planetę. Bierze go wrak, który pierwszy dolatuje do ziemi, chyba że potrzebuje go gracz.
  _pole(S) {
    const P = this.sc.planeta21, p = S.p, a = p.stan;
    const graczRyje = P.stan.rozbity || P.stan.wbity;
    if (S.pole) { if (graczRyje) this._oddajPole(S); return; }
    if (graczRyje || P.stan.naGruncie || P.aktywna && P.stan.nad < 4000 || !P.ustepuje || !p.spada || S.t < 0.1 || !(a.nad < S.ok.model.bodies[0].radius + 1500)) return;
    for (const D of this.lista) if (D.pole) return;
    const O = osrodekStrefy(P), b = S.ok.model.bodies[0];
    if (!O) return;
    p.osrodek = O; p.ustepuje = S.pole = true;
    O.zakotwicz(b.pos.x - p.k.x, b.pos.y - p.k.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z);
    O.poszycie(S.ok.d, S.ok.model);
  }
  _oddajPole(S) { if (S.pole) { S.p.osrodek = S.p.wrak.osrodek = null; S.p.ustepuje = S.pole = false; } }

  _powietrze(S, dt, rozpad) {
    const sc = this.sc, ok = S.ok, p = S.p, k = p.k, m = ok.model, D = m.D, a = p.stan, C = SPADANIE;
    const wiele = S.czesci.size > 0;
    for (const b of S.czesci.keys()) if (b.dead || !m.bodies.includes(b)) S.czesci.delete(b);
    let zywe = 0; for (const e of ok.zerw) zywe += 1 - e;
    const stan = Math.max(0, 1 - 1.6*(1 - zywe/S.bylo));                // ile nośności zostało po ostrzale i pęknięciach
    const rany = sat(3*(1 - zywe/S.bylo) + 1.5*ok.stan.licz.oderwane/ok.stan.n);
    for (let i = 0; i < m.bodies.length; i++) {
      const b = m.bodies[i];
      if (b.dead || b.static || b.anchored || b.activeNodes <= 0) continue;
      const c = S.czesc(b, wiele), v = b.vel, w = b.angVel;
      const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z, r = Math.sqrt(x*x + y*y + z*z);
      const v2 = v.x*v.x + v.y*v.y + v.z*v.z, V = Math.sqrt(v2);
      powietrzeCiala(k, r - k.R, _a);
      const q = c.q = 0.5*gestoscOdczuwalna(_a.rho)*v2;
      c.V = Math.max(V, 0.97*c.V);                                            // prędkość upadku, zanim ziemia ją odbierze
      const grzanie = grzaniePowietrza(k, _a, V, Math.max(3, C.czolo*b.radius));
      c.zar += (grzanie - c.zar)*(1 - Math.exp(-dt*(grzanie > c.zar ? 3.8 : 0.78)));
      const pali = (i === 0 ? rany : 1)*sat((q - 2500)/18000);
      c.pozar += (pali - c.pozar)*(1 - Math.exp(-dt*(pali > c.pozar ? 0.7 : 0.45)));
      if (i === 0) {
        a.q = q; a.zar = c.zar; a.mach = _a.dzwiek > 0 && _a.rho > 0 ? V/_a.dzwiek : 0;
        const R = m.ramaM.R, n = V > 1 ? -1/V : 0;
        a.przeplywX = n*(R[0]*v.x + R[3]*v.y + R[6]*v.z); a.przeplywY = n*(R[1]*v.x + R[4]*v.y + R[7]*v.z); a.przeplywZ = n*(R[2]*v.x + R[5]*v.y + R[8]*v.z);
      }
      if (!p.spada && i === 0 || q < 400) { if (c.akt.pek) S.stepka._drzyj(D, b, dt, c.akt); continue; }
      // Opływ rozkręca kadłub powoli, a lekkie części szybciej.
      const mala = 1 - Math.min(1, b.radius/S.R0), cel = C.obrot + (C.obrotCzesci - C.obrot)*mala;
      if (w.x*w.x + w.y*w.y + w.z*w.z < cel*cel) {
        const da = dt*cel*0.35*Math.min(1.5, q/25000);
        w.x += c.x*da; w.y += c.y*da; w.z += c.z*da;
      }
      if (!rozpad) continue;
      if (c.akt.pek) { S.stepka._drzyj(D, b, dt, c.akt); continue; }
      if (b.activeNodes < 60 || b.radius < 0.25*S.R0 || S.pekniec >= C.pekniec) continue;
      // Krótszą część napór zgina słabiej, postrzelany i rozgrzany kadłub trzyma mniej.
      const obc = q*(1 + 0.9*c.zar)*Math.pow(Math.min(1, b.radius/S.R0), 0.65)/(C.naporKadluba*(0.45 + 0.55*stan));
      c.zmecz = obc > 1 ? c.zmecz + Math.min(3, obc - 1)*dt/C.meczenie : Math.max(0, c.zmecz - 0.03*dt);
      if (c.zmecz >= 1) { c.zmecz = 0; this._pekniecie(S, b, c, dt); }
    }
    if (!rozpad || !p.spada || a.q < 400) return;
    this._poszycie(S, a.q*(1 + 0.6*a.zar));
    S.wtorny -= dt*Math.min(1, a.q/20000 + 3*a.zar);
    if (S.wtorny <= 0 && S.wtornych < C.wtornych) { S.wtornych++; S.wtorny = C.wtorne[0] + (C.wtorne[1] - C.wtorne[0])*S.los(); this._wtorny(S); }
  }

  // Najsłabszy przekrój: najmniej żywych belek, z domieszką losu, żeby te same okręty nie pękały zawsze tak samo.
  _pekniecie(S, b, c, dt) {
    const s = b.nodeStore, e = b.beamStore, C = SPADANIE;
    let x0 = Infinity, x1 = -Infinity;
    for (let i = 0; i < s.count; i++) if (s.active[i]) { if (s.x[i] < x0) x0 = s.x[i]; if (s.x[i] > x1) x1 = s.x[i]; }
    const L = x1 - x0, kr = L/K;
    if (!(L > 6*b.cellSize)) return;
    _ile.fill(0); _sy.fill(0); _sz.fill(0);
    for (let q = 0; q < e.count; q++) {
      if (e.broken[q]) continue;
      const i = e.a[q], j = e.b[q], xa = s.x[i], xb = s.x[j];
      const od = Math.max(1, Math.ceil((Math.min(xa, xb) - x0)/kr)), doo = Math.min(K - 1, Math.floor((Math.max(xa, xb) - x0)/kr));
      for (let g = od; g <= doo; g++) { _ile[g]++; _sy[g] += (s.y[i] + s.y[j])/2; _sz[g] += (s.z[i] + s.z[j])/2; }
    }
    let maks = 1, gdzie = 0, naj = Infinity;
    for (let g = 1; g < K; g++) maks = Math.max(maks, _ile[g]);
    for (let g = Math.ceil(C.przekroj[0]*K); g <= Math.floor(C.przekroj[1]*K); g++) {
      if (!_ile[g]) continue;
      const nosi = Math.pow(_ile[g]/maks, 1.2)*(0.7 + 0.6*S.los());
      if (nosi < naj) { naj = nosi; gdzie = g; }
    }
    if (!gdzie) return;
    // Rozdarcie zaczyna się po stronie, od której napiera powietrze.
    const R = this.sc && S.ok.model.D._refreshRot(b), v = b.vel;
    let y = R[1]*v.x + R[4]*v.y + R[7]*v.z, z = R[2]*v.x + R[5]*v.y + R[8]*v.z;
    const l = Math.sqrt(y*y + z*z);
    if (l > 1) { y /= l; z /= l; } else { y = 0; z = -1; }
    const pek = c.akt.pek = { x: x0 + gdzie*kr, y, z, skos: (S.los() - 0.5)*0.7, t: 0, r: 0 };
    for (let i = 0; i < s.count; i++) if (s.active[i]) pek.r = Math.max(pek.r, Math.abs(s.y[i]*y + s.z[i]*z));
    S.pekniec++; this.licz.pekniecia++;
    const cy = _sy[gdzie]/_ile[gdzie], cz = _sz[gdzie]/_ile[gdzie];
    this._zdarzenie(S.ok, b.pos.x + R[0]*pek.x + R[1]*cy + R[2]*cz, b.pos.y + R[3]*pek.x + R[4]*cy + R[5]*cz, b.pos.z + R[6]*pek.x + R[7]*cy + R[8]*cz, 0.75*pek.r);
    S.stepka._drzyj(S.ok.model.D, b, dt, c.akt);
  }

  // Każdy krok ogląda kilkadziesiąt kolejnych płyt, więc całe poszycie przechodzi co parę sekund.
  _poszycie(S, q) {
    const ok = S.ok, st = ok.stan, M = st.M, m = ok.model, C = SPADANIE, n = st.n, a = S.p.stan;
    const R = m.ramaM.R, v = m.bodies[0].vel, V = Math.max(1, Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z));
    let zostalo = C.oderwanNaKrok;
    for (let i = 0; i < C.plytNaKrok && zostalo > 0; i++) {
      const o = S.plyta = (S.plyta + 7919) % n;
      if (st.stan[o] !== 0) continue;
      // Kierunek „na zewnątrz” z położenia w kadłubie, jak na elipsoidzie.
      const nx = (M.srodek[o*3] - S.sr[0])/(S.pol[0]*S.pol[0]), ny = (M.srodek[o*3 + 1] - S.sr[1])/(S.pol[1]*S.pol[1]), nz = (M.srodek[o*3 + 2] - S.sr[2])/(S.pol[2]*S.pol[2]);
      const l = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1, pod = -(nx*a.przeplywX + ny*a.przeplywY + nz*a.przeplywZ)/l;
      const odsloniecie = C.zawietrzna + (1 - C.zawietrzna)*Math.max(0, pod);
      const h = (Math.imul(o + 1, 2654435761) >>> 0)/4294967296, zdrowie = st.hp[o]/Math.max(1e-6, st.hpMax[o]);
      const trzyma = C.naporPlyty*(0.55 + 0.9*h + C.nity*Math.max(0, h - 0.5))*(0.3 + 0.7*zdrowie)*(M.typ[o] === 0 ? 1 : 1.8);
      if (q*odsloniecie < trzyma) continue;
      const f = -(12 + 30*S.los())/V, g = 8 + 14*S.los();
      const ux = (R[0]*nx + R[1]*ny + R[2]*nz)/l, uy = (R[3]*nx + R[4]*ny + R[5]*nz)/l, uz = (R[6]*nx + R[7]*ny + R[8]*nz)/l;
      if (st.oderwij(m, o, PRZYCZYNA.ROZCIAGNIECIE, v.x*f + ux*g, v.y*f + uy*g, v.z*f + uz*g, this.sc.czas)) { zostalo--; S.oderwanych++; this.licz.plyty++; }
    }
  }

  // Wybuch w środku: amunicja i zbiorniki, do których dobrał się żar. Wyrywa płyty i belki dookoła.
  _wtorny(S) {
    const ok = S.ok, m = ok.model, W = this.sc.wnetrznosci, L = 2*S.pol[0];
    for (let i = 0; i < 24; i++) {
      const o = Math.floor(S.los()*ok.stan.n);
      if (ok.stan.stan[o] !== 0) continue;
      const M = ok.stan.M, x = 0.8*M.srodek[o*3], y = 0.8*M.srodek[o*3 + 1], z = 0.8*M.srodek[o*3 + 2], r = L*(0.018 + 0.03*S.los());
      if (W.wl) W._impuls(ok, W.stan(ok), x, y, z, 1.3*r, 900, 1.3*r, 20, 70, 18);
      m.zRamy(x, y, z, _p);
      this._zdarzenie(ok, _p[0], _p[1], _p[2], r);
      return;
    }
  }

  // Uderzenie w powierzchnię: ciało główne raz (śmierć, jeśli okręt jeszcze żył), a każda płonąca część wybucha w miejscu upadku.
  _uderzenie(S) {
    const ok = S.ok, B = ok.model.bodies, W = this.sc.wnetrznosci;
    if (!S.koniec && !S.p.spada) {
      S.koniec = true;
      // Okręt gracza, który rozbił się lotem, ma już własne zderzenie i wybuch reaktora. Tu liczy się tylko wrak, który spadł.
      if (ok !== this.sc.gracz || S.lecial) {
        this.licz.uderzenia++;
        this._naZiemi(S, B[0], 0, ok.zniszczony);
        if (!ok.zniszczony) { if (W.wl) W.smierc(ok, 'uderzenie w powierzchnię'); else ok.zniszczony = true; }
      }
    }
    if (!S.lecial) return;
    const k = S.p.k, T = S.p.wrak, teren = S.p.stan.teren;
    for (let i = 1; i < B.length; i++) {
      const b = B[i], c = S.czesci.get(b);
      if (!c || b.dead || b.radius < 0.12*S.R0) continue;
      const x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z, r = Math.sqrt(x*x + y*y + z*z);
      // Dokładny teren pod częścią dopiero nisko: jedna próbka to kilkanaście oktaw szumu.
      if (r - k.R - teren > b.radius + 1200) { c.leci = true; continue; }
      if (!c.leci) continue;
      const nad = r - T.radius(x/r, y/r, z/r);
      if (nad > 0.7*b.radius) continue;
      c.leci = false;
      if (c.pozar > 0.2 && S.wybuchow++ < SPADANIE.upadkow) this._naZiemi(S, b, 1, true);
    }
  }
  // Wybuch na miarę ciała i jedna wielka ściana ziemi. Kierunek w zdarzeniu (pion) znaczy dla obrazu „to upadek, nie pęknięcie”.
  _naZiemi(S, b, i, wybuch) {
    const k = S.p.k, x = b.pos.x - k.x, y = b.pos.y - k.y, z = b.pos.z, d = Math.sqrt(x*x + y*y + z*z), w = 0.3*b.radius/d, v = b.vel;
    if (wybuch) this.sc.wnetrznosci._zdarzenie(TYP_WN.PEKNIECIE, S.ok, b.pos.x + w*x, b.pos.y + w*y, b.pos.z + w*z, SPADANIE.kula[i]*b.radius, x/d, y/d, z/d);
    const V = S.czesci.get(b)?.V ?? Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
    if (V > 60) S.p.osrodek?.rozbryzg(x, y, z, 1.1*b.radius, SPADANIE.ziemia[i]*V, v.x, v.y, v.z);
  }

  _zdarzenie(ok, x, y, z, rozmiar) { this.sc.wnetrznosci._zdarzenie(TYP_WN.PEKNIECIE, ok, x, y, z, rozmiar); }
}

/**
 * Migawka: spadające okręty tego kroku albo null. Okręt: id, wysokość, prześwit, prędkość, napór [Pa], Mach, żar kadłuba, czy leży,
 * liczba pęknięć i największe części (`c`, po `CZESC_SPADKU` liczb), pierwsza to ciało główne.
 */
export function zbierzSpadki(sc) {
  const L = sc.spadanie?.lista;
  if (!L?.length) return null;
  return L.map(S => {
    const a = S.p.stan, B = S.ok.model.bodies, ile = [];
    for (let i = 0; i < B.length; i++) if (!B[i].dead && B[i].activeNodes > 0 && S.czesci.has(B[i])) ile.push(i);
    ile.sort((i, j) => (i === 0 ? -1 : j === 0 ? 1 : B[j].radius - B[i].radius));
    const n = Math.min(CIAL, ile.length), c = new Float64Array(n*CZESC_SPADKU);
    for (let q = 0; q < n; q++) {
      const b = B[ile[q]], z = S.czesci.get(b);
      c.set([b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.radius, z.zar, z.pozar, z.q, ile[q]], q*CZESC_SPADKU);
    }
    return { id: S.ok.id, h: a.h, nad: a.nad, v: a.predkosc, q: a.q, mach: a.mach, zar: a.zar, lezy: !S.p.spada, pekniec: S.pekniec, czesci: B.length, c };
  });
}
