// TERRA NOVA — wezwania i uzbrojenie. Wezwania: łuk uniesiony wyżej i zalany porcelaną, a okręty rezerwy siedzą na wstędze jak kamee (biała rzeźba
// na granacie). Uzbrojenie: ten sam łuk stoi pionowo i jest krawędzią kolumny przy prawej stronie, a okręt w doku zostaje cały odsłonięty.
import { OKRETY, naTekst, obraz } from '../dane.js';
import { napis } from '../kroj.js';
import { B, STRONA, doKroju, lukEl } from './terra-nova-rysik.js';

export const SZCZYT_WEZWAN = 356;
const wst = (el, v) => { if (el && el._v !== v) { el._v = v; el.innerHTML = v; } }, kl = (el, n, v) => { if (el) el.classList.toggle(n, !!v); };
const lit = (t, odmiana = 'dumny', swiatlo = 0) => napis(doKroju(t), { odmiana, swiatlo });
const odmien = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
export const czas = (s) => { s = Math.ceil(s); return s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`; };
const ROZKAZY = [['eskorta', 'Eskorta'], ['atak', 'Atak'], ['powrót', 'Powrót']];

// ==== WEZWANIA
export function wezwania({ korzen, S, P, L }) {
  const dom = document.createElement('section'); dom.className = 'ark wezwania';
  const karta = (r, i) => { const o = OKRETY[r.okret]; return `<div class="kar" data-i="${i}"><button class="kamea" data-a="ile|${i}|1" aria-label="Dołóż: ${o.nazwa}"><img src="${obraz(`${o.plik}-${o.skos ? 'skos' : 'gora'}`)}" alt=""><svg viewBox="0 0 202 104" aria-hidden="true"><path d="M101 -5A108 57 0 0 1 101 109A108 57 0 0 1 101 -5" pathLength="100"/></svg><em></em></button><h3>${lit(o.nazwa)}</h3><p>${o.klasa} · ${r.rola[0].toLowerCase() + r.rola.slice(1)}</p><div class="szt"></div><div class="kiedy"></div><div class="ilosc"><button data-a="ile|${i}|-1" aria-label="Mniej">−</button><b></b><button data-a="ile|${i}|1" aria-label="Więcej">+</button><button class="jeden" data-jeden="${i}">Wezwij jeden</button></div></div>`; };
  dom.innerHTML = `<div class="skrz zywe"><h4>Twoje skrzydło</h4><ul></ul></div>${S.Z.rezerwa.map(karta).join('')}
    <div class="miejsce-przylotu"><h4>Gdzie przylecą</h4>${[['przy-mnie', 'Przy mnie'], ['skrzydlo', 'Na skrzydłach'], ['pod-kursorem', 'Pod kursorem']].map(([id, n]) => `<button data-a="punkt|${id}">${n}</button>`).join('')}</div>
    <div class="wezwij"><button class="glowny" data-a="wezwij"><s></s><span class="nap"></span><i>Enter</i></button><button class="poboczny wsz" data-a="wezwijWszystkie"></button><button class="poboczny odw" data-a="odwolaj"></button></div><button class="wroc" data-a="ekran|walka"><i>Esc</i>Wróć do lotu</button>`;
  korzen.append(dom);
  const $ = (s) => dom.querySelector(s), karty = [...dom.querySelectorAll('.kar')], lista = $('.skrz ul'), skrz = $('.skrz'), gl = $('.glowny'), pas = gl.querySelector('s'), wsz = $('.wsz'), odw = $('.odw'), punkty = [...dom.querySelectorAll('.miejsce-przylotu button')], luki = karty.map((k) => ({ p: k.querySelector('path'), em: k.querySelector('.kamea em') }));
  dom.addEventListener('click', (e) => {
    const b = e.target.closest('[data-jeden],[data-roz]'); if (!b) return;
    if (b.dataset.roz) { const [typ, id] = b.dataset.roz.split('|'); S.skrzydlo.forEach((s, i) => { if (s.typ === typ && s.rozkaz !== id) S.akcja('rozkaz', i, id); }); return; }
    // „Wezwij jeden”: sama sztuka tego typu, bez ruszania tego, co gracz już zaznaczył
    const i = +b.dataset.jeden; if (!S.gotowe[i]) return; const byly = S.zaznaczone.slice(); byly.forEach((n, k) => n && S.akcja('ile', k, -n)); S.akcja('ile', i, 1); S.akcja('wezwij'); byly.forEach((n, k) => n && S.akcja('ile', k, n));
  });
  function odswiez() {
    const u = L.u, m = L.m, kr = SZCZYT_WEZWAN * u, n = karty.length, co = Math.min(238, 1010 / n);
    skrz.style.width = `${Math.min(430 * u, L.polowa - (n / 2 * co * m + 50) * u)}px`;
    karty.forEach((k, i) => {
      const x = L.x((i - (n - 1) / 2) * co), r = S.Z.rezerwa[i], got = S.gotowe[i], zaz = S.zaznaczone[i], leci = S.lot.filter((l) => l.typ === r.okret).length; k.style.transform = `translate(${x}px,${L.y(x, kr) + 7 * u}px) translate(-50%,0)`; k.style.width = `${(co * m - 8) * u}px`;
      kl(k, 'wybrany', zaz > 0); kl(k, 'brak', !got && !leci); kl(k, 'leci', leci);
      wst(k.querySelector('.szt'), `<span class="kropki">${Array.from({ length: r.wszystkie }, (_, q) => `<u class="${q < zaz ? 'z' : q < got ? 'g' : q < got + leci ? 'l' : ''}"></u>`).join('')}</span><span>gotowe ${got} z ${r.wszystkie}</span>`);
      wst(k.querySelector('.kiedy'), got ? `przylot ${r.przylot} s` : leci ? `${odmien(leci, 'leci', 'lecą', 'leci')} ${leci}` : r.za ? `w naprawie ${czas(r.za)}` : 'wszystkie przy tobie');
      wst(k.querySelector('.ilosc b'), String(zaz)); const [a, w, j] = k.querySelectorAll('.ilosc button'); a.disabled = !zaz; w.disabled = zaz >= got; j.disabled = !got;
    });
    for (const b of punkty) b.setAttribute('aria-pressed', String(b.dataset.a === `punkt|${S.punkt}`));
    const w = S.wybraneIle, g = S.gotoweIle, l = S.lot.length, ok = (q) => `${q} ${odmien(q, 'OKRĘT', 'OKRĘTY', 'OKRĘTÓW')}`;
    wst(gl.querySelector('.nap'), lit(w ? `WEZWIJ ${ok(w)}` : l ? `${odmien(l, 'LECI', 'LECĄ', 'LECI')} ${ok(l)}` : g ? 'WYBIERZ OKRĘTY' : 'REZERWA PUSTA', 'dumny', .03)); kl(gl, 'nic', !w && !l); kl(gl, 'trwa', !w && l); gl.querySelector('i').hidden = !w; pas.hidden = !!w;
    wst(wsz, `Wezwij wszystkie ${g}`); wsz.hidden = !g; wst(odw, 'Odwołaj lecące'); odw.hidden = !l;
    // skrzydło: wiersz na typ okrętu, w nim każda sztuka osobno, więc cała lista mieści się bez przewijania
    const typy = new Map(); for (const s of S.skrzydlo) (typy.get(s.typ) || typy.set(s.typ, []).get(s.typ)).push(s);
    wst(lista, [...typy].map(([typ, L2]) => { const ile = L2.length, paski = (co, zle) => L2.map((s) => `<s class="${co === 'kadlub' && s.kadlub < .5 ? 'zle' : ''}" style="--v:${s[co]}"></s>${ile < 3 ? `<q>${Math.round(s[co] * 100)}%</q>` : ''}`).join('');
      return `<li class="n${Math.min(3, ile)}"><img src="${obraz(`${L2[0].okret.plik}-gora`)}" alt=""><div class="g"><b>${L2[0].okret.nazwa}${ile > 1 ? ` ×${ile}` : ''}</b><span class="roz">${ROZKAZY.map(([id, t]) => { const z = L2.filter((s) => s.rozkaz === id).length; return `<button data-roz="${typ}|${id}" aria-pressed="${z === ile ? 'true' : z ? 'mixed' : 'false'}">${t}</button>`; }).join('')}</span></div><div class="p t"><span>Tarcza</span>${paski('tarcza')}</div><div class="p k"><span>Kadłub</span>${paski('kadlub')}</div></li>`; }).join(''));
  }
  function krok() {
    let ost = 0, raz = 1;
    luki.forEach((q, i) => {
      const typ = S.Z.rezerwa[i].okret; let za = 1e9, cz = 1; for (const l of S.lot) { if (l.typ === typ && l.za < za) { za = l.za; cz = l.razem; } if (l.za > ost) { ost = l.za; raz = l.razem; } }
      const v = za > 1e8 ? '0 100' : `${(100 * (1 - za / cz)).toFixed(1)} 100`, t = za > 1e8 ? '' : `za ${Math.ceil(za)} s`; if (q.v !== v) q.p.style.strokeDasharray = q.v = v; if (q.t !== t) q.em.textContent = q.t = t;
    });
    const v = `scaleX(${ost ? (1 - ost / raz).toFixed(4) : 0})`; if (pas._t !== v) pas.style.transform = pas._t = v;
  }
  /** Na obrazie gry: złote kręgi w miejscach, w które przylecą zaznaczone okręty. */
  function zapowiedz(g) {
    const u = L.u, lista = []; S.Z.rezerwa.forEach((r, i) => { for (let k = 0; k < S.zaznaczone[i]; k++) lista.push(OKRETY[r.okret]); }); for (const l of S.lot) lista.push(l.okret); if (!lista.length) return;
    const m = P.mysz, srod = S.punkt === 'pod-kursorem' ? (m.nad && m.y < L.y(m.x, P.krLuku) ? [m.x, m.y] : [P.W * .5 + 420 * u, P.H * .3]) : (() => { const p = P.naEkran(2560, 720); return [p.x, p.y]; })();
    lista.slice(0, 12).forEach((o, i) => { const s = i % 2 ? 1 : -1, rz = Math.floor(i / 2), n = lista.length; let x, y; if (S.punkt === 'skrzydlo') { x = srod[0] + s * (430 + rz * 105) * P.k / .75; y = srod[1] + (60 + rz * 46) * P.k / .75; } else if (S.punkt === 'pod-kursorem') { const a = i / Math.min(12, n) * 6.283 - 1.57, r = n === 1 ? 0 : 92 * u; x = srod[0] + Math.cos(a) * r; y = srod[1] + Math.sin(a) * r * .643; } else { const a = -2.75 + (i + .5) / Math.min(12, n) * 2.36; x = srod[0] + Math.cos(a) * 560 * P.k / .75; y = srod[1] + Math.sin(a) * 270 * P.k / .75; }
      const q = (12 + Math.sqrt(o.m) * .42) * u; if (y > L.y(Math.max(0, Math.min(P.W, x)), P.krLuku) - 60 * u) return; lukEl(g, x, y, q, q * .643, 0, 7, u, B.zloto, 1.9, 1.7); g.beginPath(); g.arc(x, y, 2.4 * u, 0, 7); g.fillStyle = STRONA.swoj; g.fill(); });
  }
  return { dom, odswiez, krok, zapowiedz };
}

// ==== UZBROJENIE
/** Znaki grup z góry, jak prawdziwe gniazda: działo, bateria, wyrzutnia, obrona. Krążek od spodu kadłuba ma brzeg przerywany. */
const ZNAK = { 1: '<circle r="4.6"/><path d="M4.6 0H12"/>', 2: '<circle cx="-2" r="5.6"/><path d="M3 -2.8H12.4M3 2.8H12.4"/>', 3: '<path d="M-5 -7L8 0L-5 7Z"/>', 4: '<circle r="3"/><path d="M0 -10V-6M0 10V6M-10 0H-6M10 0H6"/>' };
const krazek = (g) => `<svg viewBox="-20 -20 40 40" aria-hidden="true"><circle class="obw" r="18"/><circle class="tlo" r="16.6"/><g>${ZNAK[g]}</g></svg>`;
const RZAD_GRUP = 30, WYS_GRUPY = 53;                                     // pierwszy wiersz grup na pionowym łuku i jego wysokość [u]

export function uzbrojenie({ korzen, S, P, L }) {
  const dom = document.createElement('section'); dom.className = 'ark uzbrojenie'; const klawisz = (g) => S.bronie.find((b) => b && b.grupa === g)?.k || null;
  dom.innerHTML = `<div class="kad zywe"><img src="${obraz(`${S.gracz.plik}-gora`)}" alt="">${S.gniazda.map((g) => `<button class="gn g${g.grupa}${g.gora ? '' : ' dno'}" data-a="gniazdo|${g.i}" style="left:${(g.x * 100).toFixed(2)}%;top:${(g.y * 100).toFixed(2)}%">${krazek(g.grupa)}<span></span></button>`).join('')}</div>
    <div class="metryka"><h1>${lit(S.gracz.nazwa, 'lekki')}</h1><p>${S.gracz.klasa[0].toUpperCase() + S.gracz.klasa.slice(1)}, ${naTekst(S.gracz.m)} m</p></div>${S.gniazda.some((g) => !g.gora) ? `<div class="spod dno g1">${krazek(1)}<span>Gniazdo od spodu kadłuba</span></div>` : ''}
    <div class="kol">${S.grupy.map((g) => `<button class="grupa g${g.id}" data-a="grupa|${g.id}"><span class="cyf">${klawisz(g.id) ? lit(klawisz(g.id), 'lekki') : '<small>Auto</small>'}</span><span class="n"><b>${g.nazwa}</b><em></em></span>${krazek(g.id)}</button>`).join('')}
      <div class="tresc"><div class="gl"><span>Zasięg</span><span>Obrażenia</span><span>Moc</span></div><div class="cia"></div>
        <div class="bilans"><h4>Cały okręt</h4><div class="w"></div></div>
        <div class="zamow"><h4></h4><p class="co"></p><dl></dl><button class="glowny" data-a="zamien"><s></s><span class="nap"></span><i>Enter</i></button></div>
        <div class="stopka"><button class="poboczny" data-a="fabryczne">Przywróć fabryczne</button><button class="wroc" data-a="ekran|walka"><i>Esc</i>Wróć do lotu</button></div></div></div>`;
  korzen.append(dom);
  const $ = (s) => dom.querySelector(s), gn = [...dom.querySelectorAll('.gn')], grupy = [...dom.querySelectorAll('.grupa')], kad = $('.kad'), kol = $('.kol'), dok = korzen.querySelector('.dok'), gl = $('.glowny'), pas = gl.querySelector('s'), K = { l: 0, t: 0, w: 1, h: 1 };
  const roz = (v, m, wiecej, j = '') => (Math.abs(v) < (m ? .05 : .5) ? '' : `<small class="${(v > 0) === wiecej ? 'lep' : 'gor'}">${v > 0 ? '▲' : '▼'} ${naTekst(Math.abs(v), m)}${j}</small>`);
  const ma = {}; let przed = null, podMysza = -1;
  // gniazda stoją gęsto: liczy się najbliższe myszy (co najmniej 32 px na trafienie), a nie to, które leży na wierzchu
  const najblizsze = (e) => { const p = P.punkt(e); let n = -1, d = Math.max(17, 21 * L.u); S.gniazda.forEach((g, i) => { const q = Math.hypot(K.l + g.x * K.w - p.x, K.t + g.y * K.h - p.y); if (q < d) { d = q; n = i; } }); return n; };
  const wskaz = (n) => { if (n === podMysza) return; kl(gn[podMysza], 'pod', false); podMysza = n; kl(gn[n], 'pod', true); kad.style.cursor = n < 0 ? '' : 'pointer'; };
  kad.addEventListener('pointermove', (e) => wskaz(najblizsze(e))); kad.addEventListener('pointerleave', () => wskaz(-1));
  kad.addEventListener('click', (e) => { if (!e.detail) return; e.stopPropagation(); const n = najblizsze(e); if (n >= 0) S.akcja('gniazdo', n); });
  const montaz = (w) => `${Math.min(w.gotowe + 1, w.lista.length)} z ${w.lista.length}`;
  function odswiez() {
    const u = L.u, w = S.wymiana, G = S.grupaDoku(), nowa = S.bron(S.nowa), wGrupie = S.gniazda.filter((g) => g.grupa === S.grupa), wzor = S.gniazdo !== null ? S.gniazda[S.gniazdo] : wGrupie.find((g) => g.bron !== S.nowa) || wGrupie[0]; if (!w || !przed) przed = wzor?.bron ?? null; const teraz = S.bron(przed);
    // okręt w wolnym miejscu między lewym brzegiem a kolumną
    const wolne = L.k.lewa - P.x0, szer = Math.min(1350 * u, wolne - 84 * u, (P.H - 200 * u) / .4); Object.assign(K, { w: szer, h: szer * .4, l: P.x0 + (wolne - szer) / 2, t: P.H * .5 - szer * .2 }); Object.assign(kad.style, { width: `${K.w}px`, height: `${K.h}px`, left: `${K.l}px`, top: `${K.t}px` });
    $('.tresc').style.right = `${(L.k.wolna ? 62 : 28) * u}px`; kol.style.left = `${L.k.lewa}px`; kol.style.width = `${L.k.prawa - L.k.lewa}px`; dok.style.setProperty('--sx', `${L.k.lewa + L.R}px`); dok.style.setProperty('--ox', `${K.l + K.w * .5}px`);
    grupy.forEach((b, i) => {
      const y = (RZAD_GRUP + (i + .5) * WYS_GRUPY) * u, g = S.grupy[i], ile = new Map(); for (const q of S.gniazda) if (q.grupa === g.id) ile.set(q.bron, (ile.get(q.bron) || 0) + 1);
      const x = L.kx(y) - L.k.lewa + 24 * u; b.style.top = `${y - WYS_GRUPY / 2 * u}px`; b.style.left = `${x}px`; b.style.width = `${L.k.prawa - L.k.lewa - x - (L.k.wolna ? 62 : 28) * u}px`; b.setAttribute('aria-pressed', String(g.id === S.grupa));
      wst(b.querySelector('em'), w && S.gniazda[w.lista[0]].grupa === g.id ? `wymiana ${montaz(w)}` : [...ile].map(([id, k]) => `${S.bron(id)?.nazwa} ×${k}`).join(', '));
    });
    gn.forEach((b, i) => { const g = S.gniazda[i], tu = g.grupa === S.grupa, nr = w ? w.lista.indexOf(i) : -1; kl(b, 'tu', tu); kl(b, 'sam', S.gniazdo === i); kl(b, 'zm', tu && !w && S.doZamiany.includes(g)); kl(b, 'zrob', w && nr === w.gotowe); kl(b, 'juz', nr >= 0 && nr < w?.gotowe); wst(b.querySelector('span'), `${S.bron(g.bron)?.nazwa ?? 'Puste'}${g.gora ? '' : ', od spodu'}`); });
    const jest = (id) => { const n = wGrupie.filter((g) => g.bron === id).length; return w ? (id === w.bron ? `montaż ${montaz(w)}` : id === przed ? 'schodzi' : '') : n === wGrupie.length ? 'zamontowana' : n ? `w ${n} z ${wGrupie.length} gniazd` : ''; };
    wst($('.cia'), G.bronie.map((b) => { const st = jest(b.id), ta = teraz && b.id === teraz.id; return `<button class="br" data-a="nowa|${b.id}" aria-pressed="${b.id === S.nowa}"><b>${b.nazwa}${st ? `<small>${st}</small>` : ''}</b><strong>${b.cena ? `${naTekst(b.cena)} CR` : 'bez opłat'}</strong>${[[b.zasieg, 1, true, ' km'], [b.sila, 0, true, '/s'], [b.moc, 0, false, ' MW']].map(([v, m, wi, j], k) => `<span>${naTekst(v, m && v % 1 ? 1 : 0)}${j}${ta || !teraz ? '' : roz(v - [teraz.zasieg, teraz.sila, teraz.moc][k], m && (v - teraz.zasieg) % 1 ? 1 : 0, wi)}</span>`).join('')}</button>`; }).join(''));
    const a = S.bilans(false), z = S.bilans(true), top = { sila: Math.max(a.sila, z.sila) * 1.12, moc: Math.max(a.moc, z.moc) * 1.12, zasieg: 24 };
    wst($('.bilans .w'), [['sila', 'Obrażenia na sekundę', 0, true, ''], ['moc', 'Pobór mocy', 0, false, ' MW'], ['zasieg', 'Najdalszy strzał', 1, true, ' km']].map(([k, t, m, wi, j]) => `<div class="bl"><span>${t}</span><b>${roz(z[k] - a[k], m && (z[k] - a[k]) % 1 ? 1 : 0, wi)}${naTekst(z[k], m && z[k] % 1 ? 1 : 0)}${j}</b><s style="--v:${(z[k] / top[k]).toFixed(3)};--p:${(a[k] / top[k]).toFixed(3)}"></s></div>`).join(''));
    const ile = w ? w.lista.length : S.doZamiany.length, k = klawisz(S.grupa), miejsc = S.gniazdo !== null ? 'jedno gniazdo' : `${ile} ${odmien(ile, 'gniazdo', 'gniazda', 'gniazd')}`;
    wst($('.zamow h4'), lit(w ? S.bron(w.bron).nazwa : nowa.nazwa)); wst($('.zamow .co'), w ? `Zamiast ${teraz.nazwa}, montaż ${montaz(w)}` : ile ? `Zastąpi ${teraz.nazwa}, ${miejsc}` : 'Już zamontowana');
    wst($('.zamow dl'), `<div><dt>Klawisz</dt><dd>${k ? `<i>${k}</i>` : 'strzela sama'}</dd></div>${w ? '<div><dt>Zostało</dt><dd class="zost"></dd></div>' : ile ? `<div><dt>Cena</dt><dd>${naTekst(S.cena)} CR</dd></div><div><dt>Czas</dt><dd>${czas(S.czasWymiany)}</dd></div>` : ''}`); ma.z = null;
    wst(gl.querySelector('.nap'), lit(w ? 'WYMIANA' : 'ZAMIEŃ', 'dumny', .06)); kl(gl, 'nic', !w && !ile); kl(gl, 'trwa', w);
  }
  function krok() { const w = S.wymiana, v = `scaleX(${w ? Math.min(1, w.t / w.razem).toFixed(4) : 0})`; if (ma.v !== v) pas.style.transform = ma.v = v; if (w) { const z = `${Math.ceil(w.razem - w.t)} s`, el = $('.zost'); if (el && ma.z !== z) el.textContent = ma.z = z; } }
  const wysun = (dx) => { const v = dx > .3 ? `${dx.toFixed(1)}px 0` : 'none'; if (ma.dx !== v) kol.style.translate = ma.dx = v; };
  /** Podziałka grup na pionowej wstędze: wybrana ma złoty rowek, w czasie wymiany wypełnia się postępem. */
  function podzialka(g) {
    const u = L.u, w = S.wymiana; S.grupy.forEach((q, i) => { const y = (RZAD_GRUP + (i + .5) * WYS_GRUPY) * u, z = q.id === S.grupa; L.wpustPion(g, y - (z ? 19 : 15) * u, y + (z ? 19 : 15) * u, 7 * u, (z ? 6.6 : 4.2) * u, z && w ? w.t / w.razem : 1, z ? B.zloto : B.tusz); });
    g.fillStyle = 'rgba(13,34,54,.4)'; for (let y = RZAD_GRUP + 4.5 * WYS_GRUPY; y < 1066; y += WYS_GRUPY / 4) { const dl = Math.round((y - RZAD_GRUP) / WYS_GRUPY * 4) % 4 === 2 ? 7 : 4, Y = y * u; g.fillRect(L.kx(Y) + (8 - dl / 2) * u, Y - .6 * u, dl * u, 1.2 * u); }
  }
  return { dom, odswiez, krok, podzialka, wysun };
}

export const cssArkuszy = (px, f) => `
.ark h4{margin:0;font-weight:650;font-size:${f(15)};color:${B.tusz}}
.ark [hidden]{display:none!important}.ark button:disabled{opacity:.32;cursor:default}
.poboczny{font-size:${f(14)};font-weight:600;color:${B.tusz};border-bottom:max(1px,${px(1.3)}) solid rgba(13,34,54,.35);padding:${px(5)} ${px(1)};white-space:nowrap;transition:color .15s,border-color .15s}
.poboczny:hover:not(:disabled){color:${B.zlotoTusz};border-color:${B.zloto2}}

/* wezwania */
.kar{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;text-align:center}
.kamea{position:relative;width:${px(202)};height:${px(104)};margin-top:${px(-58)};border-radius:50%;background:radial-gradient(ellipse at 50% 38%,#4f7499,#23446a 58%,#12304c);box-shadow:0 0 0 ${px(3)} #fbf6ea,0 0 0 ${px(4.4)} rgba(13,34,54,.55),0 ${px(6)} ${px(18)} rgba(5,14,26,.4);transition:box-shadow .2s,scale .18s}
.kamea img{position:absolute;left:50%;top:50%;width:${px(212)};max-width:none;transform:translate(-50%,-53%);filter:drop-shadow(0 ${px(5)} ${px(5)} rgba(5,14,26,.55));transition:opacity .2s}
.kamea:hover{scale:1.03}
.kamea svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;fill:none;stroke:${B.zloto2};stroke-width:5.4;opacity:0;transition:opacity .2s}.leci .kamea svg{opacity:1}
.leci .kamea{box-shadow:0 0 0 ${px(3)} #fbf6ea,0 0 0 ${px(8)} rgba(13,34,54,.8),0 ${px(6)} ${px(18)} rgba(5,14,26,.4)}
.kamea em{position:absolute;left:50%;top:${px(-9)};transform:translate(-50%,-50%);padding:${px(3)} ${px(11)} ${px(4)};border-radius:${px(20)};background:${B.papier};color:${B.tusz};font-weight:700;font-size:${f(14)};line-height:1.2;white-space:nowrap;font-variant-numeric:tabular-nums;box-shadow:0 0 0 max(1px,${px(1.4)}) rgba(13,34,54,.7);opacity:0;transition:opacity .2s}.leci .kamea em{opacity:1}
.wybrany:not(.leci) .kamea{box-shadow:0 0 0 ${px(3)} #fbf6ea,0 0 0 ${px(6)} ${B.zloto2},0 ${px(6)} ${px(18)} rgba(5,14,26,.4)}
.brak .kamea{cursor:default}.brak .kamea img{opacity:.42}
.kar h3{margin:${px(14)} 0 0;font-size:${px(17)};line-height:1;font-weight:400;white-space:nowrap}
.kar p{margin:${px(8)} 0 0;color:${B.tusz2};font-size:${f(14)};white-space:nowrap}
.szt{display:flex;align-items:center;gap:${px(8)};margin-top:${px(5)};font-size:${f(14)};font-weight:600;color:${B.tusz};white-space:nowrap}
.kiedy{font-size:${f(14)};color:${B.tusz};white-space:nowrap}
.kropki{display:flex;gap:${px(3.5)}}
.kropki u{width:${px(9)};height:${px(9)};border-radius:50%;border:max(1px,${px(1.5)}) solid rgba(13,34,54,.35);transition:background .18s,border-color .18s}
.kropki u.g{background:${B.tusz};border-color:${B.tusz}}.kropki u.z{background:${B.zloto};border-color:${B.zloto2}}.kropki u.l{border-color:${B.zloto2}}
.ilosc{display:flex;align-items:center;margin-top:${px(7)};height:${px(30)};white-space:nowrap}
.ilosc>button:not(.jeden){width:${px(30)};height:${px(30)};border-radius:50%;border:max(1px,${px(1.4)}) solid rgba(13,34,54,.45);text-align:center;font-size:${f(18)};line-height:1;font-weight:500;transition:background .15s,color .15s}
.ilosc>button:not(.jeden):hover:not(:disabled){background:${B.tusz};color:${B.papier}}
.ilosc b{width:${px(34)};font-size:${f(19)};font-weight:650;font-variant-numeric:tabular-nums}
.jeden{margin-left:${px(14)};font-size:${f(13)};font-weight:600;color:${B.zlotoTusz};transition:color .15s}.jeden:hover:not(:disabled){color:${B.tusz}}
.skrz{position:absolute;left:calc(var(--x0) + ${px(34)});bottom:${px(14)}}
.skrz li{display:grid;grid-template-columns:${px(62)} 1fr;align-items:center;column-gap:${px(10)};padding:${px(4)} 0 ${px(4.5)};border-top:1px solid rgba(13,34,54,.14);white-space:nowrap}.skrz h4{margin:0 0 ${px(4)} ${px(72)};line-height:1.2}
.skrz img{grid-row:1/4;width:${px(62)};height:${px(34)};object-fit:contain;filter:drop-shadow(0 1px 1px rgba(5,14,26,.5)) brightness(.8)}
.skrz .g{display:flex;justify-content:space-between;align-items:baseline;line-height:1.16}.skrz .g b{font-weight:650;font-size:${f(14.5)}}
.skrz .p{display:flex;align-items:center;gap:${px(5)};line-height:1.12;--c:#2b86ab}.skrz .p.k{--c:${B.tusz}}.skrz .p span{width:${px(46)};font-size:${f(12)};color:${B.tusz2}}
.skrz .p s{flex:0 1 ${px(31)};height:${px(5.5)};border-radius:9px;background:linear-gradient(90deg,var(--c) calc(var(--v)*100%),#fffdf6 0);box-shadow:0 0 0 max(1px,${px(1.1)}) rgba(13,34,54,.55)}.skrz .p s.zle{--c:#c3281b}
.skrz .n1 s{flex-basis:${px(188)}}.skrz .n2 s{flex-basis:${px(76)}}.skrz q{quotes:none;width:${px(36)};font-size:${f(12)};font-weight:600;font-variant-numeric:tabular-nums}
.roz{display:flex;gap:${px(14)}}
.roz button{font-size:${f(13)};color:${B.tusz2};padding:${px(3)} 0 ${px(1)};border-bottom:${px(2)} solid transparent;transition:color .15s,border-color .15s}.roz button:hover{color:${B.tusz}}
.roz button[aria-pressed=true]{color:${B.tusz};font-weight:700;border-color:${B.zloto2}}.roz button[aria-pressed=mixed]{color:${B.tusz};border-bottom-style:dotted;border-color:${B.zloto2}}
.miejsce-przylotu{position:absolute;right:calc(var(--x0) + ${px(34)});bottom:${px(70)};width:${px(300)};display:flex;flex-direction:column;align-items:flex-start}
.miejsce-przylotu h4{margin-bottom:${px(6)}}
.miejsce-przylotu button{position:relative;padding:${px(6)} 0 ${px(6)} ${px(26)};font-size:${f(14.5)};color:${B.tusz2};transition:color .15s}
.miejsce-przylotu button::before{content:'';box-sizing:border-box;position:absolute;left:0;top:50%;width:${px(14)};height:${px(14)};margin-top:${px(-7)};border-radius:50%;border:max(1px,${px(1.6)}) solid rgba(13,34,54,.45);transition:.16s}
.miejsce-przylotu button:hover{color:${B.tusz}}
.miejsce-przylotu button[aria-pressed=true]{color:${B.tusz};font-weight:650}.miejsce-przylotu button[aria-pressed=true]::before{border:${px(4.5)} solid ${B.zloto2}}
.wezwij{position:absolute;left:50%;bottom:${px(20)};transform:translateX(-50%);display:flex;align-items:center;gap:${px(26)}}.wezwij .trwa{padding-right:${px(34)}}

/* uzbrojenie: łuki tła mają wspólny środek z krawędzią kolumny */
.dok{position:absolute;inset:0;opacity:0;pointer-events:none;background:repeating-radial-gradient(circle at var(--sx) 50%,transparent 0 ${px(90.4)},rgba(255,250,238,.1) ${px(91)} ${px(91.9)},transparent ${px(92.5)} ${px(91.425)}),radial-gradient(ellipse ${px(1150)} 88% at var(--ox) 47%,#6d8fae,#3f658a 42%,#1d3f61 92%)}
.kad{position:absolute}.kad img{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 ${px(22)} ${px(22)} rgba(5,14,26,.5))}
.g1{--g:#0d2236}.g2{--g:#8d2458}.g3{--g:#a8430f}.g4{--g:#0b6f78}
.gn{position:absolute;width:${px(30)};height:${px(30)};margin:${px(-15)};transition:opacity .18s,scale .18s;z-index:1;scale:.8}
.ark svg .obw{fill:none;stroke:rgba(5,14,26,.9);stroke-width:3}.ark svg .tlo{fill:${B.papier};stroke:var(--g);stroke-width:2.4}.ark .dno svg .tlo{fill:rgba(246,239,225,.72);stroke-width:3.6;stroke-dasharray:14.5 11.57;stroke-dashoffset:7.25}.ark .dno svg .obw{stroke:rgba(5,14,26,.45);stroke-width:1.4}
.gn svg,.spod svg,.grupa>svg{width:100%;height:100%;display:block;overflow:visible}
.gn svg g,.spod svg g,.grupa>svg g{fill:none;stroke:var(--g);stroke-width:2.7;stroke-linecap:round;stroke-linejoin:round}
.gn.tu{scale:1;z-index:2}.gn.pod{scale:1.16;z-index:4}.gn:focus-visible{outline:${px(2)} solid #fff;border-radius:50%}
.gn::before{content:'';position:absolute;inset:${px(-5)};border-radius:50%;border:${px(3)} solid ${B.zloto};box-shadow:0 0 0 max(1px,${px(1.2)}) rgba(5,14,26,.7),0 0 0 max(1px,${px(1.2)}) rgba(5,14,26,.7) inset;opacity:0;scale:.7;transition:opacity .18s,scale .18s}
.gn.zm::before{opacity:1;scale:1}.gn.sam::before{opacity:1;scale:1.14}.gn.sam svg .tlo{fill:#fff}
.gn.zrob::before{opacity:1;scale:1.16;border-right-color:transparent;box-shadow:none;animation:kreci .9s linear infinite}.gn.juz svg .tlo{fill:${B.zloto}}
@keyframes kreci{to{rotate:360deg}}
.gn span{position:absolute;left:50%;bottom:calc(100% + ${px(8)});translate:-50% 0;padding:${px(4)} ${px(11)} ${px(5)};border-radius:${px(20)};background:${B.papier};color:${B.tusz};font-size:${f(13)};font-weight:600;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s;box-shadow:0 0 0 max(1px,${px(1.2)}) rgba(5,14,26,.6)}.gn.pod span,.gn:focus-visible span{opacity:1}
.metryka{position:absolute;left:calc(var(--x0) + ${px(40)});top:${px(34)};color:#fff8ea}.metryka h1{margin:0;font-size:${px(26)};line-height:1;font-weight:400}.metryka p{margin:${px(11)} 0 0;font-size:${f(14)};color:#dfe8ee}
.spod{position:absolute;left:calc(var(--x0) + ${px(40)});bottom:${px(30)};display:flex;align-items:center;gap:${px(10)};color:#f2ede1;font-size:${f(13.5)}}.spod svg{width:${px(24)};height:${px(24)}}
.kol{position:absolute;top:0;bottom:0}
.grupa{position:absolute;height:${px(WYS_GRUPY)};display:flex;align-items:center;gap:${px(12)};white-space:nowrap}
.cyf{width:${px(36)};font-size:${px(30)};line-height:1;display:flex;justify-content:center;color:${B.tusz}}.cyf small{font-size:${f(12.5)};color:${B.tusz2};font-weight:600}
.grupa .n{flex:1;min-width:0;line-height:1.24}.grupa b{display:block;font-size:${f(16.5)};font-weight:650}.grupa em{display:block;font-size:${f(13.5)};color:${B.tusz2};overflow:hidden;text-overflow:ellipsis}
.grupa>svg{flex:none;width:${px(28)};height:${px(28)};transition:scale .18s}.grupa[aria-pressed=true]>svg{scale:1.14}
.grupa b,.grupa .cyf{transition:color .15s}.grupa:hover b,.grupa:hover .cyf,.grupa[aria-pressed=true] b,.grupa[aria-pressed=true] .cyf{color:${B.zlotoTusz}}.grupa[aria-pressed=true] b{font-weight:750}
.tresc{position:absolute;left:${px(64)};right:${px(28)};top:${px(RZAD_GRUP + 4 * WYS_GRUPY + 14)};bottom:${px(20)};display:flex;flex-direction:column}
.gl,.br{display:grid;grid-template-columns:1fr 1.18fr 1fr;padding:0 ${px(14)}}.gl{font-size:${f(12.5)};color:${B.tusz2};padding-top:${px(9)};padding-bottom:${px(3)};border-top:1px solid rgba(13,34,54,.2)}
.br{position:relative;width:100%;padding-top:${px(8)};padding-bottom:${px(9)};border-top:1px solid rgba(13,34,54,.14);white-space:nowrap;row-gap:${px(1)};align-items:baseline;transition:background .15s}
.br b{grid-column:1/3;font-size:${f(17)};font-weight:650}.br b small{margin-left:${px(9)};font-size:${f(12.5)};font-weight:550;color:${B.zlotoTusz}}
.br strong{text-align:right;font-size:${f(14.5)};font-weight:600;font-variant-numeric:tabular-nums}
.br span{font-size:${f(15)};font-weight:550;font-variant-numeric:tabular-nums}.br span small,.bl small{margin-left:${px(6)};font-size:${f(12.5)};font-weight:600;color:${B.tusz2}}small.lep{color:#0d5c7c!important}small.gor{color:#a04a1c!important}
.br:hover{background:rgba(255,255,255,.65)}
.br[aria-pressed=true]{background:#fffdf7;border-radius:${px(16)};border-color:transparent;box-shadow:0 0 0 max(1px,${px(1.9)}) ${B.zloto2} inset}.br[aria-pressed=true]+.br{border-color:transparent}
.bilans{margin-top:auto;padding:0 ${px(14)}}
.bl{display:grid;grid-template-columns:1fr auto;align-items:baseline;margin-top:${px(6)}}.bl span{font-size:${f(14)};color:${B.tusz2}}.bl b{font-size:${f(16)};font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}.bl small{margin:0 ${px(9)} 0 0}
.bl s{grid-column:1/3;position:relative;height:${px(5)};margin-top:${px(3)};border-radius:9px;background:linear-gradient(90deg,${B.tusz} calc(var(--v)*100%),#fffdf6 0);box-shadow:0 0 0 max(1px,${px(1.1)}) rgba(13,34,54,.5)}.bl s::after{content:'';position:absolute;left:calc(var(--p)*100%);top:${px(-3)};bottom:${px(-3)};width:${px(3)};margin-left:${px(-1.5)};background:${B.zloto2};border-radius:9px}
.zamow{margin-top:${px(20)};padding-top:${px(15)};border-top:1px solid rgba(13,34,54,.2)}.zamow h4,.zamow .co,.zamow dl{padding:0 ${px(14)}}
.zamow h4{font-size:${px(19)};line-height:1;font-weight:400;white-space:nowrap}.zamow .co{margin:${px(9)} 0 ${px(8)};font-size:${f(14)};color:${B.tusz2};white-space:nowrap}
.zamow dl{display:flex;gap:${px(28)};margin:0 0 ${px(13)};height:${px(44)}}.zamow dt{font-size:${f(12.5)};color:${B.tusz2}}.zamow dd{margin:0;font-size:${f(16)};font-weight:650;white-space:nowrap;line-height:1.5}.zamow dd i{margin:0;padding:${px(3.5)} ${px(12)};font-size:${f(14)}}
.zamow .glowny{width:100%}.zamow .trwa i{display:none}
.stopka{display:flex;justify-content:space-between;align-items:center;margin-top:${px(14)};padding:0 ${px(6)}}.stopka .poboczny{font-size:${f(13)}}.stopka .wroc{position:static}
`;
