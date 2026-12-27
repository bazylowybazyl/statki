const ringZiemi = ctx => ctx.uklad.planets.find(p => p.ringTN)?.ringTN;

export const modulSzerokiegoRingu = {
  nazwa: 'ringSzeroki',
  async start(ctx) {
    const ring = ringZiemi(ctx);
    if (!ring?.ladRingu) return;
    const [{ utworzLad }, { obrazLadu }, siec, { mapaPodloza }, { osadyLadu }] = await Promise.all([
      import('../../game/ringSzeroki/teren.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../game/ringSzeroki/siatka.js'), import('../../../dema/planeta-seamless/podloze.js'),
      import('../../game/ringSzeroki/osady.js')
    ]);
    this.lad = utworzLad(ring.plan.orbita);
    this.obraz = obrazLadu(ctx.Core3D, this.lad, ring.plan.srodek, siec, mapaPodloza(true), osadyLadu(this.lad));
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam.position);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz } = this;
    return {
      stan: () => obraz.stan(),
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
