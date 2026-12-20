// Metropolia na rozwinięciu walca (s — łuk podłogi, t — od dolnej ściany).
// Jednorazowy plan w workerze: szkielet drogi i wysokości, rezerwy, pierzeje, wolna zieleń.
// Każda próba budowy używa tego samego indeksu, także na granicy s = 0.
import { przeciecie, odl } from '../../../game/cityPlan/geometria.js';
import { WYS, PRZEKROJE, krawedzPasa, LACZNICA } from '../../../game/cityPlan/grunt/przekroje.js';

const TAU = Math.PI * 2;
const { sin, cos, abs, min, max, floor, ceil, round } = Math;
const droga = (klasa) => krawedzPasa(PRZEKROJE[klasa]) * 2;
// Na tarasach zwężamy pas alei o zewnętrzne promenady, są częścią parcel.
const SZER = {
  ulica: droga('ulica'), dojazd: droga('dojazd'), aleja: droga('aleja') - 18,
  autostrada: droga('autostrada') + 0.5, lacznica: LACZNICA.pas + 4 * LACZNICA.pobocze,
  kolej: 12, nabrzeze: 8
};
const gladko = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const odleglosc = (p, q) => odl(p.s, p.t, q.s, q.t);
const zmiana = (x, y) => Math.atan2(sin(x - y), cos(x - y));
function los(i, j = 0, k = 0) {
  let x = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k + 137, 83492791);
  x = Math.imul(x ^ x >>> 16, 0x7feb352d);
  x = Math.imul(x ^ x >>> 15, 0x846ca68b);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}

// Hasz przestrzenny z okresowym s. W kubełku są środki, największy półwymiar
// (z obrotem) wpisu nie przekracza 95 m. SAT na czterech osiach prostokątów.
export function zajetosc(L, W) {
  const N = floor(L / 126), k = N / L;
  const kubelek = new Array(N * (ceil(W * k) + 2));
  function dodaj(s, t, c, d, x, y, odc = null) {
    const i = floor(s * k) % N + N * floor(t * k);
    kubelek[i] = { s, t, c, d, x, y, odc, nast: kubelek[i] };
  }
  function sprawdz(s, t, c, d, x, y, odc = null, ignoruj = null) {
    const r = max(abs(c) * x + abs(d) * y, abs(d) * x + abs(c) * y) + 95;
    const j0 = floor((s - r) * k), j1 = floor((s + r) * k);
    const a = floor((t - r) * k), b = floor((t + r) * k);
    for (let i = a; i <= b; i++) for (let j = j0; j <= j1; j++) {
      const z = i * N + (j < 0 ? j + N : j >= N ? j - N : j);
      for (let q = kubelek[z]; q; q = q.nast) {
        let u = s - q.s;
        if (u > L / 2) u -= L; else if (u < -L / 2) u += L;
        const v = t - q.t;
        if (abs(u) > r || abs(v) > r) continue;
        if (ignoruj && q.odc?.linia === ignoruj) continue;
        const g = abs(c * q.c + d * q.d), f = abs(c * q.d - d * q.c);
        if (abs(c * u + d * v) >= x + g * q.x + f * q.y ||
            abs(d * u - c * v) >= y + f * q.x + g * q.y ||
            abs(q.c * u + q.d * v) >= q.x + g * x + f * y ||
            abs(q.d * u - q.c * v) >= q.y + f * x + g * y) continue;
        if (!odc) return true;
        if (q.odc && q.odc.linia !== odc.linia) skrzyzuj(odc, q.odc, L);
      }
    }
    return false;
  }
  return { dodaj, sprawdz };
}

// Wspólna rzędna nawierzchni w skrzyżowaniu. Odcinki estakad przechodzą nad ulicą.
function skrzyzuj(a, b, L) {
  if (a.linia.gora || b.linia.gora) return;
  const ds = round((a.a.s - b.a.s) / L) * L;
  const p = przeciecie(a.a.s, a.a.t, a.b.s, a.b.t, b.a.s + ds, b.a.t, b.b.s + ds, b.b.t, 1e-5);
  if (!p) return;
  const ha = a.a.h + p.s * (a.b.h - a.a.h), hb = b.a.h + p.t * (b.b.h - b.a.h);
  // Przecinające się nad skarpą drogi o pełnym prześwicie to wiadukt.
  if (abs(ha - hb) >= WYS.most + 5.5) {
    (ha > hb ? a : b).wiadukt = true;
    return;
  }
  const h = max(ha, hb);
  function dodaj(o, x, szer) {
    if (x * o.dl < 2 || (1 - x) * o.dl < 2) {
      const koniec = x < 0.5 ? o.a : o.b;
      koniec.h = max(koniec.h, h);
      koniec.skr = max(koniec.skr, szer);
      return koniec;
    } else {
      const punkt = { s: o.a.s + (o.b.s - o.a.s) * x, t: o.a.t + (o.b.t - o.a.t) * x, h, x, skr: szer };
      (o.ciecia ??= []).push(punkt);
      return punkt;
    }
  }
  const x = dodaj(a, p.s, b.linia.szer / 2);
  const y = dodaj(b, p.t, a.linia.szer / 2);
  x.styk = y.styk = x.styk || y.styk || { h };
}

