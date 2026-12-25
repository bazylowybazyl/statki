// DROGA OKRĘTU Z KANAŁU NA LEWY POKŁAD I Z POWROTEM (moduł czysty rdzenia): stacja PORT i odcinki M1…M5. Fazy i zamówienie prowadzi `dokowanieToru.js`, tu jest sama droga
// w osiach toru: `s` wzdłuż kanału, `y` w bok (kosmos +), `z`, kurs `psi`. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkt 7.1.
//
// Cztery zasady, które trzymają kadłub 50 m od wszystkiego poza platformą:
//   1. W kanale najpierw do środka: |y| + to, ile kadłub zajmuje w poprzek przy swoim kursie, najwyżej 1140 m, a nisko 1040, bo na dole kanał jest węższy (stopy żeber, wieże dworca
//      przy porcie). Dopóki okręt jest nisko i bliżej ściany, nie wznosi się i nie jedzie wzdłuż kanału: nad nim są żebra, a obok wieże.
//      Ustawiony w poprzek albo tyłem obraca się nisko dopiero wtedy, gdy na cały obrót jest miejsce.
//   2. W bok dopiero wtedy, gdy oba końce kadłuba minęły ściany sąsiednich budowli (`okno` stacji), a spód jest nad krawędzią kanału. Inaczej okręt wezwany zaraz za bramą wchodzi w nią bokiem.
//   3. Nad kanałem nie wyżej niż na płaszczyźnie gry: wyżej biegną szlaki statków między bramami G. Wznosi się dopiero za bokiem 750. Kto przyleciał nad szlakami, zostaje nad nimi.
//   4. Rezygnacja tą samą drogą wstecz: w górę, w bok, na płaszczyznę gry jeszcze przed szlakami, i dopiero nad kanałem oddaje stery.
import { OS, dojedz, dojedzMiejsce, prostuj } from './ruchOsi.js';

export const DROGA_NA_POKLAD = Object.freeze({
  pol: 1140,              // [m] dotąd od osi sięga kadłub w kanale: od `wasko` w górę ściana jest co najmniej 1202 m od osi
  polNisko: 1040, wasko: -1100,       // spód niżej: wieże dworca wystają do 1101 m od osi, stopy żeber do 1117
  wPoprzek: 1.2,          // [rad] odchylenie dzioba, od którego kadłub w obrocie zajmie jeszcze więcej miejsca niż teraz
  nisko: -300, wGorze: 1200,          // poniżej tej wysokości spodu i bliżej osi niż to obowiązuje „nie wznosi się przy ścianie”
  krawedz: -410, zaKrawedzia: 2300,   // spód co najmniej tak wysoko, zanim okręt pójdzie nad keję (jej krawędź jest na −560); dalej jest już nad pokładem
  zapas: 50,              // [m] od końców kadłuba do ścian budowli
  wznosi: 750,            // [m] bok, za którym okręt opuszcza płaszczyznę gry
  nadSzlakami: 720,       // [m] spód wyżej: okręt jest nad szlakami bram G i tam zostaje, aż minie je bokiem
  nadKeja: -200,          // [m] spód nad keją co najmniej tak wysoko
  oddaje: 700,            // [m] bok, na którym po rezygnacji wracają stery
  siada: 12, siadaKat: .03            // [m, rad] tak blisko miejsca zaczyna się zejście: resztę okręt dociąga, schodząc
});
const Q = DROGA_NA_POKLAD;

/** Kadłub w osiach modelu: rozpiętość na każdą stronę od początku, z najdalszym końcem `dlg`. `d` — dane okrętu z `obrys` i `com`. */
export function kadlubDokowania(d) {
  const o = d.obrys, c = d.com, x0 = o.x0 + c[0], x1 = o.x1 + c[0];
  return { x0, x1, pol: Math.max(Math.abs(o.y0 + c[1]), Math.abs(o.y1 + c[1])), z0: o.z0 + c[2], z1: o.z1 + c[2], dlg: Math.max(x1, -x0) };
}

/**
 * Krok drogi nad miejsce postoju: stan `p` (`ruchOsi.js`), stacja `S` (slot, bok, okno, ruch), kadłub `H`, `zc` — wysokość czekania nad miejscem.
 * True, gdy okręt wisi już nad nim.
 */
