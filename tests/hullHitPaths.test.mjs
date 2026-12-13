import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// Argumenty applyHexImpact od 2026-10-19 (bez dawnego `shard`): (encja, x, y, obrażenia, prędkość, źródło stempla,
// wariant). `null` na szóstym miejscu zostałby po heksie — źródło stempla przesunęłoby się na wariant (krater bez
// opcji rany, stempel ogólny). To samo dla `applyImpact` w src/game/hullCraters.js (rów przebicia, krater rakiety).
test('wywołania applyImpact w hullCraters: źródło stempla na szóstym miejscu, bez dawnego argumentu shard', async () => {
  const { lex, loadSource } = await import('../scripts/webgpu/grafGry.mjs');
  const code = (p) => lex(loadSource(fileURLToPath(new URL(`../${p}`, import.meta.url))).js).codeOnly;
  // Argumenty wywołań `name(` na zerowym poziomie nawiasów (komentarze i treść napisów wyczyszczone przez lekser).
  const calls = (src, name) => {
    const out = [];
    const re = new RegExp(`(?<!function )\\b${name}\\(`, 'g');
    for (let m; (m = re.exec(src));) {
      const args = [];
      let depth = 0;
      let from = re.lastIndex;
      for (let i = from; i < src.length; i++) {
        const c = src[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') {
          if (depth === 0) { args.push(src.slice(from, i).trim()); break; }
          depth--;
        } else if (c === ',' && depth === 0) { args.push(src.slice(from, i).trim()); from = i + 1; }
      }
      out.push(args);
    }
    return out;
  };
  const craters = calls(code('src/game/hullCraters.js'), 'applyImpact');
  assert.ok(craters.length >= 2, `znalezione wywołania: hullCraters ${craters.length}`);
  for (const args of craters) {
    const call = args.join(', ').replace(/\s+/g, ' ');
    assert.ok(args.length >= 5 && args.length <= 7, `${args.length} argumentów: (${call})`);
    assert.notEqual(args[5], 'null', `null na miejscu źródła stempla: (${call})`);
  }
});
