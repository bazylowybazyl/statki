// Warianty są wyłącznie w obrazie. Pliki nie trafiają do danych modeli wysyłanych do workera fizyki.
export const PRZELACZNIK_LOD = {
  id: 'lodFloty', nazwa: 'Modele floty (LOD)', krotko: 'LOD', tryb: 'naZywo', domyslna: -1,
  opis: 'Auto dobiera szczegóły do wielkości na ekranie. LOD 0,5 zachowuje działa i gniazda kadłuba. Myśliwce pozostają wtedy w pełnym detalu.',
  opcje: [
    { wartosc: -1, etykieta: 'Auto' }, { wartosc: 0, etykieta: 'LOD 0', krotko: '0' },
    { wartosc: 0.5, etykieta: 'LOD 0,5', krotko: '0,5' },
    { wartosc: 1, etykieta: 'LOD 1', krotko: '1' }, { wartosc: 2, etykieta: 'LOD 2', krotko: '2' }
  ]
};

/** Brak pliku lub niezgodność z modelem wyłącza tylko ten poziom danej jednostki. */
export async function wczytajLod(klucze, dodaj, uwagi, poziomy = [1, 2], grodzieBellatora = false) {
  await Promise.all(klucze.flatMap(k => poziomy.map(async l => {
    const plik = `${k === 'bellator' && grodzieBellatora ? 'bellator-grodzie' : k}-lod${l}`;
    try {
      const r = await fetch(new URL(`../../assets/lod3d/${plik}.bin`, import.meta.url));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      dodaj(k, l, await r.arrayBuffer());
    } catch (e) {
      uwagi.push(`LOD ${l} (${k}) pominięty — ${e.message}`);
    }
  })));
}
