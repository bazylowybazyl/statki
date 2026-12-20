// node scripts/terra-nova-modele.mjs — wypiek biblioteki mieszkaniowej TN2 dla podłogi Ziemi.
// Źródło lokalne (GLB i raporty z Blendera, umowa tn-1). Grze wystarczają katalog.json i tn2.bin.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer';

const zrodlo = 'dema/budynki-miasta/tn2';
const kod = 'src/3d/haloRing/terraNova';
const cel = 'assets/terra-nova';
const odczytaj = nazwa => JSON.parse(readFileSync(`${zrodlo}/${nazwa}.json`, 'utf8'));

mkdirSync(kod, { recursive: true });
mkdirSync(cel, { recursive: true });
const katalog = odczytaj('spis').modele.map(nazwa => {
  const { typ, klasa, rzut: [dl, gl], wysokosc: h } = odczytaj(nazwa);
  return { nazwa, typ, klasa, dl, gl, h };
});
const json = '[\n' + katalog.map(m => '  ' + JSON.stringify(m)).join(',\n') + '\n]\n';
if (!existsSync(`${kod}/katalog.json`) || readFileSync(`${kod}/katalog.json`, 'utf8') !== json) {
  writeFileSync(`${kod}/katalog.json`, json);
}
const { TROJKATY, POCZATKI, WIERZCHOLKI, BOK_ATLASU: BOK } = await import('../src/3d/haloRing/terraNova/modele.js');
const dane = new Float32Array(WIERZCHOLKI * 4);
const atlas = new Uint8Array(BOK * BOK * 4);
const SS = 3;  // 3 × 3 próbki na teksel
const BRZEG = 4;
const limit = (x, a, b) => Math.min(b, Math.max(a, x));
const srgb = x => Math.round(255 * (x < 0.0031308 ? 12.92 * x : 1.055 * Math.min(x, 1) ** (1 / 2.4) - 0.055));

// 14 × 13 pól. Każde zawiera dach i cztery ściany, z powtórzoną krawędzią pod filtrowanie.
function rzuty({ dl, gl, h }, id) {
  const x = id % 14 * 144, y = Math.floor(id / 14) * 156;
  if (y + 156 > BOK || x + 144 > BOK) throw new Error('Zabrakło miejsca w atlasie TN2');
  // os — normalna, u i v — współrzędne punktu modelu w rzucie.
  const rzut = (os, znak, u, v, dx, dy, w, t) => {
    const rozmiar = [dl, gl, h];
    return { os, znak, u, v, x: x + dx, y: y + dy, w, t, kx: (w - 2 * BRZEG) / rozmiar[u],
      ky: (t - 2 * BRZEG) / rozmiar[v], bx: w / 2, by: v === 2 ? BRZEG : t / 2 };
  };
  return [
    rzut(0, +1, 1, 2, 0, 96, 48, 60), rzut(0, -1, 1, 2, 48, 96, 48, 60),
    rzut(1, +1, 0, 2, 96, 0, 48, 78), rzut(1, -1, 0, 2, 96, 78, 48, 78),
    rzut(2, +1, 0, 1, 0, 0, 96, 96)
  ];
}

// Paleta i role jak w dema/budowa-miasta/materialTn.js, COLOR_0 = pół albedo | AO.
// Maska okien idzie osobno, żeby aktywność lokalu zależała od egzemplarza i słońca.
function barwy({ color: c, _rola: r }) {
  const a = new Float32Array(c.count * 4);
  for (let i = 0; i < c.count; ++i) {
    const rola = Math.round(r.getX(i)) % 32;
    let R = 2 * c.getX(i), G = 2 * c.getY(i), B = 2 * c.getZ(i), A = 0;
    switch (rola) {
      case 0: // ceramika
        R = 0.57 * R + 0.32; G = 0.57 * G + 0.33; B = 0.57 * B + 0.37; break;
      case 4: case 5: case 13: case 22: case 23: { // szyby, drzwi i witryny
        const k = 0.55 + ((r.getY(i) * 37) % 17) / 17;
        R = 0.019 * k; G = 0.079 * k; B = 0.107 * k; A = 1; break;
      }
      case 6: // ceramiczne pokrycie dachu
        R = 0.67 * R + 0.28; G = 0.67 * G + 0.30; B = 0.67 * B + 0.34; break;
      case 10: R = 0.024; G = 0.046; B = 0.079; break; // ogniwa słoneczne
      case 11: A = 0.75; break;
      case 12: case 14: R = 0.044; G = 0.218; B = 0.27; A = 0.38; break; // świetliki
      case 15: R *= 0.6; G *= 1.2; B *= 0.9; break;
      case 16: case 17: case 18: case 19: case 20: case 21: A = 1; break;
    }
    const ao = 1 - (1 - c.getW(i)) * (rola === 6 ? 0.3 : 0.56);
    a[i * 4] = R * ao; a[i * 4 + 1] = G * ao; a[i * 4 + 2] = B * ao; a[i * 4 + 3] = A;
  }
  return a;
}

