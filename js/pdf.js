/* Draadplan – bladen opbouwen (kader, eendraadschema, situatieschema, legende) en PDF maken. Eenheid: mm. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});
  const { L, T } = EDS.prim;
  const K = 0.25; // schema-eenheden -> mm
  const FORMATS = { A4: [297, 210], A3: [420, 297] };
  const M = 8, TB = 30; // marge, hoogte titelblok

  const adresVan = (o) => [o.straat, [o.postcode, o.gemeente].filter(Boolean).join(' ')].filter(Boolean);
  const datumNL = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : d || ''; };

  function frame(project, W, H, titel, blad, totaal, extra, sub) {
    const P = [], thin = { w: 0.2 }, y = H - M - TB, x0 = M, x1 = W - M;
    P.push(EDS.RECT(M, M, W - 2 * M, H - 2 * M, { sw: 0.35 }));
    P.push(L(x0, y, x1, y, { w: 0.35 }));
    const cols = [0.22, 0.22, 0.26, 0.18, 0.12], xs = [x0];
    cols.forEach((c) => xs.push(xs[xs.length - 1] + c * (x1 - x0)));
    for (let i = 1; i < cols.length; i++) P.push(L(xs[i], y, xs[i], H - M, thin));
    const cell = (i, kop, lines) => {
      const cx = xs[i] + 2, cw = xs[i + 1] - xs[i] - 4;
      P.push(T(cx, y + 4, kop.toUpperCase(), { size: 2.1, bold: 1, c: '#555' }));
      let ly = y + 8.6;
      lines.filter((l) => l && l.s).forEach((l) => {
        const size = l.size || 2.8;
        P.push(T(cx, ly, EDS.fit(l.s, cw, size, l.bold), { size, bold: l.bold }));
        ly += size * 1.32;
      });
    };
    const kl = project.klant, ins = project.installatie, il = project.installateur;
    const adres = ins.zelfde ? kl : ins, root = project.nodes[project.rootId].props;
    cell(0, 'Eigenaar / klant', [{ s: kl.naam, bold: 1, size: 3.2 }, ...adresVan(kl).map((s) => ({ s })), { s: kl.tel && 'Tel. ' + kl.tel }, { s: kl.email }]);
    cell(1, 'Adres van de installatie', [...adresVan(adres).map((s, i) => ({ s, bold: i === 0 })), { s: ins.type }, { s: ins.ean && 'EAN ' + ins.ean }, { s: `Net ${root.net} · ${root.In} A` + (ins.ra ? ` · RA ${EDS.fmt(ins.ra)} Ω` : '') }]);
    cell(2, 'Installateur', [{ s: il.bedrijf || il.naam, bold: 1, size: 3.2 }, { s: il.bedrijf && il.naam }, { s: adresVan(il).join(', ') }, { s: il.btw && 'BTW ' + il.btw }, { s: [il.tel && 'Tel. ' + il.tel, il.email].filter(Boolean).join(' · ') }]);
    cell(3, 'Tekening', [{ s: titel, bold: 1, size: 3.6 }, { s: sub || '', bold: 1 }, { s: project.naam }, { s: 'Datum: ' + datumNL(ins.datum) }, { s: extra || '' }]);
    cell(4, 'Blad', [{ s: `${blad} / ${totaal}`, bold: 1, size: 4.2 }]);
    P.push(T(xs[4] + 2, y + 17, 'HANDTEKENING', { size: 2.1, bold: 1, c: '#555' }));
    P.push(L(xs[4], y + 13.5, x1, y + 13.5, thin));
    return P;
  }

  /* Geeft een lijst bladen terug: { W, H, prims } */
  EDS.buildPages = function (project, opt) {
    opt = opt || {};
    const [W, H] = FORMATS[opt.format] || FORMATS.A4;
    const ax = M + 3, ay = M + 3, aw = W - 2 * M - 6, ah = H - 2 * M - TB - 6;
    const pages = [];

    // --- eendraadschema ---
    const lay = EDS.layoutSchema(project, { print: true });
    let s = Math.min(1, aw / (lay.w * K));
    const need = lay.h * K * s;
    if (need > ah && need <= ah * 1.25) s *= ah / need; // net te groot: iets verkleinen zodat alles op één blad past
    const k = K * s, rowsPerPage = ah / k + 0.5;
    const starts = lay.rows.slice();
    let ys = 0;
    const cuts = [];
    while (true) {
      const lim = ys + rowsPerPage;
      if (lay.h <= lim) { cuts.push([ys, lay.h + 1]); break; }
      let cut = null;
      for (const r of starts) if (r > ys + 1 && r <= lim) cut = r;
      if (cut == null) cut = lim;
      cuts.push([ys, cut]); ys = cut;
      if (cuts.length > 60) break;
    }
    if (lay.staand) {
      /* staande vorm: op de hoogte passend maken en in de breedte over bladen verdelen, op de grens tussen twee kringen */
      let s2 = Math.min(1, ah / (lay.h * K));
      if (lay.w * K * s2 > aw && lay.w * K * s2 <= aw * 1.2) s2 *= aw / (lay.w * K * s2);
      const k2 = K * s2, per = aw / k2 + 0.5, xc = [];
      let xs = 0;
      while (true) {
        const lim = xs + per;
        if (lay.w <= lim) { xc.push([xs, lay.w + 1]); break; }
        let cut = null;
        for (const c of lay.cols) if (c > xs + 1 && c <= lim) cut = c;
        if (cut == null) cut = lim;
        xc.push([xs, cut]); xs = cut;
        if (xc.length > 60) break;
      }
      xc.forEach(([a, b], i) => {
        pages.push({ kind: 'eendraad', titel: 'Eendraadschema', sub: xc.length > 1 ? `Deel ${i + 1} van ${xc.length}` : '', extra: '', body: [{ t: 'g', tx: ax - a * k2 + (i ? 4 : 0), ty: ay + Math.max(0, ah - lay.h * k2), sc: k2, swd: 1.3, items: EDS.sliceCols(lay.prims, a, b) }] });
      });
    } else cuts.forEach(([a, b], i) => {
      pages.push({ kind: 'eendraad', titel: 'Eendraadschema', sub: cuts.length > 1 ? `Deel ${i + 1} van ${cuts.length}` : '', extra: '', body: [{ t: 'g', tx: ax, ty: ay - a * k, sc: k, swd: 1.3, items: EDS.sliceRows(lay.prims, a, b) }] });
    });

    // --- situatieschema ---
    const plans = project.plans.filter((pl) => !EDS.planPrims(project, pl, lay.info.lab).empty);
    (plans.length ? plans : project.plans.slice(0, 1)).forEach((pl) => {
      const pp = EDS.planPrims(project, pl, lay.info.lab), b = pp.bounds;
      const maten = pl.maten === true && pl.walls.some((w) => EDS.isWall(w));
      const m = maten ? 2.6 * 2.4 / Math.min((aw - 8) / Math.max(100, b.x2 - b.x1), (ah - 14) / Math.max(100, b.y2 - b.y1)) : 0;   // rand voor de maten
      const bw = Math.max(100, b.x2 - b.x1) + 2 * m, bh = Math.max(100, b.y2 - b.y1) + 2 * m;
      const sc = Math.min((aw - 8) / bw, (ah - 14) / bh);
      const tx = ax + (aw - bw * sc) / 2 - (b.x1 - m) * sc, ty = ay + (ah - 6 - bh * sc) / 2 - (b.y1 - m) * sc;
      const body = [{ t: 'g', tx, ty, sc, swd: 1.3, items: pp.prims.concat(pp.empty ? [] : EDS.planDims(pl, 2.4 / sc, maten)) }];
      if (pp.empty) body.push(T(W / 2, ay + ah / 2, 'Nog geen situatieschema getekend', { anchor: 'middle', size: 4, c: '#888' }));
      else {
        // schaalbalk linksonder
        let L0 = 50;
        [50, 100, 200, 500, 1000, 2000].forEach((c) => { if (c * sc <= 45) L0 = c; });
        const sx = ax + 2, sy = ay + ah - 2.5, sl = L0 * sc;
        body.push(L(sx, sy, sx + sl, sy, { w: 0.35 }), L(sx, sy - 1.6, sx, sy, { w: 0.35 }), L(sx + sl, sy - 1.6, sx + sl, sy, { w: 0.35 }), L(sx + sl / 2, sy - 1, sx + sl / 2, sy, { w: 0.25 }));
        body.push(T(sx, sy - 2.4, '0', { size: 2.4, anchor: 'middle' }), T(sx + sl, sy - 2.4, L0 >= 100 ? L0 / 100 + ' m' : L0 + ' cm', { size: 2.4, anchor: 'middle' }));
        if (maten) body.push(T(sx + sl + 9, sy, 'Maten in meter', { size: 2.4, c: '#555' }));
      }
      pages.push({ kind: 'situatie', titel: 'Situatieschema', sub: pl.naam, extra: pp.empty ? '' : `Schaal ca. 1:${Math.round(10 / sc)}`, body, planScale: sc });
    });

    // --- legende + kringenlijst ---
    if (opt.legende !== false) {
      const body = [], N = project.nodes, seen = new Map();
      const addSym = (key, naam, prims, w) => { if (!seen.has(key)) seen.set(key, { naam, prims, w }); };
      Object.values(N).forEach((nd) => {
        const c = EDS.cls(nd.kind);
        if (c === 'load') addSym(EDS.loadName(nd.kind, nd.props), EDS.loadName(nd.kind, nd.props), EDS.loadSymbol(nd.kind, nd.props).prims, 44);
        else if (c === 'kring' || c === 'diff') addSym(nd.kind, EDS.DEVICES[nd.kind].naam, EDS.protSymbol(nd.kind, { polen: 2 }), 92);
      });
      project.plans.forEach((pl) => pl.items.forEach((it) => { if (!it.nodeId) addSym('plan:' + it.kind, EDS.planName(it.kind, it.props), EDS.planSymbol(it.kind, it.props).prims, 44); }));
      body.push(T(ax, ay + 5, 'Legende', { size: 4, bold: 1 }));
      const colW = 62, perCol = Math.max(1, Math.floor((ah - 12) / 9.5));
      let i = 0;
      seen.forEach((v) => {
        const col = Math.floor(i / perCol), row = i % perCol, x = ax + col * colW, y = ay + 15 + row * 9.5;
        body.push({ t: 'g', tx: x + (v.w > 50 ? 0 : 6), ty: y, sc: v.w > 50 ? 0.17 : 0.19, swd: 1.3, items: v.prims });
        body.push(T(x + 19, y + 1, EDS.fit(v.naam, colW - 21, 2.7), { size: 2.7 }));
        i++;
      });
      const legCols = Math.max(1, Math.ceil(seen.size / perCol));
      // kringenlijst
      const tx = ax + legCols * colW + 6, tw = ax + aw - tx;
      if (tw > 70) {
        body.push(T(tx, ay + 5, 'Kringenlijst', { size: 4, bold: 1 }));
        const cw = [0.09, 0.2, 0.2, 0.09, 0.42], cx = [tx];
        cw.forEach((c) => cx.push(cx[cx.length - 1] + c * tw));
        const head = ['Kring', 'Beveiliging', 'Kabel', 'Punten', 'Omschrijving'], rh = 4.6;
        let y = ay + 12;
        head.forEach((h, j) => body.push(T(cx[j] + 1, y, h, { size: 2.4, bold: 1, c: '#444' })));
        body.push(L(tx, y + 1.4, tx + tw, y + 1.4, { w: 0.3 }));
        const maxRows = Math.floor((ah - 16) / rh);
        lay.info.kringen.slice(0, maxRows).forEach((kr, r) => {
          y += rh;
          const a = N[kr.id], kab = kr.kabel ? N[kr.kabel] : null;
          const ruimtes = [...new Set(kr.loads.map((id) => N[id].props.ruimte).filter(Boolean))].join(', ');
          const soorten = [...new Set(kr.loads.map((id) => EDS.LOADS[N[id].kind].naam.toLowerCase()))].slice(0, 3).join(', ');
          const cells = [kr.letter, `${a.props.polen}P ${a.props.In} A` + (a.kind === 'diffautomaat' ? ` / ${a.props.mA} mA` : a.kind === 'zekering' ? ' (zek.)' : ''), kab ? EDS.kabelLabel(kab.props) : '–', String(kr.loads.length), a.props.omschrijving || [soorten, ruimtes].filter(Boolean).join(' – ')];
          cells.forEach((c, j) => body.push(T(cx[j] + 1, y, EDS.fit(c, cx[j + 1] - cx[j] - 2, 2.6, j === 0), { size: 2.6, bold: j === 0 })));
          body.push(L(tx, y + 1.4, tx + tw, y + 1.4, { w: 0.1, c: '#999' }));
          if (r === maxRows - 1 && lay.info.kringen.length > maxRows) body.push(T(tx, y + rh, `… en nog ${lay.info.kringen.length - maxRows} kringen`, { size: 2.4, c: '#666' }));
        });
      }
      pages.push({ kind: 'legende', titel: 'Legende en kringenlijst', extra: '', body });
    }
    pages.forEach((pg, i) => {
      pg.W = W; pg.H = H;
      pg.prims = pg.body.concat(frame(project, W, H, pg.titel, i + 1, pages.length, pg.extra, pg.sub));
    });
    return pages;
  };

  EDS.pageSvg = function (pg, font) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pg.W} ${pg.H}" width="${pg.W}mm" height="${pg.H}mm"><rect x="0" y="0" width="${pg.W}" height="${pg.H}" fill="#fff"/>${EDS.svgPrims(pg.prims, { font, sw: 0.3 })}</svg>`;
  };

  /* ---------- PDF ---------- */
  const LIBS = [
    ['jspdf', ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js']],
    ['svg2pdf', ['https://cdn.jsdelivr.net/npm/svg2pdf.js@2.5.0/dist/svg2pdf.umd.min.js', 'https://unpkg.com/svg2pdf.js@2.5.0/dist/svg2pdf.umd.min.js']],
  ];
  function loadOne(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('laden mislukt')); };
      document.head.appendChild(s);
    });
  }
  async function loadScript(sources) {
    for (const src of sources) { try { await loadOne(src); return; } catch (e) { /* volgende bron proberen */ } }
    throw new Error('Kon de PDF-bibliotheek niet laden. Controleer de internetverbinding en probeer opnieuw.');
  }
  let fontCache = null;
  async function loadFonts() {
    if (fontCache) return fontCache;
    const b64 = async (url) => {
      const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(s);
    };
    fontCache = await Promise.all([b64('fonts/LiberationSans-Regular.ttf'), b64('fonts/LiberationSans-Bold.ttf')]);
    return fontCache;
  }

  EDS.makePdf = async function (project, opt) {
    for (const [g, src] of LIBS) if (!window[g]) await loadScript(src);
    const [reg, bold] = await loadFonts();
    const pages = EDS.buildPages(project, opt);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [pages[0].W, pages[0].H], compress: true });
    doc.addFileToVFS('EdsSans-Regular.ttf', reg); doc.addFont('EdsSans-Regular.ttf', 'EdsSans', 'normal');
    doc.addFileToVFS('EdsSans-Bold.ttf', bold); doc.addFont('EdsSans-Bold.ttf', 'EdsSans', 'bold');
    doc.setProperties({ title: project.naam + ' – eendraadschema en situatieschema', creator: 'Draadplan' });
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;left:-99999px;top:0;width:0;height:0;overflow:hidden';
    document.body.appendChild(holder);
    try {
      for (let i = 0; i < pages.length; i++) {
        if (i) doc.addPage([pages[i].W, pages[i].H], 'landscape');
        holder.innerHTML = EDS.pageSvg(pages[i], 'EdsSans');
        await doc.svg(holder.firstElementChild, { x: 0, y: 0, width: pages[i].W, height: pages[i].H });
      }
    } finally { holder.remove(); }
    return doc.output('blob');
  };
})();
