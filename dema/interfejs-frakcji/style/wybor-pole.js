// WYBRANE — POLE BITWY: wezwane okręty na obrazie gry. Kamera kadru jest odtworzona z prawdziwych odległości okrętów, więc postawiony okręt ma na
// ekranie właściwą wielkość, a miejsce pod kursorem to prawdziwe metry. Okręt wychodzi z warpa tam, gdzie go upuszczono.
import { OKRETY, obraz } from '../dane.js';
import { B, kroj, tekst } from './mars-rys.js';
import { STRONA } from './terra-nova-rysik.js';

const T = 40 * Math.PI / 180, sT = Math.sin(T), cT = Math.cos(T), TAU = Math.PI * 2, OBW = 'rgba(8,2,4,.85)';
/** Kamera każdego kadru: [px na metr w środku, odległość oka w metrach]. */
const KAMERA = { tn: [.66, 5200], mars: [.51, 6150], zlom: [.6, 6000] };
/** Typ okrętu → plik sylwetki i szerokość jej kadru [m] (12 kursów co 30°, ten sam kąt patrzenia co w grze). */
const SYLWETKI = { m31: ['pancernik-mars', 825], m07: ['niszczyciel-mars', 359], m14: ['fregata-mars', 179], bellator: ['bellator', 694], hasta: ['hasta', 279], custos: ['custos', 172] };
const obrazki = new Map();
const sylwetka = (typ, i) => { const s = SYLWETKI[typ]; if (!s) return null; const k = `pole/${s[0]}-${String(i).padStart(2, '0')}`; if (!obrazki.has(k)) { const o = new Image(); o.src = obraz(k); obrazki.set(k, o); } return obrazki.get(k); };
export const obrazekOkretu = (typ, i = 1) => (SYLWETKI[typ] ? obraz(`pole/${SYLWETKI[typ][0]}-${String(i).padStart(2, '0')}`) : obraz(`${OKRETY[typ].plik}-${OKRETY[typ].skos ? 'skos' : 'gora'}`));
const gladko = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, wyjscie = (t) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 4;

export class PoleBitwy {
  constructor(S, P) { this.S = S; this.P = P; this.wDrodze = []; this.stoja = []; this.t = 0; }
  /** Plansza zbudowana od nowa (zmiana stylu): te same okręty stoją dalej, tylko na nowym radarze. */
  wejdz(P) { this.P = P; for (const q of this.stoja) this._naRadar(q); }
  _naRadar(q) { const o = OKRETY[q.typ]; this.P.radar.lista = this.P.radar.lista.filter((r) => r.kontakt !== q.kontakt); this.P.radar.lista.push({ kontakt: q.kontakt, strona: 'swoj', rodzaj: 'okret', klasa: o.klasa, x: q.X / 1000, y: q.Y / 1000, dz: 0, nazwa: o.nazwa }); }
  get kam() { return KAMERA[/tlo-(\w+)/.exec(this.P.K?.plik)?.[1]] || KAMERA.mars; }
  /** Punkt planszy [px] → miejsce na płaszczyźnie bitwy [m] od okrętu gracza: X w prawo, Y w głąb ekranu. */
  naSwiat(px, py) { const P = this.P, [s, D] = this.kam, u = (px - P.kx) / P.k - 2560, v = 720 - (py - P.ky) / P.k, Y = v / (s * sT - v * cT / D); return { X: u * (1 + Y * cT / D) / s, Y }; }
  /** Miejsce [m] → { x, y [px planszy], s — px na metr }. */
  naPlansze(X, Y) { const P = this.P, [s, D] = this.kam, k = Math.max(.12, 1 + Y * cT / D), q = s / k * P.k; return { x: P.kx + 2560 * P.k + X * q, y: P.ky + 720 * P.k - Y * q * sT, s: q }; }
  /** Kurs gracza na ekranie [rad]: w tę stronę domyślnie patrzą wezwane okręty. */
  get kursGracza() { const o = this.P.K?.okrety.find((k) => k.strona === 'gracz'); return o ? o.kurs + (/mars/.test(this.P.K.plik) ? Math.PI / 4 : 0) : 0; }