// Raster ortograficzny najbliższych powierzchni. Równolegle z atlasem powstaje
// pole wysokości z modelu źródłowego do rekonstrukcji brył.
function wypiecz(g, barwa, r) {
  const w = r.w * SS, t = r.t * SS;
  const z = new Float32Array(w * t).fill(-Infinity);
  const kol = new Float32Array(w * t * 4);
  const p = g.attributes.position.array, ind = g.index.array;
  const U = new Float32Array(p.length / 3), V = new Float32Array(U.length);
  for (let i = 0; i < U.length; i++) {
    U[i] = (p[3 * i + r.u] * r.kx + r.bx) * SS - 0.5;
    V[i] = (p[3 * i + r.v] * r.ky + r.by) * SS - 0.5;
  }
  for (let i = 0; i < ind.length; i += 3) {
    const a = ind[i], b = ind[i + 1], c = ind[i + 2];
    const x0 = U[a], y0 = V[a], x1 = U[b] - x0, y1 = V[b] - y0, x2 = U[c] - x0, y2 = V[c] - y0;
    const det = x1 * y2 - y1 * x2;
    if (Math.abs(det) < 1e-6) continue;
    const minX = Math.max(SS, Math.ceil(Math.min(x0, U[b], U[c])));
    const maxX = Math.min(w - 1 - SS, Math.floor(Math.max(x0, U[b], U[c])));
    const minY = Math.max(SS, Math.ceil(Math.min(y0, V[b], V[c])));
    const maxY = Math.min(t - 1 - SS, Math.floor(Math.max(y0, V[b], V[c])));
    const za = p[3 * a + r.os], zb = p[3 * b + r.os], zc = p[3 * c + r.os];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const v = ((x - x0) * y2 - (y - y0) * x2) / det;
        const u = ((y - y0) * x1 - (x - x0) * y1) / det;
        const s = 1 - v - u;
        if (u < -1e-6 || v < -1e-6 || s < -1e-6) continue;
        const k = y * w + x, d = (s * za + v * zb + u * zc) * r.znak;
        if (d < z[k]) continue;
        z[k] = d;
        for (let j = 0; j < 4; j++) kol[4 * k + j] = s * barwa[4 * a + j] + v * barwa[4 * b + j] + u * barwa[4 * c + j];
      }
    }
  }
  const wysokosc = new Float32Array(r.w * r.t);
  const kolejka = [], zajete = new Uint8Array(r.w * r.t);
  for (let y = 0; y < r.t; y++) {
    for (let x = 0; x < r.w; x++) {
      let n = 0, R = 0, G = 0, B = 0, A = 0, H = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const k = (y * SS + dy) * w + x * SS + dx;
          if (!Number.isFinite(z[k])) continue;
          // Lokalne zacienienie wnęk i tarasów od sąsiednich, wyższych krawędzi.
          const cien = limit((z[k - SS] - z[k]) * r.kx, 0, 1) + limit((z[k + SS] - z[k]) * r.kx, 0, 1)
            + limit((z[k - w * SS] - z[k]) * r.ky, 0, 1) + limit((z[k + w * SS] - z[k]) * r.ky, 0, 1);
          const ao = 1 - 0.175 * cien;
          R += kol[k * 4] * ao; G += kol[k * 4 + 1] * ao; B += kol[k * 4 + 2] * ao; A += kol[k * 4 + 3];
          H += z[k]; n++;
        }
      }
      if (!n) continue;
      const ii = y * r.w + x, j = ((r.y + y) * BOK + r.x + x) * 4;
      atlas[j] = srgb(R / n); atlas[j + 1] = srgb(G / n); atlas[j + 2] = srgb(B / n); atlas[j + 3] = Math.round(A / n * 255);
      // Niektóre szyldy w GLB wystają o kilkanaście centymetrów poza obrys.
      if (x >= BRZEG && x < r.w - BRZEG && y >= BRZEG && y < r.t - BRZEG) wysokosc[ii] = H / n;
      zajete[ii] = 1; kolejka.push(ii);
    }
  }
  // Rozciągnięcie do najbliższego teksela pod próbkowanie na uproszczonej sylwetce i mipy.
  for (let i = 0; i < kolejka.length; i++) {
    const k = kolejka[i], x = k % r.w, y = Math.floor(k / r.w);
    const a = ((r.y + y) * BOK + r.x + x) * 4;
    for (const j of [k - 1, k + 1, k - r.w, k + r.w]) {
      if (j < 0 || j >= zajete.length || zajete[j] || Math.abs(j % r.w - x) > 1) continue;
      zajete[j] = 1; kolejka.push(j);
      const b = ((r.y + Math.floor(j / r.w)) * BOK + r.x + j % r.w) * 4;
      atlas.copyWithin(b, a, a + 4);
    }
  }
  return wysokosc;
}

