// ============================================================
// NOWA GRA — OBRAZ RAKIET (strona): płomień, smuga dymu i trafienie. Wariant klasyczny z dema lotu nad miastem
// (`dema/miasto-lot/rakiety.js` → `klatka`: smuga od zapłonu, płomień narasta 0,08 s i migocze, łuna dyszy; parametry
// obrazu z tej samej tabeli `RAKIETY` co lot w rdzeniu — `dlugosc`, `promien`, `plomien`, `dym`). Prośba użytkownika
// 2026-12-15: „Rakietom (klawisz 3) brakuje smug — w demie latanie nad miastem smugi są, można je wziąć do gry.”
// PRYMITYWY: kopia obrazu dema przerobiona na kosmos przez sesję bomb (`src/3d/bomby/efektyBomb3D.js` — smugi bez wiatru,
// wyporu i gruntu, duże liczby tylko na CPU, kamera perspektywy); demo zostaje nietknięte. Rakiety mają WŁASNĄ instancję
// (pule pod salwy kilku okrętów: 57 rakiet salwy Atlasa, smuga żyje `dym.zycie` po rakiecie) — jeden graf na rodzaj
// prymitywu (kłęby, smugi, poświaty, kadłubki), dane w buforach instancji, 0 zasobów per rakieta.
// Rakiety z lustra walki (`fiz.walka`: pociski rodzaju RAKIETA, pozycja i prędkość z kroku, wiek od wyrzutu) — obraz na
// chwilę `czasObrazu` (jak pociski `WeaponFx`); rakieta, której nie ma w lustrze (trafiła, wybuchła, zgasła, zestrzelona),
// kończy smugę w swoim ostatnim miejscu — smuga zostaje w świecie i gaśnie po `dym.zycie`. Czas efektów = czas obrazu
// (pauza — stoi; ten sam zegar co pozycje rakiet). Początek klatki przy celu kamery (grupa w grupie okrętów — początek
// fizyki; bufory względem początku — małe liczby). Losowość z ziarna (mulberry32), nie `Math.random`.
// ŚWIATŁO (2026-12-25, F2 „Światło tylko ze źródeł: nowe”): płomień każdej z pierwszych `swiatlo.najwiecej` rakiet i każdy wybuch
// dokładają światło do siatki gry (`Core3D.fx.lights`), na prawdziwej wysokości, więc salwa rozświetla pokład przy starcie i burtę celu.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { utworzEfektyBomb } from '../../3d/bomby/efektyBomb3D.js';
import { parametryRakiety } from '../../okrety-szkielet/walka/rakietyLot.js';
import { ID_BRONI, BRON_MASZYN } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { ZRODLA } from '../../3d/swiatloZrodel.js';
import { fizykaNaGre, scenaNaFizyke } from '../uklad.js';
import { TrafieniaRakiet } from './trafieniaRakiet.js';
// rakiety i torpedy MASZYN (`BRON_MASZYN` rdzenia) rysuje obraz myśliwców (korpus w partii rakiet) i płomień receptury `WeaponFx`

/** Strojenie obrazu rakiet (liczby z dema). */
export const OBRAZ_RAKIET = Object.freeze({
  pule: Object.freeze({ sladowMax: 512, kadlubkowMax: 512, poswiatMax: 4608, kulMax: 768, punktowSladu: 96 }),
  barwaDymu: Object.freeze([0.78, 0.77, 0.76]), gorace: 0.7,
  // kadłubek: w demie szary w świetle nieba miasta; w próżni strona bez Słońca jest czarna — lekka emisja (czytelny szary)
  kadlubekEm: 0.3,
  /** Łuki wokół grotu plazmy rysują się do tej odległości oka [j.]; dalej mają mniej niż piksel. */
  lukiDo: 6500,
  /** Grot plazmy z bliska (do pierwszej liczby [j.] od oka) jest cieńszy i bardziej niebieski, z daleka (od drugiej) grubszy i jaśniejszy. */
  grotBlisko: 500, grotDaleko: 2600,
  /** Ślad grotu zaczyna się tyle [s] po zapłonie: w pierwszym skręcie (65° na 50 j.) wstęga zaginała się w ostre V. */
  sladGrotuPo: 0.14,
  // światło płomienia: barwa, moc i zasięg [j.] przy grubości ×1; najwyżej tyle rakiet świeci naraz (salwa Atlasa ma 57)
  swiatlo: Object.freeze({ barwa: Object.freeze([1, 0.42, 0.13]), moc: 2.4, zasieg: 95, najwiecej: 64,
    grot: Object.freeze([0.22, 0.52, 1]) })
});

