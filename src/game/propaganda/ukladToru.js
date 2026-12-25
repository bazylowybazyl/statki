// UKŁAD EKRANÓW TORU SZYBKIEGO RUCHU (moduł czysty): które arkusze z zestawu toru stoją przy oku i w którym miejscu taśmy haseł jest
// teraz każdy pas. Kształty i przęsła daje obraz toru (`tor.ekrany`), treść i strefy src/data/propagandaCiagi.js (`EKRANY_TORU`).
//
// Treść ma własną drogę `od` wzdłuż toru. W pędzie rośnie razem z drogą platformy gracza, więc napis stoi względem okrętu i tylko
// powoli zostaje w tyle; na postoju wraca do zwykłego życia ekranu. `od` jest całką, nie wzorem z prędkości: zmiana tempa nigdy nie
// przestawia fazy. Rekord egzemplarza jak w ukladCiagow.js, w ostatniej liczbie rozciągnięcie liter (ujemne = pod dachem).
import { EKRANY_TORU, TRESCI_CIAGOW } from '../../data/propagandaCiagi.js';
import { Z_TORU } from '../tor21/trasa21.js';
import { NUMERY_TRESCI, REKORD } from './ukladCiagow.js';

const PI = Math.PI, gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), mod1 = (x) => x - Math.floor(x);
/**
 * Odcinki pudeł rozmycia wzdłuż pasa [m od oka]: `.5 b` to pół odległości pasa w bok, bliżej widać go tylko kamerą obróconą w ścianę. LUZ — ile
 * pudło wystaje przed arkusz i za niego: tyle myli się położenie piksela z głębi. Blisko musi zmieścić się przed listwami ramy (2,2 m), które w pędzie
 * mają się smużyć; daleko listwy są cieńsze od piksela.
 */
const PUDLA = Object.freeze([-32000, -14000, -5500, -.5, .5, 5500, 14000, 32000]), LUZ = Object.freeze([5, 3, 1.2, 1.2, 1.2, 3, 5]);