// Po przecięciu polilinii do profilu dochodzą dodatkowe punkty wspólne.
// Wyrównujemy do nich dojazdy z obu stron. Wysokości mogą jedynie rosnąć.
function dojazdy(linie) {
  function skok(p, q) {
    const h = max(q.h, p.h - odleglosc(p, q) * 0.15);
    q.h = q.styk ? (q.styk.h = max(q.styk.h, h)) : h;
  }
  for (let k = 0; k < 3; k++) for (const l of linie) {
    if (l.gora) continue;
    for (const o of l.odcinki) {
      let a = o.a;
      if (o.ciecia) {
        if (!k && o.ciecia.length > 1) o.ciecia.sort((p, q) => p.x - q.x);
        for (const b of o.ciecia) { skok(a, b); a = b; }
      }
      skok(a, o.b);
    }
    for (let i = l.odcinki.length - 1; i >= 0; i--) {
      const o = l.odcinki[i];
      let a = o.b;
      if (o.ciecia) for (let j = o.ciecia.length - 1; j >= 0; j--) {
        const b = o.ciecia[j];
        skok(a, b);
        a = b;
      }
      skok(a, o.a);
    }
  }
}

// Węzeł jak w gruntMiasta: przy każdej parze ramion lewoskręt po łuku 270°
// i zewnętrzna łącznica w prawo. Końce w pasach skrajnych obu jezdni.
function koniczyna(u, v, h, linia) {
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const r = 66, o = 24, k = o + r;
    const petla = [], luk = [];
    for (let n = 0; n <= 6; n++) petla.push([k - 55 + n * 55 / 6, 14 + 10 * gladko(n / 6), 1]);
    for (let n = 1; n <= 32; n++) {
      const t = n / 32, a = t * TAU * 0.75;
      petla.push([k + r * sin(a), k - r * cos(a), 1 - gladko(t)]);
    }
    for (let n = 1; n <= 6; n++) petla.push([o - 10 * gladko(n / 6), k - n * 55 / 6, 0]);
    for (let n = 0; n <= 28; n++) {
      const t = n / 28, q = 1 - t;
      luk.push([14 + 366 * q * q * q + 676 * t * q * q, 14 + 366 * t * t * t + 676 * q * t * t, 1 - gladko(t)]);
    }
    for (const pts of [petla, luk]) {
      linia('lacznica', pts.map(([x, y, z]) => [u + x * i, v + y * j, h + z * PODNIESIENIE]));
    }
  }
}
const PODNIESIENIE = WYS.estakada + 6;

// Zabudowa przy dawnym forum. Promienie dochodzą do zewnętrznych alej,
// połowa zaczyna się przy drugim lub trzecim pierścieniu. Obrzeża mają inny rytm.
function forum(x, y, a, b, z, linia) {
  const n = max(3, round(min(a, b) / 154));
  const kier = 16 + 4 * (z % 3);
  const faza = los(z, 723) * 2.8;
  function pkt(j, i) {
    const k = j * TAU / kier + faza;
    const c = cos(k), d = sin(k);
    const w = i > n ? 1 / max(abs(c), abs(d)) : 0.88 * i / n * (1 + 0.05 * sin(k * 3 + faza));
    return [x + w * a * c, y + w * b * d];
  }
  for (let i = 1; i <= n; i++) {
    const m = max(1, ceil(TAU * a * i / n / kier / 63));
    const pts = [];
    for (let j = 0; j <= kier * m; j++) pts.push(pkt(j / m, i));
    linia(i === 1 || i === n ? 'aleja' : i % 2 === 0 ? 'ulica' : 'dojazd', pts, true);
  }
  for (let j = 0; j < kier; j++) {
    const pts = [];
    for (let i = j % 4 === 0 ? 1 : j % 2 === 0 ? 2 : 3; i <= n + 1; i++) pts.push(pkt(j, i));
    linia(j % 4 === 0 ? 'ulica' : 'dojazd', pts);
  }
}

// Ulice różnych epok: różna dominująca oś, długość pierzei i kierunek
// połączeń w każdej dzielnicy. Przecznice nie muszą przechodzić przez cały obszar.
function osiedle(x, y, a, b, z, linia) {
  const obrot = los(z, 9) < 0.39;
  const dl = obrot ? b : a, gl = obrot ? a : b;
  const n = round(gl / (112 + 61 * los(z, 45)));
  const m = round(dl / (275 + 198 * los(z, 984)));
  const faza = TAU * los(z, 3);
  const amplituda = (los(z, 777) - 0.5) * 0.22 * min(gl, dl);
  function p(u, v) {
    const sx = u * dl + sin(Math.PI * u) * (v - 0.5) * amplituda * 2;
    const sy = v * gl + sin(Math.PI * v) * sin(Math.PI * u * 1.5 + faza) * amplituda;
    return obrot ? [x + sy, y + sx] : [x + sx, y + sy];
  }
  for (let i = 1; i < n; i++) {
    const pts = [], v = (i + (los(z, i, 75) - 0.5) * 0.18) / n;
    const k = ceil(dl / 74);
    for (let j = 0; j <= k; j++) pts.push(p(j / k, v));
    linia((i + z) % 4 === 0 ? 'ulica' : 'dojazd', pts);
  }
  for (let j = 1; j < m; j++) {
    const pts = [], u = (j + (los(z, j, 57) - 0.5) * 0.48) / m;
    const k = ceil(gl / 74);
    for (let i = 0; i <= k; i++) pts.push(p(u, i / k));
    linia(j % 2 === 0 ? 'ulica' : 'dojazd', pts);
  }
}