// Poziomy dachów z histogramu (maszyny, zielone tarasy, galerie, podesty).
// Trawnik, własny chodnik modelu i meble przy ziemi nie powiększają obrysu domu.
function poziomy(H, h) {
  const krok = Math.max(0.35, h / 88);
  const masa = new Float32Array(96), ile = new Int32Array(96);
  for (const z of H) {
    if (z < 2.45) continue;
    const i = Math.round(Math.min(h, z) / krok);
    ile[i]++; masa[i] += z;
  }
  const out = [];
  for (let k = 0; k < 18; k++) {
    const i = ile.indexOf(Math.max(...ile));
    if (ile[i] < 5) break;
    out.push(Math.min(h, masa[i] / ile[i]));
    ile[i] = ile[i + 1] = ile[i - 1] = 0;
  }
  return out;
}

// Poziomica z modelu → maksymalne prostokąty w niej (stos wysokości słupków).
// Przechodzimy raz przez pole, bierzemy też częściowo zachodzące na siebie skrzydła.
function skrzydla(H, r, z) {
  const lista = [], slup = new Int32Array(r.w), stos = new Int32Array(r.w);
  const prog = z - Math.min(1.25, z * 0.085);
  for (let y = 0; y < r.t; y++) {
    let n = 0;
    for (let x = 0; x < r.w; x++) {
      slup[x] = H[y * r.w + x] >= prog ? slup[x] + 1 : 0;
      while (n && slup[stos[n - 1]] > slup[x]) {
        const t = slup[stos[--n]];
        if (n && slup[stos[n - 1]] === t) continue;
        const a = n ? stos[n - 1] + 1 : 0, w = x - a;
        if (w < 2 || t < 2 || w < r.kx * 0.7 || t < r.ky * 0.7) continue;
        lista.push({ a, b: y + 1 - t, c: x, d: y + 1, z, pole: t * w });
      }
      stos[n++] = x;
    }
  }
  // Najbliższe warianty różniące się o parapet dają ten sam obrys na ekranie.
  const wybor = [];
  for (const p of lista.sort((a, b) => b.pole - a.pole)) {
    if (wybor.some(q => Math.max(0, Math.min(q.c, p.c) - Math.max(q.a, p.a))
      * Math.max(0, Math.min(q.d, p.d) - Math.max(q.b, p.b)) > p.pole * 0.88)) continue;
    wybor.push(p);
    if (wybor.length === 32) break;
  }
  return wybor;
}

