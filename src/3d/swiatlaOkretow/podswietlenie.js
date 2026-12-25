// ============================================================
// PODŚWIETLENIE WŁASNEGO KADŁUBA (moduł czysty: bez three i DOM): małe lampy na wspornikach. Mostek, nadbudówki, napis, burty
// i pochyłe blachy dostają smugi i plamy światła. Szerokie, przygaszone światło na pokładach i skrzydłach robi osobno `poklad.js`.
//
// Lampa stoi przy blasze na wsporniku i świeci PO NIEJ, pochylona ku niej, więc światło kończy się na kadłubie, a nie w próżni:
//   pion   — w górę ściany od jej stopy albo w dół burty od krawędzi pokładu: łuk światła,
//   wzdluz — wzdłuż ściany albo krzywizny: długa smuga, która rysuje linię kadłuba kilkoma lampami.
//
// DOBÓR: ściany i pochyłe blachy z mapy wysokości siatki trójkątów → miejsce dopięte promieniem do prawdziwej blachy → próba światła
// promieniami (ile trafia w kadłub, ile w pokład, ile wychodzi za ścianą, bo małe lampy nie mają mapy cienia) → wybór parami od
// najważniejszych, coraz dalej od już wybranych. Kolejność listy to kolejność ważności: z daleka świecą same pierwsze.
// ============================================================
import { nosna, osModelu, wLufach } from './miejsca.js';

const D = Math.PI / 180;
const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Kształty wiązki: połowy kątów wzdłuż blachy i w poprzek, pochylenie osi ku blasze, wspornik w ułamku zasięgu. */
export const KSZTALTY = Object.freeze({
  pion: Object.freeze({ bok: 42, gora: 30, ku: 26, od: 0.13 }),
  wzdluz: Object.freeze({ bok: 30, gora: 22, ku: 15, od: 0.06 })
});
export const PODSWIETLENIE = Object.freeze({
  zasieg: [0.12, 22, 640],            // × długość, najmniej, najwięcej [j.] (640: okręty po 5 km)
  zasiegNaWysokosc: 2.2, najkrotszy: 0.3,   // lampa „pion” sięga tyle wysokości ściany
  proby: [1, 0.72, 0.5],              // krótsza lampa, gdy pełna świeci tam, gdzie nie powinna
  uskok: [0.007, 2.5],                // najniższa ściana: × długość, najmniej [j.]
  polac: [0.25, 0.88],                // pochyła blacha: pionowa składowa normalnej
  rozstaw: 1.05,                      // najbliższa lampa w zasięgach
  plasko: 0.9,                        // „pokład”: płaska blacha, której światło nie ma zalewać
  wKadlub: 0.35, wPoklad: 0.1, zaSciane: 0.15, widac: 0.5, zModelu: 0.4,
  waga: Object.freeze({ mostek: 1.5, nadbudowka: 1.1, burta: 0.8, polac: 0.8, napis: 1.6 }),
  przesyt: 0.6                        // klasa, która ma już wszystkie lampy, traci tyle wagi: burty nie zabierają światła nadbudówkom
});

/** Rozkład światła w wiązce (wzór z projektu; obraz ma ten sam w `profil.js`). */
const wiazka = (q) => (q >= 1 ? 0 : (1 - q) ** 2 * (0.82 * Math.exp(-q / 0.18) + 0.18));
const zanik = (x) => (x >= 1 ? 0 : (1 - x * x) ** 2 / (1 + 4 * x * x));

/** Ile lamp ścian i burt ma komplet: małe okręty kilka, superkapitał 22 (do tego lampy pokładowe, `poklad.js`). Zawsze parzyście. */
export const komplet = (dl) => 2 * Math.round(Math.min(22, 7 + dl / 80) / 2);
export const zasiegPodswietlenia = (dl) => ogr(PODSWIETLENIE.zasieg[0] * dl, PODSWIETLENIE.zasieg[1], PODSWIETLENIE.zasieg[2]);

