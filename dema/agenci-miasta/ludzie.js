// dema/agenci-miasta/ludzie.js
//
// ZASIEDLENIE miasta próbnego: tylu mieszkańców, ilu trzeba, w prawdziwych domach (równo według pojemności) i z pracą, którą rozdaje
// gospodarka gry (najbliższy zakład z wolnym etatem). Etatów jest tylko trochę więcej niż pracowników, jak w mieście, które rosło razem
// z ludźmi, dlatego dojazdy rozchodzą się po całym mieście. Statki stoją, więc wielkość miasta się nie zmienia.
//
// TRZY GRUPY: w bazie robotów stoi od razu komplet robotów, a `rezydencji` domów zamienia się w rezydencje z patrycjuszami. W grze oboje przychodzą
// z czasem, dlatego tutaj `pilnuj()` podtrzymuje rezydencje, choć miasto próbne nie ma jeszcze renomy, i techników w bazach, bo na miejsce tych, którzy odlecieli, nikt nie przylatuje.
//
// ZEGAR: `krok(dt)` prowadzi godzinę miasta (0–24) i podaje ją gospodarce tak samo jak strona budowy. Zaczyna od `pora` (część doby).
import { utworzGospodarke, krokGospodarki } from '../../src/game/cityBuilder/gospodarkaBudowy.js';
import { krokRobotow, GRUPY } from '../../src/game/cityBuilder/gospodarkaGrupy.js';
import { PRACUJE, PATRYCJUSZ, WYJEZDZA, dodajCzlowieka, zatrudnij, policzLudzi } from '../../src/game/cityBuilder/gospodarkaLudzie.js';
import { AGENCI } from '../../src/game/cityBuilder/agenciLiczby.js';

export function zasiedl(miasto, ludnosc, { rezydencji = 0, pora = AGENCI.rano[0] - 30 / AGENCI.doba } = {}) {
  const G = utworzGospodarke();
  krokGospodarki(G, 1, miasto, null);
  G.statek.t = 1e12;                                                           // bez nowych osadników i odlotów
  while (G.L.n < ludnosc) dodajCzlowieka(G.L, G.czas);
  G.grupy.roboty = G.grupy.miejsc;
  // rezydencje: domy średniej wielkości równo po całym mieście
  const mozliwe = []; G.B.forEach((b, i) => { if (b && b.m >= 20 && b.m <= 400 && G.kot[i]) mozliwe.push(i); });
  mozliwe.sort((a, b) => G.B[a].x - G.B[b].x || G.B[a].y - G.B[b].y);
  const dwory = []; for (let k = 0; k < rezydencji && mozliwe.length; k++) dwory.push(mozliwe[Math.floor(((k + 0.5) * mozliwe.length) / rezydencji)]);
  for (const i of dwory) { const b = G.B[i]; b.grupa = 'patrycjusze'; b.m0 = b.m; b.m = Math.max(2, Math.round(b.m / 5)); b.p = b.m * 2; b.pusta = b.zle = 0; }
  // domy po kolei, każdy do tej samej części swoich mieszkań
  const domy = []; let miejsc = 0;
  G.B.forEach((b, i) => { if (b && b.m > 0 && G.kot[i] && !dwory.includes(i)) { domy.push(i); miejsc += b.m; } });
  const czesc = Math.min(1, ludnosc / Math.max(1, miejsc));
  let k = 0, reszta = 0;
  for (const i of domy) { reszta += G.B[i].m * czesc; let n = Math.floor(reszta); reszta -= n; for (; n > 0 && k < G.L.n; n--) G.L.dom[k++] = i; }
  for (const i of dwory) for (let q = 0; q < G.B[i].m; q++) G.L.dom[dodajCzlowieka(G.L, G.czas, true)] = i;
  let etatow = 0, chetnych = 0;
  for (const b of G.B) if (b && b.typ !== 'cytadela' && b.grupa !== 'patrycjusze') etatow += b.p;
  for (let i = 0; i < G.L.n; i++) if (G.L.flagi[i] & PRACUJE) chetnych++;
  const f = Math.min(1, (1.12 * chetnych) / Math.max(1, etatow));
  // baza robotów (technicy), magazyny i co ósma fabryka zostają w pełnej wielkości, bo to one biorą roboty
  let fabryk = 0;
  for (const b of G.B) if (b && b.typ !== 'cytadela' && b.grupa !== 'patrycjusze' && b.p > 0 && !(G.grupy.miejsc && (b.kl === 'magazyn' || b.kl === 'baza-robotow' || (b.typ === 'przemyslowa' && b.p >= 30 && fabryk++ % 8 === 0)))) b.p = Math.max(2, Math.round(b.p * f));
  // praca od nowa: media i etaty liczą się w kroku, więc na przemian krok i zatrudnianie
  for (let i = 0; i < 3; i++) { G.L.praca.fill(-1); krokGospodarki(G, 1, miasto, null); }
  G.L.praca.fill(-1);
  krokRobotow(G, GRUPY.roboty.wymiana);                                        // roboty zajmują od razu tyle etatów, ile w grze po kilku miesiącach
  for (let i = 0; i < 40; i++) { policzLudzi(G.B, G.L, G.sumy); zatrudnij(G, G.siec, 1e9); krokGospodarki(G, 1, miasto, null); }
  const bazy = G.B.map((b, i) => (b?.kl === 'baza-robotow' ? i : -1)).filter((i) => i >= 0);
  const pilnuj = () => {
    for (const i of bazy) for (let q = 0, brak = G.B[i].p - G.B[i].pracuje; brak > 0 && q < G.L.n; q++) if ((G.L.flagi[q] & (PRACUJE | WYJEZDZA)) === PRACUJE && G.B[G.L.praca[q]]?.typ === 'przemyslowa' && G.B[G.L.dom[q]]?.zad > 45) { G.L.praca[q] = i; G.B[i].pracuje++; brak--; }
    if (!dwory.length) return;
    const wolne = [];
    for (const i of dwory) { const b = G.B[i]; if (!b || b.grupa !== 'patrycjusze') continue; b.tanio = b.pusta = b.zle = 0; b.zad = Math.max(b.zad, 60); for (let q = b.mieszka; q < b.m; q++) wolne.push(i); }
    for (let i = 0; i < G.L.n; i++) if (G.L.flagi[i] & PATRYCJUSZ && !G.L.dom[i]) { G.L.flagi[i] = PATRYCJUSZ; if (wolne.length) { G.L.dom[i] = wolne.pop(); G.B[G.L.dom[i]].mieszka++; } }
  };
  const zegar = { godzina: pora * 24 };
  const krok = (dt) => { zegar.godzina = (zegar.godzina + (dt * 24) / AGENCI.doba) % 24; krokGospodarki(G, dt, miasto, null, [], zegar.godzina); pilnuj(); };
  krok(1);
  return { G, mieszkan: miejsc, pilnuj, krok, zegar };
}
