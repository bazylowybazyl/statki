// ============================================================
// NOWA GRA — WSPÓLNY ARKUSZ EKRANÓW (mapa układu, wezwania, uzbrojenie): pismo, skala, guziki. Każdy ekran to `<section>` na
// całym oknie z klasą `ekr` i własną nazwą; `utworzSekcje` daje ją z arkuszem w barwach okrętu i pilnuje skali.
//
// SKALA: wszystkie wymiary w `calc(N*var(--u))` — jednostkach projektu (ekran ma 1080 na wysokość, układ 1900 na szerokość);
// `--mx` — margines boczny na bardzo szerokim ekranie. Barwy pisane kolorami Marsa (`barwy.js`), zamienia je `przebarw`.
// ============================================================
import { biezaceBarwy, przebarw } from './barwy.js';
import { K, ustawEkran, utworzEkran } from './rysik.js';

/** Wymiar w jednostkach projektu. */
export const U = (v) => `calc(${v}*var(--u))`;
/** Równoległobok wysokości h [jednostki]: góra przesunięta w prawo; `lustro` — w lewo. */
export const ciecie = (h) => `clip-path:polygon(${U(h * K)} 0,100% 0,calc(100% - ${U(h * K)}) 100%,0 100%)`;
export const lustro = (h) => `clip-path:polygon(0 0,calc(100% - ${U(h * K)}) 0,100% 100%,${U(h * K)} 100%)`;

const BAZA = `
.ekr{position:fixed;inset:0;z-index:35;font-family:Bahnschrift,"Arial Narrow",sans-serif;font-stretch:75%;font-size:${U(16)};color:#fff0e6;user-select:none;-webkit-user-select:none}
.ekr[hidden]{display:none}.ekr>canvas{position:absolute;left:0;top:0;pointer-events:none}
.ekr button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;outline:none}
.ekr .kroj{display:inline-block}
.ekr .wielki{position:relative;display:block;height:${U(96)};width:100%;clip-path:polygon(${U(28.8)} 0,100% 0,calc(100% - ${U(28.8)}) 100%,0 100%);background:linear-gradient(#ff952f,#ee5c0c);color:#160408;transition:filter .16s}
.ekr .wielki:hover{filter:brightness(1.12)}.ekr .wielki:active{filter:brightness(.9)}
.ekr .wielki .w{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 ${U(52)} 0 ${U(56)}}
.ekr .wielki .n{font-size:${U(40)};line-height:1}.ekr .wielki .k{font-size:${U(18)};font-weight:600;background:#160408;color:#ffb55e;padding:${U(5)} ${U(18)};clip-path:polygon(${U(9.6)} 0,100% 0,calc(100% - ${U(9.6)}) 100%,0 100%)}
.ekr .wielki.trwa{background:#ff7d1f;color:#fff0e6}.ekr .wielki.trwa::before{content:"";position:absolute;inset:${U(3)} ${U(3.4)};background:linear-gradient(#3a0a15,#1c060b);clip-path:polygon(${U(27)} 0,100% 0,calc(100% - ${U(27)}) 100%,0 100%)}.ekr .wielki.trwa .k{background:#ff7d1f;color:#160408}
.ekr .wielki[disabled]{background:#2a0810;color:#8d6a63;cursor:default;filter:none}.ekr .wielki[disabled] .k{color:#8d6a63}
.ekr .segm{height:${U(34)};padding:0 ${U(20)};margin-left:${U(-6)};background:#4a0b18;color:#fff0e6;font-size:${U(17)};font-weight:600;white-space:nowrap;${ciecie(34)};transition:background .16s,filter .16s}.ekr .segm:hover{filter:brightness(1.4)}.ekr .segm[aria-pressed=true]{background:#ff7d1f;color:#160408;filter:none}
`;

/**
 * Sekcja ekranu: { el, ekran (W, H, u, x0, x1, s — `rysik.js`), pokaz(wl), rozmiar() }. `css` — arkusz ekranu w barwach wzorca. Barwy i skala
 * odświeżają się przy pokazaniu i zmianie okna; `naRozmiar(ekran)` — po każdej zmianie. Guziki nie biorą fokusu: klawisze zostają grze.
 */
export function utworzSekcje(nazwa, css, naRozmiar = null) {
  const el = document.createElement('section'), st = document.createElement('style'), ekran = utworzEkran(); let barwy = '';
  el.className = `ekr ${nazwa}`; el.hidden = true; document.head.appendChild(st); document.body.appendChild(el);
  el.addEventListener('mousedown', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  const O = {
    el, ekran,
    rozmiar() {
      ustawEkran(ekran, innerWidth, innerHeight, devicePixelRatio || 1);
      el.style.setProperty('--u', `${ekran.s}px`); el.style.setProperty('--mx', `${Math.max(0, ekran.x0 * 0.42)}px`);
      if (barwy !== biezaceBarwy()) { barwy = biezaceBarwy(); st.textContent = przebarw(BAZA + css); }
      naRozmiar?.(ekran);
    },
    pokaz(wl) { if (wl) O.rozmiar(); el.hidden = !wl; }
  };
  window.addEventListener('resize', () => { if (!el.hidden) O.rozmiar(); });
  return O;
}