// Podział katalogu według przeznaczenia i poziomu, jak w cityBuilder.
function zestawy(katalog) {
  function grupa(typy, klasy = 'dnwh') {
    const wyn = [];
    for (let i = 0; i < katalog.length; i++) {
      const m = katalog[i];
      if (typy.includes(m.typ) && klasy.includes(m.klasa)) wyn.push(i);
    }
    return wyn.length ? wyn : [0];
  }
  return {
    centrum: [grupa(['hw', 'wp', 'dw', 'hc', 'os'], 'h'), grupa(['zg', 'hz'], 'hw'), grupa(['hp', 'hz', 'zg'])],
    handel: [grupa(['hc', 'hg', 'hm', 'hw']), grupa(['hz', 'hp']), grupa(['hs', 'hp', 'hz'])],
    osiedle: [grupa(['os', 'kw', 'pg', 'dw']), grupa(['pz', 'zg'], 'wh'), grupa(['pz'])],
    przedmiescie: [grupa(['kw', 'pg'], 'n'), grupa(['pz'], 'n'), grupa(['sz', 'hs'])]
  };
}

// Pole dwuliniowe nie ma izolowanych ekstremów we wnętrzu komórki
// (punkt stacjonarny jest siodłem). Na brzegu obróconej
// działki profil w jednej komórce jest parabolą: końce, środek i wierzchołek.
// Na stoku drogi badamy różnicę terenu i płaszczyzny jezdni.
function skrajne(teren, s, t, c, d, x, y, wynik, spadek = 0) {
  const { ds, dt } = teren;
  const a = abs(c) * x + abs(d) * y, b = abs(d) * x + abs(c) * y;
  let gora = -Infinity, dol = Infinity;
  for (let i = ceil((s - a) / ds - 0.5); (i + 0.5) * ds <= s + a; i++) {
    const u = (i + 0.5) * ds - s;
    for (let j = ceil((t - b) / dt - 0.5); (j + 0.5) * dt <= t + b; j++) {
      const v = (j + 0.5) * dt - t;
      if (abs(c * u + d * v) > x || abs(c * v - d * u) > y) continue;
      const h = teren(s + u, t + v) - spadek * (c * u + d * v);
      gora = max(gora, h);
      dol = min(dol, h);
    }
  }
  for (let i = 0; i < 4; i++) {
    const k = i < 2 ? 1 : -1;
    const u = s + k * ((i & 1 ? c : -c) * x + d * y);
    const v = t + k * ((i & 1 ? d : -d) * x - c * y);
    const du = 2 * k * (i & 1 ? -d * y : c * x);
    const dv = 2 * k * (i & 1 ? c * y : d * x);
    let m = du === 0 ? Infinity : ((floor(u / ds + 0.5) + (du > 0 ? 0.5 : -0.5)) * ds - u) / du;
    let n = dv === 0 ? Infinity : ((floor(v / dt + 0.5) + (dv > 0 ? 0.5 : -0.5)) * dt - v) / dv;
    const hP = spadek * (c * (u - s) + d * (v - t));
    const dh = spadek * (c * du + d * dv);
    let p = 0, h0 = teren(u, v) - hP;
    while (p < 1) {
      const q = min(1, m, n);
      const h1 = teren(u + du * q, v + dv * q) - hP - q * dh;
      const hM = teren(u + du * (p + q) / 2, v + dv * (p + q) / 2) - hP - (p + q) * dh / 2;
      gora = max(gora, h0, h1);
      dol = min(dol, h0, h1);
      const A = 2 * (h0 + h1 - 2 * hM), B = h1 - h0 - A;
      if (A !== 0 && B / A < 0 && B / A > -2) {
        const h = h0 - B * B / (4 * A);
        gora = max(gora, h);
        dol = min(dol, h);
      }
      if (q === m) m += ds / abs(du);
      if (q === n) n += dt / abs(dv);
      p = q;
      h0 = h1;
    }
  }
  wynik.gora = gora;
  wynik.dol = dol;
}

// Profil sprawdzamy także w poprzek mostu i między wierzchołkami. Wysokości
// węzłów są współdzielone, więc kolejna jezdnia zachowuje styk z poprzednią.
function przeswit(teren, a, b, dl, c, d, szer, zapas) {
  if (teren.ds > 0 && teren.dt > 0) {
    const profil = { gora: 0, dol: 0 };
    skrajne(teren, (a.s + b.s) / 2, (a.t + b.t) / 2, c, d, dl / 2, szer / 2, profil, (b.h - a.h) / dl);
    const naddatek = max(0, profil.gora + zapas - (a.h + b.h) / 2);
    a.h += naddatek;
    b.h += naddatek;
    return;
  }
  const n = 4 * ceil(dl / 55), m = 2 * ceil(szer / 26);
  let dh = 0;
  for (let i = 0; i <= n; i++) {
    const s = a.s + (b.s - a.s) * i / n, t = a.t + (b.t - a.t) * i / n;
    const h = a.h + (b.h - a.h) * i / n;
    for (let j = 0; j <= m; j++) {
      const r = (j / m - 0.5) * szer;
      dh = max(dh, teren(s - r * d, t + r * c) + zapas - h);
    }
  }
  a.h += dh;
  b.h += dh;
}

// Profil podłużny estakady. Obwiednia najwyższych punktów w obu kierunkach
// utrzymuje prześwit nad grzbietem. Węzeł podnosimy w całości, zanim powstaną
// jego łącznice i droga poprzeczna. Drugi obieg przenosi profil przez szew.
function niweleta(trasa) {
  const { odcinki, klasa, petla } = trasa;
  const szybka = klasa === 'autostrada';
  const spadek = szybka ? 0.075 : klasa === 'kolej' ? 0.045 : 0.15;
  const n = odcinki.length;
  function podnies(p, h) {
    if (szybka && p.wezel) {
      p.wezel.h = max(p.wezel.h, max(h, p.h) - PODNIESIENIE);
      p.h = p.wezel.h + PODNIESIENIE;
    } else p.h = max(p.h, h);
  }
  for (let k = 0; k < (szybka ? 3 : petla ? 2 : 1); k++) {
    for (let i = 0; i < n; i++) {
      const { a, b, dl } = odcinki[i];
      podnies(b, a.h - spadek * dl);
    }
    if (petla) podnies(odcinki[0].a, odcinki[n - 1].b.h);
    for (let i = n - 1; i >= 0; i--) {
      const { a, b, dl } = odcinki[i];
      podnies(a, b.h - spadek * dl);
    }
    if (petla) podnies(odcinki[n - 1].b, odcinki[0].a.h);
  }
}