// Ogrody na wolnych, płaskich połaciach z buforem od urządzeń, basenów i attyk.
// Zachowujemy odstępy alejek i pasy nasadzeń w metrach niezależnie od wielkości działki.
function ogrody(H, r, m, id) {
  if (id % 4 === 3 || (m.typ[0] === 'h' && id % 2)) return;
  const pole = new Uint8Array(H.length);
  const pozycja = (x, y) => ((r.y + y) * BOK + r.x + x) * 4;
  for (let y = 1; y < r.t - 1; y++) {
    for (let x = 1; x < r.w - 1; x++) {
      const k = y * r.w + x, j = pozycja(x, y);
      if (H[k] < 3 || atlas[j + 3] > 4 || atlas[j] + atlas[j + 1] + atlas[j + 2] < 465) continue;
      if ([k - 1, k + 1, k - r.w, k + r.w].every(n => Math.abs(H[n] - H[k]) < 0.28)) pole[k] = 1;
    }
  }
  const paleta = [[93, 141, 65], [121, 160, 68], [58, 135, 95], [107, 154, 84], [54, 118, 85]];
  let ile = 0;
  for (const p of skrzydla(pole, r, 1)) {
    const l = (p.c - p.a) / r.kx, w = (p.d - p.b) / r.ky;
    if (Math.min(l, w) < 1.8 || Math.max(l, w) < 4.8) continue;
    const barwa = paleta[(id + ile) % paleta.length];
    for (let y = p.b; y < p.d; y++) {
      for (let x = p.a; x < p.c; x++) {
        const k = y * r.w + x;
        if (!pole[k]) continue;
        pole[k] = 0;
        const u = (x - p.a + 0.5) / r.kx, v = (y - p.b + 0.5) / r.ky;
        const s = l > w ? u : v, t = l > w ? v : u, j = pozycja(x, y);
        if (s % 13 > 11.3 || t % 6.5 > 4.5) continue;
        const brzeg = Math.min(u, l - u, v, w - v, 4.5 - t % 6.5, 11.3 - s % 13) < 0.32;
        const kora = 0.8 + ((x * 53 ^ y * 151 ^ id) % 17) / 42 + Math.sin(u + v * 1.8) * 0.1;
        for (let i = 0; i < 3; i++) atlas[j + i] = Math.round(brzeg ? atlas[j + i] * 0.62 : barwa[i] * kora);
      }
    }
    if (++ile === 6) break;
  }
}

function dopasuj(H, r, h) {
  const kandydaci = poziomy(H, h).flatMap(z => skrzydla(H, r, z));
  const warstwa = new Float32Array(H.length), bryly = [];
  // Dokładamy bryłę o największym przyroście objętości zgodnej z polem.
  // Pierwsze trzy wyznaczają sylwetkę nawet z daleka, dalsze poziomy ją doprecyzowują.
  for (let i = 0; i < 60; i++) {
    let najlepsza = null, zysk = 2 * r.kx * r.ky;
    for (const p of kandydaci) {
      if (p.zysk <= zysk) continue;
      let suma = 0;
      for (let y = p.b; y < p.d; y++) {
        for (let x = p.a; x < p.c; x++) {
          const j = y * r.w + x;
          if (warstwa[j] < p.z) suma += Math.abs(H[j] - warstwa[j]) - Math.abs(H[j] - p.z);
        }
      }
      p.zysk = suma;
      if (suma > zysk) { najlepsza = p; zysk = suma; }
    }
    if (!najlepsza) break;
    const p = najlepsza;
    bryly.push(p);
    p.zysk = 0;
    for (let y = p.b; y < p.d; y++) {
      for (let x = p.a; x < p.c; x++) {
        const j = y * r.w + x;
        warstwa[j] = Math.max(warstwa[j], p.z);
      }
    }
  }
  return bryly;
}

// Szczyt modelu pozostaje w miejscu również na najdalszym poziomie. Rezerwujemy
// go wśród pierwszych trzech brył. Jeśli dach jest płaski, a najwyższy punkt
// to pojedynczy szyld, podnosimy tylko szyld i zachowujemy linię dachu.
function szczyt(bryly, g, r, h) {
  if (!bryly.length) throw new Error('Nie udało się odtworzyć bryły TN2');
  const i = bryly.findIndex(q => q.z > h * 0.88);
  if (i !== -1) {
    const q = bryly.splice(i, 1)[0];
    q.wysokoscDachu = q.z;
    q.z = h;
    bryly.splice(Math.min(2, i), 0, q);
  } else {
    const pos = g.attributes.position;
    let k = 0;
    for (let j = 1; j < pos.count; j++) if (pos.getZ(j) > pos.getZ(k)) k = j;
    const a = limit(Math.floor(r.bx + r.kx * pos.getX(k)) - 1, BRZEG, r.w - BRZEG - 3);
    const b = limit(Math.floor(r.by + r.ky * pos.getY(k)) - 1, BRZEG, r.t - BRZEG - 3);
    const q = { a, b, c: a + 3, d: b + 3, z: h };
    for (let j = 0; j < pos.count; j++) {
      if (pos.getZ(j) < h - 0.5 || Math.abs(pos.getY(j) - pos.getY(k)) > 1 || Math.abs(pos.getX(j) - pos.getX(k)) > 12) continue;
      const x = r.bx + r.kx * pos.getX(j);
      q.a = Math.max(BRZEG, Math.min(q.a, Math.floor(x)));
      q.c = Math.min(r.w - BRZEG, Math.max(q.c, Math.ceil(x)));
    }
    bryly.splice(2, 0, q);
  }
}

