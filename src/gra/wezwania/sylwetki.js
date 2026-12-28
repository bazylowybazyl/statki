// ============================================================
// NOWA GRA — SYLWETKI OKRĘTÓW REZERWY: nazwy, obrazy na karty i hologramy na pole walki (`assets/interfejs/pole/<klucz>-<00…11>.webp`).
//
// Obraz `i` pokazuje okręt z kursem i · 30° od prawej strony ekranu, przeciwnie do zegara, z kamery pochylonej 50° od pionu: rysunek rozciąga go w pionie do
// kąta kamery gry. Hologram to ta sama sylwetka w zieleni swoich, z poziomymi liniami, wypiekana przy pierwszym użyciu.
// ============================================================

/** Klucz modelu → krótka nazwa, klasa, szerokość kadru obrazu [m] i czasownik do komunikatu. */
export const OPIS = Object.freeze({
  'pancernik-tn': Object.freeze({ nazwa: 'Pancernik TN', klasa: 'pancernik', szer: 796, dolaczyl: 'dołączył' }),
  'niszczyciel-tn': Object.freeze({ nazwa: 'Niszczyciel TN', klasa: 'niszczyciel', szer: 364, dolaczyl: 'dołączył' }),
  'fregata-tn': Object.freeze({ nazwa: 'Velox', klasa: 'fregata', szer: 186, dolaczyl: 'dołączył' }),
  bellator: Object.freeze({ nazwa: 'Bellator', klasa: 'pancernik', szer: 694, dolaczyl: 'dołączył' }),
  hasta: Object.freeze({ nazwa: 'Hasta', klasa: 'niszczyciel', szer: 279, dolaczyl: 'dołączyła' }),
  custos: Object.freeze({ nazwa: 'Custos', klasa: 'fregata', szer: 172, dolaczyl: 'dołączył' }),
  'pancernik-mars': Object.freeze({ nazwa: 'Pancernik Marsa', klasa: 'pancernik', szer: 825, dolaczyl: 'dołączył' }),
  'niszczyciel-mars': Object.freeze({ nazwa: 'M-07', klasa: 'niszczyciel', szer: 359, dolaczyl: 'dołączył' }),
  'fregata-mars': Object.freeze({ nazwa: 'M-14', klasa: 'fregata', szer: 179, dolaczyl: 'dołączyła' })
});

const KROK = Math.PI / 6, W = 640, H = 480, KAT_ZDJEC = Math.cos(50 * Math.PI / 180), W_PAMIECI = 16;
const obrazki = new Map(), hologramy = new Map();

export const adresSylwetki = (klucz, i = 1) => { const plik = `${klucz}-${String(i).padStart(2, '0')}`; return new URL(`../../../assets/interfejs/pole/${plik}.webp`, import.meta.url).href; };
function sylwetka(klucz, i) {
  const k = `${klucz}-${i}`; let im = obrazki.get(k);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = adresSylwetki(klucz, i); obrazki.set(k, im); }
  return im;
}
/** Obrazy wszystkich kursów z góry: pierwsza zapowiedź nie czeka na sieć. */
export function wczytajSylwetki(klucze) { for (const k of klucze) for (let i = 0; i < 12; i++) sylwetka(k, i); }

const OBWOD = [[-3, 0], [3, 0], [0, -3], [0, 3]]; let maska = null;
const nowaKanwa = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
function hologram(klucz, i, im) {
  const k = `${klucz}-${i}`, jest = hologramy.get(k); if (jest) return jest;
  const c = nowaKanwa(), g = c.getContext('2d'); maska ??= nowaKanwa(); const m = maska.getContext('2d'); m.clearRect(0, 0, W, H);
  for (const [x, y] of OBWOD) { g.drawImage(im, x, y); m.drawImage(im, x, y); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#9dffd0'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-atop'; g.filter = 'grayscale(1) brightness(1.5) contrast(1.15)'; g.drawImage(im, 0, 0); g.filter = 'none';
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#4ff0a0'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.36)'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2.4);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(maska, 0, 0);
  if (hologramy.size >= W_PAMIECI) hologramy.delete(hologramy.keys().next().value);
  hologramy.set(k, c);
  return c;
}

/** Hologram okrętu w punkcie ekranu (x, y): `kurs` [rad] od prawej strony ekranu, `s` — px na metr, `sc` — ściśnięcie płaszczyzny (cosinus pochylenia kamery). */
export function rysujHologram(g, klucz, kurs, x, y, s, sc, alfa) {
  const n = Math.round(kurs / KROK), i = ((n % 12) + 12) % 12, im = sylwetka(klucz, i); if (!im.complete || !im.naturalWidth) return;
  const w = OPIS[klucz].szer * s, h = w * 0.75 * Math.max(0.4, Math.min(1.55, sc / KAT_ZDJEC));
  g.save(); g.translate(x, y); g.rotate(-(kurs - n * KROK) * 0.8); g.globalAlpha *= alfa * 0.92; g.imageSmoothingQuality = 'high';
  g.drawImage(hologram(klucz, i, im), -w / 2, -h / 2, w, h); g.restore();
}