/** Mapa wysokości z promieni, gęstsza niż mapa rdzenia na małych okrętach. */
function mapa(d, B, krok) {
  const o = d.obrys, W = Math.ceil((o.x1 - o.x0) / krok) + 4, H = Math.ceil((o.y1 - o.y0) / krok) + 4, x0 = o.x0 - 2 * krok, y0 = o.y0 - 2 * krok, z = new Float32Array(W * H).fill(-Infinity);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (B.pion(x0 + i * krok, y0 + j * krok, o.z1 + 20)) z[j * W + i] = B.zt;
  return { W, H, x0, y0, krok, z };
}

/**
 * Lampa przy blasze w punkcie W z normalną n (rama P0). `kier` — kąt kierunku świecenia na blasze: 0 w górę, 180 w dół, ±90 wzdłuż
 * (90 — ku dziobowi po lewej burcie). `lustro` −1 odbija kierunek na prawą burtę.
 */
function lampa(W, n, kier, R, szklo, obj, klasa, lustro = 1) {
  const wzdluz = Math.abs(Math.abs(kier) - 90) < 45, K = wzdluz ? KSZTALTY.wzdluz : KSZTALTY.pion, off = K.od * R + 0.5 * szklo;
  // „w górę blachy”: pion bez składowej normalnej; wzdłuż: poziomo, w stronę dziobu
  let ux = -n[2] * n[0], uy = -n[2] * n[1], uz = 1 - n[2] * n[2];
  let l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
  let tx = n[1] * lustro, ty = -n[0] * lustro; l = Math.sqrt(tx * tx + ty * ty) || 1; tx /= l; ty /= l;
  const c = Math.cos(kier * D), s = Math.sin(kier * D), kx = ux * c + tx * s, ky = uy * c + ty * s, kz = uz * c, ck = Math.cos(K.ku * D), sk = Math.sin(K.ku * D);
  const ax = kx * ck - n[0] * sk, ay = ky * ck - n[1] * sk, az = kz * ck - n[2] * sk, k = n[0] * ax + n[1] * ay + n[2] * az;
  let gx = n[0] - k * ax, gy = n[1] - k * ay, gz = n[2] - k * az;
  const g = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  return { obj, x: W[0] + n[0] * off, y: W[1] + n[1] * off, z: W[2] + n[2] * off, ax, ay, az, gx: gx / g, gy: gy / g, gz: gz / g, wys: off, r: R, szklo, klasa, bok: K.bok, gora: K.gora,
    nx: n[0], ny: n[1], nz: n[2], gleb: 0 };
}

/** Kratka promieni w wiązce: [bok / TB, góra / TG, waga]. */
const PROBKI = (() => { const L = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const u = i / 4.5, v = j / 4.5, q = u * u + v * v; if (q < 1) L.push([u, v, wiazka(q)]); } return L; })();

/**
 * Próba światła lampy `L` na prawdziwej siatce: { kadlub, poklad, zaSciana, pole, widac, model } — ułamki światła, `pole` to
 * oświetlona i widoczna blacha w ułamku kwadratu zasięgu, `model` — ile tam już świecą lampy modelu.
 * Ustawia `L.gleb`: jak głęboko za płaszczyzną ściany leży oświetlana blacha (płaszczyzna rekordu obcina resztę).
 */
