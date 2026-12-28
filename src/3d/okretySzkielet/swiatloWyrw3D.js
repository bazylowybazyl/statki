// Krok świateł po synchronizacji macierzy. Pozycja szkła i pozycja źródła
// pochodzą z jednego uchwytu na grodzi lub belce. XY względem początku siatki, Z w scenie.
import { LIGHT_FLOATS, MODEL_LIGHT_OWNER, OMNI, OMNI_WYRWA } from '../fx/lightGrid.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { PartiaWyrw } from './oprawyWyrw.js';
import { ReakcjeModulow } from './reakcjeModulow.js';
import { WYRWY, ileLamp, odblask, zywaBelka } from './swiatloWyrw.js';

const MOC_LAMP = [1, 0.38, 0.24];

function punkt(out, ob, grid) {
  const x = out[0];
  let y = out[1], z = out[2];
  // Jak zUgieciem w drganiaTSL. Tutaj obie końcówki są na ciele głównym.
  const D = ob.drg, q = D.q.value, os = D.os.value, r = D.r.value;
  const xi = Math.max(-1, Math.min(1, (x - os.x) / os.y)), fi = xi * xi - 1 / 3;
  const dy = q.y * fi - q.z * xi * Math.max(-r, Math.min(r, z - os.w));
  z += q.x * fi + q.z * xi * Math.max(-r, Math.min(r, y - os.z));
  y += dy;
  const m = ob.partie.grupa.matrixWorld.elements;
  out[0] = m[0] * x + m[4] * y + m[8] * z + (m[12] - grid.originX);
  out[1] = m[1] * x + m[5] * y + m[9] * z + (m[13] - grid.originY);
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

function uchwyt(out, ob, grid, w, e, wyrwy) {
  const ok = ob.okret, S = ok.sz, X = ok.X, a = 3 * S.a[e], b = 3 * S.b[e];
  const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(l > 0.1)) return false;
  const u = dx / l, v = dy / l, h = dz / l;
  const x = X[a] + dx * 0.5, y = X[a + 1] + dy * 0.5, z = X[a + 2] + dz * 0.5;
  // Uchwyt wystaje z boku belki w stronę otworu.
  const k = (w.x - x) * u + (w.y - y) * v + (w.z - z) * h;
  let nx = w.x - x - k * u, ny = w.y - y - k * v, nz = w.z - z - k * h;
  if (nx * nx + ny * ny + nz * nz < 0.01) {
    if (Math.abs(h) < 0.95) { nx = v; ny = -u; nz = 0; }
    else { nx = h; ny = 0; nz = -u; }
  }
  const promien = 2.45 * wyrwy.skala;
  const od = (Math.sqrt(S.przekroj[e]) * (S.klasa[e] === 4 ? 0.35 : 0.5) + 0.74 * promien)
    / Math.sqrt(nx * nx + ny * ny + nz * nz);
  out[0] = x + nx * od; out[1] = y + ny * od; out[2] = z + nz * od;
  punkt(out, ob, grid);
  const m = ob.partie.grupa.matrixWorld.elements;
  out[3] = promien;
  out[4] = m[0] * u + m[4] * v + m[8] * h;
  out[5] = m[1] * u + m[5] * v + m[9] * h;
  out[6] = m[2] * u + m[6] * v + m[10] * h;
  return true;
}

export class SwiatloWyrw {
  constructor() {
    this.wl = true;
    this.reakcje = new ReakcjeModulow(punkt);
    this.lampy = new PartiaWyrw(true);
    this.luki = new PartiaWyrw(false);
    this.kolejka = new Int32Array(WYRWY.zrodla);
    this.odleglosci = new Float64Array(WYRWY.zrodla);
    this.punkty = Array.from({ length: 3 }, () => new Float64Array(7));
    this.zrodlo = new Float64Array(LIGHT_FLOATS);
    this.zrodlo[10] = -1; this.zrodlo[11] = OMNI;
    this.wyladowanie = new Float64Array(4);
    this.stat = { lampy: 0, serie: 0, blyski: 0, odblaski: 0, belki: 0 };
  }

  podepnij(core, swiat) {
    const objects = [this.lampy.mesh, this.luki.mesh];
    core.scene.add(...objects);
    core.warmup.add({ name: 'światło w wyrwach', objects, phase: 'loading', variant: WARIANT_INSTANCJI });
    // Po macierzach okrętów, przed wysyłką paczek gazu, broni i wybuchów.
    core.addFxStep({ name: 'reakcje modułów', order: -100,
      spawn: () => this.reakcje.spawn(swiat, swiat.zasoby.slady.czas.value) });
    core.addFxStep({ name: 'światło w wyrwach', order: 12, lights: ctx =>
      this.klatka(swiat, ctx.grid, core.getPassCamera(true), swiat.zasoby.slady.czas.value) });
  }

