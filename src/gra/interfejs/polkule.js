// Z niskiej orbity widać mały wycinek planety. Podgląd obu półkul pokazuje też odkrycia za horyzontem.
// Podkład z danych lotu powstaje raz na ciało i kolor HUD-u, bez ponownego wczytywania map z dysku.
import { B, C, OBW, biezaceBarwy } from './barwy.js';
import { kroj, odcinek, tekst, wygladz } from './rysik.js';
import { kolorMiejsca, znacznik } from './falaPlanety.js';
import { bezGruntu } from '../../game/planeta21/uklad.js';

const R = 117, KOLUMNA = 276, SRODEK = 180, LISTA = 346, WIERSZ = 44;
const PROCENTY = Array.from({ length: 101 }, (_, i) => i + '%');
const TAU = Math.PI * 2;

/** Intensywność echa. Na skalistych z wysokości gruntu i różnic w rzeźbie, na olbrzymach pasy schematyczne. */
function echo(pole, x, y, lat, gaz) {
  if (gaz) return 0.36 + 0.12 * Math.sin(lat * 31) + 0.09 * Math.sin(lat * 49);
  if (pole?.mapa?.length) {
    const i = y * pole.w + x, z = pole.mapa[i * 4], brzeg = pole.mapa[(i - 1 + (x ? 0 : pole.w)) * 4];
    if (pole.dawne) return (pole.dawne[i] ? 0.1 : 0.59) + z / 31000 + (z - brzeg) / 1800;
    return 0.18 + z / 13000 + (z - brzeg) / 2900;
  }
  if (pole?.stoki?.length) return 0.13 + pole.stoki[2 * (y * pole.w + x)] / 175;
  return 0.26;
}

function podklad(pole, gaz) {
  const N = 256, c = new OffscreenCanvas(2 * N, N), g = c.getContext('2d');
  const mapa = g.createImageData(2 * N, N), dane = mapa.data;
  const kolor = parseInt(B.tarcza.slice(1), 16), w = pole?.w || 1, h = pole?.h || 1;
  for (let j = 0; j < N; j++) {
    const b = 1 - (2 * j + 1) / N, lat = Math.asin(b), y = Math.floor((0.5 + lat / Math.PI) * h);
    for (let i = 0; i < N; i++) {
      const a = (2 * i + 1) / N - 1, z2 = 1 - a * a - b * b;
      if (z2 < 0) continue;
      const z = Math.sqrt(z2), lon = 0.25 + Math.atan2(a, z) / TAU;
      for (let str = 0; str < 2; str++) {
        const x = Math.floor((lon + 0.5 * str) * w), k = 4 * (j * 2 * N + i + str * N);
        const f = echo(pole, x, y, lat, gaz), swiatlo = 0.68 + 0.25 * (b - a) + 0.17 * z;
        const v = (0.12 + Math.max(0, Math.min(1, f)) * swiatlo + 0.45 * (1 - z) ** 4) * (j % 3 ? 1 : 0.74);
        dane[k] = (kolor >> 16) * v; dane[k + 1] = (kolor >> 8 & 255) * v; dane[k + 2] = (kolor & 255) * v;
        dane[k + 3] = 245;
      }
    }
  }
  g.putImageData(mapa, 0, 0);
  return c;
}

function linieSiatki() {
  const linie = new Path2D();
  for (let i = 1; i < 6; i++) {
    const a = i * Math.PI / 12, w = R * Math.sin(a), h = R * Math.cos(a);
    linie.moveTo(w, 0); linie.ellipse(0, 0, w, R, 0, 0, TAU);
    linie.moveTo(-h, -w); linie.lineTo(h, -w); linie.moveTo(-h, w); linie.lineTo(h, w);
  }
  linie.moveTo(0, -R); linie.lineTo(0, R); linie.moveTo(-R, 0); linie.lineTo(R, 0);
  return linie;
}

function obwod(g, x, y) {
  g.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = TAU * i / 72, c = Math.cos(a), s = Math.sin(a), r = R + (i % 6 ? 6 : 11);
    g.moveTo(x + (R + 3) * c, y + (R + 3) * s); g.lineTo(x + r * c, y + r * s);
  }
  g.moveTo(x + R, y); g.arc(x, y, R, 0, TAU);
  g.lineWidth = 3; g.strokeStyle = OBW; g.stroke(); g.lineWidth = 1.3; g.strokeStyle = B.tarcza; g.stroke();
}

function polkula(g, mapa, linie, str, s) {
  const x = (str + 0.5) * KOLUMNA, y = SRODEK, d = mapa.height;
  const w = -Math.cos(s.postep * Math.PI), front = y + R * w;
  g.drawImage(mapa, str * d, 0, d, d, x - R, y - R, R * 2, R * 2);
  g.save();
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.clip();
  g.fillStyle = C('rgba(14,3,7,.72)'); g.fillRect(x - R, front, R * 2, R * (1 - w));
  g.translate(x, y);
  g.lineWidth = 1; g.strokeStyle = C('rgba(255,215,228,.52)');
  for (let i = 0; i < s.pasy; i++) {
    const pas = s.slad[i], gora = -R * Math.cos(pas.od), dol = -R * Math.cos(pas.do);
    g.save();
    g.beginPath(); g.rect(-R, gora, 2 * R, dol - gora); g.clip();
    g.globalAlpha = s.alfa * pas.alfa; g.stroke(linie);
    g.restore();
  }
  if (s.postep < 1) {
    g.fillStyle = B.tarcza;
    for (let i = 0; i < 16; i++) {
      g.globalAlpha = s.alfa * 0.69 * (1 - i / 16) ** 2;
      g.fillRect(-R, R * w - (i + 1) * 2, R * 2, 2);
    }
    g.globalAlpha = s.alfa; g.fillStyle = B.kosc; g.fillRect(-R, R * w - 2, R * 2, 2);
  }
  g.restore();
  obwod(g, x, y);
  tekst(g, str ? 'WSCHÓD' : 'ZACHÓD', x, y + R + 29, 15, B.drugi, 600, 'center', 2);
}

