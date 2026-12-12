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

  /* opt.print: voor de PDF, zonder de grijze hulpteksten ("klik hier met ...") */
  EDS.layoutSchema = function (project, opt) {
    const print = !!(opt && opt.print);
    if (project.vorm === 'staand') return layoutStaand(project, print);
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
    const text = (x, y, s, o) => { if (s === '' || s == null || (print && o && o.c === HINT)) return; P.push(T(x, y, String(s), o)); ext(x + (o && o.anchor === 'middle' ? 0.5 : o && o.anchor === 'end' ? 0 : 1) * EDS.tw(s, (o && o.size) || 9.5, o && o.bold), y + 3); };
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

  /* ---------- staande opmaak: bord onderaan, kringen omhoog, punten genummerd boven elkaar ---------- */
  const LVL = DEV_W + 12, CABV = 80, HALF = 21, STUB = 16, CABH = 84, LPAD = 28;

  function layoutStaand(project, print) {
    const N = project.nodes, info = EDS.computeLabels(project), lab = info.lab;
    const P = [], hits = [], anchors = {}, slots = [], cols = [], queue = [];
    let maxX = 0, maxY = 0, minY = 0;
    const ext = (x, y) => { if (x > maxX) maxX = x; if (y > maxY) maxY = y; if (y < minY) minY = y; };
    const line = (x1, y1, x2, y2, o) => { P.push(L(x1, y1, x2, y2, o)); ext(x1, y1); ext(x2, y2); };
    const text = (x, y, s, o) => { if (s === '' || s == null || (print && o && o.c === HINT)) return; P.push(T(x, y, String(s), o)); ext(x + (o && o.anchor === 'middle' ? 0.5 : o && o.anchor === 'end' ? 0 : 1) * EDS.tw(s, (o && o.size) || 9.5, o && o.bold), y + 3); ext(x, y - 9); };
    /* tekst die van onder naar boven loopt */
    const vtext = (x, y, s, o) => { if (s === '' || s == null || (print && o && o.c === HINT)) return; const tw = EDS.tw(s, (o && o.size) || 9.5, o && o.bold); P.push(T(x, y, String(s), Object.assign({ rot: -90 }, o))); ext(x + 3, y + (o && o.anchor === 'middle' ? tw / 2 : 0)); ext(x, y - (o && o.anchor === 'middle' ? tw / 2 : tw)); };
    const sym = (prims, x, y, rot) => P.push({ t: 'g', tx: x, ty: y, rot, items: prims });
    const hit = (id, x, y, w, h, at) => { const hh = { id, x, y, w, h }; if (at != null) hits.splice(at, 0, hh); else hits.push(hh); ext(x + w, y + h); ext(x, y); };
    const anchor = (id, x, y, fx, fy) => { anchors[id] = { id, x, y, fx, fy }; ext(x + 8, y); ext(x, y - 8); };
    const GREY = '#555', HINT = '#8a8f96';
    const depth = (id) => { const nd = N[id]; return EDS.cls(nd.kind) === 'diff' ? 1 + Math.max(0, ...nd.children.map(depth)) : 1; };
    const noteOf = (it) => [it.props.ruimte, it.props.notitie].filter(Boolean).join(' · ');

    /* verwijzing naar een bijbord; het bord zelf komt rechts als apart blok */
    function bordRef(b, x, y, kring, kab) {
      const s = '→ ' + (b.props.naam || 'Bord'), w = EDS.tw(s, 9, 1) + 12;
      line(x, y, x + STUB, y);
      P.push(RECT(x + STUB, y - 9, w, 18, { dash: 1, sw: 1 }));
      text(x + STUB + 6, y + 3.2, s, { bold: 1, size: 9 });
      hit(b.id, x + STUB - 2, y - 11, w + 4, 22);
      queue.push({ b, kring, kab });
      return STUB + w + 6;
    }

    /* één verbruiker: aanloopje, symbool, nummer en tekst. Geeft de breedte en de hoogte onder de lijn terug. */
    function drawLoad(it, x0, y, letter, main) {
      const S = EDS.loadSymbol(it.kind, it.props), sx = x0 + STUB, ox = sx + S.out;
      const num = (lab[it.id] || '').slice(letter.length) || lab[it.id] || '';
      line(x0, y, sx, y);
      sym(S.prims, sx, y); ext(sx + S.w, y + 19); ext(sx, y - 19);
      if (main) text(x0 - 4, y + 3.2, num, { anchor: 'end', bold: 1, size: 9 });
      else text(x0 + 2, y - 5, num, { bold: 1, size: 8 });
      const txt = noteOf(it), under = txt && (it.children.length || !main);
      let w = STUB + Math.max(S.w, S.out + 8), hw = S.w + 6;
      if (txt && !under) { const t = EDS.fit(txt, 130, 8.5), tw = EDS.tw(t, 8.5); text(sx + S.w + 5, y + 3, t, { size: 8.5, c: GREY }); w = STUB + S.w + 5 + tw + 4; hw += tw + 5; }
      if (under) { const t = EDS.fit(txt, Math.max(S.w + 20, 70), 8); text(sx + S.w / 2, y + 29, t, { anchor: 'middle', size: 8, c: GREY }); w = Math.max(w, STUB + S.w / 2 + EDS.tw(t, 8) / 2 + 3); }
      hit(it.id, sx - 3, y - 19, hw, under ? 51 : 38);
      anchor(it.id, ox + 8, y, ox, y);
      return { w, ox, bx: Math.max(ox + 6, sx + S.w + 3), bot: under ? 33 : HALF };
    }
    /* aftakkingen van een verbruiker als nieuwe rijen erboven; top = hoogte die boven y al in gebruik is */
    function branchesUp(it, bx, y, letter, top, from) {
      let w = 0;
      it.children.slice(from).forEach((kid) => {
        const by = y - top - 33;
        line(bx, y, bx, by);
        P.push(C(bx, y, 2.3, { fill: '#000' }));
        const r = chain(N[kid], bx, by, letter);
        w = Math.max(w, r.w); top = y - by + r.top;
      });
      return { w, top };
    }
    /* horizontale aftakking: kabel met de verbruikers erachter */
    function chain(kab, x, y, letter) {
      const kp = kab.props;
      line(x, y, x + CABH, y);
      text(x + CABH / 2, y - 6, EDS.fit(EDS.kabelLabel(kp), CABH - 4, 8.5), { anchor: 'middle', size: 8.5 });
      if (kp.naam) text(x + CABH / 2, y - 16, EDS.fit(kp.naam, CABH - 4, 8, 1), { anchor: 'middle', size: 8, bold: 1 });
      const extra = [kp.plaatsing, kp.lengte ? EDS.fmt(kp.lengte) + ' m' : ''].filter(Boolean).join(' · ');
      if (extra) text(x + CABH / 2, y + 12, EDS.fit(extra, CABH - 4, 8), { anchor: 'middle', size: 8, c: GREY });
      hit(kab.id, x + 2, y - 20, CABH - 4, 36);
      let cx = x + CABH, top = HALF, bot = HALF, endX = cx, ax = null;
      const br = [];
      kab.children.forEach((cid) => {
        const it = N[cid];
        if (it.kind === 'bord') { ax = cx + 8; cx += bordRef(it, cx, y, null, kab); return; }
        if (endX < cx) line(endX, y, cx, y);
        const r = drawLoad(it, cx, y, letter, false);
        if (it.children.length) { br.push({ it, bx: r.bx, ox: r.ox }); cx = Math.max(cx, r.bx + 6 - r.w); }
        endX = r.ox; bot = Math.max(bot, r.bot); cx += r.w;
      });
      if (ax == null) ax = kab.children.length ? Math.max(cx, endX + 10) : cx;
      anchor(kab.id, ax, y, endX, y);
      let w = Math.max(cx, ax + 8) - x;
      if (!kab.children.length) { text(cx + 14, y + 3, '← klik hier met een verbruiker', { size: 8.5, c: HINT }); w += 150; }
      for (let i = br.length - 1; i >= 0; i--) {
        line(br[i].ox, y, br[i].bx, y);
        const r = branchesUp(br[i].it, br[i].bx, y, letter, top, 0);
        top = r.top; w = Math.max(w, br[i].bx - x + r.w);
      }
      return { w, top, bot };
    }

    /* de kabel van een kring: recht omhoog, met de punten genummerd boven elkaar */
    function column(kab, lx, y0, kring) {
      const kp = kab.props, y1 = y0 - CABV, mid = y0 - CABV / 2, letter = lab[kring.id] || '';
      line(lx, y0, lx, y1);
      vtext(lx + 12, mid, EDS.fit(EDS.kabelLabel(kp), CABV - 4, 9.5), { anchor: 'middle', size: 9.5 });
      const extra = [kp.plaatsing, kp.lengte ? EDS.fmt(kp.lengte) + ' m' : ''].filter(Boolean).join(' · ');
      if (extra) vtext(lx + 23, mid, EDS.fit(extra, CABV - 4, 8.5), { anchor: 'middle', size: 8.5, c: GREY });
      if (kp.naam) vtext(lx - 5, mid, EDS.fit(kp.naam, CABV - 4, 8.5, 1), { anchor: 'middle', size: 8.5, bold: 1 });
      hit(kab.id, lx - 14, y1 + 2, 42, CABV - 4);
      let yc = y1 - 4, w = 28, lastY = y1;
      kab.children.forEach((cid) => {
        const it = N[cid];
        if (it.kind === 'bord') { const y = yc - 16; w = Math.max(w, bordRef(it, lx, y, kring, kab)); lastY = y; yc = y - 16; return; }
        const y = yc - (noteOf(it) && it.children.length ? 33 : HALF);
        const r = drawLoad(it, lx, y, letter, true);
        let top = HALF; w = Math.max(w, r.w);
        if (it.children.length) {
          const c0 = chain(N[it.children[0]], r.ox, y, letter);
          w = Math.max(w, r.ox - lx + c0.w); top = Math.max(top, c0.top);
          if (it.children.length > 1) { const b = branchesUp(it, r.bx, y, letter, top, 1); top = b.top; w = Math.max(w, r.bx - lx + b.w); }
        }
        lastY = y; yc = y - top;
      });
      if (lastY < y1) line(lx, y1, lx, lastY);
      const hasBord = kab.children.some((cid) => N[cid].kind === 'bord');
      if (!kab.children.length) vtext(lx + 3, y1 - 26, 'klik hier met een verbruiker', { size: 8.5, c: HINT });
      if (!hasBord) anchor(kab.id, lx, yc - 12, lx, lastY);
      else anchors[kab.id] = { id: kab.id, x: lx - 12, y: yc + 16, fx: lx, fy: yc + 16 };
      return { w, top: yc - (hasBord ? 0 : 26) };
    }

    function prot(nd, x, yb, topY) {
      const lx = x + LPAD, p = nd.props, c = EDS.cls(nd.kind), pol = `${p.polen}P`, mid = yb - DEV_W / 2;
      sym(EDS.protSymbol(nd.kind, p), lx, yb, -90);
      const t1 = (s, bold) => vtext(lx + 20, mid, s, { anchor: 'middle', size: 9, bold });
      const t2 = (s) => vtext(lx + 31, mid, s, { anchor: 'middle', size: 8.5 });
      if (nd.kind === 'differentieel') { t1(`ΔI ${p.mA} mA`, 1); t2(`${pol} · ${p.In} A · type ${p.type}`); }
      else if (nd.kind === 'scheider') { t1('Hoofdschakelaar', 1); t2(`${pol} · ${p.In} A`); }
      else {
        text(lx - 7, yb - 9, lab[nd.id], { anchor: 'end', bold: 1, size: 13 });
        if (nd.kind === 'diffautomaat') { t1(`${pol} · ${p.In} A · ${p.curve}`); t2(`ΔI ${p.mA} mA · type ${p.type}`); }
        else if (nd.kind === 'zekering') { t1(`${pol} · ${p.In} A`); t2('smeltveiligheid'); }
        else { t1(`${pol} · ${p.In} A`); t2(`${p.curve} · ${EDS.fmt(p.kA)} kA`); }
      }
      hit(nd.id, lx - 20, yb - DEV_W + 3, 56, DEV_W - 6);
      if (c === 'diff') {
        const busY = yb - LVL;
        line(lx, yb - DEV_W, lx, busY);
        let cx = x;
        const lxs = [], starts = [];
        nd.children.forEach((cid) => { cols.push(cx); starts.push(cx); const r = prot(N[cid], cx, busY, topY); lxs.push(r.lx); cx += r.w; });
        if (!lxs.length) {
          vtext(lx + 3, busY - 8, 'klik hier met een automaat', { size: 8.5, c: HINT });
          anchor(nd.id, lx, busY);
          slots.push({ parent: nd.id, index: 0, x: lx, y: busY });
          return { w: LPAD + 40, lx };
        }
        const last = lxs[lxs.length - 1];
        if (last > lx) line(lx, busY, last, busY, { w: 1.6 });
        anchor(nd.id, last + 18, busY, last, busY);
        slots.push({ parent: nd.id, index: 0, x: lx, y: busY });
        for (let i = 1; i < starts.length; i++) slots.push({ parent: nd.id, index: i, x: starts[i] + 2, y: busY });
        slots.push({ parent: nd.id, index: lxs.length, x: last + 18, y: busY, fx: last, fy: busY });
        return { w: Math.max(cx - x, last + 30 - x), lx };
      }
      if (topY < yb - DEV_W) line(lx, yb - DEV_W, lx, topY);
      const kab = N[nd.children[0]];
      let w = 40, top = topY;
      if (kab) { const r = column(kab, lx, topY, nd); w = Math.max(w, r.w + 8); top = r.top; }
      else { vtext(lx + 3, topY - 14, 'klik hier met een kabel of verbruiker', { size: 8.5, c: HINT }); anchor(nd.id, lx, topY); top = topY - 14; }
      if (p.omschrijving && kab) vtext(lx + 3.5, top, EDS.fit(p.omschrijving, 120, 9, 1), { bold: 1, size: 9 });
      return { w: LPAD + w, lx };
    }

    /* een bord: rail onderaan, alles groeit naar boven. minRail = x tot waar de rail minstens loopt. */
    function bord(b, x, yb, minRail) {
      const kids = b.children, D = Math.max(1, ...kids.map(depth)), topY = yb - D * LVL, hitAt = hits.length;
      let cx = x + 6;
      const lxs = [], starts = [];
      kids.forEach((cid) => { cols.push(cx); starts.push(cx); const r = prot(N[cid], cx, yb, topY); lxs.push(r.lx); cx += r.w; });
      const first = lxs.length ? lxs[0] : x + 6 + LPAD, last = lxs.length ? lxs[lxs.length - 1] : first;
      const end = Math.max(last, minRail || 0, first + (lxs.length ? 0 : 30));
      line(first - (lxs.length ? 0 : 14), yb, end, yb, { w: 1.6 });
      if (!lxs.length) { text(first - 12, yb - 12, 'Leeg bord – klik hier met een differentieel', { size: 8.5, c: HINT }); cx = Math.max(cx, first + 200); anchor(b.id, first, yb); slots.push({ parent: b.id, index: 0, x: first, y: yb }); }
      else {
        anchor(b.id, end + 18, yb, end, yb);
        slots.push({ parent: b.id, index: 0, x: first, y: yb });
        for (let i = 1; i < starts.length; i++) slots.push({ parent: b.id, index: i, x: starts[i] + 2, y: yb });
        slots.push({ parent: b.id, index: lxs.length, x: end + 18, y: yb, fx: end, fy: yb });
      }
      const right = Math.max(cx, end + 30) + 6, top = topY + 6, bot = yb + 22, d = { dash: 1, w: 1, c: '#333' };
      text(x + 6, yb + 16, b.props.naam || 'Bord', { bold: 1, size: 10 });
      line(x, top, right, top, d); line(x, bot, right, bot, d); line(x, top, x, bot, d); line(right, top, right, bot, d);
      hit(b.id, x, top, right - x, bot - top, hitAt);
      return { right, first };
    }

    /* onderaan: net, teller, voedingskabel en aarding; daarboven het hoofdbord */
    const root = N[project.rootId], rp = root.props, x = 18, yb = 0, yF = yb + 62, xj = x + 106 + CAB_W + 14;
    const mainId = root.children[0];
    let right = xj + 40;
    if (mainId) right = bord(N[mainId], x, yb, xj).right;
    text(x + 2, yF - 20, 'Net', { bold: 1, size: 10 });
    text(x + 2, yF - 8, rp.net, { size: 9 });
    P.push(C(x + 4, yF, 2.6, { fill: '#000' }));
    line(x + 4, yF, x + 62, yF);
    P.push(RECT(x + 62, yF - 14, 44, 28));
    text(x + 84, yF + 3.5, 'kWh', { anchor: 'middle', bold: 1, size: 10 });
    const kx = x + 106;
    line(kx, yF, xj, yF); line(xj, yF, xj, yb);
    text(kx + CAB_W / 2, yF - 7, EDS.fit(rp.kabel, CAB_W - 6, 9.5), { anchor: 'middle', size: 9.5 });
    text(kx + CAB_W / 2, yF + 13, `aansluitautomaat ${rp.In} A`, { anchor: 'middle', size: 8, c: GREY });
    const ax = xj + 40, ay = yb + 30;
    text(ax - 7, ay + 8, 'PE', { anchor: 'end', size: 8.5, bold: 1 });
    line(ax, ay, ax, ay + 7);
    P.push(RECT(ax - 4.5, ay + 7, 9, 12));
    line(ax, ay + 19, ax, ay + 27);
    line(ax - 10, ay + 27, ax + 10, ay + 27); line(ax - 6.5, ay + 31.5, ax + 6.5, ay + 31.5); line(ax - 3, ay + 36, ax + 3, ay + 36);
    text(ax + 16, ay + 9, 'Aardingsonderbreker', { size: 8.5 });
    text(ax + 16, ay + 20, `Aardgeleider ${rp.aardgeleider} mm²`, { size: 8.5 });
    const ra = String(project.installatie.ra || '').trim();
    text(ax + 16, ay + 31, `RA = ${ra ? EDS.fmt(ra) : '…'} Ω`, { size: 8.5 });
    hit(root.id, x - 4, yb + 26, ax + 16 + 110 - x, 54);
    right = Math.max(right, ax + 130);

    /* bijborden: elk als eigen blok rechts, op dezelfde basislijn */
    while (queue.length) {
      const q = queue.shift(), bx = right + 34;
      cols.push(bx);
      const r = bord(q.b, bx, yb, 0);
      const van = q.kring ? `Gevoed door kring ${lab[q.kring.id]}` : 'Gevoed door een aftakking';
      text(bx + 6, yb + 36, `${van} · ${EDS.kabelLabel(q.kab.props)}`, { size: 8.5, c: GREY });
      line(r.first, yb, r.first, yb + 22); P.push(C(r.first, yb + 22, 2.3, { fill: '#000' }));
      right = r.right;
    }

    /* alles naar beneden schuiven zodat de bovenkant op y = 14 komt */
    const dy = 14 - minY;
    const shift = (q) => { if (q.t === 'l') { q.y1 += dy; q.y2 += dy; } else if (q.t === 'g') q.ty += dy; else if (q.t === 'c' || q.t === 'e') q.cy += dy; else q.y += dy; };
    P.forEach(shift);
    hits.forEach((h) => { h.y += dy; });
    Object.values(anchors).forEach((a) => { a.y += dy; if (a.fy != null) a.fy += dy; });
    slots.forEach((sl) => { sl.y += dy; if (sl.fy != null) sl.fy += dy; });
    cols.sort((a, b) => a - b);
    return { prims: P, hits, rows: [], cols, staand: true, anchors, slots, w: maxX + 24, h: maxY + dy + 16, info };
  }

  /* Knip een stuk [xs, xe) uit de staande tekening voor één PDF-blad. */
  EDS.sliceCols = function (prims, xs, xe) {
    const out = [];
    for (const p of prims) {
      if (p.t === 'l') {
        if (p.y1 === p.y2 && p.x1 !== p.x2) {
          const a = Math.max(Math.min(p.x1, p.x2), xs), b = Math.min(Math.max(p.x1, p.x2), xe);
          if (b > a) out.push(Object.assign({}, p, { x1: a, x2: b }));
        } else if (p.x1 >= xs && p.x1 < xe) out.push(p);
      } else {
        const x = p.t === 'g' ? p.tx : p.t === 'c' || p.t === 'e' ? p.cx : p.x;
        if (x >= xs && x < xe) out.push(p);
      }
    }
    return out;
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