/**
 * Grubość smug, płomieni i kadłubków względem dema (przełącznik w grze „Smugi rakiet”, na żywo — dane instancji, bez nowego
 * pipeline'u). Demo patrzy z ~0,35 px/j., kadr gry z 0,08–0,2 px/j. — przy ×1 smuga ma 1–2 px; domyślnie ×2.
 */
export const PRZELACZNIK_SMUG_RAKIET = Object.freeze({
  id: 'smugiRakiet', nazwa: 'Smugi rakiet', krotko: 'smugi rakiet',
  opis: 'Grubość smug dymu, płomieni i kadłubków rakiet względem dema lotu nad miastem: ×1 — jak w demie (z oddalonej kamery cienkie), ×2, ×3.',
  opcje: Object.freeze([1, 2, 3].map((k) => Object.freeze({ wartosc: k, etykieta: k === 1 ? '×1 jak w demie' : `×${k}` }))),
  domyslna: 2, tryb: 'naZywo'
});

export class ObrazRakiet {
  constructor(ctx) {
    this.ctx = ctx;
    this.grupa = new THREE.Group();
    this.grupa.name = 'Rakiety (smugi, płomienie, kadłubki)';
    ctx.okr3d.grupa.add(this.grupa);
    this.efekty = utworzEfektyBomb({ grupa: this.grupa, ziarno: 20261216, ...OBRAZ_RAKIET.pule });
    this._statEfektow = {};
    this.trafienia = new TrafieniaRakiet();
    this.rak = new Map();               // serial → { slad, x, y, z, widziana } (obiekty z puli — bez alokacji w biegu)
    this.wolne = [];
    this.pocz = new Float64Array(3);
    this._oko = new Float64Array(3);
    this._kam = { przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0], oko: this._oko };
    this._slonce = [0, 0, 1];
    this.czas = NaN;
    this._koniec = (r, s) => {
      if (r.widziana) { r.widziana = false; return; }
      // rakiety nie ma w lustrze — koniec smugi w ostatnim miejscu (smuga gaśnie sama)
      if (r.slad >= 0) { this.efekty.punktSladu(r.slad, r.x, r.y, r.z, true); this.efekty.koniecSladu(r.slad); }
      r.slad = -1;
      this.rak.delete(s); this.wolne.push(r);
    };
    this.stat = { wLocie: 0, slady: 0, poswiaty: 0, kadlubki: 0, swiatla: 0 };
    // parametry obrazu na broń (indeks karty → `parametryRakiety`: wymiary, płomień, dym z tabeli `RAKIETY` + zapłon z karty;
    // sama tabela nie ma `zaplon` — narastanie płomienia wychodziło NaN, a NaN w buforze połówkowym rysuje się na czarno)
    this._par = new Map();
    this.skala = PRZELACZNIK_SMUG_RAKIET.domyslna;   // grubość względem dema (przełącznik „Smugi rakiet”)
    this._g = [0, 0];
    this._swiatlo = (x, y, z, r, g, b, moc, zasieg) => {
      const p = fizykaNaGre(this.ctx.u, x, y, this._g);
      const jest = !!Core3D.fx?.lights?.point(p[0], p[1], r, g, b, moc, zasieg, z);
      if (jest) this.stat.swiatla++;
      return jest;
    };
  }

  start() {
    // przełącznik „Smugi rakiet” (nowe smugi biorą nową grubość; lecące — od następnego punktu: szerokość smugi jest przy jej starcie)
    const R = this.ctx.przelaczniki;
    if (R && typeof R.dodaj === 'function') {
      if (!R.ma?.('efektyRakiet')) R.dodaj({
        id: 'efektyRakiet', nazwa: 'Efekty rakiet i bomb', krotko: 'rakiety i bomby',
        opis: 'Klawisze 3, 5 i 6. Porównaj smugi, płomienie i wybuchy. Dla porównania trafień salwy oddaj nową salwę.',
        opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
        domyslna: 'nowe', tryb: 'naZywo'
      });
      const zastosuj = (v) => { this.skala = Number(v) > 0 ? Number(v) : 1; };
      try { zastosuj(R.ma?.(PRZELACZNIK_SMUG_RAKIET.id) ? R.wartosc(PRZELACZNIK_SMUG_RAKIET.id) : R.dodaj({ ...PRZELACZNIK_SMUG_RAKIET, przyZmianie: zastosuj })); } catch (e) { this.ctx.zglos?.(`przełącznik smug rakiet: ${e?.stack || e}`); }
    }
    Core3D.warmup.add({ name: 'rakiety: smugi, płomienie, kadłubki (kamera 3D)', objects: () => this.efekty.siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
  }

  get nowe() {
    const p = this.ctx.przelaczniki;
    return !p?.ma?.('efektyRakiet') || p.wartosc('efektyRakiet') !== 'dawne';
  }

  /** Reset świata (F9): rakiety i smugi precz. */
  poResecie() {
    this.rak.forEach((r) => this.wolne.push(r));
    this.rak.clear();
    this.trafienia.n = this.trafienia.nast = 0;
    this.efekty.wyczysc();
    this.czas = NaN;
  }

  /**
   * Grot plazmy (rakieta energetyczna Terra Novy): biały rdzeń w niebieskiej łunie, warkocz po zapłonie i dwa łuki wyładowań
   * okręcone wokół niego. Bez korpusu i dymu, zostaje ślad zjonizowanego gazu. Rdzeń, osłona i łuki to poświaty rodzaju 3: ta jedna gaśnie
   * do zera przed brzegiem kwadu, a łuk (rodzaj 1) z bliska pokazywał prostokąty.
   */
  _grot(r, P, x, y, z, ex, ey, ez, v, t, narast, mig, faza, s) {
    const e = this.efekty, moc = Math.min(1, 0.25 + t / 0.12), L = P.dlugosc * s, R = P.promien * s, szer = P.plomien.szer * s;
    const a = 0.45 * L, b = (0.2 + 0.35 * narast) * L;           // przed zapłonem krótka kropla, potem wydłużony grot
    const o = this._oko, ox = x - o[0], oy = y - o[1], oz = z - o[2], O = OBRAZ_RAKIET, doOka = Math.sqrt(ox * ox + oy * oy + oz * oz);
    // Z bliska grot to kropla ze świecącym warkoczem (struga, rodzaj 4), z daleka gruba jasna kreska: kropla miałaby mniej niż piksel.
    const f = Math.max(0, Math.min(1, (doOka - O.grotBlisko) / (O.grotDaleko - O.grotBlisko))), dal = f * f * (3 - 2 * f), bl = 1 - dal;
    if (bl > 0) {
      const o2 = (0.7 + 1.5 * narast) * L;
      e.swiatlo(x + ex * a, y + ey * a, z + ez * a, x - ex * o2, y - ey * o2, z - ez * o2, 2.7 * R, 0.02, 0.2, 1, 6.5 * bl * moc * mig, this.nowe ? 4 : 3);
    }
    if (dal > 0) {
      e.swiatlo(x + ex * a, y + ey * a, z + ez * a, x - ex * b, y - ey * b, z - ez * b, 1.5 * R, 0.62, 0.9, 1, 5.2 * dal * moc * mig, 3);
      e.swiatlo(x + ex * a, y + ey * a, z + ez * a, x - ex * b * 1.5, y - ey * b * 1.5, z - ez * b * 1.5, 3.4 * R, 0.03, 0.36, 1, 2.6 * dal * moc * mig, 3);
    }
    e.swiatlo(x, y, z, x, y, z, szer * (1.6 + 0.4 * narast), 0.01, 0.17, 1, (0.3 + 0.65 * dal) * moc * mig, 3);
    if (doOka < O.lukiDo) {
      const h = Math.sqrt(ex * ex + ey * ey), nx = h > 1e-4 ? -ey / h : 1, ny = h > 1e-4 ? ex / h : 0;
      const mx = -ez * ny, my = ez * nx, mz = ex * ny - ey * nx;
      // łuki to łamane linie śrubowe od czoła do ogona: z bliska cienkie i poszarpane, dalej trzy odcinki
      const tyl = (0.55 + 0.9 * narast) * L, N = doOka > O.grotBlisko * 2 ? 3 : this.stat.wLocie > 60 ? 5 : 11, gr = (0.34 - 0.19 * bl) * R, zygzak = N > 3 ? 0.38 : 0;
      for (let k = 0; k < 2; k++) {
        const jasn = (1.9 + 0.7 * bl + 1.3 * Math.sin(faza * 3.1 + k * 4)) * moc;
        let px = 0, py = 0, pz = 0;
        for (let i = 0; i <= N; i++) {
          const u = i / N, q = faza * 0.9 + k * Math.PI + (2.9 + 2.2 * bl) * u + zygzak * Math.sin(faza * 5.3 + 7.7 * i + k * 3);
          // oba końce schodzą do grotu: odstające wyglądały jak czułki
          const w = R * (0.35 + Math.sin(Math.PI * (0.06 + 0.94 * u)) * (1.55 + 0.35 * Math.sin(faza * 2.3 + k * 2 + 4 * u) + zygzak * Math.sin(faza * 6.1 + 5.3 * i + k)));
          const c = Math.cos(q) * w, d = Math.sin(q) * w, s1 = 0.3 * L - (0.3 * L + tyl) * u;
          const qx = x + ex * s1 + nx * c + mx * d, qy = y + ey * s1 + ny * c + my * d, qz = z + ez * s1 + mz * d;
          if (i > 0) e.swiatlo(px, py, pz, qx, qy, qz, gr, 0.3 - 0.22 * bl, 0.68 - 0.16 * bl, 1, jasn * (1.15 - 0.6 * u), 3);
          px = qx; py = qy; pz = qz;
        }
      }
    }
    if (!(narast > 0)) return;
    const nx = x - ex * b, ny = y - ey * b, nz = z - ez * b, D = P.plomien.dl * s * narast * mig;
    const odst = 14 * s;
    r.x = nx; r.y = ny; r.z = nz;
    // Ślad: styl 6 (gaz stygnie z błękitu w fiolet). W dawnych efektach zwykła niebieska smuga bez żaru.
    if (t >= P.zaplon + O.sladGrotuPo) {
      if (r.slad < 0) r.slad = e.slad(P.dym.w0 * s, P.dym.w1 * s, P.dym.zycie, P.dym.gestosc, 0.1, 0.24, 0.62, 0, odst, 6, 26 * P.dym.w0 * s);
      e.punktSladu(r.slad, nx, ny, nz, false, Math.min(60 * s, Math.max(odst, v * 0.022 * s)));
      e.glowaSladu(r.slad, nx, ny, nz);
    }
    e.swiatlo(x, y, z, x - ex * D, y - ey * D, z - ez * D, szer * 0.62, 0.02, 0.2 + 0.1 * dal, 1, P.plomien.jasn * narast * (0.2 + 0.16 * dal), this.nowe ? 4 : 0);
  }

  /**
   * Klatka obrazu: rakiety z lustra walki na chwilę `czasObrazu` (`dtO` — przesunięcie od czasu kroku lustra), kamera
   * tej klatki (`t.cam`).
   */
  przedRenderem(czasObrazu, dtO, cam) {
    const ctx = this.ctx, e = this.efekty, W = ctx.fiz.walka;
    if (!W) return;
    // Kłęby z dysz MAIN przy zapłonie i gaszeniu korzystają z tej samej rozgrzanej puli w przestrzeni 3D.
    const dysze = ctx.okr3d.dysze;
    let jest = dysze?.nDym > 0;
    for (let i = 0; i < W.n; i++) if (W.rodzaj[i] === RODZAJ.RAKIETA && !BRON_MASZYN[W.bron[i]]) { jest = true; break; }
    if (!jest && !this.rak.size && !this.trafienia.n && !e.aktywne) { this.czas = czasObrazu; return; }
    const dt = Number.isFinite(this.czas) ? Math.max(0, Math.min(0.1, czasObrazu - this.czas)) : 0;
    this.czas = czasObrazu;
    scenaNaFizyke(ctx.u, cam.cel[0], cam.cel[1], cam.cel[2], this.pocz);
    this.grupa.position.set(this.pocz[0], this.pocz[1], this.pocz[2]);
    this.grupa.updateMatrixWorld(true);
    const nowe = this.nowe;
    e.poczatekKlatki(this.pocz[0], this.pocz[1], this.pocz[2], nowe);
    if (dysze?.nDym > 0 && dt > 0) dysze.emitujDym(e, dt);
    scenaNaFizyke(ctx.u, cam.position.x, cam.position.y, cam.position.z, this._oko);
    const K = this._kam; K.przod = cam.przod; K.prawo = cam.prawo; K.gora = cam.gora;
    const s = this.skala, B = OBRAZ_RAKIET.barwaDymu, S = OBRAZ_RAKIET.swiatlo, swieca = ZRODLA.nowe.value > 0.5;
    let wLocie = 0, swiatel = 0;
    this.stat.swiatla = 0;
    for (let i = 0; i < W.n; i++) {
      if (W.rodzaj[i] !== RODZAJ.RAKIETA || BRON_MASZYN[W.bron[i]]) continue;
      let P = this._par.get(W.bron[i]);
      if (!P) { P = parametryRakiety(ID_BRONI[W.bron[i]] || 'missile_rack'); this._par.set(W.bron[i], P); }
      const ser = W.serial[i];
      let r = this.rak.get(ser);
      if (!r) { r = this.wolne.pop() || { slad: -1, x: 0, y: 0, z: 0, widziana: false }; r.slad = -1; this.rak.set(ser, r); }
      r.widziana = true;
      const vx = W.vx[i], vy = W.vy[i], vz = W.vz[i];
      const x = W.px[i] + vx * dtO, y = W.py[i] + vy * dtO, z = W.pz[i] + vz * dtO;
      const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const ex = v ? vx / v : 1, ey = v ? vy / v : 0, ez = v ? vz / v : 0, t = Math.max(0, W.wiek[i] + dtO);
      const narast = Math.max(0, Math.min(1, (t - P.zaplon) / 0.08));
      const faza = ser * 2.4 + t * 43, mig = 1 + 0.08 * Math.sin(faza) + 0.05 * Math.sin(faza * 1.73);
      if (P.rodzaj === 'plazma') {
        wLocie++;
        this._grot(r, P, x, y, z, ex, ey, ez, v, t, narast, mig, faza, s);
        if (swieca && narast > 0 && swiatel < S.najwiecej && this._swiatlo(x, y, z, S.grot[0], S.grot[1], S.grot[2], S.moc * narast * mig, S.zasieg * s)) swiatel++;
        continue;
      }
      if (nowe) e.kadlubek(x, y, z, ex, ey, ez, P.dlugosc * s, P.promien * s, 3, narast, 1.3 * mig);
      else e.kadlubek(x, y, z, ex, ey, ez, P.dlugosc * s, P.promien * s, 0.5, 0.52, 0.55, OBRAZ_RAKIET.kadlubekEm);
      wLocie++;
      if (t < P.zaplon) continue;
      // smuga od zapłonu, płomień i łuna dyszy (migocze) — `dema/miasto-lot/rakiety.js`
      const D = P.dlugosc * 0.5 * s;
      const nx = x - ex * D, ny = y - ey * D, nz = z - ez * D;
      const odst = (P.rodzaj === 'grad' ? 9 : 14) * s;
      r.x = nx; r.y = ny; r.z = nz;
      if (r.slad < 0) r.slad = e.slad(P.dym.w0 * s, P.dym.w1 * s, P.dym.zycie, P.dym.gestosc, B[0], B[1], B[2], OBRAZ_RAKIET.gorace, odst, 3);
      e.punktSladu(r.slad, nx, ny, nz, false, Math.min(60 * s, Math.max(odst, v * 0.022 * s)));
      e.glowaSladu(r.slad, nx, ny, nz);
      const L = P.plomien.dl * s * narast * mig;
      // światło w środku płomienia: im większy płomień rakiety, tym dalej sięga
      if (swieca && narast > 0 && swiatel < S.najwiecej) {
        const k = Math.sqrt(Math.max(0.25, P.plomien.szer / 4)) * s;
        if (this._swiatlo(nx - ex * L * 0.4, ny - ey * L * 0.4, nz - ez * L * 0.4, S.barwa[0], S.barwa[1], S.barwa[2], S.moc * narast * mig, S.zasieg * k)) swiatel++;
      }
      if (P.rodzaj === 'hydra' || P.rodzaj === 'micro') {
        const szer = P.plomien.szer * s, mikro = P.rodzaj === 'micro';
        e.swiatlo(nx, ny, nz, nx-ex*L, ny-ey*L, nz-ez*L, szer*0.56, 1, mikro ? 0.1 : 0.39, 0.04, P.plomien.jasn*narast, nowe ? 4 : 0);
        e.swiatlo(nx, ny, nz, nx, ny, nz, szer*1.35, 1, 0.07, 0.015, 2.1*narast*mig, nowe ? 3 : 2);
        continue;
      }
      if (nowe) {
        const szer = P.plomien.szer * s;
        e.swiatlo(nx, ny, nz, nx - ex * L, ny - ey * L, nz - ez * L, szer * 0.52, 1, 0.23, 0.024, P.plomien.jasn * narast * 0.57, 4);
        e.swiatlo(nx, ny, nz, nx, ny, nz, szer * 1.26, 1, 0.28, 0.04, 1.85 * narast * mig, 3);
        continue;
      }
      e.swiatlo(nx, ny, nz, nx - ex * L, ny - ey * L, nz - ez * L, P.plomien.szer * s * 0.5, 1.0, 0.5, 0.16, P.plomien.jasn * narast, 0);
      e.swiatlo(nx, ny, nz, nx, ny, nz, P.plomien.szer * s * 1.4, 1.0, 0.55, 0.2, 2.2 * narast, 2);
    }
    this.rak.forEach(this._koniec);
    this.trafienia.rysuj(e, czasObrazu, swieca ? this._swiatlo : null);
    const ks = ctx.okr3d?.kierunekSlonca, SL = this._slonce;
    if (ks) { SL[0] = ks.x; SL[1] = ks.y; SL[2] = ks.z; }
    e.klatka(dt, K, ks ? SL : null);
    const st = e.stats(this._statEfektow);
    this.stat.wLocie = wLocie; this.stat.slady = st.slady; this.stat.poswiaty = st.poswiaty; this.stat.kadlubki = st.kadlubki;
  }
}