// Kwartał musi mieć zamknięty obwód również z daleka. Cztery skrzydła
// bez zakrytych styków = 32 trójkąty. Szerokość z pierwszych poziomic modelu.
function kwartal(bryly, m, r) {
  const poziome = bryly.find(p => p.c - p.a > 60 && p.d - p.b < 30);
  const pionowe = bryly.find(p => p.d - p.b > 60 && p.c - p.a < 30);
  if (!poziome || !pionowe) throw new Error(`${m.nazwa}: brak skrzydła kwartału`);
  const a = 6, b = 6, c = r.w - 6, d = r.t - 6;
  const w = pionowe.c - pionowe.a, t = poziome.d - poziome.b;
  return [
    { a, b, c: a + w, d, z: m.h }, { a: c - w, b, c, d, z: pionowe.z },
    { a: a + w, b, c: c - w, d: b + t, z: Math.min(pionowe.z, poziome.z), styk: true },
    { a: a + w, b: d - t, c: c - w, d, z: Math.min(pionowe.z, poziome.z), styk: true }
  ];
}

function obrysDaleki(bryly, m, r) {
  if (m.typ === 'kw') return kwartal(bryly, m, r);
  const [a, b, c, d] = bryly;
  // Szczyt leżący na wieży można z nią scalić. Dzięki temu trzecia bryła
  // wciąż pokazuje drugą wieżę lub naprzeciwległe skrzydło galerii.
  if (d && c.z === m.h && ['dw', 'hc', 'hg'].includes(m.typ)) {
    for (const p of [b, a]) {
      const dx = Math.min(p.c, c.c) - Math.max(p.a, c.a);
      const dy = Math.min(p.d, c.d) - Math.max(p.b, c.b);
      if (dx > 0 && dy > 0 && dx * dy > (c.c - c.a) * (c.d - c.b) * 0.5) {
        return [a, b, d].map(q => q === p ? { ...q, z: m.h } : q);
      }
    }
  }
  return bryly.slice(0, 3);
}

// Największe zwarte pola nasadzeń wypieczonych na tarasach. Trzymamy
// odstęp od krawędzi i zostawiamy wolne alejki między zagonami.
function nasadzenia(H, r, m, id) {
  const pola = new Uint8Array(H.length);
  for (let k = 0; k < pola.length; k++) {
    const j = ((r.y + Math.floor(k / r.w)) * BOK + r.x + k % r.w) * 4;
    if (H[k] > 3 && H[k] < m.h - 0.32 && atlas[j + 1] > atlas[j] * 1.2 && atlas[j + 1] > atlas[j + 2] * 1.16) pola[k] = 1;
  }
  const lista = [];
  for (const p of skrzydla(pola, r, 1)) {
    const { a, b, c, d } = p;
    if ((c - a) / r.kx < 1.2 || (d - b) / r.ky < 1.2) continue;
    if (lista.some(q => q.c > a && q.a < c && q.d > b && q.b < d)) continue;
    lista.push({ a, b, c, d, z: H[b * r.w + a], wariant: (id + lista.length) % 3 });
    if (lista.length === 6) break;
  }
  return lista;
}

// Sprawdzenie obecności dachu po uproszczeniu GLB. Donica musi mieć
// podparcie we wszystkich narożnikach i na środku tego samego tarasu.
function podpora(dachy, x, y, z) {
  for (const { a, b, c, pole } of dachy) {
    if (Math.abs(a[2] - z) > 0.12) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / pole;
    const v = ((y - a[1]) * (b[0] - a[0]) - (x - a[0]) * (b[1] - a[1])) / pole;
    if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) return true;
  }
  return false;
}

function zielenTarasow(zagony, dachy, r, m, sciana) {
  for (const { a, b, c, d, z, wariant } of zagony) {
    const x = (a - r.bx) / r.kx + 0.1, y = (b - r.by) / r.ky + 0.1;
    const X = (c - r.bx) / r.kx - 0.1, Y = (d - r.by) / r.ky - 0.1;
    if (![[x, y], [X, y], [X, Y], [x, Y], [(x + X) / 2, (y + Y) / 2]]
      .every(([u, v]) => podpora(dachy, u, v, z))) continue;
    const t = Math.min(m.h, z + [0.37, 0.65, 0.91][wariant]), dol = z - 0.15;
    const A = [x + 0.12, y + 0.12, t], B = [X - 0.12, y + 0.12, t];
    const C = [X - 0.12, Y - 0.12, t], D = [x + 0.12, Y - 0.12, t];
    const bok = { x: r.x + 1, y: r.y + 32 + 4 * wariant };
    atlas.set([[50, 96, 42, 0], [52, 101, 60, 0], [37, 80, 52, 0]][wariant], 4 * (bok.y * BOK + bok.x));
    sciana(0, [X, y, dol], [X, Y, dol], C, B, bok);
    sciana(1, [x, Y, dol], [x, y, dol], A, D, bok);
    sciana(2, [X, Y, dol], [x, Y, dol], D, C, bok);
    sciana(3, [x, y, dol], [X, y, dol], B, A, bok);
    sciana(4, A, B, C, D);
  }
}

