// ROZJAZDY TORU W GRZE: wybór kierunku na zwrotnicy, znak przed nią i ruch iglicy. Stan jazdy to migawka `fiz.torStan`, tu jest tylko to, co widzi
// i naciska gracz. Logika (`krokRozjazdu`, `opisRozjazdu`) jest czysta, DOM ma `utworzZnak`.
//
// Bez wyboru platforma z miasta A jedzie do Palma Nova ('zjazd'). E przełącza na pętlę powrotną ('prosto', obwód) i z powrotem, od startu aż do chwili,
// w której iglica musi już stać.
import { S_OBWODU, S_POWROTU, naObwodzie, naPowrocie } from '../../game/tor21/trasa21.js';
import { LUKI } from '../../game/tor21/obwod21.js';
import { pilnujStrefy } from './strefyToru.js';

export const PRZELACZNIK_ROZJAZDOW = Object.freeze({
  id: 'torRozjazdy', nazwa: 'Rozjazdy i dodatkowe pasy toru', krotko: 'rozjazdy', tryb: 'przeladuj', domyslna: 'wlaczone',
  opis: 'Tor szybkiego ruchu: pasy od strony planety z wielkim pasem z naprzeciwka i zwrotnica przed Palma Nova. Platforma jedzie do Palma Nova, a E zawraca ją: zakręt na burcie nad planetą i z powrotem do miasta, z którego jedziesz.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wlaczone', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' })])
});

export const ROZJAZD = Object.freeze({
  znak: 11,            // [s] przed zwrotnicą pojawia się znak
  blokada: 2.9,        // [s] tyle przed zwrotnicą kierunek jest już ustalony: iglica musi zdążyć
  blokadaDroga: 9000,  // [m] to samo przy małej prędkości
  ruch: 2.3,           // [s] podnoszenie i opuszczanie iglicy
  napor: 14000,        // [m/s²] najmocniejszy napęd przed zwrotnicą: z postoju platforma dojeżdża szybciej, niż wynika z prędkości
  poRozjezdzie: 1.6    // [s] znak zostaje jeszcze chwilę
});

export function utworzStanRozjazdu() { return { iglica: 0, ruch: 0, most: 0, ruchMostu: 0, wybor: 'zjazd', klawisz: false, zlecony: null, doZnaku: Infinity, zostalo: Infinity, widac: 0, po: 0, zablokowany: false, czekaj: false }; }
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Krok raz na klatkę: `st` — migawka toru, `klawisz` — czy gracz trzyma klawisz zmiany kierunku. Zwraca kierunek do zlecenia rdzeniowi ('zjazd' | 'prosto')
 * albo null. Zmiana kierunku działa od pierwszej chwili na platformie; po blokadzie klawisz już nic nie robi.
 */
