// Kolejność jest częścią kontraktu z obrazem trafień.
export const RODZAJE_MODULOW = Object.freeze(['reaktor', 'kondensator', 'paliwo', 'tempest', 'rakiety', 'tunel']);

/** Raz na model. Obiekty w tej samej kolejności w obu profilach, punkty w P0. */
export function modulyZJson(lista, indeks, com, uklad) {
  if (!lista?.length) return null;
  const n = lista.length, obiekt = new Int32Array(n), rodzaj = new Uint8Array(n);
  const srodek = new Float32Array(3 * n), wymiary = new Float32Array(3 * n), gniazdo = new Int32Array(n).fill(-1);
  const s = uklad?.s || 1, delta = [uklad?.dx || 0, uklad?.dy || 0, 0];
  for (let i = 0; i < n; i++) {
    const m = lista[i], o = indeks.get(m.obiekt), r = RODZAJE_MODULOW.indexOf(m.rodzaj);
    if (o === undefined || r < 0) throw new Error(`Nieznany moduł ${m.obiekt} (${m.rodzaj})`);
    obiekt[i] = o;
    rodzaj[i] = r;
    if (m.gniazdo != null) {
      const g = indeks.get(m.gniazdo);
      if (g === undefined) throw new Error(`Nieznane gniazdo modułu ${m.obiekt} (${m.gniazdo})`);
      gniazdo[i] = g;
    }
    for (let j = 0; j < 3; j++) {
      srodek[3 * i + j] = s * m.srodek[j] + delta[j] - com[j];
      wymiary[3 * i + j] = s * m.wymiary[j];
    }
  }
  return { n, obiekt, rodzaj, srodek, wymiary, gniazdo };
}
