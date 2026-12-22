// Czas karty osobno dla każdego etapu klatki Core3D (narzędzie `mars-gra.mjs --etapy`): każda para znaczników czasu
// dostaje nazwę kernela, passa sceny albo celu, a wynik to średnie ms na klatkę ze znacznikami.
export function licznikEtapow(C) {
  const R = C.renderer, B = R.backend, zegar = C._gpuClock;
  const nazwy = new Map(), suma = new Map();
  let etykieta = '', klatki = 0;
  const owin = (o, n, nazwa) => {
    const dawna = o[n];
    o[n] = function (...a) {
      const poprzednia = etykieta;
      etykieta = nazwa(a) || poprzednia;
      try { return dawna.apply(this, a); } finally { etykieta = poprzednia; }
    };
  };
  owin(R, 'compute', ([w]) => 'compute ' + ((Array.isArray(w) ? w : [w]).map(q => q?.name || '#' + q?.id).join('+')));
  owin(C, '_runScenePass', ([p]) => 'pass ' + (p.name || p.bucket || '?'));
  owin(C, '_renderPost', () => 'post');
  owin(C, '_renderSunShadowMask', () => 'maska Słońca');
  owin(C, '_renderFxDistortion', () => 'zniekształcenia');
  owin(C, '_renderOverlayLayer', () => 'nakładka');
  const znacznik = B.initTimestampQuery;
  B.initTimestampQuery = function (typ, uid, opis) {
    if (this.trackTimestamp) nazwy.set(uid, etykieta || 'cel ' + (R.getRenderTarget()?.texture?.name || 'kanwa'));
    return znacznik.call(this, typ, uid, opis);
  };
  const wynik = zegar.onResult;
  zegar.onResult = function (typ, czasy) {
    czasy?.forEach?.((ms, uid) => {
      const n = nazwy.get(uid);
      if (n === undefined) return;
      nazwy.delete(uid);
      const w = suma.get(n) ?? { ms: 0, n: 0 };
      w.ms += ms; w.n++;
      suma.set(n, w);
      if (n === 'pass bg' || n === 'pass tlo') klatki++;
    });
    return wynik.call(this, typ, czasy);
  };
  return {
    zeruj() { suma.clear(); nazwy.clear(); klatki = 0; },
    // Liczba klatek = liczba wystąpień passa, który jest dokładnie raz na klatkę.
    wynik() {
      const raz = Math.max(1, klatki || Math.min(...[...suma].filter(([n]) => n.startsWith('pass')).map(([, w]) => w.n)));
      return [...suma].map(([nazwa, w]) => ({ nazwa, ms: +(w.ms / raz).toFixed(3), razy: +(w.n / raz).toFixed(2) })).sort((a, b) => b.ms - a.ms);
    }
  };
}
