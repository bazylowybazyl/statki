// Worker przeglądarki w Node: moduł workera gry (`self.onmessage`, `self.postMessage`) w PRAWDZIWYM wątku
// `worker_threads`. Zwraca obiekt z API strony: `postMessage`, `onmessage({ data })`, `onerror(e)`, `terminate()`.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (!isMainThread && workerData?.modulWorkera) {
  let odbior = null;
  const przed = [];     // wiadomości sprzed wczytania modułu czekają jak w przeglądarce
  globalThis.self = {
    postMessage: (d, przenies) => parentPort.postMessage(d, przenies),
    get onmessage() { return odbior; },
    set onmessage(f) { odbior = f; for (const data of przed.splice(0)) f({ data }); }
  };
  parentPort.on('message', (data) => { if (odbior) odbior({ data }); else przed.push(data); });
  await import(workerData.modulWorkera);
}

export function workerPrzegladarki(url) {
  const w = new Worker(new URL(import.meta.url), { workerData: { modulWorkera: String(url) } });
  const o = { onmessage: null, onerror: null, postMessage: (d, przenies) => w.postMessage(d, przenies), terminate: () => w.terminate() };
  w.on('message', (data) => o.onmessage?.({ data }));
  w.on('error', (e) => o.onerror?.(e));
  return o;
}