export function krokRozjazdu(Q, st, trasa, dt, klawisz) {
  const wcisniety = klawisz && !Q.klawisz; Q.klawisz = klawisz;
  if (!trasa.obwod) return null;
  // most powrotu podnosi się, gdy platforma rusza z miasta B, 280 km przed nim, a chowa się dopiero za nią
  { const k = dt / ROZJAZD.ruch, cel = st?.trzyma && naPowrocie(st.s) ? 1 : 0; Q.ruchMostu += Math.max(-k, Math.min(k, cel - Q.ruchMostu)); Q.most = gladko(Q.ruchMostu); }
  if (!st?.trzyma) { Q.czekaj = false; Q.zostalo = Infinity; Q.zlecony = null; Q.wybor = 'zjazd'; Q.widac = Math.max(0, Q.widac - dt * 4); return krokIglicy(Q, 0, dt); }
  Q.wybor = st.wybor ?? 'zjazd'; if (Q.zlecony === Q.wybor) Q.zlecony = null;
  const przed = !naObwodzie(st.s) && st.s < trasa.sRozjazdu, droga = trasa.sRozjazdu - st.s;
  // czas z prędkości, z jaką platforma tam dojedzie: przed zwrotnicą hamuje, więc zwykłe dzielenie zaniżałoby go o jedną trzecią
  Q.zostalo = przed ? droga / Math.max(400, (st.v + Math.min(st.v, trasa.limit(trasa.sRozjazdu - 1))) / 2) : Infinity;
  // najwcześniejszy możliwy dojazd: pełny napęd od tej prędkości, ale nie szybciej, niż wolno
  const a = ROZJAZD.napor, dojazd = przed ? Math.max(droga / Math.max(1000, trasa.limit(st.s)), (Math.sqrt(st.v * st.v + 2 * a * droga) - st.v) / a) : 0;
  Q.zablokowany = !przed || st.v > 0 && (Math.min(Q.zostalo, dojazd) < ROZJAZD.blokada || droga < ROZJAZD.blokadaDroga);      // na postoju wolno wybierać: platforma ruszy dopiero, gdy iglica stanie (`czekaj`)
  let rozkaz = null; if (wcisniety && przed && !Q.zablokowany) rozkaz = Q.zlecony = (Q.zlecony ?? Q.wybor) === 'zjazd' ? 'prosto' : 'zjazd';
  Q.po = przed ? 0 : Q.po + dt; const pokaz = przed ? Q.zostalo < ROZJAZD.znak && st.v > 1000 : Q.po < ROZJAZD.poRozjezdzie && Q.widac > 0;
  Q.widac = Math.min(1, Math.max(0, Q.widac + (pokaz ? dt * 3 : -dt * 2.5)));
  // za zwrotnicą nie rusza się pod platformą: na obwodzie stoi podniesiona, w drodze do miasta leży
  const cel = naObwodzie(st.s) || przed && (Q.zlecony ?? Q.wybor) !== 'zjazd' ? 1 : 0;
  krokIglicy(Q, cel, dt); Q.czekaj = przed && st.v === 0 && droga < 60000 && Q.ruch !== cel;
  return rozkaz;
}
function krokIglicy(Q, cel, dt) { const k = dt / ROZJAZD.ruch; Q.ruch += Math.max(-k, Math.min(k, cel - Q.ruch)); Q.iglica = gladko(Q.ruch); return null; }

/** Nazwa miejsca na obwodzie do napisu przejazdu. */
export function nazwaObwodu(trasa, s) {
  const O = trasa.obwod, u = s - S_OBWODU;
  return u < LUKI.wejscie / 2 ? 'ROZJAZD' : u < O.uProstuje + LUKI.przejscie / 2 ? 'WIRAŻ NAD PLANETĄ' : u < O.uPowrotu ? 'POWRÓT NA RING' : u < O.uZjazdu ? 'PAS POWROTNY' : 'ZJAZD DO MIASTA A';
}

/** Nazwa miejsca na drodze z miasta B; za mostem ta sama co na obwodzie. */
export function nazwaPowrotu(trasa, s) {
  const w = s - S_POWROTU, P = trasa.powrot;
  return w < 600 ? 'KORONA MIASTA B' : w < trasa.sKorony - trasa.sRampy ? 'RAMPA POD MIASTO' : w < trasa.sKorony - trasa.sB ? 'TUNEL' : w < P.wPasa ? 'MOST NA PAS POWROTNY' : 'PAS POWROTNY';
}

/** Treść znaku: { widac, zjazd, sekundy, uwaga }. */
export function opisRozjazdu(Q, wy) {
  wy.widac = Q.widac; wy.zjazd = (Q.zlecony ?? Q.wybor) === 'zjazd'; wy.sekundy = Number.isFinite(Q.zostalo) ? Math.max(0, Math.ceil(Q.zostalo)) : 0;
  wy.uwaga = Q.zablokowany ? (wy.zjazd ? 'jedziesz do Palma Nova' : 'wracasz do miasta') : wy.zjazd ? 'E  zawróć do miasta' : 'E  jedź do Palma Nova';
  return wy;
}

