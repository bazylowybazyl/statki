// Rzeźba z erozją rzeczną: dz/dt = U − K·Aᵐ·S na siatce zamkniętej po obwodzie (niejawnie, w kolejności spływu,
// Braun i Willett 2013). Zagłębienia wypełnia kolejka kubełkowa, więc każda kropla dochodzi do morza albo jeziora końcowego.
const M = .45;
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];

export function siatkaErozji(nx, ny, krok) {
  const n = nx * ny;
  return { nx, ny, n, krok, z: new Float32Array(n), ks: new Float32Array(n), twarda: new Float32Array(n).fill(1),
    poziom: new Float32Array(n).fill(NaN), koniec: new Uint8Array(n), zlewnia: new Float32Array(n), odbiorca: new Int32Array(n), stos: new Int32Array(n) };
}

/** Wypełnia zagłębienia (z rośnie co najwyżej do progu odpływu) i wyznacza odbiorcę, kolejność i zlewnię [km²]. */
export function splyw(S) {
  const { nx, ny, n, krok, z, poziom, koniec, odbiorca, stos, zlewnia } = S;
  const KUB = 8, ILE = 9000 * KUB, glowa = new Int32Array(ILE).fill(-1), nast = new Int32Array(n), bylo = new Uint8Array(n);
  const kub = (h) => Math.max(0, Math.min(ILE - 1, Math.floor(h * KUB)));
  let naj = ILE;
  const wloz = (i) => { const k = kub(z[i]); nast[i] = glowa[k]; glowa[k] = i; if (k < naj) naj = k; };
  for (let i = 0; i < n; i++) {
    if (poziom[i] === poziom[i]) z[i] = poziom[i];
    if (koniec[i]) { bylo[i] = 1; odbiorca[i] = i; wloz(i); }
  }
  while (naj < ILE) {
    const c = glowa[naj];
    if (c < 0) { naj++; continue; }
    glowa[naj] = nast[c];
    const y = (c / nx) | 0, x = c - y * nx;
    for (let k = 0; k < 8; k++) {
      const yy = y + DY[k];
      if (yy < 0 || yy >= ny) continue;
      let xx = x + DX[k]; if (xx < 0) xx += nx; else if (xx >= nx) xx -= nx;
      const j = yy * nx + xx;
      if (bylo[j]) continue;
      bylo[j] = 1;
      odbiorca[j] = c;
      const prog = z[c] + .002;
      if (z[j] < prog) z[j] = prog;
      wloz(j);
    }
  }
  // Najstromszy sąsiad na wypełnionej powierzchni. W jeziorze przepływowym zostaje droga zalewania.
  for (let i = 0; i < n; i++) {
    if (koniec[i] || poziom[i] === poziom[i]) continue;
    const y = (i / nx) | 0, x = i - y * nx;
    let naj2 = 0, r = odbiorca[i];
    for (let k = 0; k < 8; k++) {
      const yy = y + DY[k];
      if (yy < 0 || yy >= ny) continue;
      let xx = x + DX[k]; if (xx < 0) xx += nx; else if (xx >= nx) xx -= nx;
      const j = yy * nx + xx, sp = (z[i] - z[j]) * (k & 1 ? Math.SQRT1_2 : 1);
      if (sp > naj2) { naj2 = sp; r = j; }
    }
    odbiorca[i] = r;
  }
  const ile = new Int32Array(n + 1), dawcy = new Int32Array(n);
  for (let i = 0; i < n; i++) if (odbiorca[i] !== i) ile[odbiorca[i] + 1]++;
  for (let i = 0; i < n; i++) ile[i + 1] += ile[i];
  const poz = ile.slice(0, n);
  for (let i = 0; i < n; i++) if (odbiorca[i] !== i) dawcy[poz[odbiorca[i]]++] = i;
  let m = 0;
  for (let i = 0; i < n; i++) if (odbiorca[i] === i) stos[m++] = i;
  for (let k = 0; k < m; k++) { const i = stos[k]; for (let q = ile[i]; q < ile[i + 1]; q++) stos[m++] = dawcy[q]; }
  if (m !== n) throw new Error(`spływ z pętlą: ${m} z ${n}`);
  zlewnia.fill((krok / 1000) ** 2);
  for (let k = n - 1; k >= 0; k--) { const i = stos[k], r = odbiorca[i]; if (r !== i) zlewnia[r] += zlewnia[i]; }
}

/** `ile` kroków erozji. `tempo` — ułamek drogi do stanu ustalonego na krok przy zlewni 1 km² [m]. */
export function erozja(S, ile, tempo, meldunek = null) {
  const { nx, n, krok, z, ks, twarda, poziom, zlewnia, odbiorca, stos } = S;
  for (let q = 0; q < ile; q++) {
    splyw(S);
    for (let k = 0; k < n; k++) {
      const i = stos[k], r = odbiorca[i];
      if (r === i || poziom[i] === poziom[i]) continue;
      const dx = Math.abs(i - r) === 1 || Math.abs(i - r) === nx || Math.abs(i - r) === nx - 1 && ((i / nx) | 0) === ((r / nx) | 0) ? krok : krok * Math.SQRT2;
      const K = tempo / twarda[i], F = K * Math.pow(zlewnia[i], M) / dx;
      z[i] = (z[i] + tempo * ks[i] + F * z[r]) / (1 + F);
    }
    meldunek?.(q);
  }
}

/** Osypywanie: nadmiar ponad kąt zsypu przechodzi do niższych sąsiadów. */
export function osypywanie(S, ile, maks) {
  const { nx, ny, n, krok, z, poziom } = S, dz = new Float32Array(n);
  for (let q = 0; q < ile; q++) {
    dz.fill(0);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      for (let k = 0; k < 4; k++) {
        const yy = y + DY[k]; if (yy >= ny) continue;
        let xx = x + DX[k]; if (xx < 0) xx += nx; else if (xx >= nx) xx -= nx;
        const j = yy * nx + xx, h = z[i] - z[j], g = maks * krok * (k & 1 ? Math.SQRT2 : 1);
        const nad = h > g ? h - g : h < -g ? h + g : 0;
        if (nad) { dz[i] -= nad * .12; dz[j] += nad * .12; }
      }
    }
    for (let i = 0; i < n; i++) if (poziom[i] !== poziom[i]) z[i] += dz[i];
  }
}

/** Gęstsza siatka (2 ×) z dwuliniowym powiększeniem wysokości. */
export function zagesc(S, ny) {
  const W = siatkaErozji(S.nx * 2, ny, S.krok / 2);
  for (let y = 0; y < ny; y++) {
    const v = Math.min(y / 2, S.ny - 1.001), y0 = Math.floor(v), b = v - y0;
    for (let x = 0; x < W.nx; x++) {
      const u = x / 2, x0 = Math.floor(u), a = u - x0, x1 = (x0 + 1) % S.nx, o = y0 * S.nx;
      W.z[y * W.nx + x] = (S.z[o + x0] * (1 - a) + S.z[o + x1] * a) * (1 - b) + (S.z[o + S.nx + x0] * (1 - a) + S.z[o + S.nx + x1] * a) * b;
    }
  }
  return W;
}
