// ROZJAZDY TORU W GRZE: wybór kierunku na zwrotnicy, znak przed nią i ruch iglicy. Stan jazdy to migawka `fiz.torStan`, tu jest tylko to, co widzi
// i naciska gracz. Logika (`krokRozjazdu`, `opisRozjazdu`) jest czysta, DOM ma `utworzZnak`.
//
// Bez wyboru platforma z miasta A jedzie do Palma Nova ('zjazd'). E przełącza na pętlę powrotną ('prosto', obwód) i z powrotem, od startu aż do chwili,
// w której iglica musi już stać.
//
// SIEĆ KOLEI (`trasa.siec`): zwrotnice i ich wyjścia podaje `siec21.js`, a kierunek na początek jazdy wynika z celu wybranego na stacji. Są dwie: `rozjazd` przed Palma Nova i `port` na pasie
// powrotnym. Znak pokazuje tylko wyjścia jawne. Trzy ruchome części miasta A liczą się tu dla obrazu: iglice mostu do portu, iglica zejścia spod Bramy i klapa jej kolejki.
import { MOST_POWROTU, S_OBWODU, S_POWROTU, naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { wyjsciaJawne } from '../../game/tor21/siec21.js';
import { LUKI } from '../../game/tor21/obwod21.js';
import { pilnujStrefy } from './strefyToru.js';

export const PRZELACZNIK_ROZJAZDOW = Object.freeze({
  id: 'torRozjazdy', nazwa: 'Rozjazdy i dodatkowe pasy toru', krotko: 'rozjazdy', tryb: 'przeladuj', domyslna: 'wlaczone',
  opis: 'Tor szybkiego ruchu: pasy od strony planety z wielkim pasem z naprzeciwka, zwrotnica przed Palma Nova z obwodem na burcie, a w mieście mieszkalnym kolej na lewym pokładzie, tunel pod miastem i powrót do portu. Wyłączone: zostaje sam tor od Bramy do Palma Nova.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wlaczone', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' })])
});

export const ROZJAZD = Object.freeze({
  znak: 11,            // [s] przed zwrotnicą pojawia się znak
  blokada: 2.9,        // [s] tyle przed zwrotnicą kierunek jest już ustalony: iglica musi zdążyć
  blokadaDroga: 9000,  // [m] to samo przy małej prędkości
  ruch: 2.3,           // [s] podnoszenie i opuszczanie iglicy
  napor: 14000,        // [m/s²] najmocniejszy napęd przed zwrotnicą: z postoju platforma dojeżdża szybciej, niż wynika z prędkości
  poRozjezdzie: 1.6,   // [s] znak zostaje jeszcze chwilę
  ruchA: 3, za: 6000   // [s] ruch iglicy zejścia i klapy przy Bramie; [m] tyle za iglicą musi być platforma, zanim ta się ruszy
});

export function utworzStanRozjazdu() {
  return { iglica: 0, ruch: 0, most: 0, ruchMostu: 0, wybor: 'zjazd', klawisz: false, zlecony: null, doZnaku: Infinity, zostalo: Infinity, widac: 0, po: 0, zablokowany: false, czekaj: false,
    zwrotnice: null, id: 'rozjazd', mostPortu: 0, zejscie: 1, klapa: 1, _mostPortu: 0, _zejscie: 1, _klapa: 1, _droga: 0, _v: 0 };
}
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), dojdz = (x, cel, krok) => x + Math.max(-krok, Math.min(krok, cel - x));

