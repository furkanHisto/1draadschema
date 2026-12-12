/* Draadplan – tekenprimitieven naar SVG + automatische opmaak van het eendraadschema. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});
  const { L, C, T } = EDS.prim;

  EDS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (v) => Math.round(v * 100) / 100;
  EDS.tw = (s, size, bold) => String(s).length * size * (bold ? 0.56 : 0.51);
  EDS.fit = function (s, maxW, size, bold) {
    s = String(s || '');
    if (EDS.tw(s, size, bold) <= maxW) return s;
    const max = Math.max(1, Math.floor(maxW / (size * (bold ? 0.56 : 0.51))) - 1);
    return s.slice(0, max).trimEnd() + '…';
  };

  /* prims -> SVG-tekst. opt: { font, sw (lijndikte), ink } */
  EDS.svgPrims = function (prims, opt) {
    opt = opt || {};
    const font = opt.font || 'EdsSans, Arial, Helvetica, sans-serif';
    const ink = opt.ink || '#000';
    const out = [];
    const walk = (list, sw0) => {
      for (const p of list) {
        const c = p.c || ink, w = p.w || sw0;
        const st = `stroke="${c}" stroke-width="${w}"${p.dash ? ` stroke-dasharray="${p.dash === 1 ? '5 3.5' : p.dash}"` : ''}`;
        const fill = p.fill ? (p.fill === '#000' ? ink : p.fill) : 'none';
        switch (p.t) {
          case 'l': out.push(`<line x1="${n(p.x1)}" y1="${n(p.y1)}" x2="${n(p.x2)}" y2="${n(p.y2)}" ${st} stroke-linecap="${p.cap || 'round'}"/>`); break;
          case 'r': out.push(`<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w0 != null ? p.w0 : p.w)}" height="${n(p.h)}" fill="${fill}" ${p.nostroke ? 'stroke="none"' : `stroke="${c}" stroke-width="${p.sw || sw0}"`}/>`); break;
          case 'c': out.push(`<circle cx="${n(p.cx)}" cy="${n(p.cy)}" r="${n(p.r)}" fill="${fill}" ${st}/>`); break;
          case 'e': out.push(`<ellipse cx="${n(p.cx)}" cy="${n(p.cy)}" rx="${n(p.rx)}" ry="${n(p.ry)}" fill="${fill}" ${st}/>`); break;
          case 'p': out.push(`<path d="${p.d}" fill="${fill}" ${st} stroke-linejoin="round" stroke-linecap="round"/>`); break;
          case 't': out.push(`<text x="${n(p.x)}" y="${n(p.y)}" font-family="${font}" font-size="${p.size || 9.5}" text-anchor="${p.anchor || 'start'}"${p.bold ? ' font-weight="bold"' : ''} fill="${p.c || ink}" stroke="none"${p.rot ? ` transform="rotate(${p.rot} ${n(p.x)} ${n(p.y)})"` : ''}>${EDS.esc(p.s)}</text>`); break;
          case 'img': out.push(`<image x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" href="${p.href}" opacity="${p.op == null ? 1 : p.op}" preserveAspectRatio="none"/>`); break;
          case 'g': {
            let tr = `translate(${n(p.tx || 0)} ${n(p.ty || 0)})`;
            if (p.rot) tr += ` rotate(${n(p.rot)})`;
            if (p.sc && p.sc !== 1) tr += ` scale(${p.sc})`;
            out.push(`<g transform="${tr}">`); walk(p.items, p.swd || sw0); out.push('</g>'); break;
          }
        }
      }
    };
    walk(prims, opt.sw || 1.3);
    return out.join('');
  };
  // rect: in 'r' is w de breedte; lijndikte via sw. (lijnen gebruiken w als dikte)
  const RECT = (x, y, w, h, o) => Object.assign({ t: 'r', x, y, w0: w, w, h }, o);
  EDS.RECT = RECT;

  /* ---------- opmaak eendraadschema ---------- */
  const ROW = 72, LY = 30, CAB_W = 96, NAME_H = 18, PADL = 16;
  const DEV_W = EDS.DEV_W;
  EDS.ROW = ROW;

  EDS.layoutSchema = function (project) {
    const N = project.nodes, info = EDS.computeLabels(project), lab = info.lab;
    const P = [], hits = [], rows = [], anchors = {}, slots = [];
    /* invoegplaatsen op de rail van een bord of differentieel: vooraan, tussen twee kringen en achteraan */
    const busSlots = (parent, bx, tops, lys, endY) => {
      slots.push({ parent, index: 0, x: bx, y: lys.length ? lys[0] : endY });
      for (let i = 1; i < tops.length; i++) slots.push({ parent, index: i, x: bx, y: tops[i] });
      if (lys.length) slots.push({ parent, index: lys.length, x: bx, y: endY, fx: bx, fy: lys[lys.length - 1] });
    };
    const anchor = (id, x, y, fx, fy) => { anchors[id] = { id, x, y, fx, fy }; };
    let maxX = 0, maxY = 0;
    const ext = (x, y) => { if (x > maxX) maxX = x; if (y > maxY) maxY = y; };
    const line = (x1, y1, x2, y2, o) => { P.push(L(x1, y1, x2, y2, o)); ext(Math.max(x1, x2), Math.max(y1, y2)); };
    const text = (x, y, s, o) => { if (s === '' || s == null) return; P.push(T(x, y, String(s), o)); ext(x + (o && o.anchor === 'middle' ? 0.5 : o && o.anchor === 'end' ? 0 : 1) * EDS.tw(s, (o && o.size) || 9.5, o && o.bold), y + 3); };
    const sym = (prims, x, y) => P.push({ t: 'g', tx: x, ty: y, items: prims });
    const hit = (id, x, y, w, h, at) => { const hh = { id, x, y, w, h }; if (at != null) hits.splice(at, 0, hh); else hits.push(hh); ext(x + w, y + h); };
    const GREY = '#555', HINT = '#8a8f96';

    const depth = (id) => {
      const nd = N[id];
      if (EDS.cls(nd.kind) === 'diff') return 1 + Math.max(0, ...nd.children.map(depth));
      return 1;
    };

    function layoutBord(b, x, y, entryLy) {
      const kids = b.children;
      const D = Math.max(1, ...kids.map(depth));
      const x0 = x + PADL, right = x0 + D * DEV_W + 10;
      const hitAt = hits.length;
      text(x + 6, y + 13, b.props.naam || 'Bord', { bold: 1, size: 10 });
      let cy = y + NAME_H;
      const lys = [], tops = [];
      kids.forEach((cid, i) => {
        if (i > 0) rows.push(cy);
        tops.push(cy);
        const h = layoutProt(N[cid], x0, cy, right);
        lys.push(cy + LY); cy += h;
      });
      if (!kids.length) { text(x0 + 8, y + NAME_H + LY + 3, 'Leeg bord – klik hier met een differentieel', { size: 8.5, c: HINT }); cy += ROW; }
      line(x, entryLy, x0, entryLy);
      if (lys.length) line(x0, entryLy, x0, lys[lys.length - 1]);
      const H = cy - y, top = y + 3, bot = y + H - 3;
      const d = { dash: 1, w: 1, c: '#333' };
      line(x, top, right, top, d); line(x, bot, right, bot, d);
      line(x, top, x, bot, d); line(right, top, right, bot, d);
      hit(b.id, x, top, right - x, bot - top, hitAt);
      if (lys.length) anchor(b.id, x0, bot - 7, x0, lys[lys.length - 1]); else anchor(b.id, x0, entryLy);
      busSlots(b.id, x0, tops, lys, lys.length ? bot - 7 : entryLy);
      return { h: H, right };
    }

    function layoutProt(nd, x, y, right) {
      const ly = y + LY, p = nd.props, mid = x + 46;
      sym(EDS.protSymbol(nd.kind, p), x, ly);
      const c = EDS.cls(nd.kind);
      const pol = `${p.polen}P`;
      if (nd.kind === 'differentieel') {
        text(mid, ly - 19, `ΔI ${p.mA} mA`, { anchor: 'middle', bold: 1, size: 9.5 });
        text(mid, ly + 16, `${pol} · ${p.In} A`, { anchor: 'middle', size: 9 });
        text(mid, ly + 27, `type ${p.type}`, { anchor: 'middle', size: 9 });
      } else if (nd.kind === 'scheider') {
        text(mid, ly - 19, 'Hoofdschakelaar', { anchor: 'middle', bold: 1, size: 9 });
        text(mid, ly + 16, `${pol} · ${p.In} A`, { anchor: 'middle', size: 9 });
      } else {
        text(x + 30, ly - 17, lab[nd.id], { anchor: 'middle', bold: 1, size: 13 });
        if (nd.kind === 'diffautomaat') {
          text(mid + 4, ly + 16, `${pol} · ${p.In} A · ${p.curve}`, { anchor: 'middle', size: 9 });
          text(mid + 4, ly + 27, `ΔI ${p.mA} mA · type ${p.type}`, { anchor: 'middle', size: 8.5 });
        } else if (nd.kind === 'zekering') {
          text(mid, ly + 16, `${pol} · ${p.In} A`, { anchor: 'middle', size: 9 });
          text(mid, ly + 27, 'smeltveiligheid', { anchor: 'middle', size: 8.5 });
        } else {
          text(mid, ly + 16, `${pol} · ${p.In} A`, { anchor: 'middle', size: 9 });
          text(mid, ly + 27, `${p.curve} · ${EDS.fmt(p.kA)} kA`, { anchor: 'middle', size: 9 });
        }
        if (p.omschrijving) text(x + 8, ly + 37.5, EDS.fit(p.omschrijving, right - x - 4, 8), { size: 8, c: GREY });
      }
      hit(nd.id, x + 3, y + 3, DEV_W - 6, ROW - 6);
      const cx = x + DEV_W;
      if (c === 'diff') {
        let cy = y;
        const lys = [], tops = [];
        nd.children.forEach((cid, i) => {
          if (i > 0) rows.push(cy);
          tops.push(cy);
          const h = layoutProt(N[cid], cx, cy, right);
          lys.push(cy + LY); cy += h;
        });
        if (lys.length > 1) line(cx, ly, cx, lys[lys.length - 1]);
        if (!nd.children.length) text(cx + 10, ly + 3, '← klik hier met een automaat', { size: 8.5, c: HINT });
        const dh = Math.max(ROW, cy - y);
        if (lys.length) anchor(nd.id, cx, y + dh - 9, cx, lys[lys.length - 1]); else anchor(nd.id, cx, ly);
        busSlots(nd.id, cx, tops, lys, lys.length ? y + dh - 9 : ly);
        return dh;
      }
      if (right > cx) line(cx, ly, right, ly);
      const kab = N[nd.children[0]];
      if (kab) return layoutLine(kab, right, y);
      text(right + 10, ly + 3, '← klik hier met een kabel of verbruiker', { size: 8.5, c: HINT });
      anchor(nd.id, right, ly);
      return ROW;
    }

    function layoutLine(kab, x, y) {
      const ly = y + LY, kp = kab.props;
      line(x, ly, x + CAB_W, ly);
      text(x + CAB_W / 2, ly - 7, EDS.kabelLabel(kp), { anchor: 'middle', size: 9.5 });
      if (kp.naam) text(x + CAB_W / 2, ly - 18, EDS.fit(kp.naam, CAB_W - 4, 8.5, 1), { anchor: 'middle', size: 8.5, bold: 1 });
      const extra = [kp.plaatsing, kp.lengte ? EDS.fmt(kp.lengte) + ' m' : ''].filter(Boolean).join(' · ');
      if (extra) text(x + CAB_W / 2, ly + 13, extra, { anchor: 'middle', size: 8.5, c: GREY });
      hit(kab.id, x + 2, ly - 22, CAB_W - 4, 42);
      const branches = [], kids = kab.children;
      const note = kids.some((cid) => N[cid].kind !== 'bord' && N[cid].props.notitie);
      let cx = x + CAB_W, h = ROW + (note ? 12 : 0), endX = cx, ax = null;
      kids.forEach((cid, i) => {
        const it = N[cid];
        if (it.kind === 'bord') {
          ax = cx + 6;
          line(cx, ly, cx + 12, ly);
          const r = layoutBord(it, cx + 12, y, ly);
          h = Math.max(h, r.h); cx = r.right;
          return;
        }
        const S = EDS.loadSymbol(it.kind, it.props), ru = it.props.ruimte || '', no = it.props.notitie || '';
        const sw = Math.max(S.w + 22, 54, Math.min(Math.max(EDS.tw(ru, 8.5), EDS.tw(no, 8)) + 10, 100));
        const ox = (sw - S.w) / 2;
        line(cx, ly, cx + ox, ly);
        sym(S.prims, cx + ox, ly);
        if (i < kids.length - 1) line(cx + ox + S.out, ly, cx + sw, ly);
        text(cx + sw / 2, ly + 30, lab[it.id] || '', { anchor: 'middle', bold: 1, size: 9.5 });
        if (ru) text(cx + sw / 2, ly + 40.5, EDS.fit(ru, sw - 4, 8.5), { anchor: 'middle', size: 8.5, c: GREY });
        if (no) text(cx + sw / 2, ly + (ru ? 50.5 : 40.5), EDS.fit(no, sw - 4, 8), { anchor: 'middle', size: 8, c: GREY });
        hit(it.id, cx + 2, y + 5, sw - 4, ROW - 8 + (note ? 13 : 0));
        anchor(it.id, cx + 5, ly);
        if (it.children.length) branches.push({ it, bx: cx + 5 });
        endX = cx + ox + S.out;
        cx += sw;
      });
      if (ax == null) { ax = kids.length ? cx + 4 : cx; ext(ax + 8, ly); }
      anchor(kab.id, ax, ly, endX, ly);
      if (!kids.length) text(cx + 10, ly + 3, '← klik hier met een verbruiker', { size: 8.5, c: HINT });
      for (let b = branches.length - 1; b >= 0; b--) {
        const { it, bx } = branches[b];
        it.children.forEach((kid) => {
          rows.push(y + h);
          line(bx, ly, bx, y + h + LY);
          P.push(C(bx, ly, 2.3, { fill: '#000' }));
          h += layoutLine(N[kid], bx, y + h);
        });
      }
      return h;
    }

    /* aansluiting, teller, aarding */
    const root = N[project.rootId], rp = root.props, x = 18, y0 = 14, ly = y0 + LY;
    rows.push(y0);
    text(x, ly - 20, 'Net', { bold: 1, size: 10 });
    text(x, ly - 8, rp.net, { size: 9 });
    P.push(C(x + 2, ly, 2.6, { fill: '#000' }));
    line(x + 2, ly, x + 62, ly);
    P.push(EDS.RECT(x + 62, ly - 14, 44, 28));
    text(x + 84, ly + 3.5, 'kWh', { anchor: 'middle', bold: 1, size: 10 });
    const kx = x + 106;
    line(kx, ly, kx + CAB_W, ly);
    text(kx + CAB_W / 2, ly - 7, EDS.fit(rp.kabel, CAB_W - 6, 9.5), { anchor: 'middle', size: 9.5 });
    text(kx + CAB_W / 2, ly + 13, `aansluitautomaat ${rp.In} A`, { anchor: 'middle', size: 8, c: GREY });
    const bx = kx + CAB_W;
    hit(root.id, x - 4, y0 + 4, bx - x, ROW + 62);
    const mainId = root.children[0];
    if (mainId) layoutBord(N[mainId], bx, y0, ly);
    // aarding
    const ay = y0 + 80, ax = x + 30;
    line(ax, ay, bx, ay);
    text(bx - 6, ay - 4, 'PE', { anchor: 'end', size: 8.5, bold: 1 });
    line(ax, ay, ax, ay + 12);
    P.push(EDS.RECT(ax - 4.5, ay + 12, 9, 12));
    line(ax, ay + 24, ax, ay + 36);
    line(ax - 10, ay + 36, ax + 10, ay + 36); line(ax - 6.5, ay + 40.5, ax + 6.5, ay + 40.5); line(ax - 3, ay + 45, ax + 3, ay + 45);
    text(ax + 16, ay + 20, 'Aardingsonderbreker', { size: 8.5 });
    text(ax + 16, ay + 31, `Aardgeleider ${rp.aardgeleider} mm²`, { size: 8.5 });
    const ra = String(project.installatie.ra || '').trim();
    text(ax + 16, ay + 42, `RA = ${ra ? EDS.fmt(ra) : '…'} Ω`, { size: 8.5 });
    ext(ax + 20, ay + 50);

    rows.sort((a, b) => a - b);
    return { prims: P, hits, rows, anchors, slots, w: maxX + 24, h: maxY + 16, info };
  };

  /* Knip een stuk [ys, ye) uit de tekening voor één PDF-blad. */
  EDS.sliceRows = function (prims, ys, ye) {
    const out = [];
    for (const p of prims) {
      if (p.t === 'l') {
        if (p.x1 === p.x2 && p.y1 !== p.y2) {
          const a = Math.max(Math.min(p.y1, p.y2), ys), b = Math.min(Math.max(p.y1, p.y2), ye);
          if (b > a) out.push(Object.assign({}, p, { y1: a, y2: b }));
        } else if (p.y1 >= ys && p.y1 < ye) out.push(p);
      } else {
        const y = p.t === 'g' ? p.ty : p.t === 'c' || p.t === 'e' ? p.cy : p.y;
        if (y >= ys && y < ye) out.push(p);
      }
    }
    return out;
  };
})();
