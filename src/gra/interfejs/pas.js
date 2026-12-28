// ============================================================
// NOWA GRA — PAS WALKI (kanwa 2D na dole ekranu): z lewej TAŚMA broni 1–8 wchodząca w bok wieżyczki, w środku ścięta
// WIEŻYCZKA radaru, z prawej lot, okręt w powłoce tarczy i klawisze systemów; nad taśmą komunikaty. Wygląd wybrany przez
// użytkownika 2026-12-25 („lot i walka: MARS”), barwy — z frakcji okrętu (`barwy.js`).
//
// Tylko rysunek: `rysuj(id, g, stan, dt, M)` rysuje jeden ELEMENT z obiektu `stan` (`stanPasa.js`) i niczego nie zmienia w grze. Każdy
// element ma własną kanwę (`kokpit.js`), bo gracz może go przestawić i zmienić mu rozmiar (`ukladGracza.js`, miejsce `M`).
// JEDNOSTKI PROJEKTU: środek ekranu x = 0, dolna krawędź y = 0, w górę ujemne; skala `M.s`.
// Radar rysuje własna kanwa w środku wieżyczki (`radar3d.js`), okręt — hologram 3D pod tą kanwą (`hologram.js`): cień pod
// pismem ma nad nim (`OKRET`) miękki otwór, a tu jest tylko powłoka tarczy i liczby.
// ============================================================
import { B, C } from './barwy.js';
import { K, godlo, granice, klocki, kroj, skos, szerKroju, szerTekstu, szrafura, tekst, wielokat } from './rysik.js';

/** Wysokość pasa nad dolną krawędzią (bez komunikatów). */
export const PAS_WYS = 214;
/** Wieżyczka: obrys zewnętrzny, szyba i radar w niej (`u` — px kopuły projektu radaru na jednostkę pasa, `dol` — odstęp dysku od dołu). */
export const WIEZA = Object.freeze({ zew: [-250, 0, -205, -150, -160, -208, 160, -208, 205, -150, 250, 0], wew: [-236, 0, -194, -143, -151, -186, 151, -186, 194, -143, 236, 0], szer: 472, wys: 186, u: 1.64, dol: 28 });
/** Miejsce okrętu na pasie: lewy górny róg i rozmiar. */
export const OKRET = Object.freeze({ x: 486, y: -196, w: 274, h: 150 });
const TASMA = 108, WYSUW = 16;          // wysokość kafla i o ile wysuwa się broń w ręce
const SZYNA = 129;                      // szyna energii nad wysuniętym kaflem
const KAFEL = 95.4, OGNIWO = 17;        // szerokość broni (najwyżej — osiem broni Atlasa mieści się węższych) i pustego miejsca

/** Elementy pasa od spodu; `tlo` — wspólne kliny cienia układu zaprojektowanego, nieruchome. */
export const ELEMENTY_PASA = Object.freeze(['tlo', 'radar', 'bron', 'lot', 'okret', 'systemy', 'komunikaty']);
/** O ile wyżej stoją komunikaty nad kartami wezwań. */
const NAD_KARTAMI = 130;
/** Kanwa elementu [x0, y0, x1, y1] w jednostkach projektu: jego pole z zapasem na cień, drgania i długie napisy. */
export function kanwaElementu(id, M, lewa, wezwania = false) {
  switch (id) {
    case 'tlo': return [-1130, -262, 1130, 0];
    case 'radar': return M.gora ? [-256, -214, 256, 36] : [-256, -246, 256, 6];
    case 'bron': return [lewa - 10, -172, -200, 6];
    case 'lot': return M.gora ? [186, -220, 506, 46] : [186, -262, 506, -14];
    case 'okret': return [454, -226, 1000, -18];
    case 'systemy': return [248, -42, 966, 6];
    default: { const y = wezwania ? NAD_KARTAMI : 0; return M.prawo ? [-1210, -212 - y, -472, -124 - y] : [-960, -212 - y, -170, -124 - y]; }
  }
}

/**
 * Klin przyciemnienia bez krawędzi pod drobne pismo: gradient po skosie, wygaszony z obu boków. Wypiekany raz. `otwor` — miejsce,
 * które zostaje jasne (hologram okrętu pod kanwą): środek i półosie w ułamkach klina, brzeg miękki.
 */
