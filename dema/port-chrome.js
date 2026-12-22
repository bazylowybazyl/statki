// Port debugowania przeglądarki narzędzi (DevTools Protocol): przydziela go system, a narzędzie czyta go z profilu.
//
// AGENT: nowe miejsce, które startuje Chrome albo Electrona pod CDP, daje w argumentach `argPortuChrome(profil)`
// i bierze kartę z `czekajNaKarteChrome(profil)`. Portu się nie losuje: pod wylosowanym może już słuchać Chrome innej
// sesji, a wtedy narzędzie przestawia cudzą kartę i robi zrzuty nie swojej strony — bez żadnego błędu (2026-12-22).
// Przy porcie 0 przeglądarka zapisuje prawdziwy numer w `<profil>/DevToolsActivePort`, a profil ma tylko jedną
// działającą przeglądarkę, więc karta jest zawsze własna. Strażnik: tests/portChrome.test.mjs.
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const plikPortu = (profil) => join(profil, 'DevToolsActivePort');

/**
 * Argument startu przeglądarki z profilem `profil` (Electron: katalog `userData`): 0 = wolny port wybiera system.
 * Wołać przy każdym starcie, przed spawn — usuwa plik portu po poprzednim starcie w tym samym profilu (stary numer mógł
 * już dostać ktoś inny).
 */
export function argPortuChrome(profil) {
  rmSync(plikPortu(profil), { force: true });
  return '--remote-debugging-port=0';
}

/** Port z profilu przeglądarki; null, póki pliku nie ma albo jego pierwsza linia (port) nie jest zapisana do końca. */
export function czytajPortChrome(profil) {
  let tresc;
  try { tresc = readFileSync(plikPortu(profil), 'utf8'); } catch { return null; }
  const port = Number(/^(\d+)\r?\n/.exec(tresc)?.[1]);
  return port > 0 && port < 65536 ? port : null;
}

async function pobierzKarty(port) {
  return (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
}

/**
 * Czeka na kartę przeglądarki uruchomionej z `argPortuChrome(profil)`; zwraca jej wpis z `/json/list`
 * (`webSocketDebuggerUrl`, `url`). Po `proby` × `krokMs` rzuca błąd, który mówi, na czym start stanął — proces zamyka
 * wołający.
 * @param {string} profil
 * @param {object} o proby, krokMs — limit czekania; pasuje(karta) — która karta (domyślnie pierwsza strona);
 * nazwa, proces — do treści błędu; czytajPort, pobierz, sleep — podmieniane w testach
 */
export async function czekajNaKarteChrome(profil, {
  proby = 80, krokMs = 250, pasuje = (t) => t.type === 'page', nazwa = 'Chrome', proces = null,
  czytajPort = czytajPortChrome, pobierz = pobierzKarty, sleep = (ms) => new Promise((r) => setTimeout(r, ms))
} = {}) {
  let port = null;
  let odpowiada = false;
  for (let i = 0; i < proby; i++) {
    port ??= czytajPort(profil);
    if (port) {
      try {
        const karty = await pobierz(port);
        odpowiada = true;
        const karta = karty.find(pasuje);
        if (karta) return karta;
      } catch { /* jeszcze nie odpowiada */ }
    }
    await sleep(krokMs);
  }
  const stan = !port ? `nie ma portu w pliku ${plikPortu(profil)}`
    : odpowiada ? `pod portem ${port} nie ma karty strony` : `port ${port} nie odpowiada`;
  const kod = proces?.exitCode ?? proces?.signalCode;
  throw new Error(`${nazwa} nie wystartował: po ${proby * krokMs / 1000} s ${stan}${kod == null ? '' : `; proces zakończony (${kod})`}`);
}