export class UkladToru {
  /** `trasa` — utworzTrase21; `arkusze` — [{ id, strona, u: [od, do], y: [dół, góra], z: [dół, góra], przesla: [n…] }], osie części toru. */
  constructor({ trasa, arkusze, dane = EKRANY_TORU }) {
    const { o } = trasa, K = o.krok; Object.assign(this, { o, dane, sTunelu: trasa.sB }); this.pasma = []; this.rodzaje = []; this.wgPrzesla = new Map(); const klucze = new Map(), blisko = (a, b) => Math.abs(a - b) < 1;
    for (const a of arkusze) for (const n of a.przesla) { const nr = dane.strefy.findIndex((q) => n >= q.od && n < q.do); if (nr >= 0) (this.wgPrzesla.get(n) ?? this.wgPrzesla.set(n, []).get(n)).push({ n, a, nr }); }
    // brzeg w kierunku +s i −s styka się z arkuszem sąsiada tej samej strefy? Jeśli nie, litery przy nim gasną, zamiast urywać się w pół znaku
    const styk = (m, przod) => { const kraj = m.a.strona > 0 ? m.a.u : [-m.a.u[1], -m.a.u[0]]; return blisko(Math.abs(kraj[przod ? 1 : 0]), K / 2) && !!this.wgPrzesla.get(m.n + (przod ? 1 : -1))?.some((q) => q.nr === m.nr && q.a.strona === m.a.strona && blisko(q.a.z[0], m.a.z[0]) && blisko(Math.abs(q.a.strona > 0 === przod ? q.a.u[0] : q.a.u[1]), K / 2)); };
    for (const lista of this.wgPrzesla.values()) for (const m of lista) {
      const { a } = m, znak = a.strona > 0 ? 1 : -1, d = dane.strefy[m.nr], tyl = styk(m, false), przod = styk(m, true), pelne = znak > 0 ? [tyl, przod] : [przod, tyl], w0 = Math.hypot(a.y[1] - a.y[0], a.z[1] - a.z[0]), zap = (d.zapas ?? 0) / w0, wys = w0 * (1 + 2 * zap);
      const dalej = ([p, q]) => [p - (q - p) * zap, q + (q - p) * zap], ay = dalej(a.y), zP = (a.z[0] + a.z[1]) / 2, az = dalej(a.z).map((v) => v - zP);      // wysokość pasa jedzie w rekordzie: tarasy zejścia dzielą wtedy siatki
      // po stronie kosmosu moduł jest obrócony o 180°, więc przód zawsze patrzy w +Y, a czyta się w stronę −X (jak moduły kanału)
      const y = ay.map((v) => (znak > 0 ? -v : v)), klucz = [...a.u, ...y, ...az, ...pelne].map((v) => (typeof v === 'boolean' ? +v : Math.round(v * 10))).join('|');
      let r = klucze.get(klucz); if (r === undefined) { klucze.set(klucz, r = this.rodzaje.length); this.rodzaje.push({ nazwa: `${d.id}-${r}`, u: [...a.u], y, z: az, wys, pelne, ile: 0, n: 0, dane: null }); }
      this.rodzaje[r].ile++; m.rodzaj = r; m.znak = znak; m.s = (m.n + .5) * K; const kat = o.kat - m.s / o.r; m.c = Math.cos(kat); m.t = Math.sin(kat); m.obrot = kat - PI / 2 + (znak > 0 ? PI : 0);
      let p = this.pasma.findIndex((q) => q.nr === m.nr && q.znak === znak && blisko(q.z, zP));
      if (p < 0) { p = this.pasma.length; const tresc = d.tresc[znak > 0 ? 'kosmos' : 'planeta']; this.pasma.push({ nr: m.nr, znak, d, tresc: NUMERY_TRESCI[tresc], c: TRESCI_CIAGOW[tresc], wys, bok: (a.y[0] + a.y[1]) / 2, z: zP, gora: [(a.y[1] - a.y[0]) / w0, (a.z[1] - a.z[0]) / w0], sOd: Infinity, sDo: -Infinity, P: 1e4, wejscie: 0, rozciag: 2, od: 0, faza: 0, pola: [], hasla: null, wzor: null }); }
      const q = this.pasma[p], kraj = znak > 0 ? a.u : [-a.u[1], -a.u[0]]; q.sOd = Math.min(q.sOd, m.s + kraj[0]); q.sDo = Math.max(q.sDo, m.s + kraj[1]); m.pasmo = p; m.prze = 0; if (q.d.pola) q.pola.push(m);
    }
    // hasła idą przez pola po kolei w stronę czytania, a pole tuż za rozetą zaczyna od pierwszego
    for (const p of this.pasma) { const w = this.pasma.reduce((a, q) => (q.nr === p.nr && q.znak === p.znak && q.sOd < a.sOd ? q : a), p); if (w !== p) p.wzor = w; }      // fazę prowadzi pasmo, do którego wjeżdża się najpierw
    for (const p of this.pasma) { p.pola.sort((a, b) => p.znak * (a.s - b.s)); const pusta = p.pola.findIndex((m, i) => i > 0 && Math.abs(m.n - p.pola[i - 1].n) > 1); p.pola.forEach((m, i) => { m.kolej = i - Math.max(0, pusta); }); }
    for (const r of this.rodzaje) r.dane = new Float32Array(REKORD * r.ile);
    this.sektor = NaN; this.rzad = null; this.pedListy = 0; this.ruszone = false; this.maska = -1; this.zasieg = -1; this.s0 = 0; this.x0 = o.r; this.y0 = 0; this.sPoprz = NaN; this.ped = 0; this.vTresci = 0; this._M = new Float64Array(9);
  }

  /** Położenie haseł na taśmie (`zlozTasmy().hasla`) i jej proporcja (długość przez wysokość rzędu): stąd okres taśmy na ścianie i ustawienie na wjazd. */
  ustawHasla(hasla, proporcja) {
    this.hasla = hasla;
    for (const p of this.pasma) {
      const h = hasla[p.c.tasma]; p.rozciag = p.d.rozciag; p.P = p.rozciag * proporcja * p.wys * (p.c.pas[1] - p.c.pas[0]);
      // na wjeździe pierwsze hasło zaczyna się (od strony planety: kończy) `czolo` metrów przed okrętem
      p.wejscie = p.d.czolo - p.znak * p.P * (h[0].x - p.znak * h[0].pol);
    }
    this.ustawRzad(this.rzad); this._fazy();
  }
  /** Taśma reakcji (alarm, zwycięstwo) zamiast własnej: pola między filarami środkują jej hasła. */
  ustawRzad(rzad) { this.rzad = rzad; for (let i = 0; i < this.pasma.length; i++) { const p = this.pasma[i]; p.hasla = this.hasla[rzad ?? p.c.tasma]; } }