// W wysokich wieżach każdy narożnik ma kilkadziesiąt osobnych szyb.
// Z oryginalnego lod1 bierzemy ich ciągłą obudowę, z lod0 wszystkie połacie,
// mechanikę, płytę balkonową z ceramicznym czołem oraz pełną koronę.
function powloka(g, lod1) {
  const g1 = lod1.geometry.applyMatrix4(lod1.matrixWorld).rotateX(Math.PI / 2);
  g1.computeBoundingBox();
  const szczyt = g1.boundingBox.max.z + 0.02;
  const razem = mergeGeometries([g1, g]);
  const p = razem.attributes.position, role = razem.attributes._rola, ids = razem.index.array;
  const wynik = [];
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i], b = ids[i + 1], c = ids[i + 2], r = Math.round(role.getX(a)) % 32;
    if (i < g1.index.count) {
      if (r !== 6 && r !== 8) wynik.push(a, b, c);
    } else {
      const z = Math.max(p.getZ(a), p.getZ(b), p.getZ(c));
      const dz = z - Math.min(p.getZ(a), p.getZ(b), p.getZ(c));
      if (z > szczyt || r === 6 || (r === 0 && dz > 0.19 && dz < 0.28) || r === 8) wynik.push(a, b, c);
    }
  }
  return razem.setIndex(wynik);
}

// W wysokich domach handlowych trójkąty z kwadratowego narożnika tarasu
// mogą wystawać w powietrze za zaokrąglonym frontem. Zdejmujemy wyłącznie
// wachlarz zewnętrznego narożnika, bez podparcia w tym wierzchołku.
function narozniki(g) {
  const pos = g.attributes.position, role = g.attributes._rola, ids = g.index.array;
  const klucz = i => [pos.getX(i), pos.getY(i), pos.getZ(i)].map(x => Math.round(100 * x)).join(',');
  const mury = new Set(), dachy = new Map(), wezly = new Map();
  for (let i = 0; i < ids.length; i += 3) {
    const tri = [ids[i], ids[i + 1], ids[i + 2]], Z = tri.map(j => pos.getZ(j));
    if (Math.max(...Z) - Math.min(...Z) > 0.1) {
      for (const j of tri) mury.add(klucz(j));
    } else if (Math.round(role.getX(ids[i])) % 32 === 6) {
      const z = Math.round(Z[0] * 100);
      if (!dachy.has(z)) dachy.set(z, { x: Infinity, y: Infinity, X: -Infinity, Y: -Infinity });
      const d = dachy.get(z);
      for (const j of tri) {
        const x = pos.getX(j), y = pos.getY(j), k = klucz(j);
        d.x = Math.min(d.x, x); d.y = Math.min(d.y, y);
        d.X = Math.max(d.X, x); d.Y = Math.max(d.Y, y);
        if (!wezly.has(k)) wezly.set(k, { x, y, d, lista: [] });
        wezly.get(k).lista.push(i);
      }
    }
  }
  const wystajace = new Set();
  for (const [k, { x, y, d, lista }] of wezly) {
    if (mury.has(k) || lista.length < 3) continue;
    if ((x === d.x || x === d.X) && (y === d.y || y === d.Y)) {
      for (const i of lista) wystajace.add(i);
    }
  }
  return wystajace;
}

