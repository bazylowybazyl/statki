// TAŚMA — hasła ciągów jako jedna tekstura pól odległości (moduł czysty). Rząd = jedna taśma zawijająca się w poziomie, więc ekran
// długości stu kilometrów czyta ją z samej współrzędnej w metrach, a z daleka mipmapy dają spokojną linię w średniej barwie planszy.
//   R — litery i skrzydła godła, G — akcent (tarcza godła, znacznik), oba 128 = krawędź; B — plansza porcelanowa; A — promienie wokół godła.
import { POLE_ZNAKU, STYLE_KROJU, odlegloscOdZnaku, przygotujZnak, ulozNapis } from './kroj.js';
import { FRAKCJE_PROPAGANDY } from '../../data/propaganda.js';
import { RZEDY_TASMY, TASMY_FRAKCJI } from '../../data/propagandaCiagi.js';

export const TASMA = Object.freeze({ W: 4096, rzad: 128, rzedow: 8, wersalik: 72, dol: 29 });
const Z = POLE_ZNAKU.zasieg, PI = Math.PI;

/** Godło Terra Novy: [odległość skrzydeł i promieni, odległość tarczy], wysokość godła 1, środek w 0 (ten sam znak co `godloTN` w telebimTSL.js). */
export function polaGodlaTN(x, y) {
  const px = Math.abs(x), r = Math.hypot(px, y), tarcza = Math.max(r - .19, .012 - Math.abs(r - .146)), sek = PI / 6, a = Math.atan2(px, y), nr = Math.floor(a / sek), k = (nr + .5) * sek, sk = Math.sin(k), ck = Math.cos(k);
  let d = 9; if (Math.abs(ck) >= .39) { const w = px * sk + y * ck, p = Math.abs(px * ck - y * sk); d = Math.max(p - .0155, .25 - w, w - (nr === 1 ? .41 : .35)); }
  for (let i = 0; i < 3; i++) { const x0 = (25 - 2 * i) / 100, b = (82 - 13 * i) / 100, h = (10 - 11 * i) / 100, t = Math.min(1, Math.max(0, (px - x0) / (b - x0))); d = Math.min(d, Math.max(h - y, (y - (h + .07 + t * .05)) * .99, x0 - px, (px - (b - .16)) * .6 - (y - h) * .8)); }
  return [d, tarcza];
}
/** Godło Marsa: zębaty sześciokąt i krąg w akcencie, młot jasny (jak `godloMars`). */
export function polaGodlaMars(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x), fr = (q) => q - Math.floor(q), k = Math.abs(fr(a / (PI / 3)) - .5) * PI / 3, hex = r * Math.cos(k), zab = Math.abs(fr(a / (PI / 9)) - .5) * 2 > .62 ? .032 : 0;
  const obw = Math.min(Math.max(hex - (.43 - zab), .335 - hex), Math.max(Math.abs(r - .225) - .022, y - .06)), px = Math.abs(x), pud = (cx, cy, w, h) => Math.max(Math.abs(px - cx) - w, Math.abs(y - cy) - h);
  return [Math.min(pud(0, -.05, .034, .21), pud(0, .185, .15, .062), Math.max(pud(.1, .185, .12, .1), px * .5 + Math.abs(y - .185) - .145)), obw];
}
const GODLA = { skrzydla: { f: polaGodlaTN, szer: 1.68 }, kuznia: { f: polaGodlaMars, szer: .92 } };

/**
 * Taśmy jednej frakcji → { dane: Uint8Array RGBA, W, H, hasla: { rząd: [{ x — środek 0…1, pol — pół szerokości 0…1, tlo }] } }.
 * `okret` — nazwa do `{okret}`; `tylko` — nazwy rzędów do policzenia (reszta zostaje w `dane` podanych w `na`).
 * Własna taśma (ekrany czół): `rzedy` — nazwy, `tabela` — hasła, `dlugosc` — ile pikseli rzędu [nazwa] zajmuje cały ekran. Taki rząd nie zawija się,
 * hasła stoją w równych odstępach, a jego środek wypada w połowie tekstury, więc każdy ekran i alarm mają środek w tym samym miejscu.
 * `pola` — [rząd]: [[od, do, lewy brzeg planszy?] w pikselach taśmy, …] dla ekranu, który dzielą wieże: każde hasło staje na środku swojego pola i samo się w nim mieści.
 */