/** Wyjścia zwrotnicy `id` na znaku: lewa płyta to jazda prosto, prawa to skręt. `wybor` — kierunek dla rdzenia, `jedz` i `juz` — podpis, gdy można jeszcze zmienić i gdy już nie. */
export const PLYTY = Object.freeze({
  rozjazd: Object.freeze([Object.freeze({ wybor: 'zjazd', nazwa: 'PALMA NOVA', opis: 'jedziesz dalej, prosto', jedz: 'E  jedź do Palma Nova', juz: 'jedziesz do Palma Nova' }), Object.freeze({ wybor: 'prosto', nazwa: 'POWRÓT', opis: 'do miasta, z którego jedziesz', jedz: 'E  zawróć do miasta', juz: 'wracasz do miasta' })]),
  port: Object.freeze([Object.freeze({ wybor: 'prosto', nazwa: 'BRAMA', opis: 'dalej pasem, przed miasto', jedz: 'E  dalej, przed Bramę', juz: 'jedziesz przed Bramę' }), Object.freeze({ wybor: 'port', nazwa: 'PORT R01', opis: 'pod miasto, do kanału', jedz: 'E  zjazd do portu', juz: 'zjeżdżasz do portu' })])
});

/** Części toru, które ustępują graczowi jadącemu pod miastem A, i iglice mostu do portu: Q.mostPortu, Q.zejscie, Q.klapa (0…1). Podniesiona iglica zejścia prowadzi ze stacji przy Bramie. */
function ruchPodMiastem(Q, st, trasa, dt) {
  const T = trasa, S = T.siec, nr = st?.trzyma ? nrDrogi(st.s) : -1, jedzie = nr >= 0 && st.v > 0, krok = dt / ROZJAZD.ruchA; if (!S) return;
  const s = nr >= 0 ? T.sRingu(st.s) : 0, K = T.o.krok, u = nr === S.powrot.nr ? st.s - S.powrot.s0 : 0, zPokladu = nr >= 10 || nr === S.glowny.nr;
  const most = (nr === 1 || nr === 2) && st.wyjscie !== 'prosto' || nr === S.powrot.nr && u < MOST_POWROTU.koniec + ROZJAZD.za;
  // zejście spod Bramy zajmuje przęsła 180…191: opuszczone, dopóki platforma z tunelu nie minie go w swoją stronę
  const wTunelu = zPokladu && jedzie || nr === 0 && Q._zejscie < 1 && s < 192 * K + ROZJAZD.za || nr === S.powrot.nr && s > 180 * K - ROZJAZD.za || nr === 1 && most && st.s - S_OBWODU > S.port.u - 4e5;
  Q._mostPortu = dojdz(Q._mostPortu, most ? 1 : 0, dt / ROZJAZD.ruch); Q._zejscie = dojdz(Q._zejscie, wTunelu ? 0 : 1, krok); Q._klapa = dojdz(Q._klapa, nr >= 3 && jedzie || nr === 1 && wTunelu ? 0 : 1, krok);
  Q.mostPortu = gladko(Q._mostPortu); Q.zejscie = gladko(Q._zejscie); Q.klapa = gladko(Q._klapa);
}
/** Zwrotnica sieci przed platformą → Q._droga [m], Q._v — prędkość na niej, Q.id. Bez alokacji. */
function zwrotnicaSieci(Q, st, T) {
  const L = Q.zwrotnice ??= T.siec.zwrotnice.filter((z) => PLYTY[z.id] && wyjsciaJawne(z).length > 1), nr = nrDrogi(st.s);
  for (let i = 0; i < L.length; i++) {
    const z = L[i], tu = z.nr === nr ? st.s < z.s : z.nr === 0 ? nr > 2 && nr !== T.siec.powrot.nr : nr === 2;
    if (tu) { if (Q.id !== z.id) { Q.id = z.id; Q.zlecony = null; } Q._droga = T.doKonca(st.s, 'prosto') - T.doKonca(z.s, 'prosto'); Q._v = z.nr === 1 ? T.siec.port.v : T.limit(z.s - 1); return true; }
  }
  return false;
}

/**
 * Krok raz na klatkę: `st` — migawka toru, `klawisz` — czy gracz trzyma klawisz zmiany kierunku. Zwraca kierunek do zlecenia rdzeniowi ('zjazd' | 'prosto')
 * albo null. Zmiana kierunku działa od pierwszej chwili na platformie; po blokadzie klawisz już nic nie robi.
 */