// Najbliższy poziom zachowuje geometrię GLB. Wypiek pokrywa płaskie
// dekoracje na ścianach, ale podcięcia, balkony i urządzenia mają własną głębię.
function zBliska(g, R, m, budzet, wierzcholek) {
  const pos = g.attributes.position.array, role = g.attributes._rola, ind = g.index.array;
  const bryla = [], szczyt = [];
  const wystajace = m.typ === 'hz' ? narozniki(g) : null;
  let h = 0;
  for (let i = 2; i < pos.length; i += 3) h = Math.max(h, pos[i]);
  for (let j = 0; j < ind.length; j += 3) {
    if (wystajace?.has(j)) continue;
    const a = ind[j], b = ind[j + 1], c = ind[j + 2], rola = Math.round(role.getX(a)) % 32;
    const z = Math.max(pos[3 * a + 2], pos[3 * b + 2], pos[3 * c + 2]);
    // Osobne anteny i neony mogłyby zniknąć przy usuwaniu drobnych wysp.
    if (z > h - 0.02) szczyt.push(a, b, c);
    else if ([0, 1, 2, 4, 5, 6, 8, 10, 12, 13, 14, 15, 16, 17, 22, 23].includes(rola)) bryla.push(a, b, c);
  }
  const index = Uint32Array.from(bryla);
  const cel = Math.min(index.length, 3 * budzet - szczyt.length);
  const [siatka] = MeshoptSimplifier.simplify(index, pos, 3, cel, 1, ['Prune', 'Permissive']);
  // GLB stoi na własnym chodniku (14 cm). Na ringu grunt jest wspólny.
  const punkt = i => [
    Math.fround(limit(pos[i * 3], -m.dl / 2, m.dl / 2)),
    Math.fround(limit(pos[i * 3 + 1], -m.gl / 2, m.gl / 2)),
    pos[i * 3 + 2] < 0.25 ? 0 : Math.fround(limit(pos[i * 3 + 2] * m.h / h, 0, m.h))
  ];
  // Na cienkich lamelach rzut ortograficzny rozciągał okna z głębi
  // elewacji. Pojedyncze próbki ze skraju pola pokrywają te detale bez
  // dodatkowego atrybutu i bez przesunięcia o pół teksela na krawędzi.
  const probka = (k, kolor) => {
    const x = R[4].x + 1, y = R[4].y + 6 + k * 5;
    atlas.set(kolor, 4 * (y * BOK + x));
    return { x, y };
  };
  const biel = probka(0, [216, 222, 226, 0]), grafit = probka(1, [64, 77, 84, 0]);
  const szklo = probka(2, [38, 81, 102, 255]), spodnia = probka(3, [133, 146, 151, 0]);
  const spod = { ...R[4], znak: -1 };
  const boki = [...R, spod], dachy = [];
  const obudowa = ['wp', 'zg', 'dw', 'hz'].includes(m.typ);
  for (const ids of [siatka, szczyt]) {
    for (let j = 0; j < ids.length; j += 3) {
      const a = punkt(ids[j]), b = punkt(ids[j + 1]), c = punkt(ids[j + 2]);
      if (Math.max(a[2], b[2], c[2]) === 0) continue;
      let os = 0, pole = 0;
      for (let k = 0; k < 3; k++) {
        const u = (k + 1) % 3, v = (k + 2) % 3;
        const p = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
        if (Math.abs(p) > Math.abs(pole)) { os = k; pole = p; }
      }
      if (!pole) continue;
      const s = boki[2 * os + (pole < 0 ? 1 : 0)];
      if (s === R[4] && Math.abs(a[2] - b[2]) < 0.01 && Math.abs(a[2] - c[2]) < 0.01) dachy.push({ a, b, c, pole });
      const r = Math.round(role.getX(ids[j])) % 32;
      const rola = r === Math.round(role.getX(ids[j + 1])) % 32 && r === Math.round(role.getX(ids[j + 2])) % 32 ? r : -1;
      const detal = Math.abs(pole) < 2 || (obudowa && os !== 2 && Math.abs(pole) < 16);
      let kolor;
      const wysokosc = Math.max(a[2], b[2], c[2]) - Math.min(a[2], b[2], c[2]);
      if (s === spod) kolor = spodnia;
      else if (os !== 2 && wysokosc > 1.8 && (m.typ === 'wp' && Math.min(a[2], b[2], c[2]) > 5
        || m.typ === 'hz' && (rola === -1 || rola === 23 || rola === 4))) kolor = szklo;
      else if (rola === 2 && detal) kolor = grafit;
      else if (rola === 0 && detal) kolor = biel;
      else if (os !== 2 && [4, 5, 13, 22, 23].includes(rola) && Math.abs(pole) < (obudowa ? 50 : 12)) kolor = szklo;
      for (const p of [a, b, c]) wierzcholek(s, p, kolor);
    }
  }
  return dachy;
}

