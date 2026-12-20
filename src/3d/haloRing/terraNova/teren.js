// Układ rozwiniętej podłogi jest wspólny dla planu, instancji i tekstury dzielnic.
// s zawija się na południku 0. Teren jest odczytem mapy obrazu, nie zmienia koliderów.
import { haloPortSites } from '../haloRingConfig.js';

export function rezerwacje(layout, landmarks, domes, k7) {
  const R = layout.radii.floorMid;
  const miejsca = [...haloPortSites(R).filter(p => k7 || p.kind === 'transit'), ...layout.floorSites];
  const zajete = miejsca.map(p => ({
    s: p.theta * R, a: p.halfS + 80,
    t: (p.zMax + p.zMin) / 2 - layout.z.botIn, b: (p.zMax - p.zMin) / 2 + 95
  }));
  for (const p of landmarks) zajete.push({ s: p.theta * R, t: p.t, a: (p.reachA || 600) + 35, b: (p.reachQ || 600) + 35 });
  for (const p of domes) {
    const r = p.flatR ?? p.r + 90;
    zajete.push({ s: p.theta * R, t: p.t, a: r, b: r, kolo: true });
  }
  return zajete;
}

export function poleTerenu({ L, W, w, h, wysokosci, zajete }) {
  // Indeks krótkich łuków, wraz z kopią przeszkody na przeciwnym końcu obwodu.
  const n = Math.round(L / 1000), ds = L / n;
  const pasy = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (const p of zajete) {
    const d = (i + 0.5) * ds - p.s;
    if (Math.abs(d - L * Math.round(d / L)) < p.a + ds) pasy[i].push(p);
  }
  function wolne(s, t, r = 0) {
    if (t - r < 8 || t + r > W - 8) return false;
    const i = Math.floor(s * n / L);
    const lista = r > ds * 0.5 ? zajete : pasy[(i % n + n) % n];
    for (let j = 0; j < lista.length; j++) {
      const p = lista[j], y = Math.abs(t - p.t);
      if (y >= r + p.b) continue;
      const d = s - p.s, x = Math.abs(d - L * Math.round(d / L));
      if (p.kolo ? x * x + y * y < (p.a + r) ** 2 : x < p.a + r) return false;
    }
    return true;
  }
  function teren(s, t) {
    const x = s * w / L - 0.5, y = Math.max(0, Math.min(h - 1, t * h / W - 0.5));
    const i = Math.floor(x), j = Math.floor(y);
    const u = x - i, v = y - j;
    const a = (i % w + w) % w, b = a + 1 === w ? 0 : a + 1;
    const c = j * w, d = Math.min(j + 1, h - 1) * w;
    return (wysokosci[c + a] * (1 - u) + wysokosci[c + b] * u) * (1 - v)
      + (wysokosci[d + a] * (1 - u) + wysokosci[d + b] * u) * v;
  }
  teren.ds = L / w;
  teren.dt = W / h;
  return { teren, wolne };
}

// Pojedynczy kanał wysokości z mapy RGBA16F.
export function rozpakujTeren(raw, w, h) {
  const lut = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const e = (i >> 10) & 31;
    lut[i] = (i < 32768 ? 1 : -1) * (e === 0 ? (i & 1023) * 2 ** -24 : (1 + (i & 1023) / 1024) * 2 ** (e - 15));
  }
  const wynik = new Float32Array(w * h);
  for (let i = 0; i < wynik.length; i++) wynik[i] = lut[raw[i]];
  return wynik;
}
