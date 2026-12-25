// DANE DO RYSUNKU SCENY (JSON) i tabela na ekran. Rysuje `rysunek.py`, więc tu są same liczby: droga, oko, ściany, miejsca, przebiegi w czasie.
import { HZ, KOL, OKRETY, SCENY, torSceny } from './sceny.mjs';
import { KOLUMN, Z, tempa } from './miara.mjs';
import { PROGI } from './progi.mjs';

const DEG = 180 / Math.PI, r = (x, d = 1) => (Number.isFinite(x) ? +x.toFixed(d) : null);

/** `przebiegi` — [{ wariant, B, W }], pierwszy wyznacza tło. */
export function daneSceny(R, mury, id, przebiegi) {
  const S = SCENY[id], B0 = przebiegi[0].B, k = (B, c, i) => B.Z[i * KOLUMN + Z[c]], q = {}, p = {}, rama = B0.naTorze ? 'okret' : 'ring', co = Math.max(1, Math.round(B0.fps / 10));
  let s0 = 1e18, s1 = -1e18, b0 = 1e18, b1 = -1e18; for (let i = 0; i < B0.n; i += co) { s0 = Math.min(s0, k(B0, 's', i)); s1 = Math.max(s1, k(B0, 's', i)); b0 = Math.min(b0, k(B0, 'bok', i)); b1 = Math.max(b1, k(B0, 'bok', i)); }
  const wPalmie = !B0.naTorze && s1 > R.B.s0 - 30000 && s0 < R.B.s0 + 40000, zero = wPalmie ? R.B.s0 : 0;
  const wy = { scena: id, opis: S.opis, okret: OKRETY[S.okret ?? 'atlas'].nazwa, planeta: R.planeta, okno: [B0.W, B0.H], rama, os: b1 - b0 > s1 - s0 ? 'bok' : 's', zakres: [r(s0 - zero), r(s1 - zero), r(b0), r(b1)], podpisOsi: wPalmie ? 'km od Korony miasta rozrywki (x planu)' : 'km po łuku ringu od stoczni R01', progi: PROGI, przebiegi: [], pudla: [], siatka: null, elipsa: null };
  if (rama === 'ring') {
    wy.pudla = mury.pudla(s0 - 6000, s1 + 6000).map((v) => [...v.slice(0, 6).map((x, i) => Math.round(i < 2 ? x - zero : x)), v[6]]);
    if (wPalmie) {
      // rzut budowli Palma Nova z góry: najwyższy punkt w oczku 200 m
      const x0 = Math.max(-1100, s0 - zero - 4000), x1 = Math.min(37900, s1 - zero + 6000), D = 200, nx = Math.max(0, Math.floor((x1 - x0) / D)), ny = 45, w = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * D, g = -1100 + (j + .5) * D; let h = 2400; while (h > 60 && R.doBryly(x, g, h) > D * .5) h -= 90; w.push(h > 60 ? h : 0); }
      wy.siatka = { x0, g0: -1100, D, nx, ny, w }; const E = R.B.dane.zapadlisko; wy.elipsa = [E.x, E.g, E.a, E.b];
    }
    wy.miasto = !wPalmie;
    if (S.walka) { const { T, n } = torSceny(R, id); wy.wrog = []; for (let i = 0; i < n; i += HZ / 10) { const j = i * KOL.ILE; wy.wrog.push([r(T[j + KOL.ws] - zero, 0), r(T[j + KOL.wb], 0), r(T[j + KOL.wz], 0)]); } }
  }
  for (const { wariant, B, W } of przebiegi) {
    const Q = tempa(B), klatki = { t: [], s: [], bok: [], z: [], kurs: [], oko: [], kat: [], az: [], w: [], wOkretu: [], przeswit: [], przeswitGry: [], odl: [], gora: [], droga: [], odDziobu: [], x: [], y: [] };
    for (let i = 0; i < B.n; i += co) {
      const X = k(B, 'okoX', i), Y = k(B, 'okoY', i), ZZ = k(B, 'okoZ', i), px = k(B, 'px', i), py = k(B, 'py', i), pz = k(B, 'pz', i), kurs = k(B, 'kurs', i); let oko, lotu = kurs;
      if (rama === 'ring') { R.naScene(k(B, 's', i), k(B, 'bok', i), k(B, 'z', i), q); lotu = q.kurs; R.naLuk(q.x + X, q.y + Y, p); oko = [r(p.s - zero, 0), r(p.bok, 0), r(k(B, 'z', i) + ZZ, 0)]; } else { const c = Math.cos(kurs), n = Math.sin(kurs); oko = [r(X * c + Y * n, 0), r(Y * c - X * n, 0), r(ZZ, 0)]; }
      const L = klatki, w5 = (T, j) => { let a = 0, m = 0; for (let e = Math.max(1, j - 5); e <= Math.min(B.n - 1, j + 5); e++) { a += T[e]; m++; } return m ? a / m : 0; };
      const az = Math.atan2(py, px), od = Math.atan2(Math.sin(az - kurs), Math.cos(az - kurs)) * DEG, kat = Math.asin(Math.max(-1, Math.min(1, pz))) * DEG;
      L.t.push(r(i / B.fps, 2)); L.s.push(r(k(B, 's', i) - zero, 0)); L.bok.push(r(k(B, 'bok', i), 0)); L.z.push(r(k(B, 'z', i), 0)); L.kurs.push(r((rama === 'ring' ? kurs - lotu : 0) * DEG, 1)); L.oko.push(oko); L.az.push(r((rama === 'ring' ? az - lotu : az - kurs) * DEG, 1)); L.kat.push(r(kat)); L.w.push(r(w5(Q.wAz, i), 2)); L.wOkretu.push(r(w5(Q.wKurs, i), 2));
      L.przeswit.push(r(k(B, 'blisko', i), 0)); L.przeswitGry.push(r(k(B, 'bliskoGry', i), 0)); L.odl.push(r(k(B, 'odl', i), 0)); L.gora.push(r(kat + k(B, 'fov', i) / 2)); L.droga.push(r(k(B, 'droga', i))); L.odDziobu.push(r(od)); L.x.push(r(k(B, 'x', i), 3)); L.y.push(r(k(B, 'y', i), 3));
    }
    wy.przebiegi.push({ wariant, liczby: W, klatki, kadry: B.kadry, miejsca: B.miejsca.map(({ m, klatki: L }) => ({ id: m.id, nazwa: m.nazwa, waga: m.waga, luk: m.luk && rama === 'ring' ? m.luk.map((x, i) => Math.round(i < 2 ? x - zero : x)) : null, t: L.map((g) => r(g.t, 1)), jest: L.map((g) => (g.jest ? 1 : 0)), wys: L.map((g) => r(g.wys, 3)), obrot: L.map((g) => g.obrot), powod: L.map((g) => g.powod) })) });
  }
  return wy;
}

