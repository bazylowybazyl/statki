/**
 * Zmienne shadera z powrotem w `main`. Od r188 three deklaruje je w module (`var<private> nodeVar0 : f32;`), a nie na początku `main`.
 * Znaczenie jest to samo (każde wywołanie shadera ma własne, od zera), ale strażnicy przypisań i tłumacze WGSL → JS szukają ich w `main`.
 * Zmienna, którą czyta też inna funkcja (bez własnej o tej nazwie), zostaje w module. Drugie wywołanie nic nie zmienia.
 */
export function zmienneWMain(wgsl) {
  if (typeof wgsl !== 'string') return wgsl;
  const od = wgsl.search(/^\/\/ vars$/m), fn = wgsl.lastIndexOf('fn main');
  if (od < 0 || fn < od) return wgsl;
  const koniec = wgsl.indexOf('\n// ', od + 3), spis = wgsl.slice(od, koniec), funkcje = wgsl.slice(koniec, fn), lokalne = [], wspolne = new Set();
  for (const [f] of funkcje.matchAll(/^fn [\s\S]*?^\}/gm)) {
    const wlasne = new Set([...f.matchAll(/\bvar (\w+)/g)].map((m) => m[1]));
    for (const [n] of f.matchAll(/\b[A-Za-z_]\w*/g)) if (!wlasne.has(n)) wspolne.add(n);
  }
  const zostaje = spis.replace(/^var<private> (\w+) : ([^;]+);\n?/gm, (wiersz, nazwa, typ) => {
    if (wspolne.has(nazwa)) return wiersz;
    lokalne.push(`\tvar ${nazwa} : ${typ};`);
    return '';
  });
  if (!lokalne.length) return wgsl;
  const main = wgsl.slice(fn), start = main.indexOf('{', main.search(/\)\s*(->[^{]*)?\{/)) + 1;
  return wgsl.slice(0, od) + zostaje + funkcje + main.slice(0, start) + '\n\t// vars\n' + lokalne.join('\n') + '\n' + main.slice(start);
}

/**
 * Wartości pośrednie z powrotem w miejscu użycia. Od r188 three zapisuje je jako `let nodeConst0 = …;`, gdy czyta je kilka miejsc.
 * Dla testów, które szukają w kodzie całego wyrażenia; `ktore` wybiera wyrażenia (wielki shader rozwinięty w całości rośnie wykładniczo). Nazwy powtarzają się między funkcjami, więc każda funkcja idzie osobno.
 */
export function staleWMiejscu(wgsl, ktore = /./) {
  return wgsl.replace(/^fn [\s\S]*?^\}/gm, (f) => {
    const stale = new Map(), wstaw = (t) => t.replace(/\bnodeConst\d+\b/g, (n) => stale.get(n) ?? n);
    return f.split('\n').flatMap((w) => {
      const m = w.match(/^\s*let (nodeConst\d+) = (.*);\s*$/);
      if (!m || !ktore.test(m[2])) return [wstaw(w)];
      stale.set(m[1], wstaw(m[2]));
      return [];
    }).join('\n');
  });
}

/**
 * Funkcje pomocnicze three wpisane w miejsce wywołania. Od r188 nie mają nazw (`fn126` zamiast `V_GGX_SmithCorrelated`), a numer zależy od materiału,
 * więc tłumacze WGSL → JS nie mogą ich znać z nazwy. Rozwija tylko bezimienne funkcje bez rozgałęzień: ciąg przypisań i jeden `return`.
 */
export function funkcjeWMiejscu(wgsl) {
  const funkcje = new Map();
  for (const [, nazwa, parametry, cialo] of wgsl.matchAll(/^fn (fn\d+) \(([^)]*)\)[^{]*\{([\s\S]*?)^\}/gm)) {
    const f = prosta(parametry, cialo);
    if (f) funkcje.set(nazwa, f);
  }
  if (!funkcje.size) return wgsl;
  const od = wgsl.lastIndexOf('fn main');
  return wgsl.slice(0, od) + rozwin(wgsl.slice(od), funkcje);
}
const podstaw = (t, m) => t.replace(/(?<![.\w])[A-Za-z_]\w*/g, (n) => m.get(n) ?? n);
/** Funkcja jako wyrażenie z parametrów albo null, gdy ma gałęzie, pętle lub zapis do składowej. */
function prosta(parametry, cialo) {
  const nazwy = [...parametry.matchAll(/(\w+) :/g)].map((m) => m[1]), wartosci = new Map();
  for (const w of cialo.split(';').map((s) => s.trim()).filter(Boolean)) {
    if (/^var \w+ : [\w<>]+$/.test(w)) continue;
    const m = /^(?:let )?(\w+) = ([\s\S]+)$/.exec(w), r = /^return ([\s\S]+)$/.exec(w);
    if (r) return { nazwy, wynik: podstaw(r[1], wartosci) };
    if (!m || /[{}]/.test(w)) return null;
    wartosci.set(m[1], `( ${podstaw(m[2], wartosci)} )`);
  }
  return null;
}
function rozwin(t, funkcje) {
  for (let m; (m = [...t.matchAll(/\b(fn\d+)\(/g)].reverse().find((x) => funkcje.has(x[1])));) {      // od końca: najpierw wywołania w argumentach
    const start = m.index + m[0].length, arg = []; let i = start, od = start, g = 1;
    for (; g; i++) { const c = t[i]; if (c === '(' || c === '[') g++; else if (c === ')' || c === ']') g--; if (g === 0 || (g === 1 && c === ',')) { arg.push(`( ${t.slice(od, i).trim()} )`); od = i + 1; } }
    const { nazwy, wynik } = funkcje.get(m[1]);
    t = `${t.slice(0, m.index)}( ${podstaw(wynik, new Map(nazwy.map((n, k) => [n, arg[k]])))} )${t.slice(i)}`;
  }
  return t;
}
