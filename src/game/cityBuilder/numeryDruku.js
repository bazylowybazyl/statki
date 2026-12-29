// NUMERY DRUKU: opis druku leży w tablicy uniformów o stałej liczbie miejsc (`DRUKOW`), a budynek w rekordzie partii ma numer miejsca.
// Jeden numer należy do GRUPY: domu, budowli albo całego parku (setki części dzielą jeden opis). Gdy miejsc zabraknie, grupa czeka
// z numerem `czeka`, pod którym leży druk, który się nie zaczął: budynku nie widać. AGENT: nie pokazuj go wtedy gotowego, bo dom wyskakiwał
// w jednej klatce (zgłoszenie 2026-12-28: park zajmował wszystkie numery).
/** `ile` — miejsc w tablicy; ostatnie jest zarezerwowane na czekanie. */
export function utworzNumeryDruku(ile) {
  const czeka = ile, wolne = Array.from({ length: ile - 1 }, (_, i) => ile - 1 - i), grupy = new Map(), kto = new Map(), kolejka = [];
  return {
    czeka,
    /** Numer dla `id` z grupy `grupa` (domyślnie sam dla siebie). */
    wez(id, grupa = id) {
      const byla = kto.get(id);
      if (byla !== undefined) return grupy.get(byla).nr;
      let G = grupy.get(grupa);
      if (!G) { G = { nr: wolne.pop() ?? czeka, ids: new Set() }; grupy.set(grupa, G); if (G.nr === czeka) kolejka.push(grupa); }
      G.ids.add(id); kto.set(id, grupa);
      return G.nr;
    },
    /** Koniec druku `id`. Numer wraca, gdy skończy ostatni z grupy; dostaje go najdłużej czekająca. Zwraca { wolny, przejete: [id…], nr }. */
    oddaj(id) {
      const grupa = kto.get(id), w = { wolny: 0, przejete: [], nr: 0 };
      if (grupa === undefined) return w;
      const G = grupy.get(grupa);
      kto.delete(id); G.ids.delete(id);
      if (G.ids.size) return w;
      grupy.delete(grupa);
      if (G.nr === czeka) { kolejka.splice(kolejka.indexOf(grupa), 1); return w; }
      w.wolny = G.nr;
      const nast = kolejka.shift();
      if (nast === undefined) { wolne.push(G.nr); return w; }
      const N = grupy.get(nast);
      N.nr = w.nr = G.nr; w.przejete = [...N.ids];
      return w;
    },
    stats: () => ({ zajete: ile - 1 - wolne.length, czekaja: kolejka.length })
  };
}
