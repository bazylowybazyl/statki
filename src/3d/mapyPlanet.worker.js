// src/3d/mapyPlanet.worker.js — dekodowanie map planet poza stroną (`mapyPlanet.js`).
//
// `createImageBitmap` wołane na stronie gubi 28–38 ms przy każdej mapie 8K, w workerze nic. Gotowy obraz idzie na stronę bez kopii
// i wraca tu do zamknięcia, bo oddanie 128 MB zajmuje wątek na ok. 8 ms.
self.onmessage = async ({ data }) => {
  if (data.zamknij) { data.zamknij.close(); return; }
  try {
    const r = await fetch(data.url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const obraz = await createImageBitmap(await r.blob(), data.opcje);
    self.postMessage({ nr: data.nr, obraz }, [obraz]);
  } catch (e) {
    self.postMessage({ nr: data.nr, blad: String(e?.message || e) });
  }
};
