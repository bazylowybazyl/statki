// Dwuklik TESTUJ-GRE.bat — osobny build do grania w czasie pracy innych sesji.
import { once } from 'node:events';
import { createServer } from 'node:net';
import { build, preview } from 'vite';

const outDir = '.tmp/testuj-gre';
const host = '127.0.0.1';
const port = 4174;
const strona = '/gra.html';

// Vite czyści outDir podczas budowy. Zajmij port już teraz, żeby drugi
// dwuklik nie nadpisał kopii w trakcie budowy ani trwającej gry.
async function zbudujKopie() {
  const rezerwacja = createServer(socket => socket.destroy());
  rezerwacja.listen(port, host);
  await once(rezerwacja, 'listening');
  try {
    console.log('Buduję kopię HULLFALL. Po zakończeniu gra otworzy się w przeglądarce.');
    await build({ build: { outDir, reportCompressedSize: false }, logLevel: 'error' });
  } finally {
    rezerwacja.close();
  }
}

try {
  await zbudujKopie();
  const serwer = await preview({
    build: { outDir },
    preview: { host, port, strictPort: true, open: strona },
  });
  console.log(`\nGra jest gotowa pod adresem http://${host}:${port}${strona}`);
  console.log('Zostaw to okno otwarte na czas gry. Aby zakończyć test, wpisz q i naciśnij Enter.');
  serwer.bindCLIShortcuts();
} catch (blad) {
  if (blad.code === 'EADDRINUSE') {
    console.error(`Port ${port} jest zajęty. Jeśli poprzedni test trwa, zakończ go w jego oknie przed kolejnym uruchomieniem.`);
  } else {
    console.error('Nie udało się uruchomić gry.', blad);
  }
  process.exitCode = 1;
}
