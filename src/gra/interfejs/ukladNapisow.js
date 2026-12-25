// ============================================================
// NOWA GRA — UKŁAD NAPISÓW NAKŁADKI (moduł czysty): każdy napis klatki zajmuje prostokąt, następny szuka wolnego miejsca.
//
// Zgłoszenie użytkownika 2026-12-14: podpis celownika i podpis celu rysowały się jeden na drugim. Na starcie klatki zajęte są
// pas walki i panele (`strefy`), potem napisy idą w kolejności ważności: celownik, cel, skan X, ciała, groty.
// CICHA STREFA (`cicha: true` — tablica rozjazdu toru): podpis ciała, który by na nią wypadł, znika zamiast się przesuwać.
// Bez alokacji w klatce: bufory trwałe, wynik `umiesc` w jednym obiekcie.
// ============================================================
const NAJWIECEJ = 256;

export function utworzUkladNapisow() {
  const x0 = new Float64Array(NAJWIECEJ), y0 = new Float64Array(NAJWIECEJ), x1 = new Float64Array(NAJWIECEJ), y1 = new Float64Array(NAJWIECEJ), co = new Array(NAJWIECEJ).fill('');
  const bloki = [], pula = [], poz = { x: 0, y: 0 };
  let n = 0, W = 0, H = 0, strefy = null;
  const U = {
    pominietych: 0,
    get ile() { return n; },
    zacznij(w, h, strefyKlatki) {
      W = w; H = h; n = 0; U.pominietych = 0; strefy = strefyKlatki || null;
      if (strefy) for (let i = 0; i < strefy.length; i++) { const r = strefy[i]; if (r && r.x1 > r.x0) U.zajmij(r.x0, r.y0, r.x1, r.y1, '▭ panel'); }
    },
    zajmij(a, b, c, d, txt = '') { if (n >= NAJWIECEJ) return; x0[n] = a; y0[n] = b; x1[n] = c; y1[n] = d; co[n] = txt; n++; },
    /** Prostokąt wolny od napisów i paneli tej klatki? */
    wolne(a, b, c, d) { for (let k = 0; k < n; k++) if (a < x1[k] && c > x0[k] && b < y1[k] && d > y0[k]) return false; return true; },
    /** Ile pikseli kwadratowych prostokąta jest już zajęte (koszt miejsca). */
    zajete(a, b, c, d) {
      let s = 0;
      for (let k = 0; k < n; k++) { const w = Math.min(c, x1[k]) - Math.max(a, x0[k]), h = Math.min(d, y1[k]) - Math.max(b, y0[k]); if (w > 0 && h > 0) s += w * h; }
      return s;
    },
    wCichej(a, b, c, d) {
      if (strefy) for (let i = 0; i < strefy.length; i++) { const r = strefy[i]; if (r && r.cicha && a < r.x1 && c > r.x0 && b < r.y1 && d > r.y0) return true; }
      return false;
    },
    /**
     * Miejsce na napis w × h [px] zaczepiony w (x, y — środek w pionie) z wyrównaniem `wyr`. Przy zajętym miejscu przesuwa się
     * o wiersz w kierunku `kier` (+1 w dół, −1 w górę) najwyżej `krokow` razy, potem w stronę przeciwną. `pam` ({ k }) — wiersz
     * z poprzedniej klatki, sprawdzany najpierw, więc napis nie skacze. → { x — lewy brzeg, y — środek } albo null.
     */
    umiesc(w, h, x, y, wyr, kier, krokow, pam = null, txt = '') {
      let a = wyr === 'left' ? x : wyr === 'right' ? x - w : x - w / 2;
      if (a + w > W - 6) a = W - 6 - w;
      if (a < 6) a = 6;
      if (U.wCichej(a, y - h / 2, a + w, y + h / 2)) { U.pominietych++; return null; }
      const wstecz = krokow > 0 ? krokow + 3 : 0, ile = krokow + 1 + wstecz;
      for (let i = -1; i < ile; i++) {
        let k;
        if (i < 0) { if (!pam || pam.k === 0 || pam.k > krokow || pam.k < -wstecz) continue; k = pam.k; } else k = i <= krokow ? i : krokow - i;
        if (i >= 0 && pam && k === pam.k && pam.k !== 0) continue;
        let b = y + kier * k * (h + 1) - h / 2;
        if (b < 6) b = 6;
        if (b + h > H - 6) b = H - 6 - h;
        if (!U.wolne(a, b, a + w, b + h)) continue;
        U.zajmij(a, b, a + w, b + h, txt);
        if (pam) pam.k = k;
        poz.x = a; poz.y = b + h / 2;
        return poz;
      }
      U.pominietych++;
      return null;
    },
    /** Zajęte prostokąty dla nakładki skanu (pula obiektów). */
    bloki() {
      bloki.length = 0;
      for (let i = 0; i < n; i++) { const r = pula[i] || (pula[i] = { x0: 0, y0: 0, x1: 0, y1: 0 }); r.x0 = x0[i]; r.y0 = y0[i]; r.x1 = x1[i]; r.y1 = y1[i]; bloki.push(r); }
      return bloki;
    },
    /** Kopia prostokątów ostatniej klatki (narzędzia). */
    lista() { const out = []; for (let i = 0; i < n; i++) out.push({ x0: +x0[i].toFixed(1), y0: +y0[i].toFixed(1), x1: +x1[i].toFixed(1), y1: +y1[i].toFixed(1), txt: co[i] }); return out; }
  };
  return U;
}