export function zlozTasmy(frakcja, { okret = '', tylko = null, na = null, rzedy = RZEDY_TASMY, tabela = TASMY_FRAKCJI[frakcja], dlugosc = null, pola = null } = {}) {
  const f = FRAKCJE_PROPAGANDY[frakcja], T = tabela, rzedow = rzedy.length, { W, rzad: H, wersalik: C, dol } = TASMA, styl = STYLE_KROJU[f.haslo], G = GODLA[f.godlo];
  const dane = na?.dane || new Uint8Array(W * H * rzedow * 4), hasla = na?.hasla || {}, hG = 104, litery = new Map(), bajt = (v) => (v < 0 ? 0 : v > 1 ? 255 : Math.round(v * 255));
  const znak = (z) => { let q = litery.get(z); if (!q) litery.set(z, q = przygotujZnak(z, styl)); return q; };
  rzedy.forEach((nazwa, nr) => {
    if (tylko && !tylko.includes(nazwa)) return;
    let lista = (T[nazwa] || T.dom).map((h) => { const godlo = h.t[0] === '*', t = (godlo ? h.t.slice(1) : h.t).replace('{okret}', okret || f.nazwa).toLocaleUpperCase('pl'), u = ulozNapis(t, styl, .035); return { godlo, u, tlo: h.tlo, szer: u.szer * C + (godlo ? hG * G.szer + C * .55 : 0) }; });
    const D = dlugosc?.[nazwa] ?? W, x0 = (W - D) / 2;
    let suma = lista.reduce((a, h) => a + h.szer, 0); while (D === W && !dlugosc && suma + lista.length * 260 < W * .5) { lista = [...lista, ...lista.map((h) => ({ ...h }))]; suma *= 2; }
    const skala = Math.min(1, (D - lista.length * 170) / suma), odstep = (D - suma * skala) / lista.length, y0 = nr * H, wPolach = pola?.[nazwa]; let x = x0 + odstep / 2;
    for (const h of lista) { h.skala = skala; h.x0 = x; h.lewo = x - odstep / 2; h.prawo = x + h.szer * skala + odstep / 2; x += h.szer * skala + odstep; }
    if (wPolach) lista.forEach((h, i) => { const [a, b] = wPolach[i]; h.skala = Math.min(1, (b - a - 70) / h.szer); h.x0 = (a + b - h.szer * h.skala) / 2; h.lewo = i ? wPolach[i][2] ?? (wPolach[i - 1][1] + a) / 2 : x0; if (i) lista[i - 1].prawo = h.lewo; h.prawo = x0 + D; });
    for (const h of lista) h.srodek = h.x0 + h.szer * h.skala / 2;
    hasla[nazwa] = lista.map((h) => ({ x: h.srodek / W, pol: h.szer * h.skala / 2 / W, tlo: h.tlo }));
    // tło: porcelana między środkami przerw, ze skośną krawędzią; promienie od godła
    const konce = lista.map((h) => h.prawo), por = lista.map((h) => (h.tlo === 1 ? 1 : 0)), L = lista.length;
    for (let j = 0; j < H; j++) {
      const prz = (H - 1 - j - H / 2) * .55; if (dlugosc) { let k = 0, o = (y0 + j) * W * 4; for (let i = 0; i < W; i++, o += 4) { const q = i + prz; while (k < L - 1 && q >= konce[k]) k++; const a = k ? q - konce[k - 1] : 9, b = k < L - 1 ? konce[k] - q : 9, m = Math.min(a, b, 1); dane[o] = dane[o + 1] = dane[o + 3] = 0; dane[o + 2] = Math.round(255 * (por[k] * (m * .5 + .5) + (m < 1 ? por[k + (a < b ? -1 : 1)] : 0) * (.5 - m * .5))); } continue; }
      let q = ((prz % W) + W) % W, k = 0, o = (y0 + j) * W * 4; while (k < L - 1 && q >= konce[k]) k++;
      for (let i = 0; i < W; i++, o += 4) {
        const od = k ? konce[k - 1] : 0, a = q - od, b = konce[k] - q, m = a < b ? a : b; dane[o] = dane[o + 1] = dane[o + 3] = 0;
        dane[o + 2] = m >= 1 ? por[k] * 255 : Math.round((por[k] * (m * .5 + .5) + por[(k + (a < b ? L - 1 : 1)) % L] * (.5 - m * .5)) * 255);
        if (++q >= W) { q -= W; k = 0; } else if (q >= konce[k] && k < L - 1) k++;
      }
    }
    for (const h of lista) if (h.godlo) {
      const cx = h.x0 + hG * h.skala * G.szer / 2, i0 = Math.ceil(cx - 620), i1 = Math.floor(cx + 620);
      for (let j = 0; j < H; j++) for (let i = i0; i <= i1; i++) {
        const dx = i - cx, dy = H - 1 - j - H / 2, r = Math.sqrt(dx * dx + dy * dy); if (r > 619) continue; const qx = i + dy * .55, brzeg = Math.min(qx - h.lewo, h.prawo - qx); if (brzeg < 0) continue;
        const a = Math.atan2(dy, dx) * 24 / (2 * PI), t = Math.abs(a - Math.floor(a) - .5) * 2, wsp = (t - .5) * r * .13 + .5; if (wsp <= 0) continue;
        dane[((y0 + j) * W + ((i % W) + W) % W) * 4 + 3] = bajt((wsp > 1 ? 1 : wsp) * (1 - r / 620) ** 1.4 * Math.min(1, r / 60));
      }
    }
    const maluj = (a, b, dol_, gora, licz) => { for (let i = Math.floor(a); i <= Math.ceil(b); i++) for (let yy = Math.max(0, Math.floor(dol_)); yy < Math.min(H, Math.ceil(gora)); yy++) { const o = ((y0 + H - 1 - yy) * W + ((i % W) + W) % W) * 4; licz(i + .5, yy + .5, o); } };
    const wieksze = (o, d, pole) => { const v = bajt(.5 - d / pole); if (v > dane[o]) dane[o] = v; };
    for (const h of lista) {
      const c = C * h.skala, pole = 2 * Z * c, by = H / 2 - c / 2; let xt = h.x0;
      if (h.godlo) { const hg = hG * h.skala, cx = h.x0 + hg * G.szer / 2; maluj(cx - hg * G.szer / 2 - 14, cx + hg * G.szer / 2 + 14, H / 2 - hg * .56, H / 2 + hg * .56, (px, py, o) => { const [d, t] = G.f((px - cx) / hg, (py - H / 2) / hg); wieksze(o, d * hg, pole); const v = bajt(.5 - t * hg / pole); if (v > dane[o + 1]) dane[o + 1] = v; }); xt += hg * G.szer + c * .55; }
      for (const z of h.u.znaki) { const g = znak(z.z), a = xt + z.x * c; maluj(a - Z * c, a + (z.w + Z) * c, by - .36 * c, by + 1.38 * c, (px, py, o) => wieksze(o, odlegloscOdZnaku(g, (px - a) / c, (py - by) / c) * c, pole)); }
    }
  });
  return { dane, W, H: H * rzedow, hasla };
}