// ── tabela ──
const KOLUMNY = [
  ['scena', 15, (w) => w.scena], ['wariant', 10, (w) => w.wariant], ['czas s', 6, (w) => w.czas], ['okręt x', 11, (w) => w.okret.x.map((v) => v.toFixed(2)).join('–')], ['okręt y', 11, (w) => w.okret.y.map((v) => v.toFixed(2)).join('–')], ['wys. %', 7, (w) => Math.round(100 * w.okret.wys)],
  ['droga s', 9, (w) => `${w.droga.sek}/${w.droga.najmniej}`], ['droga px', 9, (w) => `${w.droga.px}/${w.droga.pxNajmniej}`], ['obrót', 6, (w) => w.kamera.obrot], ['ponad', 6, (w) => w.kamera.ponad], ['szarpn.', 7, (w) => w.kamera.przysp], ['pochyl.', 7, (w) => w.kamera.pochylenie], ['odl %/s', 7, (w) => w.kamera.odleglosc], ['zmian/min', 9, (w) => `${w.kamera.zmianKamery}/${w.kamera.zmianOkretu}`],
  ['oko m', 7, (w) => w.przeswit.blisko], ['gra m', 6, (w) => w.przeswit.gra?.blisko ?? '–'], ['skok px', 7, (w) => w.plynnosc.skokPx], ['60/240 °', 8, (w) => w.fps?.kat ?? '–'], ['pokazane %', 10, (w) => w.miejsca.pokazane ?? '–'], ['waga 3 %', 8, (w) => w.miejsca.waznePokazane ?? '–'], ['do wzięcia s', 12, (w) => w.miejsca.straconeS], ['µs', 5, (w) => w.kosztUs], ['progi', 6, (w) => (w.ocena.length ? `${w.ocena.length} ✗` : 'ok')]
];
/** Wiersze { scena, wariant, ...liczby } → tekst tabeli. */
export function tabela(wiersze) {
  const linia = (f) => KOLUMNY.map(([n, sz, g], i) => { const t = String(f(n, g)); return i < 2 ? t.padEnd(sz) : t.padStart(sz); }).join(' ');
  return [linia((n) => n), linia((n) => '─'.repeat(Math.max(3, n.length))), ...wiersze.map((w) => linia((_, g) => g(w)))].join('\n');
}
/** Skrót listy przekroczeń i niepokazanych miejsc jednej sceny. */
export function uwagi(w) {
  const L = w.ocena.map((o) => '   ✗ ' + o.slowo), nie = w.miejsca.lista.filter((m) => m.waga > 1 && m.wKadrzeS < .5 * m.obokS).slice(0, 4);
  for (const m of nie) L.push(`   · ${m.nazwa}: obok ${m.obokS} s, w kadrze ${m.wKadrzeS} s (${m.powod}${m.powod === 'nad kadrem' && m.brakW ? `, brakuje ${m.brakW}° w górę` : ''}${m.dalobySieS ? `; przez ${m.dalobySieS} s wystarczyłby obrót o ${m.obrot}°` : ''})`);
  return L.join('\n');
}