  /** Szyk klina: największy na czele, reszta parami z tyłu. → miejsca [m] dla okrętów `L` (typy) wokół (X, Y) z kursem `kurs`. */
  klin(L, X, Y, kurs) { const c = Math.cos(kurs), s = Math.sin(kurs), M = [...L].sort((a, b) => OKRETY[b].m - OKRETY[a].m); return M.map((typ, i) => { const r = Math.ceil(i / 2), b = i % 2 ? 1 : -1, x = -r * 430, y = b * r * 520 * (i ? 1 : 0); return { typ, X: X + c * x - s * y, Y: Y + s * x + c * y, kurs }; }); }
  /** Cała flota przy graczu: dwie burty, od największych. */
  przyMnie(L) { const k = this.kursGracza, c = Math.cos(k), s = Math.sin(k), G = [[250, 900], [350, -720], [-650, 1300], [1250, 560], [1350, -520], [-750, -900], [-1450, 780], [1950, 200], [-1500, -620], [550, 1750], [2050, -420], [-1250, 1750], [1450, 1350], [-1900, 250]]; return this.rozsun([...L].sort((a, b) => OKRETY[b].m - OKRETY[a].m).map((typ, i) => { const [x, y] = G[i % G.length], d = Math.floor(i / G.length) * 500; return { typ, X: c * (x - d) - s * y, Y: s * (x - d) + c * y, kurs: k }; })); }
  /** Szyk po narysowanej linii (punkty w metrach): okręty równo po długości, największe w środku, dziobem do celu albo na zewnątrz. */
  poLinii(L, pkt) {
    const dl = [0]; for (let i = 1; i < pkt.length; i++) dl.push(dl[i - 1] + Math.hypot(pkt[i].X - pkt[i - 1].X, pkt[i].Y - pkt[i - 1].Y)); const D = dl.at(-1), n = L.length, M = [...L].sort((a, b) => OKRETY[b].m - OKRETY[a].m), miejsca = []; if (!n) return [];
    const na = (d) => { let i = 1; while (i < dl.length - 1 && dl[i] < d) i++; const a = pkt[i - 1], b = pkt[i] || a, k = dl[i] > dl[i - 1] ? (d - dl[i - 1]) / (dl[i] - dl[i - 1]) : 0; return { X: a.X + (b.X - a.X) * k, Y: a.Y + (b.Y - a.Y) * k, tx: b.X - a.X, ty: b.Y - a.Y }; };
    const cel = this.S.celOkret && this.miejsceKontaktu(this.S.celOkret); for (let i = 0; i < n; i++) miejsca.push(na(n > 1 ? D * i / (n - 1) : D / 2)); const kol = miejsca.map((_, i) => i).sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2));
    // przód całego szyku: prostopadle do linii, po stronie celu (bez celu na zewnątrz od gracza); łuk linii tylko lekko rozchyla dzioby
    const a = pkt[0], z = pkt.at(-1), sX = pkt.reduce((s, q) => s + q.X, 0) / pkt.length, sY = pkt.reduce((s, q) => s + q.Y, 0) / pkt.length, c = Math.hypot(z.X - a.X, z.Y - a.Y); let gx, gy; if (c > D * .2) { gx = -(z.Y - a.Y) / c; gy = (z.X - a.X) / c; if (gx * (cel ? cel.X - sX : sX) + gy * (cel ? cel.Y - sY : sY) < 0) { gx = -gx; gy = -gy; } } else { gx = Math.cos(this.kursGracza); gy = Math.sin(this.kursGracza); }
    return M.map((typ, j) => { const q = miejsca[kol[j]], l = Math.hypot(q.tx, q.ty) || 1; let nx = -q.ty / l, ny = q.tx / l; if (nx * gx + ny * gy < 0) { nx = -nx; ny = -ny; } return { typ, X: q.X, Y: q.Y, kurs: Math.atan2(gy * .62 + ny * .38, gx * .62 + nx * .38) }; });
  }
  /** Okręt jako trzy koła wzdłuż osi: [[x, y, promień]…] w metrach. */
  _kola(X, Y, kurs, m) { const c = Math.cos(kurs), s = Math.sin(kurs); return [-.32, 0, .32].map((k) => [X + c * k * m, Y + s * k * m, m * .21]); }
  /** Miejsca bez nachodzenia: nowy okręt odsuwa się od gracza, od tych, które już stoją albo lecą, i od pozostałych z tego wezwania. */
  rozsun(L) {
    const S = this.S, stale = [this._kola(0, 0, this.kursGracza, S.gracz.m)]; for (const k of S.kontakty) { const q = k.wezwany ? null : this.miejsceKontaktu(k); if (q) stale.push(this._kola(q.X, q.Y, 0, k.okret.m)); } for (const q of [...this.wDrodze, ...this.stoja]) stale.push(this._kola(q.X, q.Y, q.kurs, OKRETY[q.typ].m));
    const w = L.map((q) => ({ ...q })); for (let n = 0; n < 60; n++) { let ruch = 0; w.forEach((q, i) => {   // lżejszy ustępuje cięższemu
      const m = OKRETY[q.typ].m; let sx = 0, sy = 0, naj = 0; const inne = [...stale.map((k) => [k, 1]), ...w.filter((_, j) => j !== i).map((z) => { const M = OKRETY[z.typ].m; return [this._kola(z.X, z.Y, z.kurs, M), M * M / (M * M + m * m)]; })];
      for (const [O, waga] of inne) { let g0 = 0, ox = 0, oy = 0; for (const [x, y, r] of this._kola(q.X, q.Y, q.kurs, m)) for (const [a, b, R] of O) { const dx = x - a, dy = y - b, d = Math.hypot(dx, dy) || 1, g = r + R + 60 - d; if (g > g0) { g0 = g; ox = dx / d; oy = dy / d; } } sx += ox * g0 * waga; sy += oy * g0 * waga; naj = Math.max(naj, g0 * waga); }
      if (naj > 1) { q.X += sx * .7; q.Y += sy * .7; ruch = Math.max(ruch, naj); } }); if (ruch < 4) break; } return w;
  }
  miejsceKontaktu(k) { if (k.wezwany) return k.wezwany; const q = this.P.pole(k); return q ? this.naSwiat(q.cx, q.cy) : null; }

  /** Wezwanie: [{ typ, X, Y, kurs }]. Zdejmuje okręty z rezerwy i odlicza przylot. → ile naprawdę leci */
  wezwij(L) {
    const S = this.S; let n = 0; for (const q of L) { const i = S.Z.rezerwa.findIndex((r) => r.okret === q.typ); if (i < 0 || !(S.gotowe[i] > 0)) continue; S.gotowe[i]--; S.zaznaczone[i] = Math.min(S.zaznaczone[i], S.gotowe[i]); const za = S.Z.rezerwa[i].przylot + n * .7; this.wDrodze.push({ ...q, za, razem: za }); n++; }
    if (n) S.wpis(n === 1 ? `Wezwany: ${OKRETY[L[0].typ].nazwa}` : `Wezwane okręty: ${n}`); return n;
  }
  odwolaj() { const S = this.S; for (const q of this.wDrodze) { const i = S.Z.rezerwa.findIndex((r) => r.okret === q.typ); if (i >= 0) S.gotowe[i]++; } this.wDrodze = []; S.wersja++; }
  _stanal(q) {
    const S = this.S, o = OKRETY[q.typ], ja = this, nr = Math.max(0, ...S.kontakty.map((k) => k.nr)) + 1, e = { ...q, t: 0 };
    const pole = () => { const p = ja.naPlansze(q.X, q.Y), c = Math.abs(Math.cos(q.kurs)), s = Math.abs(Math.sin(q.kurs)), a = o.m * (c + .4 * s) / 2 * p.s, b = o.m * (s * sT + .3) / 2 * p.s; return { x0: p.x - a, y0: p.y - b, x1: p.x + a, y1: p.y + b, cx: p.x, cy: p.y, wKadrze: p.x > 8 && p.x < ja.P.W - 8 && p.y > 8 && p.y < ja.P.H - 8 }; };
    const k = { nr, id: 900 + nr, okret: o, typ: q.typ, strona: 'swoj', kadlub: 1, tarcza: 1, km: Math.hypot(q.X, q.Y) / 1000, dz: 0, wezwany: { X: q.X, Y: q.Y }, wlasnePole: pole, x: 2560, y: 720 }; e.kontakt = k; this.stoja.push(e); S.kontakty.push(k);
    this._naRadar(e); if (S.skrzydlo.length < 9) S.skrzydlo.push({ okret: o, typ: q.typ, rozkaz: 'eskorta', kadlub: 1, tarcza: 1 }); S.wpis(`${o.nazwa} na miejscu`, 'dobre');
  }
  krok(dt) { this.t += dt; for (let i = this.wDrodze.length - 1; i >= 0; i--) { const q = this.wDrodze[i]; q.za -= dt; if (q.za <= 0) { this.wDrodze.splice(i, 1); this._stanal(q); } } for (const q of this.stoja) q.t += dt; }

  /** Sylwetka okrętu w miejscu [m]; `przes` — cofnięcie wzdłuż kursu [m] (wyjście z warpa), `holo` — sama zapowiedź, bez świateł. */
  okret(g, q, { alfa = 1, holo = 0, przes = 0, rozc = 1 } = {}) {
    const s = SYLWETKI[q.typ]; if (!s) return; const k = ((Math.round(q.kurs / (TAU / 12)) % 12) + 12) % 12, im = sylwetka(q.typ, k); if (!im.complete || !im.naturalWidth) return; const c = Math.cos(q.kurs), n = Math.sin(q.kurs), p = this.naPlansze(q.X - c * przes, q.Y - n * przes), w = s[1] * p.s, h = w * .75, reszta = q.kurs - Math.round(q.kurs / (TAU / 12)) * TAU / 12;
    g.save(); g.translate(p.x, p.y); g.rotate(-reszta * .8); g.globalAlpha *= alfa; g.imageSmoothingQuality = 'high'; if (rozc !== 1) { const a = Math.atan2(-n * sT, c); g.rotate(a); g.scale(rozc, 1 / Math.sqrt(rozc)); g.rotate(-a); }
    if (holo) { const z = this._holo(im, k, q.typ); g.globalAlpha *= .92; g.drawImage(z, -w / 2, -h / 2, w, h); } else g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
  }
  /** Hologram: ta sama sylwetka w zieleni swoich, z poziomymi liniami. */
  _holo(im, k, typ) { const kl = `${typ}${k}`; this.h ??= new Map(); if (!this.h.has(kl)) { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) g.drawImage(im, x, y); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#9dffd0'; g.fillRect(0, 0, 640, 480); g.globalCompositeOperation = 'source-atop'; g.filter = 'grayscale(1) brightness(1.5) contrast(1.15)'; g.drawImage(im, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'multiply'; g.fillStyle = '#4ff0a0'; g.fillRect(0, 0, 640, 480); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.36)'; for (let y = 0; y < 480; y += 6) g.fillRect(0, y, 640, 2.4); g.globalCompositeOperation = 'destination-in'; for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) { const d = document.createElement('canvas'); d.width = 640; d.height = 480; const q = d.getContext('2d'); for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) q.drawImage(im, a, b); g.drawImage(d, 0, 0); break; } this.h.set(kl, c); } return this.h.get(kl); }
  /** Miejsce lądowania: elipsa na płaszczyźnie bitwy, strzałka kursu i odliczanie (0…1). */
  znakMiejsca(g, q, { u, ile = 1, barwa = STRONA.swoj, licznik = null } = {}) {
    const p = this.naPlansze(q.X, q.Y), r = Math.max(26 * u, OKRETY[q.typ].m * .62 * p.s), c = Math.cos(q.kurs), n = Math.sin(q.kurs), el = (k, od, dd, w, b) => { g.beginPath(); g.ellipse(p.x, p.y, r * k, r * k * sT, 0, od, dd); g.lineWidth = w + 3 * u; g.strokeStyle = OBW; g.stroke(); g.lineWidth = w; g.strokeStyle = b; g.stroke(); };
    g.save(); g.lineCap = 'butt'; g.globalAlpha *= .95; el(1, 0, TAU, 1.3 * u, 'rgba(79,220,140,.45)'); if (ile > .001) el(1, -Math.PI / 2, -Math.PI / 2 + TAU * ile, 2.8 * u, barwa);
    const X = p.x + c * r * 1.28, Y = p.y - n * r * 1.28 * sT, a = Math.atan2(-n * sT, c), z = 9 * u; g.save(); g.translate(X, Y); g.rotate(a); g.beginPath(); g.moveTo(z, 0); g.lineTo(-z * .7, -z * .75); g.lineTo(-z * .2, 0); g.lineTo(-z * .7, z * .75); g.closePath(); g.lineWidth = 3.4 * u; g.lineJoin = 'round'; g.strokeStyle = OBW; g.stroke(); g.fillStyle = barwa; g.fill(); g.restore();
    if (licznik !== null) { const h = 17 * u, w = kroj(g, String(licznik), p.x - 5 * u, p.y - r * sT - 12 * u, h, { os: 'center', odmiana: 'waski', barwa: '#fff', obw: 2.6 * u }); tekst(g, 's', p.x + w / 2, p.y - r * sT - 12 * u, 16 * u, { waga: 600, obw: 2.6 * u, barwa: B.kosc }); } g.restore();
  }
  /** Warstwa okrętów: te, które już stoją (z błyskiem wyjścia z warpa), i zapowiedzi tych, które lecą. */
  rysuj(g, u, { zapowiedzi = true } = {}) {
    for (const q of [...this.stoja].sort((a, b) => b.Y - a.Y)) {
      if (q.t < 1.3) this._warp(g, q, u); const e = wyjscie(q.t / .62); this.okret(g, q, { alfa: Math.min(1, q.t / .12), przes: (1 - e) * 2600, rozc: 1 + (1 - e) * 2.4 });
    }
    if (zapowiedzi) for (const q of this.wDrodze) { this.okret(g, q, { holo: 1, alfa: .4 + .12 * Math.sin(this.t * 4 + q.X) }); this.znakMiejsca(g, q, { u, ile: 1 - q.za / q.razem, licznik: Math.max(1, Math.ceil(q.za)) }); }
  }
  _warp(g, q, u) {
    const c = Math.cos(q.kurs), n = Math.sin(q.kurs), k = this.naPlansze(q.X, q.Y), p = this.naPlansze(q.X - c * 7500, q.Y - n * 7500), t = q.t, w = Math.max(6 * u, OKRETY[q.typ].m * .16 * k.s), gas = 1 - gladko((t - .2) / .9); g.save(); g.globalCompositeOperation = 'lighter';
    const dx = k.x - p.x, dy = k.y - p.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, f = g.createLinearGradient(p.x, p.y, k.x, k.y); f.addColorStop(0, 'rgba(110,160,255,0)'); f.addColorStop(.35 + .4 * (1 - gas), 'rgba(110,160,255,0)'); f.addColorStop(.88, `rgba(140,190,255,${.6 * gas})`); f.addColorStop(1, `rgba(236,247,255,${gas})`);
    for (const [s, a] of [[2.3, .07], [1.8, .1], [1.35, .14], [1, .2], [.68, .3], [.36, .6], [.16, 1]]) { g.globalAlpha = a; g.fillStyle = f; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(k.x + nx * w * s, k.y + ny * w * s); g.lineTo(k.x + dx / l * w * s * 2.4, k.y + dy / l * w * s * 2.4); g.lineTo(k.x - nx * w * s, k.y - ny * w * s); g.closePath(); g.fill(); } g.globalAlpha = 1;
    const b = gladko(t / .1) * (1 - gladko((t - .1) / .5)), r = OKRETY[q.typ].m * .9 * k.s + 40 * u; if (b > 0) { const h = g.createRadialGradient(k.x, k.y, 0, k.x, k.y, r); h.addColorStop(0, `rgba(235,246,255,${b})`); h.addColorStop(.3, `rgba(150,195,255,${.55 * b})`); h.addColorStop(1, 'rgba(90,130,255,0)'); g.fillStyle = h; g.beginPath(); g.ellipse(k.x, k.y, r, r * .8, 0, 0, TAU); g.fill(); }
    const z = wyjscie(t / 1.2), a = OKRETY[q.typ].m * (.5 + 1.5 * z) * k.s; g.globalAlpha = (1 - z) * .8; g.lineWidth = 3 * u * (1 - z) + .5; g.strokeStyle = '#bcd8ff'; g.beginPath(); g.ellipse(k.x, k.y, a, a * sT, 0, 0, TAU); g.stroke(); g.restore();
  }
}
