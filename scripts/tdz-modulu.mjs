// scripts/tdz-modulu.mjs
//
// Sonda TDZ skryptu modułu `index.html`: instrukcje wykonywane PRZY WCZYTANIU modułu (poziom modułu, bez deklaracji
// funkcji) i łańcuch wywołań funkcji z poziomu modułu → odwołania do `let` / `const` / `class` zadeklarowanych NIŻEJ
// w pliku = „Cannot access 'x' before initialization” przy starcie strony (tak 2026-11-25 padał start na stronach
// układów bez domu: start statku w gałęzi `!SYSTEM_HOME` wołał `zoneBoundaryR()`, a `let _zoneBoundaryR` stało w
// bloku strefy). Przybliżenie: ciała funkcji przekazanych dalej (zwrotne) pomija, wywołania tylko po nazwie funkcji
// z poziomu modułu, bez zasięgów lokalnych — wynik do przejrzenia, strażnik: `tests/indexTdz.test.mjs` (lista znanych).
//
//   node scripts/tdz-modulu.mjs [katalog z index.html]

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

/** Podejrzenia TDZ: [{ line, chain: ['fnA', 'fnB', 'nazwa'], declLine }] dla źródła HTML. */
export async function tdzSuspects(html) {
  const { parseAst } = await import('rollup/parseAst');
  const re = /<script type="module"[^>]*>([\s\S]*?)<\/script>/g;
  let best = null;
  let m;
  while ((m = re.exec(html))) if (!best || m[1].length > best.code.length) best = { code: m[1], at: m.index + m[0].indexOf('>') + 1 };
  const baseLine = html.slice(0, best.at).split('\n').length - 1;
  const code = best.code;
  const lineStarts = [0];
  for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const lineOf = (pos) => {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return baseLine + lo + 1;
  };
  const ast = parseAst(code);
  const funcs = new Map();
  const lets = new Map();
  const pattern = (p, f) => {
    if (!p) return;
    if (p.type === 'Identifier') f(p.name);
    else if (p.type === 'ObjectPattern') for (const q of p.properties) pattern(q.value || q.argument, f);
    else if (p.type === 'ArrayPattern') for (const q of p.elements) pattern(q, f);
    else if (p.type === 'RestElement') pattern(p.argument, f);
    else if (p.type === 'AssignmentPattern') pattern(p.left, f);
  };
  for (const st of ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (!d) continue;
    if (d.type === 'FunctionDeclaration' && d.id) funcs.set(d.id.name, d);
    else if (d.type === 'VariableDeclaration' && d.kind !== 'var') for (const x of d.declarations) pattern(x.id, (n) => lets.set(n, st.start));
    else if (d.type === 'ClassDeclaration' && d.id) lets.set(d.id.name, st.start);
  }
  const isFn = (n) => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'FunctionDeclaration');
  const out = [];
  const seenFn = new Set();
  const seenRep = new Set();
  const walk = (node, pos, chain) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'Identifier') {
      const decl = lets.get(node.name);
      if (decl !== undefined && decl > pos && chain.length) {
        const key = `${pos}|${chain.join('>')}|${node.name}`;
        if (!seenRep.has(key)) { seenRep.add(key); out.push({ line: lineOf(pos), chain: chain.concat(node.name), declLine: lineOf(decl) }); }
      }
      return;
    }
    if (isFn(node)) return;
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      if (isFn(node.callee)) walk(node.callee.body, pos, chain.concat('IIFE'));
      if (node.callee.type === 'Identifier' && funcs.has(node.callee.name)) {
        const key = `${node.callee.name}@${pos}`;
        if (!seenFn.has(key)) { seenFn.add(key); walk(funcs.get(node.callee.name).body, pos, chain.concat(node.callee.name)); }
      }
    }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      if (node.type === 'MemberExpression' && k === 'property' && !node.computed) continue;
      if ((node.type === 'Property' || node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') && k === 'key' && !node.computed) continue;
      const v = node[k];
      if (Array.isArray(v)) for (const x of v) walk(x, pos, chain);
      else if (v && typeof v.type === 'string') walk(v, pos, chain);
    }
  };
  for (const st of ast.body) {
    if (st.type === 'FunctionDeclaration' || st.type === 'ImportDeclaration' || st.type === 'ClassDeclaration') continue;
    walk(st, st.start, []);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2] || join(here, '..');
  const list = await tdzSuspects(readFileSync(join(dir, 'index.html'), 'utf8'));
  console.log(`podejrzenia TDZ (przez wywołania z poziomu modułu): ${list.length}`);
  for (const s of list) console.log(`${s.line} → ${s.chain.join(' → ')} (deklaracja w ${s.declLine})`);
}
