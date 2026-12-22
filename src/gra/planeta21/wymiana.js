// WYMIANA PLANETY W LOCIE (układ dużych planet): shadery wszystkich planet powstają na ekranie ładowania, a dane terenu
// (ok. 230 MB na karcie, do 200 MB w pamięci) ma najwyżej jedna. Następną wybiera cel podróży, a bez podróży najbliższa planeta.
//
// Kolejność: worker liczy pole nowej planety od razu po TRAVEL TO, gdy okręt jeszcze się obraca. Stara oddaje pamięć
// dopiero wtedy, gdy okręt i kamera są nad jej strefą lotu, czyli w skoku. Potem nowa wchodzi na kartę po kawałku co
// klatkę i na końcu do fizyki. Zanim to się skończy, planetę rysuje sam glob.
import { KRES } from '../../game/planeta21/uklad.js';

/** Zapas ponad strefę lotu [m], od którego dane planety wolno zwolnić, i zasięg wyboru bez podróży [promienie planety]. */
const ZAPAS = 90000, BLISKO = 2;

/** Wysokość punktu (układ fizyki) nad ciałem `k` (układ gry) [m]. */
export function wysokoscNad(k, u, x, y, z) {
  const dx = x + u.X - k.x, dy = y + u.Y + k.y;
  return Math.sqrt(dx * dx + dy * dy + z * z) - k.R;
}

/** Planeta, której dane mają być wczytane: cel podróży, inaczej najbliższa w zasięgu, inaczej dotychczasowa. */
export function wybierzPlanete(lista, u, poz, celPodrozy, teraz) {
  if (celPodrozy && lista.some((k) => k.id === celPodrozy)) return celPodrozy;
  let id = teraz, min = Infinity;
  for (const k of lista) {
    const h = wysokoscNad(k, u, poz.x, poz.y, poz.z) / k.R;
    if (h < BLISKO && h < min) { min = h; id = k.id; }
  }
  return id;
}

/**
 * `lista` — ciała `{ id, x, y, R, … }`; `licz(k)` → Promise<{ pole, karta }> (worker); `zwolnij(id)`, `wczytaj(id, dane)` → Promise.
 * `klatka(poz, oko, celPodrozy)` co klatkę: `poz`, `oko` w układzie fizyki.
 */
export function utworzWymiane({ lista, u, licz, zwolnij, wczytaj, blad }) {
  const cialo = (id) => lista.find((k) => k.id === id);
  let aktywna = null, praca = null, dane = null, id = null, zepsuta = null;
  // Po błędzie ta sama planeta wraca do wczytywania dopiero, gdy gracz w międzyczasie wybierze inną, a nie w każdej klatce.
  const nieUdalo = (e) => { blad(e); praca = dane = null; zepsuta = id; };
  const wolna = (k, p) => wysokoscNad(k, u, p.x, p.y, p.z) > KRES + ZAPAS;
  return {
    aktywna: () => aktywna, wToku: () => praca && { id, praca },
    /** Planeta startu, na ekranie ładowania. */
    async zacznij(pierwsza) { await wczytaj(pierwsza, await licz(cialo(pierwsza))); aktywna = pierwsza; },
    klatka(poz, oko, celPodrozy) {
      if (praca === 'karta') return;
      const chce = wybierzPlanete(lista, u, poz, celPodrozy, aktywna);
      if (chce !== zepsuta) zepsuta = null;
      if (!praca) {
        if (!chce || chce === aktywna || chce === zepsuta) return;
        praca = 'pole'; id = chce;
        licz(cialo(id)).then((d) => { dane = d; }, nieUdalo);
        return;
      }
      if (!dane) return;
      if (chce !== id) { praca = dane = null; return; }          // zmiana celu w trakcie liczenia: od nowa
      if (aktywna && !(wolna(cialo(aktywna), poz) && wolna(cialo(aktywna), oko))) return;
      if (aktywna) { zwolnij(aktywna); aktywna = null; }
      praca = 'karta';
      const d = dane;
      dane = null;
      wczytaj(id, d).then(() => { aktywna = id; praca = null; }, nieUdalo);
    }
  };
}
