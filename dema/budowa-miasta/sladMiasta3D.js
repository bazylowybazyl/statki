// Budowa miasta na planecie — ŚLAD MIASTA NA PLANECIE (widok z orbity): płat sfery nad miejscem budowy (dziecko siatki
// planety — obraca się z nią) z teksturą narysowaną ze STANU BUDOWY: drogi w szerokości klasy, budynki (rzut), cokół
// cytadeli; nocą światła ulic i okien (emiter HDR — z orbity świecąca plama miasta). Rysunek na kanwie 2D przy każdym
// powrocie na orbitę (stan się zmienia tylko w trybie budowy), tekstura podmieniana w tym samym obiekcie — bez nowego
// pipeline'u. Materiał TSL budowany raz: światło słońca z kierunku planety (Lambert), dzień / noc z kąta słońca w punkcie.
// Płat leży ~30 m nad kulą jednostkową planety: siatka planety (384 segmenty) jest wielokątem wpisanym w kulę, więc płat
// zawsze jest nad nią (bez z-fightingu), a pod chmurami (renderOrder 2 < chmury 5).
import * as THREE from 'three/webgpu';
import { dot, float, max, normalize, positionWorld, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl';
import { polSzerokosci } from '../../src/game/cityBuilder/katalogBudowy.js';
import { ukladMiejsca } from './miejscePlanety.js';

/** Nastawy śladu: rozdzielczość kanwy, siatka płata, wysokość nad kulą [m], najmniejszy pół-bok [km]. */
export const SLAD = Object.freeze({ kanwa: 2048, siatka: 32, nadKula: 30, polKmMin: 3, zapasM: 900 });
/** Barwy (sRGB): jezdnia, budynki wg typu strefy, cokół; światła nocy. */
const BARWY = Object.freeze({
  jezdnia: '#2b2d30', cokol: '#8d9196', budynek: '#b9b6ad',
  typ: { mieszkaniowa: '#c9bfae', handlowa: '#9fb0c4', przemyslowa: '#a3927a', biurowa: '#c2c6cc' },
  swiatloDrogi: 'rgba(255,170,80,0.85)', swiatloBudynku: 'rgba(255,214,150,0.55)', swiatloHandlu: 'rgba(120,220,255,0.6)'
});

/**
 * Ślad miasta. `rKm` — promień planety, `sunInt` — siła słońca materiału planety (jasność śladu w dzień zgodna z gruntem).
 * Zwraca { mesh, U, ustaw(dir, polKm), rysuj(stan, typStrefy?), klatka(slonceSwiat), pokaz(bool), stats }.
 */
export function utworzSladMiasta({ rKm, sunInt = 1 }) {
  const N = SLAD.kanwa;
  // kanwa z kontekstem 2D i wyczyszczona od razu: kanwa bez kontekstu nie ma jeszcze bufora obrazu, a tekstura z niej idzie
  // na kartę przy rozgrzewce — `copyExternalImageToTexture` odrzucał takie źródło („fails extracting valid resource”,
  // dwa ostrzeżenia na starcie u użytkownika, 2026-12-10)
  const kanwy = [0, 1].map(() => {
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    const g = c.getContext('2d');
    g.clearRect(0, 0, N, N);
    g.fillStyle = 'rgba(0,0,0,0)';
    g.fillRect(0, 0, 1, 1);
    return c;
  });
  const tex = kanwy.map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  });
  const U = { uSlonce: uniform(new THREE.Vector3(1, 0, 0)), uMoc: uniform(sunInt), uSwiatla: uniform(5.5), uWidac: uniform(1) };
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.name = 'budowa: ślad miasta na planecie';
  m.map = null;
  const A = texture(tex[0], uv()), S = texture(tex[1], uv());
  const n = normalize(positionWorld);
  const mu = dot(n, U.uSlonce);
  const noc = float(1).sub(smoothstep(-0.12, 0.04, mu));
  const swiatla = S.rgb.mul(S.a).mul(noc).mul(U.uSwiatla);
  m.colorNode = A.rgb.mul(max(mu, 0.0).mul(U.uMoc).add(0.012)).add(swiatla);
  m.opacityNode = max(A.a, S.a.mul(noc)).mul(U.uWidac);
  const geo = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'budowa: ślad miasta';
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const st = { dir: null, polKm: 0, rysunki: 0, budynki: 0, krawedzie: 0, ms: 0 };

  /** Płat nad miejscem `dir` (układ planety), bok 2 × `polKm` km — siatka `SLAD.siatka`², uv: x — wschód, v — północ. */
  function ustaw(dir, polKm) {
    st.dir = dir.slice(); st.polKm = polKm;
    const { gora, wschod, polnoc } = ukladMiejsca(dir);
    const k = polKm / rKm, r = 1 + SLAD.nadKula / (rKm * 1000), M = SLAD.siatka;
    const pos = new Float32Array((M + 1) * (M + 1) * 3), uvs = new Float32Array((M + 1) * (M + 1) * 2), idx = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      const a = (i / M * 2 - 1) * k, b = (j / M * 2 - 1) * k, o = j * (M + 1) + i;
      const p = [0, 1, 2].map((q) => gora[q] + wschod[q] * a + polnoc[q] * b);
      const l = Math.hypot(p[0], p[1], p[2]);
      pos.set([p[0] / l * r, p[1] / l * r, p[2] / l * r], o * 3);
      uvs.set([i / M, j / M], o * 2);
      if (i < M && j < M) idx.push(o, o + 1, o + M + 2, o, o + M + 2, o + M + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    const stara = mesh.geometry;
    mesh.geometry = g;
    stara.dispose();
  }

  /**
   * Rysunek ze stanu budowy (`stan` miasta: wezly, krawedzie, budynki, cytadela; x — wschód, y — północ [m] od środka
   * śladu). `typStrefy(b)` → typ strefy budynku. Kanwa: y w dół = południe; uv v = 1 − y kanwy (północ w górze płata).
   */
  function rysuj(stan, typStrefy = () => null) {
    const t0 = performance.now();
    const s = N / (2 * st.polKm * 1000), c0 = N / 2;
    const X = (x) => c0 + x * s, Y = (y) => c0 - y * s;
    const [ka, ks] = kanwy.map((c) => c.getContext('2d'));
    for (const g of [ka, ks]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.lineCap = 'round'; g.lineJoin = 'round'; }
    const W = stan.wezly || [];
    // drogi: jezdnia w szerokości klasy (najmniej 1,2 px), światła ulic wzdłuż osi
    for (const k of stan.krawedzie || []) {
      const A = W[k.a], B = W[k.b];
      if (!A || !B) continue;
      const w = Math.max(1.2, 2 * polSzerokosci(k.klasa) * s);
      ka.strokeStyle = BARWY.jezdnia; ka.lineWidth = w;
      ka.beginPath(); ka.moveTo(X(A.x), Y(A.y)); ka.lineTo(X(B.x), Y(B.y)); ka.stroke();
      ks.strokeStyle = BARWY.swiatloDrogi; ks.lineWidth = Math.max(1, w * 0.8);
      ks.beginPath(); ks.moveTo(X(A.x), Y(A.y)); ks.lineTo(X(B.x), Y(B.y)); ks.stroke();
    }
    // budynki: rzut (obrót, długość wzdłuż, głębokość), barwa dachu wg typu strefy; światła okien
    let nb = 0;
    for (const b of stan.budynki || []) {
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
      const typ = typStrefy(b);
      const dl = Math.max(6, b.dl || 20) * s, gl = Math.max(6, b.gl || 20) * s, kat = -(b.obrot || 0);
      for (const [g, kol] of [[ka, BARWY.typ[typ] || BARWY.budynek], [ks, typ === 'handlowa' ? BARWY.swiatloHandlu : BARWY.swiatloBudynku]]) {
        g.save(); g.translate(X(b.x), Y(b.y)); g.rotate(kat); g.fillStyle = kol; g.fillRect(-dl / 2, -gl / 2, dl, gl); g.restore();
      }
      nb++;
    }
    // cokół cytadeli (ośmiokąt) — jasny beton, nocą krawędzie
    const c = stan.cytadela;
    if (c) {
      const H = c.bok / 2, sc = c.sciecie;
      const V = [[H, -H + sc], [H, H - sc], [H - sc, H], [-H + sc, H], [-H, H - sc], [-H, -H + sc], [-H + sc, -H], [H - sc, -H]];
      for (const [g, kol] of [[ka, BARWY.cokol], [ks, 'rgba(255,200,140,0.7)']]) {
        g.beginPath();
        V.forEach(([x, y], i) => (i ? g.lineTo(X(c.x + x), Y(c.y + y)) : g.moveTo(X(c.x + x), Y(c.y + y))));
        g.closePath(); g.fillStyle = kol; g.fill();
      }
    }
    for (const t of tex) t.needsUpdate = true;
    st.rysunki++; st.budynki = nb; st.krawedzie = (stan.krawedzie || []).length; st.ms = +(performance.now() - t0).toFixed(1);
  }

  /** Pół-bok śladu [km] obejmujący miasto (węzły, budynki, cytadela) z zapasem. */
  function polKmDla(stan) {
    let r = 0;
    for (const w of stan.wezly || []) r = Math.max(r, Math.abs(w.x), Math.abs(w.y));
    for (const b of stan.budynki || []) r = Math.max(r, Math.abs(b.x), Math.abs(b.y));
    return Math.max(SLAD.polKmMin, Math.ceil((r + SLAD.zapasM) / 500) * 0.5);
  }

  return {
    mesh, U, ustaw, rysuj, polKmDla, tex,
    klatka(slonceSwiat) { U.uSlonce.value.copy(slonceSwiat).normalize(); },
    pokaz(v) { mesh.visible = !!v; },
    stats: () => ({ ...st })
  };
}