  klatka(swiat, grid, kamera, t) {
    const st = this.stat;
    st.lampy = st.serie = st.blyski = st.odblaski = st.belki = 0;
    this.lampy.ile = this.luki.ile = 0;
    if ((this.wl || this.reakcje.wl) && swiat.grupa.visible) {
      const obrazy = swiat.obrazy, oko = kamera.matrixWorld.elements;
      let n = 0, budzet = WYRWY.belkiNaKlatke, proby = WYRWY.probyOpraw;
      for (let i = 0; i < obrazy.length; i++) {
        const ob = obrazy[i], S = ob.partie.slady?.swiatlo;
        if (!(this.wl && S?.ile) && !S?.moduly?.wl) continue;
        const ok = ob.okret, g = ob.partie.grupa;
        if (!S.zasilanie(ok, ok === swiat.fiz.gracz, ob.partie.zasilanie, t) || !g.visible) continue;
        const m = g.matrixWorld.elements, r = ob.d.promien + 100;
        const x = m[12] - oko[12], y = m[13] - oko[13], z = m[14] - oko[14];
        const gl = -(x * oko[8] + y * oko[9] + z * oko[10]), P = kamera.projectionMatrix.elements;
        if (gl < -r || Math.abs(x * oko[0] + y * oko[1] + z * oko[2]) > (gl + r) / P[0] + r
          || Math.abs(x * oko[4] + y * oko[5] + z * oko[6]) > (gl + r) / P[5] + r) continue;
        const d = x * x + y * y + z * z;
        let j = n;
        if (j === this.kolejka.length && d >= this.odleglosci[j - 1]) continue;
        if (j === this.kolejka.length) j--;
        else n++;
        while (j > 0 && this.odleglosci[j - 1] > d) {
          this.kolejka[j] = this.kolejka[j - 1]; this.odleglosci[j] = this.odleglosci[j - 1]; j--;
        }
        this.kolejka[j] = i; this.odleglosci[j] = d;
      }
      for (let i = 0; i < n; i++) {
        const ob = obrazy[this.kolejka[i]], ok = ob.okret, S = ob.partie.slady.swiatlo;
        if (S.moduly?.wl) this.reakcje.swiatla(ob, S, grid, this, t);
        if (!this.wl || !S.ile) continue;
        const kol = ob.bryly.get(ok.sz).kol;
        budzet = S.wybierz(ok, kol, t, budzet);
        if (S.grodzie && proby) proby = S.wybierzOprawy(ok, t, proby);
        if (st.lampy + st.blyski + st.odblaski < WYRWY.zrodla) this.okret(ob, S, kol, grid, t);
      }
      st.belki = WYRWY.belkiNaKlatke - budzet;
    }
    this.lampy.koniec(grid.originX, grid.originY, 0);
    this.luki.koniec(grid.originX, grid.originY, 0);
  }

