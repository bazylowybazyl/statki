const ringZiemi = ctx => ctx.uklad.planets.find(p => p.ringTN)?.ringTN;

export const modulSzerokiegoRingu = {
  nazwa: 'ringSzeroki',
  async start(ctx) {
    const ring = ringZiemi(ctx);
    if (!ring?.ladRingu) return;
    const [{ ladKonstrukcji }, { obrazLadu }, siec, { mapaPodloza }, { osadyLadu }, { wczytajKonstrukcje }, { wepnijTarcze }] = await Promise.all([
      import('../../game/ringSzeroki/ladKonstrukcji.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../game/ringSzeroki/siatka.js'), import('../../../dema/planeta-seamless/podloze.js'),
      import('../../game/ringSzeroki/osady.js'), import('../../3d/ringSzeroki/konstrukcja.js'), import('./tarcza.js')
    ]);
    this.lad = ladKonstrukcji(ring.plan.orbita, { obraz: true });
    this.obraz = obrazLadu(ctx.Core3D, this.lad, ring.plan.srodek, siec, mapaPodloza(true), osadyLadu(this.lad));
    this.tarcza = wepnijTarcze(ctx, ring.plan.orbita.ladRingu, ring.plan.srodek, (s) => this.konstrukcja?.impuls(s));
    this.konstrukcja = await wczytajKonstrukcje(ctx.Core3D, this.lad, ring.plan.srodek);
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam.position);
    this.czas = (this.czas ?? 0) + (t.dtGry || 0);
    this.konstrukcja?.ustaw(t.cam.position, t.cam, this.czas);
    this.tarcza?.klatka(t);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz, konstrukcja } = this, self = this;
    return {
      stan: () => obraz.stan(),
      konstrukcja: () => konstrukcja?.stan ?? null,
      pokazKonstrukcje: (widac) => konstrukcja?.pokaz(widac),
      tarcza: () => ({ fale: self.tarcza?.F.siatki.filter((m) => m.visible).length ?? 0, bok: (s, z) => self.tarcza?.T.bok(s, z) }),
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
