// Serwer dev odcina mapy źródeł z odpowiedzi (vite.config.js, `bezMapy`) i nie rusza niczego poza ostatnim wierszem z mapą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bezMapy } from '../vite.config.js';

test('bezMapy: odcina tylko mapę na końcu; napis z tym samym początkiem w środku kodu zostaje', () => {
  const mapa = '\n//# sourceMappingURL=data:application/json;base64,AAAA', kod = "const a = 'ż';";
  assert.equal(bezMapy(kod + mapa), `${kod}\n`);
  assert.equal(bezMapy(`${kod}${mapa}\n`), `${kod}\n`);
  assert.equal(bezMapy(kod), kod);
  const wSrodku = `const w = \`${mapa}\n\`;\n${kod}`;
  assert.equal(bezMapy(wSrodku), wSrodku);
  assert.equal(bezMapy(Buffer.from(kod + mapa)).toString(), `${kod}\n`);
});
