// HORYZONT GRACZA (moduł czysty rdzenia). Nad planetą „góra” to kierunek od jej środka, w kosmosie oś Z świata, wspólna dla
// ringu, orbit i walki. Nad biegunem południowym te dwie góry są odwrotne, więc przejście między nimi musi być ruchem w czasie,
// a nie funkcją wysokości: inaczej ster „w górę” w połowie odlotu zaczyna pchać okręt z powrotem ku planecie.
//
// `t` to udział horyzontu planety: 1 — planeta, 0 — kosmos. Do `KRES` obowiązuje horyzont planety. Wyżej obraca się powoli do
// poziomu kosmosu, ale stoi, dopóki pilot trzyma R albo F: ster w górę prowadzi od planety tak długo, jak go trzyma. W skoku
// i hipercruise'ie obrót jest szybki (okręt i tak leci kursem automatu). Ten sam `t` dostaje z migawki kamera strony.
import { KRES, horyzontZWysokosci } from '../game/planeta21/uklad.js';
import { horyzontRingu, roznicaPionu, zawinPion } from '../game/ringSzeroki/horyzont.js';
import { MAX_KAT } from './obrotKadluba.js';

export const HORYZONT = Object.freeze({
  tempo: 14 * Math.PI / 180,   // [rad/s] najszybszy obrót horyzontu w ręcznym locie
  najkrocej: 3,                // [s] nawet mały obrót nie trwa krócej
  wSkoku: 2.5,                 // [s] obrót w skoku i hipercruise'ie
  histereza: 15000,            // [m] horyzont planety wraca dopiero tyle poniżej `KRES`
  daleko: 2000000,             // [m] wyżej nad gruntem trzymane R już go nie zatrzymuje
  rusza: 2 * Math.PI / 180     // [rad] od takiego pochylenia okręt na ciągu trzyma w obrocie kierunek w świecie, a nie poziom
});

/** `obraca` — horyzont ruszył się w tym kroku ręcznego lotu, `koniec` — właśnie doszedł na miejsce. */
export const nowyHoryzont = () => ({ t: 0, cel: 0, k: null, obraca: false, koniec: false, ring: false, start: true });

/** Okręt przestawiony (reset, start nad planetą, narzędzia): horyzont od nowa z miejsca. */
export function zerujHoryzont(H) { H.k = null; H.t = H.cel = 0; H.obraca = H.koniec = H.ring = false; H.start = true; }

/** Krok przed lotem gracza. `k` — planeta z danymi terenu albo null, `trzyma` — R albo F, `skok` — prowadzi automat. */
export function krokHoryzontu(H, k, pos, trzyma, skok, dt, tor = false) {
  H.obraca = H.koniec = false;
  const start = H.start; H.start = false;
  if (H.ring && H.k !== k) zerujHoryzont(H);
  if (k?.ladRingu) {
    const x = pos.x - k.x, y = pos.y - k.y, z = pos.z;
    const t = horyzontRingu(k, x, y, z), przy = Number.isFinite(t);
    if (przy || H.ring) {
      // Poza obręczą dokończ obrót do poziomu planety albo kosmosu w tym samym tempie.
      // Ogranicznik działa także w hipercruise i podczas zawrócenia na samym brzegu.
      const cel = przy ? t : horyzontZWysokosci(Math.sqrt(x*x+y*y+z*z) - k.R);
      const d = roznicaPionu(H.t, cel), krok = dt * (skok ? 1 / HORYZONT.wSkoku : HORYZONT.tempo / (Math.PI * .75));
      const koniec = tor || start || Math.abs(d) <= krok;
      H.obraca = !skok && !start && d !== 0;
      H.koniec = H.obraca && koniec && (cel === 0 || Math.abs(cel) === 1);
      H.t = koniec ? cel : zawinPion(H.t + Math.sign(d)*krok);
      H.ring = przy || !koniec;
      H.k = H.ring || H.t !== 0 ? k : null;
      H.cel = cel > 0 ? 1 : 0;
      return;
    }
  }
  if (k && k !== H.k) {
    const x = pos.x - k.x, y = pos.y - k.y, z = pos.z, h = Math.sqrt(x*x + y*y + z*z) - k.R;
    if (h < KRES) { H.k = k; H.cel = h < KRES - HORYZONT.histereza ? 1 : 0; H.t = skok ? horyzontZWysokosci(h) : H.cel; }
  }
  const q = H.k;
  if (!q) return;
  const x = pos.x - q.x, y = pos.y - q.y, z = pos.z, h = Math.sqrt(x*x + y*y + z*z) - q.R;
  if (h >= KRES) H.cel = 0; else if (h < KRES - HORYZONT.histereza) H.cel = 1;
  const stoi = !H.cel && trzyma && !skok && h < HORYZONT.daleko;
  if (H.t !== H.cel && !stoi) {
    // w połowie obrotu tempo jest 1,5 raza większe od średniego, bo wygładza go smoothstep (`bazaLotu`)
    const kat = Math.atan2(Math.sqrt(x*x + y*y), z);
    const czas = skok ? HORYZONT.wSkoku : Math.max(HORYZONT.najkrocej, 1.5 * kat / HORYZONT.tempo);
    H.t = H.cel ? Math.min(1, H.t + dt / czas) : Math.max(0, H.t - dt / czas);
    H.obraca = !skok; H.koniec = !skok && H.t === H.cel;
  }
  // Szybkie zejście (także koniec skoku) nie czeka na czas: poniżej strefy lokalnej horyzont planety jest zawsze pełny.
  if (h < KRES) H.t = Math.max(H.t, horyzontZWysokosci(h));
  else if (H.t <= 0) H.k = null;
}

/**
 * Obrót horyzontu nie może skręcać okrętu na ciągu: kto leci dziobem w górę albo ku planecie, leci dalej prosto. Kadłub w poziomie
 * obraca się razem z horyzontem (stabilizator). Przechył, który przy tym powstaje, schodzi w tym samym tempie co horyzont.
 */
export function trzymajKierunek(p, s, w, poziomuj) {
  const a = p.stan;
  if (w.naprzod && Math.abs(a.kat) > HORYZONT.rusza && !a.naGruncie) a.reczny = true;
  if (!a.reczny) return;
  s.zadanyKat = Math.max(-MAX_KAT, Math.min(MAX_KAT, a.kat)); s.zadanyKurs = NaN;
  const o = HORYZONT.tempo * 1.5 / poziomuj;      // o tyle regulator przechyłu ma mieć przed sobą, żeby obracał w tym tempie
  s.zadanyPrzechyl = a.przechyl > o ? a.przechyl - o : a.przechyl < -o ? a.przechyl + o : 0;
}