/** Znak jak tablica nad autostradą: dwie płyty, wybrana świeci. */
export function utworzZnak(doc) {
  const el = doc.createElement('div'); el.id = 'tor-rozjazd';
  const strzalka = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  el.innerHTML = `<style>#tor-rozjazd{position:fixed;left:50%;top:12.5vh;transform:translateX(-50%);z-index:20;pointer-events:none;opacity:0;font:600 clamp(14px,1.7vh,25px) ui-sans-serif,"Segoe UI",sans-serif;letter-spacing:.05em;color:#eef4f7;text-align:center}
#tor-rozjazd .plyty{display:flex;gap:.5em}#tor-rozjazd .plyta{display:flex;align-items:center;gap:.7em;min-width:15em;padding:.55em 1em .55em .8em;background:#0b1a2ee6;border:2px solid #dfe9ee55;border-radius:.35em;color:#a9bac4;text-align:left}
#tor-rozjazd .plyta svg{width:2.1em;height:2.1em;flex:none}#tor-rozjazd .plyta small{display:block;font-weight:500;font-size:.72em;letter-spacing:.02em;color:#8fa3ae;margin-top:.15em}
#tor-rozjazd .plyta.wybrana{background:#0f3358f2;border-color:#f3f8fa;color:#fff;box-shadow:0 0 1.2em #37c3ff55}#tor-rozjazd .plyta.wybrana svg{color:#ffc861}#tor-rozjazd .plyta.wybrana small{color:#cfe3ec}
#tor-rozjazd .pod{display:inline-block;margin-top:.5em;padding:.28em .9em;border-radius:.35em;background:#0b1a2ecc;font-size:.86em;font-weight:500;letter-spacing:.03em;text-shadow:0 0 3px #000,0 1px 2px #000,0 0 10px #000a}#tor-rozjazd b{font-variant-numeric:tabular-nums;color:#ffc861}body.bez-hud #tor-rozjazd{display:none}</style>
<div class="plyty"><div class="plyta" data-k="zjazd">${strzalka('M24 42V8M12 20 24 8l12 12')}<span>PALMA NOVA<small>jedziesz dalej, prosto</small></span></div><div class="plyta" data-k="prosto">${strzalka('M12 42V26c0-8 5-12 12-12h14M28 4l11 10-11 10')}<span>POWRÓT<small>do miasta, z którego jedziesz</small></span></div></div><div class="pod"><b></b><span class="uwaga"></span></div>`;
  doc.body.appendChild(el);
  const zjazd = el.querySelector('[data-k=zjazd]'), prosto = el.querySelector('[data-k=prosto]'), czas = el.querySelector('b'), uwaga = el.querySelector('.uwaga'); let bylo = '';
  return { el, pokaz(w) {
    const klucz = `${Math.round(w.widac * 20)}|${w.zjazd}|${w.sekundy}|${w.uwaga}`; if (klucz === bylo) return; bylo = klucz;
    el.hidden = !(w.widac > 0); el.style.opacity = w.widac.toFixed(2); zjazd.classList.toggle('wybrana', w.zjazd); prosto.classList.toggle('wybrana', !w.zjazd); czas.textContent = w.sekundy ? `${w.sekundy} s` : ''; uwaga.textContent = `${w.sekundy ? '   ' : ''}${w.uwaga}`;
  } };
}

/** Klej dla `modul.js`: rejestruje przełączniki i oddaje obiekt z krokiem i klatką. `rozkaz(kierunek)` wysyła wybór do rdzenia, `strefa` to miejsce znaku na ekranie. */
export function rozjazdyWlaczone(R) {
  if (R?.dodaj && !R.ma?.(PRZELACZNIK_ROZJAZDOW.id)) R.dodaj({ ...PRZELACZNIK_ROZJAZDOW });
  return !R?.ma?.(PRZELACZNIK_ROZJAZDOW.id) || R.wartosc(PRZELACZNIK_ROZJAZDOW.id) !== 'wylaczone';
}
export function utworzRozjazd(trasa, rozkaz, strefa = null) {
  const Q = utworzStanRozjazdu(), wy = { widac: 0, zjazd: false, sekundy: 0, uwaga: '' }; let znak = null;
  return { stan: Q,
    /** Pierwszeństwo na torze z zamówionej platformy: ma je każdy okręt wojskowy (`prawoPrzejazdu`). */
    priorytet: (st) => st?.priorytet ?? true,
    /** Czy E zmieni jeszcze kierunek (pyta się o to z okrętem na platformie). */
    zmienny: () => !!trasa.obwod && !Q.zablokowany,
    krok(st, dt, klawisz) { const w = krokRozjazdu(Q, st, trasa, dt, klawisz); if (w) rozkaz(w); },
    klatka(obraz) { if (!trasa.obwod) return; obraz.iglica(Q.iglica); obraz.iglicaMostu(Q.most); if (typeof document === 'undefined') return; if (Q.widac > 0 && !znak) { znak = utworzZnak(document); if (strefa) pilnujStrefy(strefa, znak.el); } znak?.pokaz(opisRozjazdu(Q, wy)); } };
}