export function krokRozjazdu(Q, st, trasa, dt, klawisz) {
  const wcisniety = klawisz && !Q.klawisz; Q.klawisz = klawisz;
  if (!trasa.obwod) return null;
  ruchPodMiastem(Q, st, trasa, dt);
  // most powrotu podnosi się, gdy platforma rusza z miasta B, 280 km przed nim, a chowa się dopiero za nią
  { const k = dt / ROZJAZD.ruch, cel = st?.trzyma && naPowrocie(st.s) ? 1 : 0; Q.ruchMostu += Math.max(-k, Math.min(k, cel - Q.ruchMostu)); Q.most = gladko(Q.ruchMostu); }
  if (!st?.trzyma) { Q.czekaj = false; Q.zostalo = Infinity; Q.zlecony = null; Q.wybor = 'zjazd'; Q.zablokowany = false; Q.widac = Math.max(0, Q.widac - dt * 4); return krokIglicy(Q, 0, dt); }
  // znak zostaje przez chwilę za zwrotnicą, więc jej numer zmienia się dopiero, gdy zniknie
  const S = trasa.siec, przed = S ? (Q.po > 0 && Q.widac > 0 && Q.po < ROZJAZD.poRozjezdzie ? false : zwrotnicaSieci(Q, st, trasa)) : !naObwodzie(st.s) && st.s < trasa.sRozjazdu, port = Q.id === 'port';
  const droga = S ? (przed ? Q._droga : 0) : trasa.sRozjazdu - st.s;
  Q.wybor = (port ? st.wyjscie : st.wybor) ?? 'prosto'; if (Q.zlecony === Q.wybor) Q.zlecony = null;
  // czas z prędkości, z jaką platforma tam dojedzie: przed zwrotnicą hamuje, więc zwykłe dzielenie zaniżałoby go o jedną trzecią
  Q.zostalo = przed ? droga / Math.max(400, (st.v + Math.min(st.v, S ? Q._v : trasa.limit(trasa.sRozjazdu - 1))) / 2) : Infinity;
  // najwcześniejszy możliwy dojazd: pełny napęd od tej prędkości, ale nie szybciej, niż wolno
  const a = ROZJAZD.napor, dojazd = przed ? Math.max(droga / Math.max(1000, trasa.limit(st.s)), (Math.sqrt(st.v * st.v + 2 * a * droga) - st.v) / a) : 0;
  Q.zablokowany = !przed || st.v > 0 && (Math.min(Q.zostalo, dojazd) < ROZJAZD.blokada || droga < ROZJAZD.blokadaDroga);      // na postoju wolno wybierać: platforma ruszy dopiero, gdy iglica stanie (`czekaj`)
  if (S && przed && port && st.v > 1.02 * trasa.limit(st.s, Q.wybor === 'prosto' ? 'port' : 'prosto')) Q.zablokowany = true;      // za szybko, żeby wyhamować przed drugim wyjściem
  const skret = port ? 'port' : 'zjazd';
  let rozkaz = null; if (wcisniety && przed && !Q.zablokowany) rozkaz = Q.zlecony = (Q.zlecony ?? Q.wybor) === skret ? 'prosto' : skret;
  Q.po = przed ? 0 : Q.po + dt; const pokaz = przed ? Q.zostalo < ROZJAZD.znak && st.v > 1000 : Q.po < ROZJAZD.poRozjezdzie && Q.widac > 0;
  Q.widac = Math.min(1, Math.max(0, Q.widac + (pokaz ? dt * 3 : -dt * 2.5)));
  // za zwrotnicą nie rusza się pod platformą: na obwodzie stoi podniesiona, w drodze do miasta leży
  const cel = naObwodzie(st.s) || przed && !port && (Q.zlecony ?? st.wybor) !== 'zjazd' ? 1 : 0;
  krokIglicy(Q, cel, dt); Q.czekaj = przed && !port && st.v === 0 && droga < 60000 && Q.ruch !== cel;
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

/** Treść znaku: { widac, id (zwrotnica), zjazd — czy świeci lewa płyta, sekundy, uwaga }. */
export function opisRozjazdu(Q, wy) {
  const P = PLYTY[Q.id], wybor = Q.zlecony ?? Q.wybor, lewa = wybor === P[0].wybor, W = P[lewa ? 0 : 1], druga = P[lewa ? 1 : 0];
  wy.widac = Q.widac; wy.id = Q.id; wy.zjazd = lewa; wy.sekundy = Number.isFinite(Q.zostalo) ? Math.max(0, Math.ceil(Q.zostalo)) : 0;
  wy.uwaga = Q.zablokowany ? W.juz : druga.jedz;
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
#tor-rozjazd .pod{display:inline-block;margin-top:.5em;padding:.28em .9em;border-radius:.35em;background:#0b1a2ecc;font-size:.86em;font-weight:500;letter-spacing:.03em;text-shadow:0 0 3px #000,0 1px 2px #000,0 0 10px #000a}#tor-rozjazd .pod b{font-variant-numeric:tabular-nums;color:#ffc861}#tor-rozjazd .nazwa{font-weight:inherit}body.bez-hud #tor-rozjazd{display:none}</style>
<div class="plyty"><div class="plyta" data-k="zjazd">${strzalka('M24 42V8M12 20 24 8l12 12')}<span><b class="nazwa">${PLYTY.rozjazd[0].nazwa}</b><small>${PLYTY.rozjazd[0].opis}</small></span></div><div class="plyta" data-k="prosto">${strzalka('M12 42V26c0-8 5-12 12-12h14M28 4l11 10-11 10')}<span><b class="nazwa">${PLYTY.rozjazd[1].nazwa}</b><small>${PLYTY.rozjazd[1].opis}</small></span></div></div><div class="pod"><b></b><span class="uwaga"></span></div>`;
  doc.body.appendChild(el);
  const zjazd = el.querySelector('[data-k=zjazd]'), prosto = el.querySelector('[data-k=prosto]'), czas = el.querySelector('.pod b'), uwaga = el.querySelector('.uwaga'), napisy = [zjazd, prosto].map((p) => [p.querySelector('.nazwa'), p.querySelector('small')]); let bylo = '', id = 'rozjazd';
  return { el, pokaz(w) {
    if (w.id && w.id !== id) { id = w.id; PLYTY[id].forEach((p, i) => { napisy[i][0].textContent = p.nazwa; napisy[i][1].textContent = p.opis; }); }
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
  const Q = utworzStanRozjazdu(), wy = { widac: 0, id: 'rozjazd', zjazd: false, sekundy: 0, uwaga: '' }; let znak = null;
  return { stan: Q,
    /** Pierwszeństwo na torze z zamówionej platformy: ma je każdy okręt wojskowy (`prawoPrzejazdu`). */
    priorytet: (st) => st?.priorytet ?? true,
    /** Czy E zmieni jeszcze kierunek (pyta się o to z okrętem na platformie). */
    zmienny: () => !!trasa.obwod && !Q.zablokowany,
    krok(st, dt, klawisz) { const w = krokRozjazdu(Q, st, trasa, dt, klawisz); if (w) rozkaz(w); },
    klatka(obraz) {
      if (!trasa.obwod) return; obraz.iglica(Q.iglica); obraz.iglicaMostu(Q.most);
      if (trasa.siec) { obraz.iglicaPortu?.(Q.mostPortu); obraz.iglicaZejscia?.(Q.zejscie); obraz.klapaKolejki?.(Q.klapa); }      // 1 — podniesiona / otwarta
      if (typeof document === 'undefined') return; if (Q.widac > 0 && !znak) { znak = utworzZnak(document); if (strefa) pilnujStrefy(strefa, znak.el); } znak?.pokaz(opisRozjazdu(Q, wy)); } };
}