  /** Listy egzemplarzy. `odkryty` — widać Akwedukt; `tunel` — jak daleko widać tunel i nawę [m], 0 = wcale; `zasieg` [m]; `tunelA` — jak daleko widać tunel pod miastem A. True, gdy się zmieniły. */
  ustaw(sOka, odkryty, tunel, zasieg, tunelA = 0) {
    const { o } = this, sektor = Math.round(sOka / o.krok), zas = Math.floor(zasieg / o.krok), maska = (odkryty ? 1 : 0) + 2 * Math.min(1000, Math.ceil(tunel / o.krok)) + 4096 * Math.min(1000, Math.ceil(tunelA / o.krok)); if (sektor === this.sektor && maska === this.maska && zas === this.zasieg && !this.ruszone) return false;
    this.ruszone = false; this.sektor = sektor; this.maska = maska; this.zasieg = zas; this.s0 = sektor * o.krok; const a0 = o.kat - this.s0 / o.r; this.x0 = o.r * Math.cos(a0); this.y0 = o.r * Math.sin(a0);
    for (const r of this.rodzaje) r.n = 0;
    this.pedListy = this.ped; for (const p of this.pasma) { const w = p.znak * this._wysuniecie(p); p.dr = -p.gora[1] * w; p.dz = p.gora[0] * w; }
    for (let q = 0; q <= 2 * zas; q++) {      // od najbliższych oka
      const lista = this.wgPrzesla.get(sektor + (q & 1 ? -((q + 1) >> 1) : q >> 1)); if (!lista) continue;
      for (const m of lista) {
        if (m.s > this.sTunelu ? Math.abs(m.s - sOka) > tunel : this.dane.strefy[m.nr].podMiastemA ? Math.abs(m.s - sOka) > tunelA : !odkryty) continue;
        const r = this.rodzaje[m.rodzaj], d = r.dane, k = r.n++ * REKORD, p = this.pasma[m.pasmo];
        d[k] = (o.r + p.dr) * m.c - this.x0; d[k + 1] = (o.r + p.dr) * m.t - this.y0; d[k + 2] = Z_TORU + p.z + p.dz; d[k + 3] = m.obrot; d[k + 4] = m.znak * (m.s - this.s0) + m.prze; d[k + 5] = m.znak; d[k + 6] = p.tresc; d[k + 7] = p.d.dach ? -p.rozciag : p.rozciag;
      }
    }
    return true;
  }

  /**
   * Krok treści. `s` — droga platformy na tej klatce obrazu [m] (null: gracza na torze nie ma), `v` [m/s], `dt` — czas gry [s], 0 w pauzie.
   * Prędkość bierze się z różnicy dróg, nie z `v · dt`: napis stoi wtedy przy okręcie co do milimetra przy każdej liczbie klatek.
   */
  ruch(s, v, dt) {
    const { ped, dryf, przed } = this.dane, jest = s !== null, m = jest ? gladko((v - ped[0]) / (ped[1] - ped[0])) : 0; let ds = jest ? s - this.sPoprz : 0;
    const skok = jest && !(Math.abs(ds) < 3000 + 2 * v * dt); if (skok) ds = 0; this.sPoprz = jest ? s : NaN; this.ped = m; this.vTresci = m * (v - dryf); if (Math.abs(m - this.pedListy) > .01 || (m !== this.pedListy && m * (1 - m) === 0)) this.ruszone = true;
    for (let i = 0; i < this.pasma.length; i++) {
      const p = this.pasma[i]; if (p.wzor) continue;
      const daleko = jest && (skok || s < p.sOd - przed);
      if (daleko) p.od = s + p.wejscie;      // tak daleko przed strefą liter nie widać: treść czeka ustawiona do wjazdu
      else p.od += m * (ds - dryf * dt) - (p.d.pola ? 0 : p.znak * p.c.tempo * (1 - m) * dt);
      if (p.d.pola && (skok || dt > 0)) this._pola(p, m === 0, skok ? 1 : 1 - Math.exp(-(m === 0 ? 1.4 : 3) * dt));
    }
    for (let i = 0; i < this.pasma.length; i++) { const p = this.pasma[i]; if (p.wzor) p.od = p.wzor.od; }      // tarasy zejścia: jeden napis, kilka wysokości
    this._fazy();
  }
  /** Na postoju każde pole między filarami dosuwa swoje hasło na środek, w ruchu oddaje przesunięcie i pas znowu jest jedną taśmą. */
  _pola(p, stoi, ile) {
    const h = p.hasla, L = h.length;
    for (let i = 0; i < p.pola.length; i++) {
      const m = p.pola[i]; if (!stoi && m.prze === 0) continue; let brak = -m.prze;
      if (stoi) { brak = (h[m.kolej - L * Math.floor(m.kolej / L)].x - p.znak * (m.s - p.od) / p.P) * p.P - m.prze; brak -= p.P * Math.round(brak / p.P); if (Math.abs(brak) < .02) continue; }
      m.prze = !stoi && Math.abs(m.prze) < .1 ? 0 : m.prze + brak * ile; this.ruszone = true;
    }
  }
  /** O ile arkusz stoi teraz przed swoim miejscem [m], wzdłuż normalnej ku osi toru. */
  _wysuniecie(p) { return (p.d.odsun ?? 0) + (p.d.listwy ?? 0) * this.pedListy; }
  _fazy() { for (let i = 0; i < this.pasma.length; i++) { const p = this.pasma[i]; p.faza = mod1(p.znak * (this.s0 - p.od) / p.P); } }
  /** Miejsce taśmy (0…1) w punkcie `s` pasa — to samo, co liczy shader; testy i dobór napisu. */
  miejsce(p, s) { return mod1(p.znak * (s - this.s0) / p.P + p.faza); }