/** Strefa omijana przez napisy, namiar i groty. */
export function ustawStrefeSkanu(r, E, s) {
  if (!s || (!s.alfa && s.wiek > 0)) { r.x0 = r.y0 = r.x1 = r.y1 = 0; return; }
  r.x1 = E.W - 100 * E.u; r.x0 = r.x1 - 2 * KOLUMNA * E.u;
  r.y0 = 96 * E.u; r.y1 = r.y0 + (LISTA + s.wiersze * WIERSZ + 34) * E.u;
}

/** PPM działa na kółku półkuli, na całym wierszu listy i na numerze na globie. */
export function miejscePodMysza(s, r, E, mx, my) {
  const x = (mx - r.x0) / E.u, y = (my - r.y0) / E.u;
  if (s.alfa && mx >= r.x0 && mx <= r.x1 && my >= r.y0 && my <= r.y1) {
    for (let i = 0; i < s.odkryte; i++) {
      const p = s.punkty[i], dx = x - p.polkula * KOLUMNA;
      if (dx >= 0 && dx < KOLUMNA && Math.floor((y - LISTA) / WIERSZ) === p.wiersz) return p;
      if ((dx - KOLUMNA / 2 - R * p.x) ** 2 + (y - SRODEK - R * p.y) ** 2 <= 13 ** 2) return p;
    }
    return null;
  }
  for (let i = 0; i < s.odkryte; i++) {
    const p = s.punkty[i];
    if (p.naEkranie && (s.alfa || s.cel === p) && (p.gx - mx) ** 2 + (p.gy - my) ** 2 <= (17 * E.u) ** 2) return p;
  }
  return null;
}

export function utworzPolkule() {
  let mapa = null, linie = null, id = '', barwy = '';
  return {
    strefa: { x0: 0, x1: 0, y0: 0, y1: 0, cicha: true },
    przygotuj(k, pole) {
      if (id === k.id && barwy === biezaceBarwy()) return;
      const gaz = bezGruntu(k);
      linie ??= linieSiatki();
      mapa = podklad(pole, gaz); barwy = biezaceBarwy();
      // Na czas wymiany terenu zostaje jednolity podkład. Następny impuls pobierze gotową rzeźbę.
      id = gaz || pole?.mapa?.length || pole?.stoki?.length ? k.id : '';
    },
    rysuj(g, E, s) {
      const szer = 2 * KOLUMNA;
      g.save(); g.translate(this.strefa.x0, this.strefa.y0); g.scale(E.u, E.u); g.globalAlpha = s.alfa;
      kroj(g, s.tytul, 5, 26, 22, B.kosc, 'ostry', 'left', 2);
      tekst(g, 'SKAN ORBITALNY', szer - 74, 26, 17, B.drugi, 600, 'right', 2);
      tekst(g, PROCENTY[Math.floor(s.postep * 100)], szer - 5, 26, 23, B.plomien, 700, 'right', 2);
      odcinek(g, 5, 39, szer - 5, 39, 1, B.cien, 1);
      odcinek(g, 5, 39, 5 + (szer - 10) * s.postep, 39, 1, B.plomien, 2.5);
      polkula(g, mapa, linie, 0, s); polkula(g, mapa, linie, 1, s);
      for (let i = 0; i < s.odkryte; i++) {
        const p = s.punkty[i], wiek = s.wiek - p.od, x = KOLUMNA * p.polkula;
        const y = LISTA + WIERSZ * p.wiersz + 16, t = wygladz(wiek / 0.18);
        const kolor = kolorMiejsca(p), px = x + KOLUMNA / 2 + R * p.x, py = SRODEK + R * p.y;
        if (p === s.wskazany || p === s.cel) {
          g.fillStyle = OBW; g.globalAlpha = 0.72 * s.alfa; g.fillRect(x + 4, y - 16, KOLUMNA - 8, WIERSZ - 2);
          g.globalAlpha = s.alfa; g.strokeStyle = kolor; g.lineWidth = 2;
          g.beginPath(); g.arc(px, py, 15, 0, TAU); g.stroke();
          odcinek(g, x + 5, y - 16, x + 5, y + 24, 1, kolor, 3);
        }
        znacznik(g, p, px, py, 1, wiek, s.alfa);
        g.globalAlpha = s.alfa * t;
        tekst(g, p.nr, x + 17, y + 6, 19, kolor, 700, 'left', 2.5);
        odcinek(g, x + 45, y - 10, x + 45, y + 12, 1, kolor, 2);
        tekst(g, p.nazwa, x + 56, y, 18, B.kosc, 700, 'left', 2.4);
        tekst(g, p.opis, x + 56, y + 16, 15, kolor, 600, 'left', 2);
      }
      g.globalAlpha = s.alfa;
      const dol = LISTA + WIERSZ * s.wiersze + 20;
      tekst(g, s.czujka ? 'Puść PPM, aby wybrać kierunek' : 'Przytrzymaj PPM i wskaż kierunek', 6, dol, 16, B.kosc, 600, 'left', 2);
      tekst(g, s.cel ? 'Esc · zwolnij namiar' : 'PPM · namierz punkt', szer - 6, dol, 16, B.plomien, 600, 'right', 2);
      g.restore();
    }
  };
}