// Czworokąty CCW. Rzuty mają wspólne współrzędne na całej fasadzie i na wszystkich
// poziomach, więc przy zmianie poziomu okna, balkony i ogrody zostają w miejscu.
function zapisz(bryly, R, m, id, lod, g, H) {
  const budzet = TROJKATY[lod];
  const r = R[4];
  let j = (POCZATKI[lod] + budzet * id * 3) * 4;
  const koniec = j + budzet * 12;
  const wierzcholek = (s, p, kolor) => {
    const x = kolor?.x ?? s.x + Math.floor(s.bx + s.kx * p[s.u]);
    const y = kolor?.y ?? s.y + Math.floor(s.by + s.ky * p[s.v]);
    dane[j++] = p[0]; dane[j++] = p[1]; dane[j++] = p[2];
    dane[j++] = (s.os * BOK * BOK + y * BOK + x + 1) * s.znak;
  };
  const sciana = (s, a, b, c, d, kolor) => {
    for (const p of [a, b, c, a, c, d]) wierzcholek(R[s], p, kolor);
  };
  // Pojedyncze szyby w dużych kwartałach mogą zniknąć przy upraszczaniu.
  // Cofnięte ściany pod loggiami zamykają wnętrze nawet przy tych ubytkach.
  const rdzen = bryly.slice(0, 12).filter(p => p.c - p.a > 3 && p.d - p.b > 3
    && (p.c - p.a) / r.kx > 5 && (p.d - p.b) / r.ky > 5);
  const bloki = lod === 0 ? obrysDaleki(bryly, m, r) : lod === 2 ? rdzen : bryly.slice(0, Math.floor(budzet / 10));
  if (lod === 2) {
    const zagony = nasadzenia(H, r, m, id);
    const dachy = zBliska(g, R, m, budzet - (bloki.length + zagony.length) * 10, wierzcholek);
    zielenTarasow(zagony, dachy, r, m, sciana);
  }
  const wciecie = lod === 2 ? 1.35 : 0;
  for (const p of bloki) {
    const x = (p.a - r.bx) / r.kx + wciecie, y = (p.b - r.by) / r.ky + wciecie;
    const X = (p.c - r.bx) / r.kx - wciecie, Y = (p.d - r.by) / r.ky - wciecie;
    const z = lod === 2 ? (p.wysokoscDachu ?? p.z) - wciecie : p.z;
    // Galeria między wieżami jest zawieszona, zostaje prześwit nad podium.
    const most = m.typ === 'dw' && x < 0 && X > 0 && Y - y < 9 && z > 12;
    const dol = most ? z - 3.8 : 0;
    const a = [x, y, z], b = [X, y, z], c = [X, Y, z], d = [x, Y, z];
    if (!p.styk) {
      sciana(0, [X, y, dol], [X, Y, dol], c, b);
      sciana(1, [x, Y, dol], [x, y, dol], a, d);
    }
    sciana(2, [X, Y, dol], [x, Y, dol], d, c);
    sciana(3, [x, y, dol], [X, y, dol], b, a);
    sciana(4, a, b, c, d);
  }
  if (j > koniec) throw new Error(`${m.nazwa}: przekroczony budżet LOD`);
}

await MeshoptSimplifier.ready;
const loader = new GLTFLoader();
for (const [id, m] of katalog.entries()) {
  const glb = readFileSync(`${zrodlo}/${m.nazwa}.glb`);
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '');
  const lod0 = scene.getObjectByName('lod0');
  // Konwersja do osi Z w górę jak w budowleTn.js.
  scene.updateMatrixWorld(true);
  const g = lod0.geometry.applyMatrix4(lod0.matrixWorld).rotateX(Math.PI / 2);
  const barwa = barwy(g.attributes), R = rzuty(m, id);
  let H;
  for (const r of R) H = wypiecz(g, barwa, r);
  ogrody(H, R[4], m, id);
  const bryly = dopasuj(H, R[4], m.h);
  szczyt(bryly, g, R[4], m.h);
  const siatka = ['wp', 'zg', 'dw'].includes(m.typ) ? powloka(g, scene.getObjectByName('lod1')) : g;
  for (let l = 0; l < TROJKATY.length; l++) zapisz(bryly, R, m, id, l, siatka, H);
}
const plik = gzipSync(Buffer.concat([Buffer.from(dane.buffer), atlas]), { level: 9 });
writeFileSync(`${cel}/tn2.bin`, plik);
console.log(`${katalog.length} budowli, ${WIERZCHOLKI} wierzchołków, ${BOK}×${BOK} RGBA, ${plik.length} B w pliku.`);