  /**
   * Pudła dla rozmycia ruchu (`R.bryla`): pas z jadącą treścią ma jej prędkość, więc jest ostry, a rama i ściana obok smużą się dalej.
   * Pudło idzie po cięciwie łuku; `srodek` ringu w scenie, `cam` — kadr { position, przod, prawo, gora, fov, aspect }.
   */
  pudla(R, srodek, cam) {
    if (!(this.ped > 0) || this.sektor !== this.sektor) return 0;
    const { o, _M: M } = this, e = cam.position, sOka = this.sOka(e.x - srodek.x, e.y - srodek.y), ty = Math.tan(cam.fov * PI / 360) * 1.04, tx = Math.tan(cam.fov * PI / 360) * cam.aspect * 1.04; let ile = 0;
    for (const p of this.pasma) {
      if (p.sOd > this.sTunelu - 1 ? !(this.maska & 4094) : p.d.podMiastemA ? this.maska < 4096 : !(this.maska & 1)) continue; const b = Math.abs(p.bok);
      for (let i = 0; i + 1 < PUDLA.length; i++) {
        const od = PUDLA[i], po = PUDLA[i + 1]; if (p.d.bliskie && Math.max(-od, po) > 14000) continue; const s1 = Math.max(p.sOd, sOka + (od * od < 1 ? od * b : od)), s2 = Math.min(p.sDo, sOka + (po * po < 1 ? po * b : po)); if (s2 - s1 < 1) continue;
        let widac = false; for (let k = 0; k <= 6 && !widac; k++) { const kat = o.kat - (s1 + (s2 - s1) * k / 6) / o.r, x = (o.r + p.bok) * Math.cos(kat) + srodek.x - e.x, y = (o.r + p.bok) * Math.sin(kat) + srodek.y - e.y, z = Z_TORU + p.z - e.z, g = x * cam.przod[0] + y * cam.przod[1] + z * cam.przod[2]; widac = g > 0 && Math.abs(x * cam.prawo[0] + y * cam.prawo[1] + z * cam.prawo[2]) < g * tx + p.wys && Math.abs(x * cam.gora[0] + y * cam.gora[1] + z * cam.gora[2]) < g * ty + p.wys; }
        if (!widac) continue;
        const hx = (s2 - s1) / 2, kat = o.kat - (s1 + s2) / 2 / o.r, c = Math.cos(kat), t = Math.sin(kat), luk = hx * hx / (2 * o.r), gy = p.gora[0], gz = p.gora[1], tyl = 3 + LUZ[i] / 2, prz = ((p.znak * luk + LUZ[i] - tyl) / 2 + this._wysuniecie(p)) * p.znak, r = o.r + p.bok - gz * prz, z = Z_TORU + p.z + gy * prz;      // `prz` — przesunięcie środka wzdłuż normalnej: łuk ugina się ku planecie
        // osie: wzdłuż toru (sin, −cos), w górę arkusza, w poprzek arkusza
        M[0] = t; M[1] = gy * c; M[2] = -gz * c; M[3] = -c; M[4] = gy * t; M[5] = -gz * t; M[6] = 0; M[7] = gz; M[8] = gy;
        R.bryla(r * c + srodek.x, r * t + srodek.y, z, M, hx * r / o.r + 1.5, p.wys / 2 + .5 + .2 * luk, (luk + LUZ[i] + tyl) / 2, this.vTresci * t, -this.vTresci * c, 0); ile++;
      }
    }
    return ile;
  }
  sOka(x, y) { const { o } = this, s = (o.kat - Math.atan2(y, x)) * o.r; return s - o.obwod * Math.round((s - this.sTunelu) / o.obwod); }
}
