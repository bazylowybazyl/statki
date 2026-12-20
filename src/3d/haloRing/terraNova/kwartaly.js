// Każda komórka ma kilka przedziałów wielkości. Grupowanie raz w workerze
// pozwala wybierać LOD i przenosić do puli całe serie sąsiednich instancji.
import { poleCieni } from './cienie.js';

export const DOM = 8, GRUNT = 12;
export const ROZMIAR = [28, 54, 95, 155];
export const PROGI = [0.012, 0.022, 0.035, 0.052, 0.082, 0.14, 0.21, 0.31, 0.52, 0.78, 1.3, 1.9, 3.2];
export const DRZEWA = ROZMIAR.length + PROGI.length;
const ilePasm = DRZEWA + PROGI.length;

export function kwartaly({ L, W, katalog, sektory, dachy }) {
  const R = L / (2 * Math.PI);
  const K = Math.ceil(L / 525), N = Math.ceil(W / 525);
  const pola = new Array(K * N);
  const w = 8192, h = 448, mapa = new Uint8Array(w * h * 4);
  const cienie = poleCieni(L, W, dachy);
  const aurelia = sektory.find(p => p.name === 'AURELIA');
  const s0 = (aurelia.centerAngle + aurelia.span / 6) * R;
  const stat = { domy: 0, grunt: 0, drzewa: 0, aurelia: 0, modele: 0, bajtyCPU: 0 };
  const modele = new Set();

  function pole(s, t, pasmo, krok, z) {
    const i = Math.floor(s * K / L), j = Math.min(N - 1, Math.max(0, Math.floor(t * N / W)));
    const klucz = ((i % K + K) % K) * N + j;
    const a = pola[klucz] ??= { gora: 0, pasma: new Array(ilePasm) };
    a.gora = Math.max(a.gora, z);
    const p = a.pasma[pasmo] ??= { dane: new Float32Array(16 * krok), koniec: 0 };
    if (p.koniec === p.dane.length) {
      const nowy = new Float32Array(p.koniec * 2);
      nowy.set(p.dane);
      p.dane = nowy;
    }
    p.koniec += krok;
    return p;
  }

  // HLOD i AO. Ślady na mapie są rzutami prawdziwych działek, nie drugą siatką.
  // R dachy, G klasy tras, B wysokość zabudowy, A place i fundamenty.
  function rzut(s, t, kat, dl, gl, kanal, moc, wys = 0) {
    const c = Math.cos(kat), sn = Math.sin(kat), x = s * w / L - 0.5, y = t * h / W - 0.5;
    const a = dl / 2 + 16, b = gl / 2 + 14;
    const u = (a * Math.abs(c) + b * Math.abs(sn)) * w / L;
    const v = (a * Math.abs(sn) + b * Math.abs(c)) * h / W;
    for (let j = Math.max(0, Math.ceil(y - v)); j <= Math.min(h - 1, y + v); j++) {
      const dy = (j - y) * W / h;
      for (let i = Math.ceil(x - u); i <= x + u; i++) {
        const dx = (i - x) * L / w;
        const d = Math.min(a - Math.abs(dx * c + dy * sn), b - Math.abs(dy * c - dx * sn));
        if (d <= 0) continue;
        const k = 4 * (j * w + (i % w + w) % w);
        const pokrycie = Math.min(1, d / 18);
        mapa[k + kanal] = Math.max(mapa[k + kanal], moc * pokrycie);
        if (wys) mapa[k + 2] = Math.max(mapa[k + 2], Math.min(255, wys * pokrycie * 0.65));
      }
    }
  }

  function dom(o) {
    const { s, t, h, kat, model } = o, m = katalog[model];
    const bok = Math.max(m.dl, m.gl, m.h * 0.36);
    const pas = bok < 40 ? 0 : bok < 74 ? 1 : bok < 125 ? 2 : 3;
    const p = pole(s, t, pas, DOM, h + m.h), d = p.dane, k = p.koniec - DOM;
    d[k] = s; d[k + 1] = t; d[k + 2] = h; d[k + 3] = kat;
    d[k + 4] = model; d[k + 5] = m.h;
    d[k + 6] = o.strefa === 'handel' ? 1 : o.strefa === 'centrum' ? 0.7 : 0;
    d[k + 7] = bok;
    rzut(s, t, kat, m.dl, m.gl, 0, 155 + model % 7 * 16, m.h);
    cienie.dodaj(s, t, kat, m.dl, m.gl, m.h, dachy ? model : -1);
    stat.domy++;
    if (Math.abs(s - s0) < 5000) stat.aurelia++;
    modele.add(model);
  }

  function bryla(s, t, z, kat, dl, gl, wys, dz, typ, kolor, minPx, k1 = 0, k2 = 0, sylwetka = 0, podstawa = z) {
    const drzewo = typ === 1;
    const rodzaj = typ & 15;
    const prog = Math.max(1.7, minPx) / Math.max(dl, gl, wys, sylwetka, rodzaj === 15 ? 218 : 0);
    let pas = 0;
    while (pas + 1 < PROGI.length && PROGI[pas + 1] <= prog) pas++;
    const p = pole(s, t, (drzewo ? DRZEWA : ROZMIAR.length) + pas, GRUNT, z + wys + Math.abs(dz) / 2);
    const d = p.dane, k = p.koniec - GRUNT;
    d[k] = s; d[k + 1] = t; d[k + 2] = z; d[k + 3] = kat;
    d[k + 4] = dl; d[k + 5] = gl; d[k + 6] = wys; d[k + 7] = dz;
    d[k + 8] = typ; d[k + 9] = kolor; d[k + 10] = k1; d[k + 11] = k2;
    // Forum nie ma skosów jezdni. W tym polu przekazuje wysokość
    // kondygnacji względem placu, również przy przesunięciu placu przez K-7.
    if (rodzaj === 15) d[k + 10] = z - podstawa;
    if (rodzaj === 8 || (rodzaj >= 10 && rodzaj <= 14)) rzut(s, t, kat, dl, gl, 1, rodzaj === 8 || rodzaj >= 12 ? 255 : 140);
    else if (rodzaj === 2 || rodzaj === 3 || rodzaj === 9) rzut(s, t, kat, dl, gl, 3, 250);
    if (drzewo || rodzaj === 15) cienie.dodaj(s, t, kat, dl, gl, z + wys - podstawa);
    if (rodzaj === 8 || rodzaj === 13 || rodzaj === 14) cienie.dodaj(s, t, kat, dl, gl, rodzaj === 8 ? 29 : 14);
    if (drzewo) stat.drzewa++;
    else stat.grunt++;
  }

  function zamknij() {
    // Transfer do wątku obrazu jednym ciągłym buforem. Po stronie CPU
    // pozostają widoki na ten sam bufor, bez kolekcji obiektów dla domów.
    const indeks = new Uint32Array(pola.length * (ilePasm + 1));
    let n = 0;
    for (const p of pola) if (p) for (const b of p.pasma) if (b) n += b.koniec;
    const dane = new Float32Array(n);
    let k = 0;
    for (let i = 0; i < pola.length; i++) {
      const p = pola[i];
      if (!p) continue;
      const j = i * (ilePasm + 1);
      indeks[j] = Math.ceil(p.gora + 1);
      for (let q = 0; q < ilePasm; q++) {
        const b = p.pasma[q];
        if (!b) continue;
        dane.set(b.dane.subarray(0, b.koniec), k);
        k += b.koniec;
        indeks[j + 1 + q] = b.koniec;
      }
      pola[i] = null;
    }
    stat.bajtyCPU = dane.byteLength + indeks.byteLength;
    stat.modele = modele.size;
    return { K, N, L, W, w, h, mapa, indeks, dane, stat, ilePasm, cienie: cienie.wynik };
  }
  return { dom, bryla, zamknij };
}