export function probaSwiatla(B, L, lampyModelu, dl) {
  const TB = Math.tan(L.bok * D), TG = Math.tan(L.gora * D), bx = L.ay * L.gz - L.az * L.gy, by = L.az * L.gx - L.ax * L.gz, bz = L.ax * L.gy - L.ay * L.gx, dO = TB * TG / 20.25;
  let suma = 0, wKadlub = 0, wPoklad = 0, za = 0, jas = 0, widac = 0, model = 0, pole = 0;
  const gl = [], drugie = [];
  for (const [u, v, P] of PROBKI) {
    let dx = L.ax + bx * u * TB + L.gx * v * TG, dy = L.ay + by * u * TB + L.gy * v * TG, dz = L.az + bz * u * TB + L.gz * v * TG;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz), w = 1 / (l * l * l);     // kąt bryłowy kratki
    dx /= l; dy /= l; dz /= l; suma += w * P;
    if (!B.traf(L.x, L.y, L.z, dx, dy, dz, L.r)) continue;
    const t = B.t, nx = B.nx, ny = B.ny, nz = B.nz, x = L.x + dx * t, y = L.y + dy * t, z = L.z + dz * t, nl = Math.max(0.02, -(nx * dx + ny * dy + nz * dz)), E = P * zanik(t / L.r) * nl;
    wKadlub += w * P; jas += w * E;
    if (nz > PODSWIETLENIE.plasko) wPoklad += w * E;
    gl.push([(L.nx * (x - L.x) + L.ny * (y - L.y) + L.nz * (z - L.z)) + L.wys, w * E]);
    // kamera gry patrzy z góry i z boku: oświetlona blacha ma być widoczna przynajmniej z jednej z takich stron
    const h = Math.sqrt(nx * nx + ny * ny) || 1;
    if (!B.zaslania(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3, 0.64 * nx / h, 0.64 * ny / h, 0.77, dl)) {
      widac += w * E;
      if (nz <= PODSWIETLENIE.plasko) pole += w * dO * t * t / Math.max(nl, 0.12) * Math.min(1, E / 0.05);
    }
    for (const m of lampyModelu) { const mx = m.x - x, my = m.y - y, mz = m.z - z, q = Math.sqrt(mx * mx + my * my + mz * mz) || 1; model += w * m.moc * zanik(q / m.r) * Math.max(0, (mx * nx + my * ny + mz * nz) / q); }
    // to, co świeci za pierwszą blachą (lampa nie rzuca cienia)
    const t2 = t + 0.6;
    if (t2 < L.r && B.traf(x + dx * 0.6, y + dy * 0.6, z + dz * 0.6, dx, dy, dz, L.r - t2)) {
      const T2 = t2 + B.t, X = L.x + dx * T2, Y = L.y + dy * T2, Z = L.z + dz * T2, mx = B.nx, my = B.ny, mz = B.nz;
      if (!B.zaslania(X + mx * 0.3, Y + my * 0.3, Z + mz * 0.3, mx * 0.5, my * 0.5, mz * 0.5 + 0.87, dl)) drugie.push([(L.nx * (X - L.x) + L.ny * (Y - L.y) + L.nz * (Z - L.z)) + L.wys, w * P * zanik(T2 / L.r) * Math.max(0, -(mx * dx + my * dy + mz * dz))]);
    }
  }
  // płaszczyzna tak głęboko, żeby zostało 95% światła pierwszej blachy
  gl.sort((a, b) => a[0] - b[0]);
  let cel = 0.05 * jas, i = 0;
  while (i < gl.length - 1 && cel > gl[i][1]) cel -= gl[i++][1];
  L.gleb = gl.length ? Math.min(0, gl[i][0]) - 0.5 : -0.5;
  for (const [g, e] of drugie) if (g >= L.gleb - 8) za += e;     // maska obrazu ma 8 j. zapasu za płaszczyzną
  const J = jas || 1e-9;
  return { kadlub: wKadlub / suma, poklad: wPoklad / J, zaSciana: za / (J + za), pole: pole / (L.r * L.r), widac: widac / J, model: model / (24 * J) };
}