// Nabrzeże nie stosuje odległości od osi nominalnej rzeki. Linia wody
// pochodzi ze znaku wysokości mapy po wypieku, obejmuje jeziora, zatoki
// i sztuczne kanały. Wspólny punkt każdej pary sąsiednich komórek.
function bulwary(L, W, teren, wolne, indeks, emituj) {
  const nx = ceil(L / 71), ny = ceil(W / 68);
  const dx = L / nx, dy = W / ny;
  const dl = (nx + 1) * (ny + 1);
  const h = new Float32Array(dl);
  const brzeg = new Map(), odcinki = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) h[j * (nx + 1) + i] = teren(i * dx, j * dy);
  function pkt(i, j, ds, dt) {
    const key = 2 * (j * nx + i % nx) + dt;
    if (brzeg.has(key)) return brzeg.get(key);
    const s = i * dx, t = j * dy;
    let a = 0, b = 1;
    const woda = teren(s, t) < 0;
    for (let n = 0; n < 7; n++) {
      const m = (a + b) / 2;
      if ((teren(s + ds * dx * m, t + dt * dy * m) < 0) === woda) a = m;
      else b = m;
    }
    const p = { s: s + ds * dx * (a + b) / 2, t: t + dt * dy * (a + b) / 2, h: 2.4, obok: null };
    brzeg.set(key, p);
    return p;
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i;
    const A = h[k] < 0, B = h[k + 1] < 0, C = h[k + nx + 2] < 0, D = h[k + nx + 1] < 0;
    if ((A === B && C === D && A === D) || (A === C && B === D)) continue;
    let a, b;
    if (A !== B) a = pkt(i, j, 1, 0);
    if (B !== C) { b = a; a = pkt(i + 1, j, 0, 1); }
    if (D !== C) { b = a; a = pkt(i, j + 1, 1, 0); }
    if (A !== D) { b = a; a = pkt(i, j, 0, 1); }
    const ds = b.s - a.s - L * round((b.s - a.s) / L), dt = b.t - a.t;
    const d = Math.sqrt(ds * ds + dt * dt);
    if (d < 7) continue;
    const u = a.s + ds / 2, s = u - L * floor(u / L), t = (a.t + b.t) / 2;
    const c = ds / d, sn = dt / d;
    if (!wolne(s, t, d / 2 + 5) || indeks.sprawdz(s, t, c, sn, d / 2, 4)) continue;
    const h1 = teren(s - 5 * sn, t + 5 * c), h2 = teren(s + 5 * sn, t - 5 * c);
    if (max(h1, h2) > 8 || min(h1, h2) > 0) continue;
    const kat = Math.atan2(dt, ds) + TAU / 4;
    const p = { s: a.s, t: a.t, h: max(a.h, h1 + 1, h2 + 1) };
    const q = { s: a.s + ds, t: b.t, h: max(b.h, h1 + 1, h2 + 1) };
    przeswit(teren, p, q, d, c, sn, SZER.nabrzeze, 0.7);
    if (max(p.h, q.h) > 10) continue;
    a.h = p.h;
    b.h = q.h;
    a.obok = b.obok = kat;
    odcinki.push({ a, b, kat, s, t, ds, woda: h1 < h2 ? 1 : -1, dol: min(h1, h2, -2) });
  }
  // Kierunek sąsiada modulo π — przebieg konturu ma lokalne zwroty osi.
  const normalna = (p, kat) => kat + 0.25 * zmiana(2 * p.obok, 2 * kat);
  for (const o of odcinki) {
    const { a, b, kat, s, t, ds, woda, dol } = o;
    const d = odl(0, a.t, ds, b.t);
    indeks.dodaj(s, t, ds / d, (b.t - a.t) / d, d / 2 + 2, 4);
    emituj({ typ: 'droga', klasa: 'nabrzeze', s, t, s1: s - ds / 2, t1: a.t, s2: s + ds / 2, t2: b.t,
      h1: a.h, h2: b.h, dol, a1: normalna(a, kat), a2: normalna(b, kat), szer: SZER.nabrzeze, most: false,
      filar: false, drzewa: 2, woda, skrzyzowanie1: 0, skrzyzowanie2: 0 });
    a.obok = b.obok = kat;
  }
}

/**
 * Jeden obrót. Teren podaje ciągłą wysokość nad poziomem wody (ujemna pod wodą),
 * wolne sprawdza promień w metrach, emituj przyjmuje jeden obiekt na raz.
 */