export function lotNaPoklad(p, S, H, zc, dt) {
  const suf = S.suf, c = Math.abs(Math.cos(p[OS.psi])), n = Math.abs(Math.sin(p[OS.psi])), wzdluz = H.dlg * c + H.pol * n, s = p[OS.s] - S.s0, spod = p[OS.z] + H.z0, nisko = spod < Q.nisko, skos = nisko && Math.abs(p[OS.psi]) > Q.wPoprzek;
  const lim = Math.max(0, (spod < Q.wasko ? Q.polNisko : Q.pol) - (skos ? Math.sqrt(H.dlg * H.dlg + H.pol * H.pol) : H.dlg * n + H.pol * c));
  const wOknie = s - wzdluz > S.okno[0] + Q.zapas && s + wzdluz < S.okno[1] - Q.zapas, wBok = wOknie && (spod > Q.krawedz || p[OS.y] > Q.zaKrawedzia);
  const przySciane = nisko && Math.abs(p[OS.y]) > lim + 15 && p[OS.y] < Q.wGorze;
  const zCel = przySciane ? p[OS.z] : p[OS.y] < Q.wznosi ? (spod > Q.nadSzlakami ? p[OS.z] : Math.min(zc, 0)) : p[OS.y] < S.bok - 500 ? Math.max(zc, Q.nadKeja - H.z0) : zc;
  p[OS.celS] = przySciane ? p[OS.s] + p[OS.vs] * Math.abs(p[OS.vs]) / (2 * suf[OS.vs]) : S.slot; p[OS.celY] = wBok ? S.bok : Math.max(-lim, Math.min(lim, p[OS.y])); p[OS.celZ] = zCel;
  dojedzMiejsce(p, suf, dt); prostuj(p, suf, dt, !(skos && przySciane));
  return Math.abs(p[OS.s] - S.slot) < Q.siada && Math.abs(p[OS.y] - S.bok) < Q.siada && Math.abs(p[OS.z] - zc) < Q.siada && Math.abs(p[OS.psi]) + Math.abs(p[OS.kat]) + Math.abs(p[OS.fi]) < Q.siadaKat;
}

/**
 * Zejście na platformę: `u` 0…1 to część czasu zejścia, `od` — stan z jego początku (`z`, `vz`), `z1` — wysokość na platformie, `czas` [s] od początku. Wysokość idzie gładką krzywą,
 * która przejmuje prędkość z lotu, a droga, bok i kurs dociągają się do końca tak samo jak w locie.
 */
export function zejscieNaPoklad(p, S, od, z1, u, czas, dt) {
  const suf = S.suf, k = 1 - u * u * u * (10 - 15 * u + 6 * u * u), w = (1 - u) * (1 - u) * (1 - u), z = z1 + (od.z - z1) * k + od.vz * czas * w;
  p[OS.celS] = S.slot; p[OS.celY] = S.bok; dojedz(p, OS.s, suf, dt); dojedz(p, OS.y, suf, dt); prostuj(p, suf, dt);
  p[OS.vz] = (z - p[OS.z]) / dt; p[OS.z] = z;
}

/**
 * Krok drogi z powrotem nad kanał; `stop` — droga, w której okręt się zatrzymuje. Okręt, który nie wyleciał jeszcze znad kanału, tylko wyhamowuje ruch w bok i w pionie: oddany
 * w pełnym biegu wpadłby na pokład, zanim gracz złapie stery. True, gdy można je oddać.
 */
export function odlotZPokladu(p, S, H, zc, stop, dt) {
  const suf = S.suf, poziom = Math.min(zc, 0), nadSzlakami = p[OS.z] + H.z0 > Q.nadSzlakami;
  p[OS.celS] = stop; p[OS.celZ] = p[OS.y] > S.bok - 1000 ? zc : nadSzlakami ? p[OS.z] : Math.min(p[OS.z], poziom);
  p[OS.celY] = p[OS.y] > S.bok - 600 && p[OS.z] < zc - 60 ? p[OS.y] : Math.min(p[OS.y], p[OS.z] > poziom + 40 && !nadSzlakami ? Q.wznosi + 200 : Q.oddaje);
  dojedzMiejsce(p, suf, dt); prostuj(p, suf, dt);
  return p[OS.y] < Q.oddaje + 30 && p[OS.vy] > -50 && p[OS.vy] < 12 && Math.abs(p[OS.vz]) < 50;      // ku osi kanału może jeszcze płynąć, ku pokładowi nie
}