/** Czy lampa stoi w wolnym miejscu: wspornik nie przebija blachy, szkło nie jest zasłonięte, obudowa nie tkwi w kadłubie. */
export function stoiWolno(B, l) {
  if (l.wys > 0.4 && B.zaslania(l.x, l.y, l.z, -l.nx, -l.ny, -l.nz, l.wys - 0.35)) return false;
  if (B.zaslania(l.x, l.y, l.z, l.ax, l.ay, l.az, 2 * l.szklo)) return false;
  const sx = l.ay * l.gz - l.az * l.gy, sy = l.az * l.gx - l.ax * l.gz, sz = l.ax * l.gy - l.ay * l.gx;
  for (let i = 0; i < 8; i++) { const c = Math.cos(i * Math.PI / 4), s = Math.sin(i * Math.PI / 4); if (B.zaslania(l.x, l.y, l.z, l.gx * c + sx * s, l.gy * c + sy * s, l.gz * c + sz * s, l.szklo)) return false; }
  return true;
}

const dobra = (p) => { const T = PODSWIETLENIE; return p.kadlub >= T.wKadlub && p.poklad < T.wPoklad && p.zaSciana < T.zaSciane && p.widac > T.widac && p.model < T.zModelu && p.pole > 0.004; };

/** Ściana w poziomie od punktu w kierunku (kx, ky): trafienie z normalną poziomą i nośną blachą albo null. */
function sciana(d, B, x, y, z, kx, ky, zasieg) {
  if (!B.traf(x, y, z, kx, ky, 0, zasieg) || Math.abs(B.nz) > 0.62 || !nosna(d, B.o)) return null;
  return { W: [x + kx * B.t, y + ky * B.t, z], n: [B.nx, B.ny, B.nz], obj: B.o };
}

/**
 * Lampy podświetlenia modelu, od najważniejszej, zawsze parami. `lampyModelu` — światła własne modelu, które i tak świecą:
 * [{ x, y, z, r, moc }]. `napisy` — naklejki z nazwą ([{ x, y, z, nx, ny, nz, rozm }]). `opcje`: { ile, prob, dziennik }.
 */