function klinCienia(k, moc, bok, otwor = null) {
  const c = document.createElement('canvas'), W = c.width = 230, H = c.height = 66, g = c.getContext('2d'), d = k * H, f = g.createLinearGradient(W / 2, 0, W / 2 + d * 0.96, H);
  f.addColorStop(0, 'rgba(8,2,4,0)'); f.addColorStop(0.3, `rgba(8,2,4,${moc * 0.45})`); f.addColorStop(0.62, `rgba(8,2,4,${moc})`); f.addColorStop(1, `rgba(8,2,4,${moc})`); g.fillStyle = f; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, bok[0] ? '#0000' : '#000'); q.addColorStop(bok[0] || 0.001, '#000'); q.addColorStop(1 - bok[1], '#000'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const v = g.createLinearGradient(0, 0, 0, H * 0.4); v.addColorStop(0, '#0000'); v.addColorStop(1, '#000'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (otwor) wytnij(g, W, H, otwor);
  return c;
}

/** Cień pod pismem elementu, który gracz odsunął od pasa: prostokąt z miękkimi brzegami; `otwor` jak w klinie. */
function miekkiCien(w, h, moc, otwor = null) {
  const c = document.createElement('canvas'), W = c.width = Math.round(w / 3), H = c.height = Math.round(h / 3), g = c.getContext('2d'), r = 13; g.fillStyle = `rgba(8,2,4,${moc})`; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  for (const [a, b, d] of [[W, 0, W], [0, H, H]]) { const f = g.createLinearGradient(0, 0, a, b); f.addColorStop(0, '#0000'); f.addColorStop(r / d, '#000'); f.addColorStop(1 - r / d, '#000'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(0, 0, W, H); }
  if (otwor) wytnij(g, W, H, otwor);
  return c;
}
/** Miękki otwór w cieniu: środek i półosie w ułamkach kanwy. */
function wytnij(g, W, H, otwor) {
  g.globalCompositeOperation = 'destination-out'; g.translate(otwor[0] * W, otwor[1] * H); g.scale(otwor[2] * W, otwor[3] * H);
  const r = g.createRadialGradient(0, 0, 0.35, 0, 0, 1); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2);
}

/** Bryła wieżyczki: pancerz ze ściętymi bokami i czarna szyba. */
export function rysujWieze(g) {
  const { zew, wew } = WIEZA;
  g.save(); wielokat(g, zew);
  let f = g.createLinearGradient(0, -208, 0, 0); f.addColorStop(0, C('#7a1226')); f.addColorStop(0.35, C('#4e0b18')); f.addColorStop(1, C('#25060c'));
  g.fillStyle = f; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(8,2,4,.85)'; g.stroke();
  g.save(); g.clip(); g.fillStyle = 'rgba(8,2,4,.6)';
  for (const s of [-1, 1]) for (const y of [-34, -70, -106]) { g.beginPath(); g.moveTo(s * 262, y); g.lineTo(s * 180, y - 22); g.lineTo(s * 180, y - 27); g.lineTo(s * 262, y - 5); g.fill(); }
  g.restore();
  wielokat(g, wew); f = g.createLinearGradient(0, -186, 0, 0); f.addColorStop(0, C('rgba(10,4,6,.96)')); f.addColorStop(1, C('rgba(12,5,7,.94)')); g.fillStyle = f; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = C('#c2324c'); g.beginPath(); g.moveTo(-205, -150); g.lineTo(-160, -208); g.lineTo(160, -208); g.lineTo(205, -150); g.stroke(); g.restore();
}
const STRONY = Object.freeze(['wrog', 'swoj', 'neutralny']);
/** Górna listwa wieżyczki: ilu ich jest i jaki zasięg pokazuje dysk. */
export function listwaWiezy(g, st) {
  let x = -138;
  for (let i = 0; i < 3; i++) { godlo(g, STRONY[i], x, -197, 4.6, 1, 1, 1.7, 1.6); x += 11; x += tekst(g, st.ile[i], x, -192, 15) + 15; }
  tekst(g, st.zasiegRadaru, 140, -192, 15, C('#f6d8cc'), 600, 'right');
}

export class Pas {
  constructor() {
    // prawy klin: x 170…1130, y −262…0; okręt w jego środku
    this.cienP = klinCienia(-K, 0.74, [0.1, 0.17], [(OKRET.x + OKRET.w / 2 - 170) / 960, (OKRET.y + OKRET.h / 2 + 262) / 262, OKRET.w * 0.62 / 960, OKRET.h * 0.66 / 262]);
    this.cienL = klinCienia(K, 0.6, [0.3, 0.45]);
    this.cienie = {};                                      // cienie elementów odsuniętych od pasa (`_cien`)
    this.t = 0; this.najechany = '';                       // klucz elementu pod myszą: `bron:2`, `system:mapa`
    this.wys = new Float64Array(9); this.blask = new Float64Array(9); this.byla = new Float64Array(9).fill(1);
    this.miejsca = []; this.systemy = [];
    this.energia = 1;                                      // wskaźnik idzie za akumulatorem płynnie, nie skokami strzałów
    this.wstrzas = 0; this._tarcza = 1; this._kadlub = 1;
    this.obrys = null;                                     // powłoka tarczy: { pelna, brak, blysk } (`ustawObrys`)
    this.trafienia = Array.from({ length: 8 }, () => ({ x: 0, y: 0, t: -9, sila: 0 })); this._nrTraf = 0;
  }

  /** Układ taśmy (puste miejsce to samo wąskie ogniwo) i klawiszy systemów — po zmianie okrętu albo okna. `pol` — pół szerokości ekranu w jednostkach. */
  uloz(g, bronie, systemy, pol = 950) {
    this.miejsca.length = 0;
    let x = -256, pelnych = 0; for (const b of bronie) if (b) pelnych++;
    const kafel = Math.min(KAFEL, (pol - 260 - OGNIWO * (bronie.length - pelnych)) / Math.max(1, pelnych));
    for (let i = bronie.length - 1; i >= 0; i--) { const sz = bronie[i] ? kafel : OGNIWO; x -= sz; this.miejsca.unshift({ i, x, w: sz - 5 }); }
    const w = systemy.map((q) => 27 + szerTekstu(g, q.nazwa, 15)), odst = (680 - w.reduce((a, b) => a + b, 0)) / Math.max(1, systemy.length - 1);
    let p = 261;
    this.systemy = systemy.map((q, i) => { const r = { ...q, x: p, w: w[i] }; p += w[i] + odst; return r; });
  }
  /** Powłoka tarczy wypieczona z sylwetki okrętu (`powloka.js`); null — bez powłoki (brak bryły). */
  ustawObrys(o) { this.obrys = o; }
  /** Trafienie pola: obrys rozbłyska w tym miejscu. x, y — jednostki okna okrętu (`OKRET`), siła 0…1. */
  trafienieTarczy(x, y, sila) { const q = this.trafienia[this._nrTraf++ % this.trafienia.length]; q.x = x; q.y = y; q.t = this.t; q.sila = sila; }

  /** Lewy skraj taśmy [jednostki]. */
  get lewa() { return this.miejsca.length ? this.miejsca[0].x : -950; }

  /** Miejsca klikalne w jednostkach projektu: [{ klucz, x, y, w, h, k }]. */
  pola() {
    const L = [];
    for (const m of this.miejsca) if (m.w > OGNIWO) L.push({ klucz: `bron:${m.i + 1}`, x: m.x, y: -(TASMA + WYSUW), w: m.w + 4, h: TASMA + WYSUW, k: K });
    for (const q of this.systemy) L.push({ klucz: `system:${q.id}`, x: q.x, y: -36, w: q.w + 9, h: 36, k: -K });
    return L;
  }

  /** Raz na rysunek pasa, przed elementami: czas i drganie po trafieniu. */
  krok(st, dt) {
    this.t += dt;
    if (this._tarcza - st.tarcza > 0.03 || this._kadlub - st.kadlub > 0.004) this.wstrzas = 1;
    this._tarcza = st.tarcza; this._kadlub = st.kadlub; this.wstrzas = Math.max(0, this.wstrzas - dt / 0.22);
  }
  /** Jeden element (`ELEMENTY_PASA` bez tła). M — jego miejsce: `wlasne` — gracz go przestawił, `gora` i `prawo` — przy tej krawędzi. */
  rysuj(id, g, st, dt, M) {
    switch (id) {
      case 'radar': rysujWieze(g); listwaWiezy(g, st); this._podroz(g, st, M.gora); break;
      case 'bron': this._tasma(g, st, dt); this._energia(g, st, dt); break;
      case 'lot': if (M.wlasne) this._cien(g, id, 192, -214, 308, 194, 0.62); this._lot(g, st, M.gora); break;
      case 'okret': if (M.wlasne) this._cien(g, id, 460, -220, 512, 196, 0.62, [(OKRET.x + OKRET.w / 2 - 460) / 512, (OKRET.y + OKRET.h / 2 + 220) / 196, OKRET.w * 0.62 / 512, OKRET.h * 0.66 / 196]); this._okret(g, st); break;
      case 'systemy': this._systemy(g, st); break;
      default: this._komunikaty(g, st, st.samaWieza ? NAD_KARTAMI : 0, M.prawo);
    }
  }

  /** Wspólne kliny cienia pod pismem pasa; hologram okrętu leży pod kanwą, więc nad nim klin ma miękki otwór. Bok, z którego gracz coś zabrał, nie ma klina. */
  tlo(g, lewy, prawy) { if (prawy) g.drawImage(this.cienP, 170, -262, 960, 262); if (lewy) g.drawImage(this.cienL, -1130, -262, 900, 262); }
  _cien(g, id, x, y, w, h, moc, otwor) { g.drawImage(this.cienie[id] ??= miekkiCien(w, h, moc, otwor), x, y, w, h); }

  /**
   * Cztery stany kafla: RĘKA — pełny, w barwie akcentu, wysunięty; AUTO — z biegnącą taśmą naboi; czeka — ciemny z obrysem;
   * ładuje — zgaszony, gotowość wjeżdża skosem. Bez ani jednej sprawnej lufy (`martwa`) i bez rakiet (`brak` 'puste') —
   * zgaszony i nieruchomy; bez energii ('moc') — zgaszony, wypełnienie to energia zebrana na strzał.
   */
  _tasma(g, st, dt) {
    for (const m of this.miejsca) {
      const b = st.bronie[m.i];
      if (!b) { g.lineWidth = 1.4; g.fillStyle = C('rgba(10,3,5,.88)'); g.strokeStyle = C('rgba(150,40,62,.5)'); skos(g, m.x, -TASMA, m.w, TASMA); g.fill(); g.stroke(); continue; }
      const i = m.i, p = b.gotowosc, reka = b.wRece, stoi = b.martwa || b.brak === 'puste', auto = b.tryb === 'auto' && !stoi && !b.brak, laduje = p < 1 && !auto && !reka, naj = this.najechany === b.klucz;
      if (this.byla[i] < 1 && p >= 1 && b.cykl > 2) this.blask[i] = 1;
      this.byla[i] = p; this.blask[i] = Math.max(0, this.blask[i] - dt / 0.3);
      this.wys[i] += ((reka ? 1 : 0) - this.wys[i]) * (1 - Math.exp(-dt * 16));
      const v = this.wys[i] < 0.004 ? 0 : this.wys[i], h = TASMA + WYSUW * v, x = m.x, w = m.w;
      g.fillStyle = 'rgba(8,2,4,.92)'; skos(g, x - 2.5 - K * 2, -h - 2.5, w + 5, h + 6); g.fill();
      if (auto) {
        g.fillStyle = C('#3a0812'); skos(g, x, -h, w, h); g.fill();
        g.fillStyle = naj ? pion(g, h, '#b8203f', '#83142c') : pion(g, h, '#961830', '#640d1e'); skos(g, x, -h, w * p, h); g.fill();
        g.save(); skos(g, x + K * (h - 9), -h, w, 9); g.clip(); g.fillStyle = C('#2a0610'); g.fillRect(x, -h, w + 60, 9); szrafura(g, x, -h, w + 40, 9, 13, 7.4, B.zar, this.t * 0.7); g.restore();
      } else {
        g.fillStyle = laduje ? C('#0d0406') : naj ? pion(g, h, '#4a1220', '#2a0a12') : pion(g, h, '#2c0b14', '#16070b'); skos(g, x, -h, w, h); g.fill();
        if (laduje && !stoi) {
          g.fillStyle = pion(g, h, '#7c1328', '#560a18'); skos(g, x, -h, w * p, h); g.fill();
          g.fillStyle = C('rgba(255,125,31,.28)'); skos(g, x + Math.max(0, w * p - 12), -h, Math.min(12, w * p), h); g.fill();
          g.fillStyle = B.zar; skos(g, x + w * p - 2, -h, 4, h); g.fill();
        }
        g.lineWidth = laduje ? 1.4 : 2.2; g.strokeStyle = laduje ? C('#7a1c30') : naj ? B.zar : C('#c93a55'); skos(g, x + 1.1, -h + 1.1, w - 2.2, h + 3); g.stroke();
      }
      if (v > 0.01) {
        g.save(); g.globalAlpha = v;
        if (p < 1) { g.fillStyle = C('#1c070b'); skos(g, x, -h, w, h); g.fill(); }
        g.fillStyle = naj ? pion(g, h, '#ffa04a', '#ef5f0e') : pion(g, h, '#ff8f2c', '#ef5f0e'); skos(g, x, -h, w * p, h); g.fill();
        if (p < 1) { g.fillStyle = B.kosc; skos(g, x + w * p - 1.5, -h, 3, h); g.fill(); g.lineWidth = 2.2; g.strokeStyle = B.zar; skos(g, x + 1.1, -h + 1.1, w - 2.2, h + 3); g.stroke(); }
        g.restore();
      }
      if (this.blask[i] > 0) { g.save(); g.globalAlpha = 0.55 * this.blask[i]; g.fillStyle = B.kosc; skos(g, x, -h, w, h); g.fill(); g.restore(); }
      // treść dwa razy, gdy cięcie ładowania broni w ręce przechodzi przez napis: na pełnym ciemna, na pustym jasna
      const c1 = v > 0.5 ? B.naZarze : B.kosc, c2 = v > 0.5 ? C('#2c0806') : auto ? C('#ffd2c2') : B.plomien;
      if (p >= 1 || !reka) this._tresc(g, b, x, w, h, v, c1, c2, laduje); else {
        g.save(); skos(g, x, -h, w * p, h); g.clip(); this._tresc(g, b, x, w, h, v, c1, c2, laduje); g.restore();
        g.save(); skos(g, x + w * p, -h, w * (1 - p) + 4, h); g.clip(); this._tresc(g, b, x, w, h, v, B.kosc, B.plomien, laduje); g.restore();
      }
    }
  }
  _tresc(g, b, x, w, h, v, c1, c2, laduje) {
    const px = 38 + 6 * v, ty = -h + 14, dx = x + K * (h - 14) + 6, a0 = g.globalAlpha;
    if (laduje) g.globalAlpha = a0 * 0.45;
    const dw = kroj(g, b.k, dx, ty + px, px, c1);
    if (b.wszystkie > 0) {
      const n = Math.min(b.wszystkie, 5), rz = Math.ceil(b.wszystkie / 5), px0 = dx + dw + 11, hh = rz > 1 ? 9 : 17, odst = Math.min(7.4, (w - dw - 14) / n);
      for (let i = 0; i < b.wszystkie && i < 10; i++) {
        const a = px0 + (i % n) * odst, c = ty + 1 + Math.floor(i / n) * 11; skos(g, a - K * (c - ty), c, 4.6, hh);
        if (i < b.zywe) { g.fillStyle = c1; g.fill(); } else { g.lineWidth = 1; g.strokeStyle = c2; g.stroke(); }
      }
      tekst(g, b.licznik, px0 - 5, ty + px - 1, 15, c2);
    }
    g.globalAlpha = a0;
    const yn = -h + 14 + px + 19, xn = x + K * -yn + 6, miejsce = w - 9, sz = szerTekstu(g, b.nazwa, 14.5), q = sz > miejsce ? 14.5 * miejsce / sz : 14.5;
    tekst(g, b.nazwa, xn, yn, q, laduje ? C('#d9b3a7') : c1);
    if (b.sekundy && !b.brak) { const xs = x + K * 29 + 6.5, s = kroj(g, b.sekundy, xs, -9, 20, laduje ? '#fff' : c1); tekst(g, 's', xs + s + 5, -9, 18, laduje ? B.plomien : c2); } else kroj(g, b.napis, x + K * 24 + 6.5, -10, Math.min(14, (w - 10) / szerKroju(b.napis, 1, 'waski')), c2, 'waski');
  }

  /** Szyna energii nad taśmą: ile zostało w akumulatorze okrętu. Broń energetyczna bierze z niej każdy strzał, reaktor ładuje go z powrotem. */
  _energia(g, st, dt) {
    if (!(st.energia >= 0)) { this.energia = 1; return; }
    this.energia += (st.energia - this.energia) * (1 - Math.exp(-dt * 12));
    const h = 6, y = -SZYNA - h, x = this.lewa + K * SZYNA, w = -265 - this.lewa, malo = st.maloEnergii;
    g.fillStyle = 'rgba(8,2,4,.9)'; skos(g, x - 2.5 - K * 2, y - 2.5, w + 5, h + 5); g.fill(); g.fillStyle = C('#3a0812'); skos(g, x, y, w, h); g.fill();
    g.fillStyle = !malo ? B.plomien : Math.sin(this.t * 9) > 0 ? B.kosc : B.zar; skos(g, x, y, w * this.energia, h); g.fill();
    tekst(g, st.energiaTxt, x + w + K * h, y - 6, 15, malo ? B.plomien : B.kosc, 600, 'right', 2.6, 7);
  }

  /** Lot: tryb i miejsce, prędkość z podziałką, wysokość i kurs. Wiersze biegną wzdłuż ściętego boku wieżyczki. */
  _lot(g, st, gora = false) {
    const o = 2.6, c = 7, wt = tekst(g, st.tryb, wiersz(-172), -172, 17, B.plomien, 600, 'left', o, c);
    if (st.miejsce) tekst(g, st.miejsce, wiersz(-172) + wt + 10, -172, 17, B.kosc, 600, 'left', o, c);
    const w = kroj(g, st.predkosc, wiersz(-116), -116, 42, B.kosc, 'waski', 'left', 3.4);
    tekst(g, st.jednostka, wiersz(-116) + w + 9, -116, 20, B.kosc, 600, 'left', o, c);
    klocki(g, wiersz(-94) + 2, -106, 176, 10, st.predkoscUlamek, 14, st.hamuje ? B.kosc : B.zar, -K, 2);
    // to, co wymaga uwagi (rdzeń, silniki, zasilanie, stabilizacja, kamera) — nad trybem lotu (przy górnej krawędzi pod kursem), najwyżej trzy wiersze
    for (let i = 0; i < st.uwagi.length && i < 3; i++) { const y = gora ? -20 + i * 21 : -200 - i * 21; tekst(g, st.uwagi[i], wiersz(y) - 6, y, 16, B.plomien, 600, 'left', o, c); }
    tekst(g, st.wysNazwa, wiersz(-72), -72, 15, B.drugi, 600, 'left', o, c);
    const a = tekst(g, st.wys, wiersz(-52), -51, 21, B.kosc, 600, 'left', o, c); tekst(g, st.pion, wiersz(-52) + a + 6, -51, 16, B.drugi, 600, 'left', o, c);
    tekst(g, 'Kurs', 136 + wiersz(-72), -72, 15, B.drugi, 600, 'left', o, c); tekst(g, st.kurs, 136 + wiersz(-52), -51, 21, B.kosc, 600, 'left', o, c);
  }

  /** Liczby okrętu i powłoka tarczy: ubytek zjada ją skosem od dziobu. Kadłub pod powłoką to hologram 3D. */
  _okret(g, st) {
    const z = this.wstrzas > 0.05 ? (Math.floor(this.wstrzas * 7) % 2 ? 5 : -4) * this.wstrzas : 0;
    if (z) { g.save(); g.translate(z, 0); }
    const o = this.obrys;
    if (o && st.tarczaMax > 0) {
      const { x, y, w, h } = OKRET, d = K * h, xx = x - d + (w + d) * st.tarcza;
      g.save(); skos(g, xx, y, w + 2 * d, h); g.clip(); g.drawImage(o.brak, x, y, w, h); g.restore();
      if (st.tarcza > 0.004) { g.save(); skos(g, x - d - 60, y, xx - x + d + 60, h); g.clip(); g.drawImage(o.pelna, x, y, w, h); g.restore(); }
      for (const q of this.trafienia) {
        const a = 1 - (this.t - q.t) / 0.45; if (!(a > 0 && a <= 1)) continue;
        g.save(); g.globalAlpha = a * (0.55 + 0.45 * q.sila); g.beginPath(); g.arc(x + q.x, y + q.y, (24 + 26 * q.sila) * (1.25 - 0.25 * a), 0, 7); g.clip(); g.drawImage(o.blysk, x, y, w, h); g.restore();
      }
    }
    tekst(g, 'Tarcza', 776, -167, 16, C('#ff7fc0'), 600, 'left', 2.6, 7);
    let w = kroj(g, st.tarczaPct, 776, -128, 32, B.kosc, 'waski', 'left', 3.2); tekst(g, st.tarczaHp, 776 + w + 12, -128, 18, B.kosc, 600, 'left', 2.6, 7);
    tekst(g, 'Kadłub', 776, -101, 16, B.plomien, 600, 'left', 2.6, 7);
    w = kroj(g, st.kadlubPct, 776, -62, 32, B.kosc, 'waski', 'left', 3.2);
    if (st.pd) { tekst(g, 'Obrona pkt.', 776 + w + 12, -81, 15, B.drugi, 600, 'left', 2.6, 7); tekst(g, st.pd, 776 + w + 12, -62, 18, st.pdUbytek ? B.plomien : B.kosc, 600, 'left', 2.6, 7); }
    if (z) g.restore();
  }

  _systemy(g, st) {
    for (const q of this.systemy) {
      const s = st.systemy[q.id], wl = !!s?.wl, naj = this.najechany === `system:${q.id}`, h = 30, w = 24, x = q.x, p = s ? granice(s.postep, 0, 1) : 1;
      g.fillStyle = 'rgba(8,2,4,.85)'; skos(g, x - 2 + K * 2, -h - 2, w + 4, h + 4, -K); g.fill();
      g.fillStyle = wl ? B.zar : naj ? C('#5a0d1c') : C('#14060a'); skos(g, x, -h, w, h, -K); g.fill();
      if (!wl) { g.lineWidth = 1.4; g.strokeStyle = naj ? B.zar : C('#a83249'); skos(g, x + 0.7, -h + 0.7, w - 1.4, h - 1.4, -K); g.stroke(); }
      if (wl && p < 1) { g.fillStyle = C('#14060a'); skos(g, x + w * p, -h, w * (1 - p), h, -K); g.fill(); }
      kroj(g, q.k, x + w / 2 - K * h / 2, -8.5, 13.5, wl && p >= 1 ? B.naZarze : B.kosc, 'ostry', 'center', wl && p < 1 ? 2 : 0);
      tekst(g, s?.napis || q.nazwa, x + w + 3, -9, 15, wl ? B.plomien : naj ? '#fff' : C('#f0dcd2'), 600, 'left', 2.4, 6);
    }
  }

  /** Trzy ostatnie komunikaty nad taśmą; starsze niż ~8 s gasną. `prawo` — przy prawej krawędzi ekranu wyrównane do niej. */
  _komunikaty(g, st, wyzej = 0, prawo = false) {
    const L = st.komunikaty;
    for (let i = 0; i < L.length && i < 3; i++) {
      const q = L[i], y = -142 - wyzej - i * 21, x = prawo ? -502 + K * (i * 21) : -940 + K * (122 + wyzej) + K * (i * 21) + 4;
      g.globalAlpha = (i === 0 ? 1 : i === 1 ? 0.86 : 0.72) * granice((q.do - st.czas) / 0.6, 0, 1);
      g.fillStyle = q.ton === 'zle' ? B.zar : q.ton === 'dobre' ? B.kosc : B.cien; g.lineWidth = 3; g.strokeStyle = 'rgba(8,2,4,.85)'; skos(g, x, y - 11, 4, 13); g.stroke(); g.fill();
      tekst(g, q.txt, x + (prawo ? -10 : 14), y, 16, q.ton === 'zle' ? B.plomien : B.kosc, 600, prawo ? 'right' : 'left', 2.6, 7);
    }
    g.globalAlpha = 1;
  }

  /** Podróż w toku: cel i ile zostało, nad wieżyczką; pod nią, gdy stoi u góry ekranu. */
  _podroz(g, st, pod = false) {
    if (!st.podroz) return;
    tekst(g, st.podroz, 0, pod ? 27 : -222, 16, B.plomien, 600, 'center', 3); klocki(g, -158, pod ? 6 : -215, 316, 5, st.podrozUlamek, 24, B.zar, K, 1.6);
  }
}

const wiersz = (y) => 250 + K * y + 22;
const pion = (g, h, a, b) => { const f = g.createLinearGradient(0, -h, 0, 0); f.addColorStop(0, C(a)); f.addColorStop(1, C(b)); return f; };