  okret(ob, S, kol, grid, t) {
    const ok = ob.okret, Z = ob.partie.zasilanie, st = this.stat;
    let zostalo = WYRWY.zrodla - st.lampy - st.odblaski - st.blyski;
    let odbicie = null;
    for (let j = 0; j < S.lista.length && zostalo; j++) {
      const w = S.lista[j];
      if (!w.n || (!w.ileOpraw && (!w.ile || w.szukaj < ok.sz.a.length))) continue;
      S.animuj(w, Z, j, t);
      const moc = w.moc;
      if (moc <= 0.002) continue;
      const ile = ileLamp(w), wiek = w.wiek;
      if (!ile && wiek < 0) continue;
      let n = 0, oprawy = 0;
      if (S.grodzie) {
        const p = S.grodzie.p, m = ob.partie.grupa.matrixWorld.elements;
        for (let i = 0; i < w.ileOpraw && zostalo; i++) {
          if (!S.grodzie.poza(w.oprawy[i], p)) continue;
          oprawy++;
          punkt(p, ob, grid);
          const u = p[4], v = p[5], h = p[6];
          p[3] = 1.1 * S.skala;
          p[4] = m[0] * u + m[4] * v + m[8] * h;
          p[5] = m[1] * u + m[5] * v + m[9] * h;
          p[6] = m[2] * u + m[6] * v + m[10] * h;
          zostalo -= this.lampa(p, S, w, i, oprawy - 1, grid);
        }
      }
      // Łuk i iskry mają własne końcówki na belkach także przy lampach na grodzi.
      const belki = w.szukaj >= ok.sz.a.length ? w.ile : 0;
      for (let i = 0; i < belki && zostalo; i++) {
        const e = w.miejsca[i].e, p = this.punkty[n];
        if (!zywaBelka(ok, e, kol) || !uchwyt(p, ob, grid, w, e, S)) continue;
        n++;
        if (!S.grodzie && i < ile) zostalo -= this.lampa(p, S, w, i, n - 1, grid);
      }
      if (!n && !oprawy) continue;
      if (n && wiek >= 0 && st.serie < WYRWY.zrodla && zostalo) {
        zostalo -= this.zwarcie(w, S, grid, n > 1 && ile > 0);
      }
      if (ile && w.komora && (!odbicie || w.odleglosc < odbicie.odleglosc)) odbicie = w;
    }
    if (!odbicie || ok.zniszczony || !zostalo || S.moduly?.reaktor && this.reakcje.wl) return;
    this.reaktor(ob, S, odbicie, grid, t);
  }

  lampa(p, S, w, i, nr, grid) {
    const k = w.puls[i], L = this.zrodlo;
    if (k < 0.002) return 0;
    // Najbliższa czynna oprawa dominuje. Klosze słabszych lamp przygasają
    // łagodniej od plam na ścianie, żeby zachować punkt z kamery bitwy.
    const sila = MOC_LAMP[nr], moc = 22 * k * sila;
    this.lampy.klosz(p, k * Math.sqrt(sila));
    L[0] = p[0]; L[1] = p[1]; L[2] = p[2]; L[3] = 108 * S.skala;
    L[4] = moc; L[5] = 0.15 * moc; L[6] = 0.07 * moc; L[7] = 0.035;
    L[11] = OMNI_WYRWA; L[15] = MODEL_LIGHT_OWNER;
    grid.addPacked(L);
    this.stat.lampy++;
    return 1;
  }

  zwarcie(w, S, grid, luk) {
    const a = this.punkty[0], b = this.punkty[1], D = this.wyladowanie, L = this.zrodlo;
    const wiek = w.wiek;
    let blysk = 0;
    if (luk && wiek < w.seria - 0.08 && (wiek < 0.065 || Math.sin(wiek * 59 + w.przebieg) > 0.25)) {
      blysk = w.moc * (0.8 + 0.2 * Math.cos(wiek * 121));
      L[0] = (a[0] + b[0]) * 0.5; L[1] = (a[1] + b[1]) * 0.5; L[2] = (a[2] + b[2]) * 0.5;
      L[3] = 69 * S.skala; L[4] = 6 * blysk; L[5] = 12 * blysk; L[6] = 20 * blysk; L[7] = 0.22; L[15] = 0;
      L[11] = OMNI;
      grid.addPacked(L);
      this.stat.blyski++;
    }
    D[0] = wiek; D[1] = w.przebieg; D[2] = w.moc; D[3] = blysk;
    this.luki.seria(a, b, D);
    this.stat.serie++;
    return blysk > 0 ? 1 : 0;
  }

  reaktor(ob, S, odbicie, grid, t) {
    const L = this.zrodlo;
    const k = odblask(ob.okret.wnStan, t) * odbicie.moc * ob.partie.zasilanie.kanaly.reactor;
    if (!(k > 0)) return;
    const r = odbicie.komora, c = S.barwa;
    // Źródło od strony otworu na powierzchni komory, najwyżej jedno na okręt.
    const dx = odbicie.x - r.x, dy = odbicie.y - r.y, dz = odbicie.z - r.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), u = Math.min(1, r.r / Math.max(0.01, d));
    L[0] = r.x + dx * u; L[1] = r.y + dy * u; L[2] = r.z + dz * u;
    punkt(L, ob, grid);
    L[3] = Math.min(135, Math.max(45 + 1.65 * r.r, 1.5 * (d - r.r)));
    L[4] = c[0] * k; L[5] = c[1] * k; L[6] = c[2] * k; L[7] = 0.12; L[15] = MODEL_LIGHT_OWNER;
    L[11] = OMNI_WYRWA;
    grid.addPacked(L);
    this.stat.odblaski++;
  }
}