export function lampyPodswietlenia(d, B, wieze = [], lampyModelu = [], napisy = [], { ile = 0, prob = 900, dziennik = null } = {}) {
  const T = PODSWIETLENIE, o = d.obrys, dl = o.x1 - o.x0, os = osModelu(d), Rm = zasiegPodswietlenia(dl), szklo = ogr(0.0006 * dl, 0.5, 0.9), hMin = Math.max(T.uskok[1], T.uskok[0] * dl);
  const krok = ogr(dl / 340, 0.5, 5), m = mapa(d, B, krok), N = ile || komplet(dl);
  // mostek to to, co stoi wyraźnie wyżej niż większość pokładu
  const zs = [...m.z].filter((v) => v > -Infinity).sort((a, b) => a - b), poklad = zs[Math.floor(zs.length * 0.55)] ?? 0, szczyt = zs[Math.floor(zs.length * 0.997)] ?? 1;
  const wysoko = (z) => ogr((z - poklad) / Math.max(1, szczyt - poklad), 0, 1);
  const zajete = new Set(), K = [];
  const nowy = (S, H, klasa, waga) => {
    const g = Math.max(krok * 1.5, 0.11 * Rm), n = S.n, k = `${klasa}|${Math.round(S.W[0] / g)}|${Math.round(S.W[1] / g)}|${Math.round(S.W[2] / g)}|${Math.round(n[0] * 1.5)}|${Math.round(n[1] * 1.5)}`;
    if (zajete.has(k)) return;
    zajete.add(k);
    if (wieze.some((w) => (w.x - S.W[0]) ** 2 + (w.y - S.W[1]) ** 2 < (1.25 * w.r) ** 2 && Math.abs(w.z - S.W[2]) < 2 * w.r)) return;
    K.push({ S, H, klasa, waga });
  };
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071]];
  const wys = (i, j) => (i < 0 || j < 0 || i >= m.W || j >= m.H ? -Infinity : m.z[j * m.W + i]);
  // liczy się tylko połowa +y: prawa burta to lustro
  for (let j = 0; j < m.H; j++) {
    const y = m.y0 + j * krok;
    if (y < os + 0.25 * krok) continue;
    for (let i = 0; i < m.W; i++) {
      const x = m.x0 + i * krok, z = wys(i, j);
      let uskok = false;
      for (const [kx, ky] of DIR) {
        const zd = Math.max(wys(i + Math.round(kx), j + Math.round(ky)), wys(i + Math.round(2 * kx), j + Math.round(2 * ky)));
        if (z === -Infinity) {
          // burta: pusto pod nami, obok kadłub. Lampa pod krawędzią pokładu
          if (zd === -Infinity) continue;
          for (const dz of [0.03 * Rm, 0.1 * Rm, 0.2 * Rm]) {
            const S = sciana(d, B, x - kx * krok, y - ky * krok, zd - dz, kx, ky, 5 * krok + 0.1 * Rm);
            if (!S) continue;
            // jak daleko w dół sięga ściana pod lampą
            let H = 0;
            for (let q = 1; q <= 6; q++) { if (B.traf(S.W[0] + S.n[0] * 2 * krok, S.W[1] + S.n[1] * 2 * krok, S.W[2] - q * Rm / 8, -S.n[0], -S.n[1], 0, 6 * krok + 0.15 * Rm)) H = q * Rm / 8; else break; }
            if (H < hMin) continue;
            nowy(S, H, 'burta', T.waga.burta * (0.75 + 0.25 * Math.abs(S.n[1])));
            break;
          }
          continue;
        }
        const H = zd - z;
        if (H < hMin) continue;
        uskok = true;
        const S = sciana(d, B, x, y, z + Math.min(0.5 * H, 1.5 * szklo + 0.03 * Rm), kx, ky, 3.2 * krok + 1);
        if (!S) continue;
        const w = wysoko(z + H), mostek = w > 0.55 && wysoko(z) > 0.12;
        nowy(S, H, mostek ? 'mostek' : 'nadbudowka', (mostek ? T.waga.mostek : T.waga.nadbudowka) * (0.55 + 0.45 * w));
      }
      // pochyła blacha: światło schodzi po niej albo biegnie wzdłuż krzywizny
      if (uskok || z === -Infinity || (i + j) % 3 || !B.pion(x, y, o.z1 + 20) || B.nz > T.polac[1] || B.nz < T.polac[0] || !nosna(d, B.o)) continue;
      nowy({ W: [x, y, B.zt], n: [B.nx, B.ny, B.nz], obj: B.o }, Rm, 'polac', T.waga.polac * (0.7 + 0.3 * wysoko(z)));
    }
  }
  // napis: lampa nad nazwą okrętu na pionowej ścianie, świeci w dół po literach
  for (const q of napisy) {
    if (Math.abs(q.nz) > 0.6 || (q.y - os) < 0) continue;
    const l = Math.sqrt(q.nx * q.nx + q.ny * q.ny) || 1, S = sciana(d, B, q.x + q.nx / l * 4, q.y + q.ny / l * 4, q.z + 0.6 * (q.wys ?? 0.25 * q.rozm), -q.nx / l, -q.ny / l, 12);
    if (S) nowy(S, Math.max(0.5 * q.rozm, 0.3 * Rm), 'napis', T.waga.napis);
  }
  // próba światła lewej i prawej lampy pary; przy każdej blasze wygrywa kierunek, który oświetla najwięcej kadłuba
  const P = [], wolna = (L) => stoiWolno(B, L) && !wLufach(wieze, L.x, L.y, L.z - szklo, L.z + szklo);
  K.sort((a, b) => b.waga - a.waga);
  // z każdej klasy po równo, żeby jedna długa ściana nie zajęła wszystkich prób
  const klasy = {}; for (const c of K) (klasy[c.klasa] ||= []).push(c);
  for (const lista of Object.values(klasy)) {
    const co = Math.max(1, lista.length / (prob / Object.keys(klasy).length));
    for (let e = 0; e < lista.length; e += co) {
      const c = lista[Math.floor(e)], N1 = c.S.n, h = Math.sqrt(N1[0] * N1[0] + N1[1] * N1[1]) || 1;
      // prawa burta: ta sama droga do blachy odbita względem osi kadłuba
      let S = null;
      if (c.klasa === 'polac') { if (B.pion(c.S.W[0], 2 * os - c.S.W[1], o.z1 + 20) && nosna(d, B.o)) S = { W: [c.S.W[0], 2 * os - c.S.W[1], B.zt], n: [B.nx, B.ny, B.nz], obj: B.o }; }
      else S = sciana(d, B, c.S.W[0] + N1[0] * 3 * krok, 2 * os - c.S.W[1] - N1[1] * 3 * krok, c.S.W[2], -N1[0] / h, N1[1] / h, 3 * krok + 0.1 * Rm + 3);
      if (!S || S.n[0] * N1[0] - S.n[1] * N1[1] + S.n[2] * N1[2] < 0.75 || Math.abs(S.W[2] - c.S.W[2]) > 0.1 * Rm) continue;
      const kierunki = c.klasa === 'burta' ? [180, 98, -98] : c.klasa === 'polac' ? [180, 105, -105] : c.klasa === 'napis' ? [180] : [0, 84, -84];
      let naj = null;
      for (const kier of kierunki) {
        const pion = kier === 0 || kier === 180, R0 = pion ? ogr(T.zasiegNaWysokosc * c.H, T.najkrotszy * Rm, 0.7 * Rm) : Rm;
        for (const f of T.proby) {
          const R = R0 * f, L = lampa(c.S.W, N1, kier, R, szklo, c.S.obj, c.klasa);
          if (2 * (L.y - os) < 0.5 * (pion ? R : 0.5 * R) || !wolna(L)) continue;     // para przy osi zlałaby się w jedną plamę
          const p = probaSwiatla(B, L, lampyModelu, dl);
          dziennik?.(c, p);
          if (!dobra(p)) continue;
          const Q = lampa(S.W, S.n, kier, R, szklo, S.obj, c.klasa, -1), p2 = probaSwiatla(B, Q, lampyModelu, dl);
          if (!dobra(p2) || !wolna(Q)) continue;
          // oświetlone pole całej pary w ułamku największego zasięgu
          const pole = (p.pole + p2.pole) * R * R / (Rm * Rm), w = c.waga * Math.sqrt(pole);
          if (!naj || w > naj.w) naj = { L, Q, w, p, p2 };
          break;
        }
      }
      if (naj) P.push(naj);
    }
  }
  // wybór: ważność × nowość miejsca, najbliższa sąsiadka najwyżej w `rozstaw` zasięgu. Miarą jest środek światła, nie lampa
  const out = [], blisko = new Float64Array(P.length).fill(Infinity), sr = (L) => [L.x + L.ax * 0.45 * L.r, L.y + L.ay * 0.45 * L.r, L.z + L.az * 0.45 * L.r];
  const ileKlasy = {};
  while (out.length < N) {
    let naj = -1, najW = 0;
    for (let i = 0; i < P.length; i++) {
      if (blisko[i] < T.rozstaw) continue;
      const w = P[i].w * (1 - Math.exp(-((blisko[i] / 2.2) ** 2))) * (1 - T.przesyt * (ileKlasy[P[i].L.klasa] || 0) / N);
      if (w > najW) { najW = w; naj = i; }
    }
    if (naj < 0) break;
    const c = P[naj], s = sr(c.L);
    c.L.proba = c.p; c.Q.proba = c.p2;
    out.push(c.L, c.Q); ileKlasy[c.L.klasa] = (ileKlasy[c.L.klasa] || 0) + 2;
    for (let i = 0; i < P.length; i++) { const q = sr(P[i].L), u = Math.sqrt((q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2 + 0.5 * (q[2] - s[2]) ** 2) / (0.5 * (P[i].L.r + c.L.r)); if (u < blisko[i]) blisko[i] = u; }
  }
  return out;
}