export function planTerraNova({ L, W, sektory, katalog, teren, wolne, emituj }) {
  const indeks = zajetosc(L, W), linie = [], centra = [], wezly = [];
  const grupa = zestawy(katalog);
  const obwod = s => s - L * floor(s / L);
  const aurelia = sektory.find(s => s.name === 'AURELIA') || sektory[0];
  const s0 = (aurelia.centerAngle + aurelia.span / 6) * L / TAU;
  const n = max(1, round(L / 5520)), du = L / n;
  const x0 = s0 + 0.219 * du;
  const vA = W * 0.716, vK = W * 0.82;
  const okres = TAU / L;
  const czest = [21000, 6400, 3300, 9900].map(dl => max(1, round(L / dl)) * okres);
  const okresowe = (s, u) => abs(s - u - L * round((s - u) / L));
  // Deformacja domeny jest wspólna dla każdego pasa i łącznic. Główna oś
  // idzie górną połową podłogi ponad wszystkimi prześwitami tranzytów.
  function mapa(u, v) {
    const x = u - s0, y = v - W * 0.5;
    const s = u + 175 * sin(0.00135 * y + x * czest[3]) + 94 * sin(0.00104 * y - x * czest[0]);
    const t = v + min(1, v / 1150, (W - v) / 1150) *
      (256 * sin(x * czest[0] + y * 0.00031) + 129 * sin(x * czest[1]) + 64 * sin(x * czest[2] - y * 0.00085));
    return { s, t };
  }
  // Płaski obszar węzła: rozpiętość dwóch poziomów stała, wypłaszczenie
  // dochodzi także do torów włączeń i wygasa na dojazdach.
  for (let i = 0; i < n; i++) {
    const u = x0 + i * du;
    const p = mapa(u, vA);
    if (!wolne(p.s, p.t, 640)) continue;
    let gora = 0, dol = Infinity;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const q = mapa(u + 95 * a, vA + 95 * b);
      const h = max(0, teren(q.s, q.t));
      gora = max(gora, h);
      dol = min(dol, h);
    }
    if ((gora < 3 || gora - dol > 61) && i !== 0) continue;
    wezly[i] = { u, h: max(8, gora + 3) };
  }

  function punkt(u, v, klasa, pomin) {
    const p = mapa(u, v), s = p.s, t = p.t;
    const r = SZER[klasa] * 0.46;
    const h = teren(s, t);
    let pod = max(h, teren(s + r, t), teren(s - r, t), teren(s, t - r), teren(s, t + r));
    pod = max(4, pod + 1.2);
    const nr = round((u - x0) / du), w = wezly[(nr % n + n) % n];
    let wezel = false;
    if (w) {
      const d = max(abs(u - x0 - nr * du), abs(v - vA));
      wezel = d < 412 ? w : false;
      pod += (w.h - pod) * gladko((700 - d) / 315);
    }
    const nad = klasa === 'autostrada' ? PODNIESIENIE : klasa === 'kolej' ? WYS.kolej + 8 : 0;
    return { s, t, h: pomin ?? pod + nad, grunt: h, skr: 0, wezel };
  }
  function linia(klasa, punkty, petla = false) {
    const szer = SZER[klasa];
    const szybka = klasa === 'autostrada' || klasa === 'kolej' || klasa === 'lacznica';
    const glowna = szybka || klasa === 'aleja';
    const trasa = { klasa, szer, gora: szybka, odcinki: [] };
    const sciezka = trasa.odcinki;
    let a = null;
    function odcinek(b) {
      if (!a) { a = b; return; }
      const dl = odleglosc(a, b);
      if (dl < 0.2) return;
      const s = obwod((a.s + b.s) / 2), t = (a.t + b.t) / 2;
      const h = teren(s, t), dol = min(a.grunt, b.grunt, h);
      let ok = wolne(s, t, dl * 0.5 + szer * 0.6 + 4);
      if (ok && !glowna) {
        // Małe ulice kończą się nad brzegiem lub u stóp skarpy.
        ok = !a.wezel && !b.wezel && dol >= 0 && max(a.grunt, b.grunt, h) - dol < 14 && h < 196;
      } else if (ok && !szybka && (h > 286 || a.morze || b.morze)) ok = false;
      if (ok) {
        const c = (b.s - a.s) / dl, d = (b.t - a.t) / dl;
        const o = { a, b, dl, s, t, c, d, dol, kat: Math.atan2(d, c), linia: trasa, ciecia: null };
        sciezka.push(o);
        przeswit(teren, a, b, dl, c, d, szer, szybka && klasa !== 'lacznica' ? 12 : 1.2);
      }
      a = b;
    }
    const punktyTrasy = [];
    for (let i = 0; i < punkty.length; i++) {
      const [x, y, z] = punkty[i];
      if (i > 0) {
        const [u, v] = punkty[i - 1];
        const k = ceil(odl(x, y, u, v) / (szybka ? 55 : 85));
        for (let j = 1; j < k; j++) punktyTrasy.push(punkt(u + (x - u) * j / k, v + (y - v) * j / k, klasa));
      }
      punktyTrasy.push(punkt(x, y, klasa, z));
    }
    if (klasa === 'aleja') {
      // Most łączy dwa brzegi. Aleja nie ma się urywać w połowie zatoki.
      for (let i = 0; i < punktyTrasy.length; i++) {
        if (punktyTrasy[i].grunt >= 0) continue;
        const poczatek = i;
        while (i < punktyTrasy.length && punktyTrasy[i].grunt < 0) i++;
        if (poczatek === 0 || i === punktyTrasy.length || odleglosc(punktyTrasy[poczatek - 1], punktyTrasy[i]) > 820) {
          for (let j = poczatek; j < i; j++) punktyTrasy[j].morze = true;
        }
      }
    }
    for (const p of punktyTrasy) odcinek(p);
    if (sciezka.length) {
      if (petla) {
        const p = sciezka[0].a, q = sciezka[sciezka.length - 1].b;
        if (abs(p.t - q.t) < 0.1 && okresowe(p.s, q.s) < 0.1) {
          trasa.petla = true;
          p.h = q.h = max(p.h, q.h);
        }
      }
      if (klasa !== 'lacznica') niweleta(trasa);
      for (const o of sciezka) {
        const x = o.dl * 0.5 + 2.5, y = szer / 2 + 0.3;
        if (!szybka) indeks.sprawdz(o.s, o.t, o.c, o.d, x, y, o);
        indeks.dodaj(o.s, o.t, o.c, o.d, x, y, o);
      }
      linie.push(trasa);
    }
  }
  const wokol = (klasa, v) => linia(klasa, [[x0, v], [x0 + L, v]], true);
  wokol('autostrada', vA);
  wokol('kolej', vK);
  for (const w of wezly) if (w) koniczyna(w.u, vA, w.h, linia);

  const brzegi = [W * 0.04, W * 0.21, W * 0.357, W * 0.643, W * 0.815, W * 0.96];
  for (let i = 0; i < brzegi.length; i++) wokol(i === 0 || i === brzegi.length - 1 ? 'ulica' : 'aleja', brzegi[i]);
  // Poprzeczne bulwary wiążą kolejne dzielnice z węzłami. Tożsamość
  // dzielnicy: dominująca oś, plan radialny lub pasmowy, udział zieleni,
  // wielkość lokalnego centrum. Część pasów zachowuje krajobraz naturalny.
  const pasForum = wolne(s0, W / 2, 200) ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * du;
    linia('aleja', [[x, brzegi[0]], [x, vA], [x, brzegi[brzegi.length - 1]]]);
    const a = i === n - 1 ? 0.562 : 0.38 + los(i, 61) * 0.24;
    for (let j = 0; j < brzegi.length - 1; j++) {
      const v = brzegi[j], h = brzegi[j + 1] - v;
      const pom = x + du * (j === pasForum ? a : 0.37 + 0.26 * los(i, j, 991));
      linia('ulica', [[pom, v], [pom, v + h]]);
      for (let k = 0; k < 2; k++) {
        const u = k ? pom : x, d = (k ? x + du : pom) - u;
        const z = i * 10 + j * 2 + k;
        const sr = mapa(u + d / 2, v + h / 2);
        const sektor = sektory[floor(obwod(sr.s - sektory[0].startAngle * L / TAU) / L * sektory.length)];
        const dzika = sektor.type === 'landscape';
        const stolica = i === n - 1 && j === pasForum && k === 1;
        if ((dzika && los(z, 735) < 0.46) || j === 3 && los(z, 9) < 0.5) continue;
        if (stolica || (j !== 3 && (j === 2 ? los(z, 5) < 0.34 : los(z, 6) < 0.1))) {
          const pierwszy = linie.length;
          forum(u + d / 2, v + h / 2, d / 2, h / 2, z, linia);
          centra.push({ s: obwod(sr.s), t: sr.t, r: min(d, h) / 2, stolica, rondo: linie[pierwszy] });
        } else {
          osiedle(u, v, d, h, z, linia);
        }
      }
    }
  }

  // Wydzielenie korytarzy przed wyznaczaniem frontów. Przekroje skosów
  // na dwusiecznej oraz po jednym rekordzie na odcinek pomiędzy skrzyżowaniami.
  dojazdy(linie);
  for (const l of linie) {
    const arr = l.odcinki;
    let stacja = -Infinity;
    for (let i = 0; i < arr.length; i++) {
      const o = arr[i], p = arr[i - 1] || (l.petla && arr[arr.length - 1]), q = arr[i + 1] || (l.petla && arr[0]);
      const k = o.kat + TAU / 4;
      const a1 = p && (p.b === o.a || l.petla && !i) ? k + 0.5 * zmiana(p.kat, o.kat) : k;
      const a2 = q && (q.a === o.b || l.petla && i === arr.length - 1) ? k + 0.5 * zmiana(q.kat, o.kat) : k;
      const most = l.gora || o.dol < 0 || !!o.wiadukt || min(o.a.h - o.a.grunt, o.b.h - o.b.grunt) > 10;
      if (l.klasa === 'kolej' && o.a.s - stacja > 1410 && o.dol > 0 && abs(o.a.h - o.b.h) < 3 &&
        wolne(o.s, o.t, 54) && !indeks.sprawdz(o.s, o.t, o.c, o.d, 47, 17, null, l)) {
        stacja = o.a.s;
        indeks.dodaj(o.s, o.t, o.c, o.d, 47, 17);
        emituj({ typ: 'stacja', s: o.s, t: o.t, kat: o.kat, dl: 90, gl: 30, h: (o.a.h + o.b.h) / 2,
          dz: 90 * (o.b.h - o.a.h) / o.dl, dol: o.dol });
      }
      let a = o.a;
      const ciecia = o.ciecia;
      for (let j = 0; j <= (ciecia?.length || 0); j++) {
        const b = ciecia?.[j] || o.b;
        const s = obwod((a.s + b.s) / 2), t = (a.t + b.t) / 2, dl = odleglosc(a, b);
        if (dl < 0.2) continue;
        const filar = most && dl >= 12 && !indeks.sprawdz(s, t, o.c, o.d, 3, 5, null, l);
        const drzewa = !most && dl > 20 && l.klasa !== 'dojazd' && !indeks.sprawdz(s, t, o.c, o.d, max(4, dl / 2 - 22), l.szer / 2, null, l);
        const ds = s - (a.s + b.s) / 2;
        const zeroBariery = l.klasa === 'lacznica' ? i < 5 || i >= arr.length - 5 :
          l.klasa === 'autostrada' && indeks.sprawdz(s, t, o.c, o.d, dl / 2 + 5, l.szer / 2 + 6, null, l);
        emituj({ typ: 'droga', klasa: l.klasa, s, t, s1: a.s + ds, t1: a.t, s2: b.s + ds, t2: b.t, zeroBariery,
          h1: a.h, h2: b.h, dol: o.dol, a1: a === o.a ? a1 : k, a2: b === o.b ? a2 : k,
          szer: l.szer, most, filar, drzewa: drzewa ? 2 : 0, skrzyzowanie1: a.skr, skrzyzowanie2: b.skr });
        a = b;
      }
    }
  }
  bulwary(L, W, teren, wolne, indeks, emituj);

  // Parametryczna działka. Na łuku wąskie elementy pierzei dostają własny
  // kierunek, na prostych wybieramy też większe budowle z dziedzińcami.
  const zakres = { dol: 0, gora: 0 };
  function parcela(typ, s, t, kat, dl, gl, model = -1, strefa, wjazd = 0, hWjazdu = 0, forum = false) {
    const c = cos(kat), d = sin(kat), x = dl / 2 + 2, y = gl / 2 + 2;
    const r = Math.sqrt(x * x + y * y);
    if (!wolne(s, t, r) || indeks.sprawdz(s, t, c, d, x, y)) return false;
    const z = teren(s, t);
    if (z < 0 || !Number.isFinite(z) || wjazd && abs(hWjazdu - z) > 22) return false;
    let gora = z, dol = z;
    const las = typ === 'las';
    if (!las && teren.ds > 0 && teren.dt > 0) {
      skrajne(teren, s, t, c, d, x, y, zakres);
      dol = zakres.dol;
      gora = zakres.gora;
      if (dol < 0 || gora - dol > 16) return false;
    } else {
      const nx = las ? 1 : ceil(x / 10), ny = las ? 1 : ceil(y / 10);
      for (let i = -nx; i <= nx; i++) {
        const u = x * i / nx;
        for (let j = -ny; j <= ny; j++) {
          const v = y * j / ny;
          const h = teren(s + c * u - d * v, t + c * v + d * u);
          if (h < 0) return false;
          dol = min(dol, h);
          gora = max(gora, h);
          if (!las && gora - dol > 16) return false;
        }
      }
    }
    const h = gora + min(3, 1.5 + 0.4 * (gora - dol));
    if (wjazd && abs(h - hWjazdu) > 22) return false;
    indeks.dodaj(s, t, c, d, x, y);
    emituj({ typ, s, t, kat, h, dol, dl, gl, model, strefa, wjazd, hWjazdu, forum });
    return h;
  }
  for (const q of centra) {
    const h = parcela('plac', q.s, q.t, 0, 98, 86, -1, 'centrum', 0, 0, q.stolica);
    if (!h || !q.rondo) continue;
    // Połączenia piesze forum z wewnętrzną obwodnicą rezerwują przejścia
    // w pierzejach. Długość do krawędzi chodnika wynika z przecięcia osi.
    for (let i = 0; i < 4; i++) {
      const kat = TAU * i / 4, c = cos(kat), d = sin(kat);
      const u = i % 2 ? 43 : 49;
      for (const o of q.rondo.odcinki) {
        const ds = L * round((o.a.s - q.s) / L);
        const p = przeciecie(q.s, q.t, q.s + c * 325, q.t + d * 325, o.a.s - ds, o.a.t, o.b.s - ds, o.b.t);
        if (!p) continue;
        const v = 325 * p.s - q.rondo.szer / 2 / max(0.25, abs(c * o.d - d * o.c));
        if (v < u + 2 || v > u + 170) break;
        const s = obwod(q.s + c * (v + u) / 2), t = q.t + d * (v + u) / 2;
        if (!wolne(s, t, (v - u) / 2 + 5)) break;
        const h2 = o.a.h + p.t * (o.b.h - o.a.h);
        const a = kat + TAU / 4;
        indeks.dodaj(s, t, c, d, (v - u) / 2, 5);
        emituj({ typ: 'droga', klasa: 'nabrzeze', chodnik: true, s, t,
          s1: q.s + c * u, t1: q.t + d * u, s2: q.s + c * v, t2: q.t + d * v, h1: h, h2,
          dol: min(h, h2, teren(s, t)) - 2, a1: a, a2: a, szer: 8, most: false, filar: false, drzewa: 0 });
        break;
      }
    }
  }

  function strefa(o) {
    // Dystans od najbliższego forum i klastra dzielnicowego. Plamy handlu
    // rosną przy bulwarach, a rzadsze osiedla ogrodowe ku skrajom.
    const { s, t } = o;
    let q = 2;
    for (const p of centra) {
      const x = okresowe(s, p.s);
      if (x > 2200) continue;
      q = min(q, (x * x + (p.t - t) ** 2) / (p.r * p.r));
    }
    const plama = sin(s * czest[2] * 2 + t * 0.002) + cos(s * czest[1] + t * 0.005);
    if (q < 0.45 + 0.2 * plama || plama > 1.72) return 'centrum';
    if (o.linia.klasa === 'aleja' || plama > 1.07) return 'handel';
    return q > 1 && (plama < -0.5 || min(t, W - t) < 910) ? 'przedmiescie' : 'osiedle';
  }
  for (const l of linie) {
    if (l.gora) continue;
    for (const o of l.odcinki) {
      o.strefa = strefa(o);
      if (o.dol < 0 || o.a.wezel || o.b.wezel) continue;
      // Najpierw dominanty, domy towarowe i bryły dziedzińcowe. Odkładanie
      // ich do czasu budowy ciągłych pierzei odcina fronty szersze od 50 m.
      if (los(o.s, o.t, 983) > (o.strefa === 'centrum' ? 0.74 : 0.32)) continue;
      const tab = grupa[o.strefa][0];
      const znak = los(o.s, o.t, 681) < 0.5 ? 1 : -1;
      const m = tab[floor(los(o.s, o.t, 87) * tab.length)];
      const model = katalog[m], kat = o.kat + (znak === 1 ? 0 : TAU / 2);
      const od = l.szer / 2 + model.gl / 2 + 6;
      parcela('dom', obwod(o.s - o.d * znak * od), o.t + o.c * znak * od, kat, model.dl, model.gl,
        m, o.strefa, 6, (o.a.h + o.b.h) / 2);
    }
  }
  for (const l of linie) {
    if (l.gora) continue;
    for (const znak of [1, -1]) {
      let krok = 0, koniec = null;
      for (const o of l.odcinki) {
        if (o.dol < 0 || o.a.wezel || o.b.wezel) continue;
        if (o.a !== koniec) krok = 0;
        koniec = o.b;
        const st = o.strefa, z = grupa[st], c = o.c * znak, d = o.d * znak;
        const kat = o.kat + (znak === 1 ? 0 : TAU / 2);
        // Próby wzdłuż całej łamanej. Po odrzuceniu większej parceli
        // skracamy front, następnie przesuwamy się za przeszkodę.
        while (krok < o.dl) {
          const a = o.a.s + o.c * krok, b = o.a.t + o.d * krok;
          const r = los(a, b, znak), rodzaj = los(a / 94, b / 94, 29);
          const duzy = st === 'centrum' ? 0.64 : st === 'osiedle' ? 0.36 : 0.23;
          const ogrod = st !== 'centrum' && rodzaj < 0.13;
          let delta = 13;
          for (let j = 0; j < 3; j++) {
            const v = j === 0 ? (r < duzy ? 0 : r < 0.91 ? 1 : 2) : 2;
            const tab = z[v], m = tab[floor(los(a, b, 83 + j) * tab.length)];
            const model = katalog[m];
            const typ = ogrod && !j ? 'park' : rodzaj > 0.965 && !j ? 'plac' : 'dom';
            const dl = typ === 'dom' ? model.dl : 66, gl = typ === 'dom' ? model.gl : 51;
            if (j === 2 && dl > 42) break;
            const hWjazdu = o.a.h + (o.b.h - o.a.h) * krok / o.dl;
            const od = l.szer / 2 + gl / 2 + 5;
            const s = obwod(a - d * od), t = b + c * od;
            if (parcela(typ, s, t, kat, dl, gl, m, st, 5, hWjazdu)) {
              delta = dl / 2 + 22;
              break;
            }
          }
          krok += delta;
        }
        krok -= o.dl;
      }
    }
  }

  // Zieleń kieszonkowa w dziedzińcach, między łukami dróg i za ostatnią
  // pierzeją. Położenie pozostaje związane z osią najbliższej ulicy.
  for (const l of linie) {
    if (l.gora) continue;
    for (const o of l.odcinki) {
      if (o.dol < 1 || o.dl < 33) continue;
      const z = los(o.s, o.t, 472);
      if (z < 0.36 && o.strefa !== 'centrum') continue;
      const od = (z < 0.68 ? -1 : 1) * (l.szer / 2 + 25 + los(o.s, o.t, 17) * 55);
      const s = obwod(o.s - o.d * od), t = o.t + o.c * od;
      const typ = z > 0.85 ? 'park' : 'las';
      if (!parcela(typ, s, t, o.kat, 40, 26)) parcela('las', s, t, o.kat, 25, 16);
    }
  }
  // Małe ogrody w klinach między promieniami forum. Nie zajmujemy ulic,
  // dojść do placu ani cokołów. Duże luki pomieszczą też pieszą pętlę.
  for (const q of centra) {
    const r = min(650, q.r);
    for (let i = 0; i < r * r / 290; i++) {
      const kat = 2.39996323 * i;
      const x = Math.sqrt(i * 290);
      const s = obwod(q.s + x * cos(kat)), t = q.t + x * sin(kat);
      if (x < 270 && parcela('park', s, t, kat, 48, 36)) continue;
      if (!parcela('las', s, t, kat, 29, 22)) parcela('las', s, t, kat, 18, 15);
    }
  }
  // Nieregularny brzeg lasu powstaje na dwóch skalach. Pole szerokich
  // pasm przecinają mniejsze prześwity. Gęsty zagajnik zachodzi na kilka
  // sąsiednich parcel, wąskimi językami schodzi na brzeg zbiornika.
  const lasy = ceil(L / 59), f = okres * round(L / 1110);
  for (let i = 0; i < lasy; i++) for (let j = 0; j < W / 55; j++) {
    const s = (i + los(i, j) * 0.72) * L / lasy, t = (j + los(i, j, 9) * 0.72) * 55;
    if (t > W || teren(s, t) < 1) continue;
    const p = f * s + t * 0.007;
    const gestosc = sin(p + sin(2 * p - 0.031 * t)) + 0.58 * cos(2 * f * s - t * 0.021)
      + 0.42 * cos(5 * f * s + t * 0.012) + 0.33 * sin(8 * p + t * 0.014);
    if (gestosc < 0.26) continue;
    const r = 0.6 + min(1.7, gestosc) * 0.29;
    const dl = (38 + los(i, j, 131) * 32) * r;
    const gl = (25 + los(i, j, 637) * 26) * r;
    parcela('las', s, t, p + los(i, j, 533), dl, gl);
  }
  return indeks;
}
