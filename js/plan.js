/* Draadplan – situatieschema: tekenprimitieven + editor (muren, deuren, ramen, symbolen plaatsen). Eenheid: cm. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});
  const { L, P, T } = EDS.prim;
  const WALL = 14;
  const isWall = (w) => !w.kind || w.kind === 'muur';
  const wd = (w) => (isWall(w) ? w.d || WALL : 4);
  const mtr = (cm) => (cm / 100).toFixed(2).replace('.', ',');
  EDS.mtr = mtr;
  const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
  const rot = (x, y, a) => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [x * c - y * s, x * s + y * c]; };
  const snap = (v, g) => Math.round(v / g) * g;

  /* deur (enkel, dubbel, schuif), raam of doorgang; D = dikte van de muur waarin de opening zit */
  function openingPrims(o, D) {
    D = D || WALL;
    const w = o.w || 90, h = w / 2, thin = { w: 2 }, HALF = D / 2;
    const a = [EDS.RECT(-h, -HALF - 1, w, D + 2, { fill: '#fff', nostroke: 1 })];
    if (o.type === 'raam') {
      a.push(EDS.RECT(-h, -HALF, w, D, { sw: 2 }), L(-h, 0, h, 0, thin));
      return a;
    }
    const f = o.flip ? 1 : -1, m = o.mirror ? -1 : 1, arc = { w: 1.5, dash: '6 5' };
    a.push(L(-h, -HALF, -h, HALF, thin), L(h, -HALF, h, HALF, thin));
    if (o.type === 'doorgang') return a;
    if (o.soort === 'dubbel') {
      a.push(L(-h, 0, -h, f * h, thin), L(h, 0, h, f * h, thin));
      a.push(P(`M${-h},${f * h} A${h},${h} 0 0 ${f < 0 ? 1 : 0} 0,0`, arc), P(`M${h},${f * h} A${h},${h} 0 0 ${f < 0 ? 0 : 1} 0,0`, arc));
    } else if (o.soort === 'schuif') {
      const y = f * (HALF + 5);
      a.push(L(-h * m, y, h * m * 0.12, y, { w: 4, cap: 'butt' }), L(h * m * 0.12, y, h * m, y, { w: 1.2, dash: '6 5' }));
    } else {
      a.push(L(-h * m, 0, -h * m, f * w, thin));
      a.push(P(`M${-h * m},${f * w} A${w},${w} 0 0 ${(f < 0) === (m > 0) ? 1 : 0} ${h * m},0`, arc));
    }
    return a;
  }
  const OPEN_NAME = (o) => o.type === 'raam' ? 'Raam' : o.type === 'doorgang' ? 'Doorgang' : o.soort === 'dubbel' ? 'Dubbele deur' : o.soort === 'schuif' ? 'Schuifdeur' : 'Deur';
  EDS.openName = OPEN_NAME;

  /* ---------- interieur: meubels en sanitair op ware grootte (cm), getekend rond het middelpunt ---------- */
  const fr = (x, y, w, h) => EDS.RECT(x, y, w, h, { sw: 2 });
  const fl = (x1, y1, x2, y2) => L(x1, y1, x2, y2, { w: 1.5 });
  const fe = (cx, cy, rx, ry) => ({ t: 'e', cx, cy, rx, ry, w: 1.5 });
  const FURN = (EDS.FURN = {
    bed2: { naam: 'Bed 2 pers.', w: 160, d: 200, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fr(-w / 2 + 8, -d / 2 + 8, w / 2 - 14, 34), fr(6, -d / 2 + 8, w / 2 - 14, 34), fl(-w / 2, -d / 2 + 56, w / 2, -d / 2 + 56)] },
    bed1: { naam: 'Bed 1 pers.', w: 90, d: 200, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fr(-w / 2 + 8, -d / 2 + 8, w - 16, 34), fl(-w / 2, -d / 2 + 56, w / 2, -d / 2 + 56)] },
    tafel: { naam: 'Tafel', w: 160, d: 90, draw: (w, d) => [fr(-w / 2, -d / 2, w, d)] },
    zetel: { naam: 'Zetel', w: 200, d: 90, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fl(-w / 2, -d / 2 + 22, w / 2, -d / 2 + 22), fl(-w / 2 + 20, -d / 2 + 22, -w / 2 + 20, d / 2), fl(w / 2 - 20, -d / 2 + 22, w / 2 - 20, d / 2)] },
    kast: { naam: 'Kast', w: 120, d: 60, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fl(-w / 2, -d / 2, w / 2, d / 2), fl(-w / 2, d / 2, w / 2, -d / 2)] },
    aanrecht: { naam: 'Aanrecht', w: 240, d: 60, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fr(-w / 2 + 20, -d / 2 + 10, Math.min(70, w - 40), d - 22), fl(-w / 2, -d / 2 + 5, w / 2, -d / 2 + 5)] },
    bad: { naam: 'Bad', w: 170, d: 75, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fe(0, 0, w / 2 - 9, d / 2 - 8), { t: 'c', cx: -w / 2 + 24, cy: 0, r: 4, w: 1.5 }] },
    douche: { naam: 'Douche', w: 90, d: 90, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fl(-w / 2, -d / 2, w / 2, d / 2), fl(-w / 2, d / 2, w / 2, -d / 2), { t: 'c', cx: 0, cy: 0, r: 6, w: 1.5, fill: '#fff' }] },
    toilet: { naam: 'Toilet', w: 40, d: 65, draw: (w, d) => [fr(-w / 2, -d / 2, w, 18), fe(0, -d / 2 + 18 + (d - 18) / 2, w / 2 - 2, (d - 18) / 2)] },
    lavabo: { naam: 'Lavabo', w: 60, d: 45, draw: (w, d) => [fr(-w / 2, -d / 2, w, d), fe(0, 3, w / 2 - 8, d / 2 - 8), { t: 'c', cx: 0, cy: -d / 2 + 6, r: 2.5, w: 1.5 }] },
    trap: { naam: 'Trap', w: 90, d: 300, draw: (w, d) => { const a = [fr(-w / 2, -d / 2, w, d)], n = Math.max(2, Math.round(d / 25)); for (let i = 1; i < n; i++) a.push(fl(-w / 2, -d / 2 + (i * d) / n, w / 2, -d / 2 + (i * d) / n)); a.push(fl(0, d / 2 - 12, 0, -d / 2 + 14), fl(0, -d / 2 + 14, -10, -d / 2 + 30), fl(0, -d / 2 + 14, 10, -d / 2 + 30)); return a; } },
  });
  EDS.furnPrims = (kind, w, d) => { const F = FURN[kind]; return F ? F.draw(w || F.w, d || F.d) : []; };

  function itemGeo(plan, it, project) {
    project = project || EDS.state.project;
    const node = it.nodeId ? project.nodes[it.nodeId] : null;
    const S = EDS.planSymbol(node ? node.kind : it.kind, node ? node.props : it.props || {}), sc = plan.sym || 1.5;
    const [cx, cy] = S.wall ? rot(S.center * sc, 0, it.rot || 0) : [0, 0];
    return { S, sc, cx: it.x + cx, cy: it.y + cy, r: Math.max(S.w, 26) * sc * 0.5 + 4 };
  }
  EDS.itemLabel = function (project, lab, it) {
    if (it.nodeId) return lab[it.nodeId] || '';
    return it.tekst || '';
  };

  EDS.planPrims = function (project, plan, lab) {
    lab = lab || EDS.computeLabels(project).lab;
    const out = [];
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const ext = (x, y, m) => { m = m || 0; x1 = Math.min(x1, x - m); y1 = Math.min(y1, y - m); x2 = Math.max(x2, x + m); y2 = Math.max(y2, y + m); };
    if (plan.bg) { const b = plan.bg; out.push({ t: 'img', x: b.x, y: b.y, w: b.w, h: b.h, href: b.src, op: b.op }); ext(b.x, b.y); ext(b.x + b.w, b.y + b.h); }
    plan.walls.forEach((w) => {
      if (isWall(w)) out.push(L(w.x1, w.y1, w.x2, w.y2, { w: wd(w), cap: 'square', c: '#1d1d1d' }));
      else if (w.kind === 'maat') {
        const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = Math.hypot(dx, dy) || 1, nx = (-dy / len) * 9, ny = (dx / len) * 9;
        out.push(L(w.x1, w.y1, w.x2, w.y2, { w: 1.5, c: '#333' }), L(w.x1 - nx, w.y1 - ny, w.x1 + nx, w.y1 + ny, { w: 1.5, c: '#333' }), L(w.x2 - nx, w.y2 - ny, w.x2 + nx, w.y2 + ny, { w: 1.5, c: '#333' }));
      } else out.push(L(w.x1, w.y1, w.x2, w.y2, { w: 2.5, c: '#333', dash: w.kind === 'stip' ? '12 9' : 0 }));
      ext(w.x1, w.y1, wd(w) / 2); ext(w.x2, w.y2, wd(w) / 2);
    });
    plan.openings.forEach((o) => { const nw = nearestWall(plan, o.x, o.y); out.push({ t: 'g', tx: o.x, ty: o.y, rot: o.rot, items: openingPrims(o, nw && nw.d < 4 ? wd(nw.w) : WALL) }); ext(o.x, o.y, (o.w || 90)); });
    (plan.furn || []).forEach((u) => { out.push({ t: 'g', tx: u.x, ty: u.y, rot: u.rot || 0, items: EDS.furnPrims(u.kind, u.w, u.d).map((q) => Object.assign({ c: '#444' }, q)) }); ext(u.x, u.y, Math.hypot(u.w, u.d) / 2); });
    const byId = {};
    plan.items.forEach((i) => (byId[i.id] = i));
    plan.links.forEach((l) => {
      const a = byId[l.a], b = byId[l.b];
      if (!a || !b) return;
      const ga = itemGeo(plan, a, project), gb = itemGeo(plan, b, project);
      const mx = (ga.cx + gb.cx) / 2, my = (ga.cy + gb.cy) / 2, dx = gb.cx - ga.cx, dy = gb.cy - ga.cy;
      out.push(P(`M${ga.cx.toFixed(1)},${ga.cy.toFixed(1)} Q${(mx - dy * 0.18).toFixed(1)},${(my + dx * 0.18).toFixed(1)} ${gb.cx.toFixed(1)},${gb.cy.toFixed(1)}`, { w: 1.6, dash: '7 6', c: '#444' }));
    });
    plan.items.forEach((it) => {
      const g = itemGeo(plan, it, project), S = g.S, sc = g.sc;
      const inner = S.wall ? S.prims : [{ t: 'g', tx: -S.center, ty: 0, items: S.prims.filter((p) => !(p.t === 'l' && p.x1 === 0 && p.y1 === 0 && p.y2 === 0)) }];
      out.push({ t: 'g', tx: it.x, ty: it.y, rot: it.rot || 0, sc, items: inner });
      const label = EDS.itemLabel(project, lab, it);
      if (label) {
        const size = 11 * sc;
        let lx, ly;
        if (S.wall) { const [dx, dy] = rot((S.w + 4) * sc + EDS.tw(label, size, 1) / 2 + 2, 0, it.rot || 0); lx = it.x + dx; ly = it.y + dy + size * 0.36; }
        else { lx = it.x; ly = it.y + 14 * sc + size; }
        out.push(T(lx, ly, label, { anchor: 'middle', size, bold: 1 }));
      }
      ext(g.cx, g.cy, g.r + 18 * sc);
    });
    plan.texts.forEach((t) => { out.push(T(t.x, t.y, t.s, { anchor: 'middle', size: t.size || 24, c: '#333' })); ext(t.x, t.y, EDS.tw(t.s, t.size || 24) / 2 + 6); });
    const empty = x1 === Infinity;
    return { prims: out, bounds: empty ? { x1: 0, y1: 0, x2: 1000, y2: 700 } : { x1, y1, x2, y2 }, empty };
  };

  /* Maten: lengte bij muren en bij elke maatlijn. maten = true (alle muren), false (geen) of {muurId: 1} (alleen die muren). size = teksthoogte in cm op het plan. */
  EDS.planDims = function (plan, size, maten, minLen) {
    const out = [], pts = [];
    plan.walls.forEach((w) => { if (isWall(w)) pts.push([w.x1, w.y1], [w.x2, w.y2]); });
    const cx = pts.reduce((s, q) => s + q[0], 0) / (pts.length || 1), cy = pts.reduce((s, q) => s + q[1], 0) / (pts.length || 1);
    plan.walls.forEach((w) => {
      const real = isWall(w);
      if (real ? !(maten === true || (maten && maten[w.id])) : w.kind !== 'maat') return;
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = Math.hypot(dx, dy);
      if (len < (real ? Math.max(40, minLen || 0) : 5)) return;
      let nx = -dy / len, ny = dx / len;
      const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
      if (real ? nx * (mx - cx) + ny * (my - cy) < 0 : ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
      const off = wd(w) / 2 + size * 0.85, s = mtr(len) + (real ? '' : ' m'), tw = EDS.tw(s, size, 1);
      let a = deg(Math.atan2(dy, dx));
      if (a > 90) a -= 180; else if (a <= -90) a += 180;
      out.push({ t: 'g', tx: mx + nx * off, ty: my + ny * off, rot: a, items: [EDS.RECT(-tw / 2 - size * 0.25, -size * 0.62, tw + size * 0.5, size * 1.24, { fill: '#fff', nostroke: 1 }), T(0, size * 0.35, s, { anchor: 'middle', size, bold: 1, c: real ? '#3a4a5c' : '#222' })] });
    });
    return out;
  };

  /* ---------- geometrie ---------- */
  function nearestWall(plan, x, y, all) {
    let best = null;
    plan.walls.forEach((w) => {
      if (!all && !isWall(w)) return;
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len2 = dx * dx + dy * dy;
      if (!len2) return;
      let t = ((x - w.x1) * dx + (y - w.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = w.x1 + t * dx, py = w.y1 + t * dy, d = Math.hypot(x - px, y - py);
      if (!best || d < best.d) best = { w, px, py, d, dx, dy, len: Math.sqrt(len2), t };
    });
    return best;
  }
  function snapToWall(plan, x, y, max) {
    const nw = nearestWall(plan, x, y);
    if (!nw || nw.d > (max || 32)) return null;
    let nx = -nw.dy / nw.len, ny = nw.dx / nw.len;
    if ((x - nw.px) * nx + (y - nw.py) * ny < 0) { nx = -nx; ny = -ny; }
    const HALF = wd(nw.w) / 2;
    return { x: Math.round((nw.px + nx * HALF) * 10) / 10, y: Math.round((nw.py + ny * HALF) * 10) / 10, rot: Math.round(deg(Math.atan2(ny, nx))), wall: nw };
  }

  /* ---------- editor ---------- */
  const PS = (EDS.planState = { tool: 'select', placing: null, sel: null, chain: null, linkA: null, calib: null, view: {}, drag: null });
  let host = null, svg = null, world = null, content = null, overlay = null, dims = null, legend = null, live = '';
  /* tekengereedschap: lijnen (klik-klik) en openingen (klik op muur) */
  const LINE_TOOLS = { muur: { kind: 'muur', d: 14, chain: 1, naam: 'Muur' }, wand: { kind: 'muur', d: 7, chain: 1, naam: 'Dunne wand' }, lijn: { kind: 'lijn', chain: 1, naam: 'Lijn' }, stip: { kind: 'stip', chain: 1, naam: 'Stippellijn' }, maat: { kind: 'maat', naam: 'Maatlijn' } };
  const OPEN_TOOLS = { deur: { type: 'deur', w: 90 }, deur2: { type: 'deur', soort: 'dubbel', w: 140 }, schuif: { type: 'deur', soort: 'schuif', w: 90 }, doorgang: { type: 'doorgang', w: 90 }, raam: { type: 'raam', w: 120 } };
  const WALL_NAME = (w) => isWall(w) ? (wd(w) < 10 ? 'Dunne wand' : 'Muur') : w.kind === 'maat' ? 'Maatlijn' : w.kind === 'stip' ? 'Stippellijn' : 'Lijn';
  EDS.wallName = WALL_NAME; EDS.isWall = isWall;
  const pill = (x, y, s, px) => { const fs = 12.5 * px, tw = EDS.tw(s, fs, 1) + 10 * px; return `<rect x="${x - tw / 2}" y="${y - fs * 0.95}" width="${tw}" height="${fs * 1.5}" rx="${4 * px}" fill="#0b63ce"/><text x="${x}" y="${y + fs * 0.12}" text-anchor="middle" font-size="${fs}" font-weight="bold" fill="#fff">${EDS.esc(s)}</text>`; };

  const S = () => EDS.state;
  const curPlan = () => { const p = S().project; return p.plans.find((x) => x.id === S().planId) || p.plans[0]; };
  const view = () => { const pl = curPlan(); return PS.view[pl.id] || (PS.view[pl.id] = { z: 0.6, px: 60, py: 60, fresh: true }); };

  function toWorld(e) {
    const r = svg.getBoundingClientRect(), v = view();
    return { x: (e.clientX - r.left - v.px) / v.z, y: (e.clientY - r.top - v.py) / v.z };
  }
  function applyView() { const v = view(); world.setAttribute('transform', `translate(${v.px} ${v.py}) scale(${v.z})`); }

  function fitView() {
    const pl = curPlan(), b = EDS.planPrims(S().project, pl).bounds, r = svg.getBoundingClientRect(), v = view();
    const w = Math.max(200, b.x2 - b.x1), h = Math.max(200, b.y2 - b.y1);
    v.z = Math.max(0.1, Math.min(2, Math.min((r.width - 80) / w, (r.height - 80) / h)));
    v.px = (r.width - w * v.z) / 2 - b.x1 * v.z; v.py = (r.height - h * v.z) / 2 - b.y1 * v.z;
    v.fresh = false;
    applyView();
  }

  function selGeo() {
    const pl = curPlan(), s = PS.sel;
    if (!s) return null;
    const arr = { item: pl.items, wall: pl.walls, open: pl.openings, text: pl.texts, furn: pl.furn || [] }[s.type];
    const o = arr && arr.find((x) => x.id === s.id);
    return o ? { o, arr } : null;
  }
  EDS.planSelObj = selGeo;
  EDS.planSnap = snapToWall;

  function drawOverlay(preview) {
    const pl = curPlan(), v = view(), px = 1 / v.z, parts = [];
    const sg = selGeo();
    if (sg) {
      const o = sg.o, c = 'var(--sel)';
      if (PS.sel.type === 'item') { const g = itemGeo(pl, o); parts.push(`<circle cx="${g.cx}" cy="${g.cy}" r="${g.r + 4}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/>`); }
      if (PS.sel.type === 'wall') {
        parts.push(`<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${c}" stroke-width="${wd(o) + 6 * px}" opacity=".35" stroke-linecap="square"/>`);
        [[o.x1, o.y1], [o.x2, o.y2]].forEach(([hx, hy]) => parts.push(`<circle cx="${hx}" cy="${hy}" r="${6 * px}" fill="#fff" stroke="${c}" stroke-width="${2 * px}"/>`));
      }
      if (PS.sel.type === 'open') parts.push(`<circle cx="${o.x}" cy="${o.y}" r="${(o.w || 90) / 2 + 6}" fill="none" stroke="${c}" stroke-width="${1.5 * px}" stroke-dasharray="${5 * px} ${4 * px}"/>`);
      if (PS.sel.type === 'furn') parts.push(`<g transform="translate(${o.x} ${o.y}) rotate(${o.rot || 0})"><rect x="${-o.w / 2 - 5}" y="${-o.d / 2 - 5}" width="${o.w + 10}" height="${o.d + 10}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/></g>`);
      if (PS.sel.type === 'text') { const w = EDS.tw(o.s, o.size || 24) + 14, h = (o.size || 24) * 1.4; parts.push(`<rect x="${o.x - w / 2}" y="${o.y - h * 0.78}" width="${w}" height="${h}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/>`); }
    }
    if (sg && PS.tool === 'select') handles().forEach((hd) => {
      if (hd.fx != null) parts.push(`<line x1="${hd.fx}" y1="${hd.fy}" x2="${hd.x}" y2="${hd.y}" stroke="var(--sel)" stroke-width="${1.2 * px}"/>`);
      parts.push(`<g class="hbtn" transform="translate(${hd.x} ${hd.y}) scale(${px})"><title>${hd.tip}</title><circle r="11" fill="#fff" stroke="var(--sel)" stroke-width="1.6"/><g transform="rotate(${hd.rot || 0})" fill="none" stroke="var(--sel)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${H_ICON[hd.k]}</g></g>`);
    });
    if (PS.linkA) { const a = pl.items.find((i) => i.id === PS.linkA); if (a) { const g = itemGeo(pl, a); parts.push(`<circle cx="${g.cx}" cy="${g.cy}" r="${g.r + 4}" fill="none" stroke="var(--ok)" stroke-width="${2 * px}"/>`); } }
    if (PS.calib && PS.calib.length) PS.calib.forEach((c) => parts.push(`<circle cx="${c.x}" cy="${c.y}" r="${5 * px}" fill="var(--err)"/>`));
    if (preview) parts.push(preview);
    overlay.innerHTML = parts.join('');
    drawLegend();
  }
  function drawDims() {
    const pl = curPlan(), z = view().z;
    // muurmaten: altijd als "Maten" aan staat, anders alleen tijdens het tekenen en bij de aangeklikte muur
    const tekenen = !!LINE_TOOLS[PS.tool] || PS.tool === 'kamer';
    const toon = pl.maten === true || tekenen ? true : PS.sel && PS.sel.type === 'wall' ? { [PS.sel.id]: 1 } : false;
    dims.innerHTML = EDS.svgPrims(EDS.planDims(pl, 11.5 / z, toon, toon === true ? 46 / z : 0));
  }
  /* kader rechtsonder: maat van wat je tekent of selecteert + schaalbalk */
  function drawLegend() {
    if (!legend) return;
    const z = view().z, sg = selGeo();
    let L0 = 10;
    [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].forEach((c) => { if (c * z <= 120) L0 = c; });
    let info = live;
    if (!info && sg) {
      const o = sg.o, t = PS.sel.type;
      if (t === 'wall') info = `${WALL_NAME(o)}: ${mtr(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))} m`;
      else if (t === 'open') info = `${OPEN_NAME(o)}: ${Math.round(o.w)} cm breed`;
      else if (t === 'furn') info = `${FURN[o.kind].naam}: ${Math.round(o.w)} × ${Math.round(o.d)} cm`;
    }
    legend.innerHTML = `<div class="pl-live">${info ? EDS.esc(info) : '<span>Maten</span>'}</div><div class="pl-scale"><i style="width:${Math.round(L0 * z)}px"></i><b>${L0 >= 100 ? L0 / 100 + ' m' : L0 + ' cm'}</b></div><div class="pl-note">${PS.tool !== 'select' ? 'Rechtermuisknop of Esc = stoppen' : 'Raster: 10 cm per klik, 1 m per vak'}</div>`;
  }

  function redraw() {
    if (!svg) return;
    const pl = curPlan();
    content.innerHTML = EDS.svgPrims(EDS.planPrims(S().project, pl).prims);
    applyView();
    drawDims();
    drawOverlay();
  }

  function hitTest(x, y) {
    const pl = curPlan(), tol = 8 / view().z;
    if (PS.sel) { const hs = handles(); for (const hd of hs) if (Math.hypot(x - hd.x, y - hd.y) < 13 / view().z) return { type: PS.sel.type, id: PS.sel.id, handle: hd.k }; }
    if (PS.sel && PS.sel.type === 'wall') {
      const sg = selGeo();
      if (sg) {
        if (Math.hypot(x - sg.o.x1, y - sg.o.y1) < tol + 4) return { type: 'wall', id: sg.o.id, end: 1 };
        if (Math.hypot(x - sg.o.x2, y - sg.o.y2) < tol + 4) return { type: 'wall', id: sg.o.id, end: 2 };
      }
    }
    for (let i = pl.items.length - 1; i >= 0; i--) { const g = itemGeo(pl, pl.items[i]); if (Math.hypot(x - g.cx, y - g.cy) < g.r + 3) return { type: 'item', id: pl.items[i].id }; }
    for (let i = pl.texts.length - 1; i >= 0; i--) { const t = pl.texts[i], w = EDS.tw(t.s, t.size || 24) / 2 + 8, h = (t.size || 24); if (Math.abs(x - t.x) < w && y > t.y - h && y < t.y + h * 0.4) return { type: 'text', id: t.id }; }
    for (let i = pl.openings.length - 1; i >= 0; i--) { const o = pl.openings[i], [lx, ly] = rot(x - o.x, y - o.y, -(o.rot || 0)), w2 = (o.w || 90) / 2; if (Math.abs(lx) < w2 && Math.abs(ly) < 24 + tol) return { type: 'open', id: o.id }; }
    const fu = pl.furn || [];
    for (let i = fu.length - 1; i >= 0; i--) { const u = fu[i], [lx, ly] = rot(x - u.x, y - u.y, -(u.rot || 0)); if (Math.abs(lx) < u.w / 2 + 2 && Math.abs(ly) < u.d / 2 + 2) return { type: 'furn', id: u.id }; }
    const nw = nearestWall(pl, x, y, true);
    if (nw && nw.d < wd(nw.w) / 2 + tol) return { type: 'wall', id: nw.w.id };
    return null;
  }

  function wallPoint(pl, x, y, from) {
    let gx = snap(x, 10), gy = snap(y, 10);
    let best = null;
    pl.walls.forEach((w) => [[w.x1, w.y1], [w.x2, w.y2]].forEach(([ex, ey]) => { const d = Math.hypot(x - ex, y - ey); if (d < 18 && (!best || d < best.d)) best = { d, x: ex, y: ey }; }));
    if (best) { gx = best.x; gy = best.y; }
    else if (from) {
      const dx = gx - from.x, dy = gy - from.y, a = Math.abs(deg(Math.atan2(dy, dx)));
      if (a < 7 || a > 173) gy = from.y;
      else if (Math.abs(a - 90) < 7) gx = from.x;
    }
    return { x: gx, y: gy };
  }

  function placeAt(w) {
    const pl = curPlan(), pc = PS.placing, proj = S().project;
    const node = pc.nodeId ? proj.nodes[pc.nodeId] : null;
    const kind = node ? node.kind : pc.kind, props = node ? node.props : pc.props || {};
    const Sy = EDS.planSymbol(kind, props);
    let pos = { x: snap(w.x, 5), y: snap(w.y, 5), rot: 0 };
    if (Sy.wall) { const sw = snapToWall(pl, w.x, w.y); if (sw) pos = sw; }
    return { kind, pos, node };
  }

  function nextUnplaced(afterId) {
    const proj = S().project, list = EDS.planList(proj).filter((r) => !r.placed);
    if (!list.length) return null;
    const all = EDS.planList(proj), i = all.findIndex((r) => r.id === afterId);
    for (let j = i + 1; j < all.length; j++) if (!all[j].placed) return all[j].id;
    return list[0].id;
  }

  /* lijst van schema-elementen voor het situatieschema */
  EDS.planList = function (project) {
    const { lab, kringen, borden } = EDS.computeLabels(project), where = {};
    project.plans.forEach((pl) => pl.items.forEach((i) => { if (i.nodeId) where[i.nodeId] = pl; }));
    const rows = [];
    borden.forEach((id) => rows.push({ id, label: 'Bord', naam: lab[id], groep: 'Borden', placed: where[id] || null }));
    kringen.forEach((k) => k.loads.forEach((id) => {
      const n = project.nodes[id];
      rows.push({ id, label: lab[id], naam: EDS.loadName(n.kind, n.props), ruimte: n.props.ruimte, groep: 'Kring ' + k.letter, placed: where[id] || null });
    }));
    return rows;
  };

  /* knopjes bij het geselecteerde element: draaien (meubel, symbool) en openingsrichting (deur) */
  function handles() {
    const sg = selGeo();
    if (!sg) return [];
    const pl = curPlan(), o = sg.o, px = 1 / view().z, t = PS.sel.type;
    if (t === 'furn') { const [dx, dy] = rot(0, -(o.d / 2 + 5 + 26 * px), o.rot || 0), [ex, ey] = rot(0, -(o.d / 2 + 5), o.rot || 0); return [{ k: 'rot', x: o.x + dx, y: o.y + dy, fx: o.x + ex, fy: o.y + ey, tip: 'Slepen = draaien, klikken = 90° verder' }]; }
    if (t === 'item') { const g = itemGeo(pl, o); return [{ k: 'rot', x: g.cx, y: g.cy - (g.r + 4 + 26 * px), fx: g.cx, fy: g.cy - g.r - 4, tip: 'Slepen = draaien, klikken = 90° verder' }]; }
    if (t === 'open' && o.type === 'deur') {
      const [dx, dy] = rot((o.w || 90) / 2 + 6 + 20 * px, 0, o.rot || 0), out = [{ k: 'flip', x: o.x + dx, y: o.y + dy, rot: o.rot || 0, tip: 'Deur naar de andere kant laten opendraaien' }];
      if (o.soort !== 'dubbel') out.push({ k: 'mirror', x: o.x - dx, y: o.y - dy, rot: o.rot || 0, tip: o.soort === 'schuif' ? 'Schuifrichting wisselen' : 'Scharnier naar de andere kant' });
      return out;
    }
    return [];
  }
  const H_ICON = {
    rot: '<path d="M4.7,-1.7 A5,5 0 1 0 3.3,3.8" /><path d="M4.7,-1.7 L5.2,-5.2 M4.7,-1.7 L1.3,-2.4" />',
    flip: '<path d="M0,-5.5 V5.5 M-2.8,-2.7 L0,-5.5 L2.8,-2.7 M-2.8,2.7 L0,5.5 L2.8,2.7" />',
    mirror: '<path d="M-5.5,0 H5.5 M-2.7,-2.8 L-5.5,0 L-2.7,2.8 M2.7,-2.8 L5.5,0 L2.7,2.8" />',
  };

  function onDown(e) {
    if (e.button === 1 || (e.button === 0 && e.altKey)) { startPan(e); return; }
    if (e.button !== 0) return;
    e.preventDefault();
    svg.focus({ preventScroll: true });
    const w = toWorld(e);
    svg.setPointerCapture(e.pointerId);
    // tekengereedschap: klikken = tekenen (bij loslaten), slepen = het plan verschuiven
    if (PS.tool !== 'select') { PS.drag = { kind: 'tool', sx: e.clientX, sy: e.clientY, w }; return; }
    const h = hitTest(w.x, w.y);
    if (!h) { if (PS.sel) { PS.sel = null; EDS.refresh(); } startPan(e); return; }
    const sg0 = selGeo();
    if (h.handle === 'rot') { PS.drag = { kind: 'rot', sx: e.clientX, sy: e.clientY, a0: deg(Math.atan2(w.y - sg0.o.y, w.x - sg0.o.x)), orig: sg0.o.rot || 0, moved: false }; return; }
    if (h.handle) { sg0.o[h.handle] = !sg0.o[h.handle]; EDS.commit(); return; }
    const isSel = PS.sel && PS.sel.id === h.id;
    // muren, teksten, deuren en meubels eerst aanklikken en dan pas verslepen: zo verschuif je niets per ongeluk
    if (!isSel && h.type !== 'item') { PS.drag = { kind: 'pick', sx: e.clientX, sy: e.clientY, h }; return; }
    PS.sel = { type: h.type, id: h.id };
    if (!isSel) EDS.refresh();
    const sg = selGeo();
    PS.drag = { kind: 'move', end: h.end, start: w, orig: JSON.parse(JSON.stringify(sg.o)), moved: false };
  }

  function toolClick(w) {
    const pl = curPlan(), proj = S().project;
    switch (PS.tool) {
      case 'place': {
        const { kind, pos, node } = placeAt(w);
        const it = { id: EDS.uid(), nodeId: node ? node.id : null, kind, props: node ? undefined : Object.assign({}, PS.placing.props), x: pos.x, y: pos.y, rot: pos.rot, tekst: PS.placing.tekst || '' };
        if (node) { proj.plans.forEach((q) => { const old = q.items.filter((i) => i.nodeId === node.id).map((i) => i.id); q.items = q.items.filter((i) => i.nodeId !== node.id); q.links = q.links.filter((l) => !old.includes(l.a) && !old.includes(l.b)); }); }
        pl.items.push(it);
        if (node) { const nx = nextUnplaced(node.id); if (nx) PS.placing = { nodeId: nx }; else { PS.tool = 'select'; PS.placing = null; PS.sel = { type: 'item', id: it.id }; } }
        EDS.commit();
        return;
      }
      case 'muur': case 'wand': case 'lijn': case 'stip': case 'maat': {
        const lt = LINE_TOOLS[PS.tool], pt = wallPoint(pl, w.x, w.y, PS.chain);
        if (PS.chain) {
          if (pt.x !== PS.chain.x || pt.y !== PS.chain.y) {
            const nw = { id: EDS.uid(), x1: PS.chain.x, y1: PS.chain.y, x2: pt.x, y2: pt.y };
            if (lt.kind !== 'muur') nw.kind = lt.kind; else if (lt.d !== WALL) nw.d = lt.d;
            pl.walls.push(nw);
            const closed = PS.chain0 && pt.x === PS.chain0.x && pt.y === PS.chain0.y;
            PS.chain = closed || !lt.chain ? null : pt;
            live = '';
            EDS.commit();
          } else { PS.chain = null; live = ''; redraw(); }
        } else { PS.chain = pt; PS.chain0 = pt; redraw(); }
        return;
      }
      case 'kamer': {
        const pt = { x: snap(w.x, 10), y: snap(w.y, 10) };
        if (!PS.room) { PS.room = pt; redraw(); return; }
        const x1 = Math.min(PS.room.x, pt.x), y1 = Math.min(PS.room.y, pt.y), x2 = Math.max(PS.room.x, pt.x), y2 = Math.max(PS.room.y, pt.y);
        if (x2 - x1 < 50 || y2 - y1 < 50) { EDS.toast('Een kamer is minstens 50 cm op 50 cm. Klik verder weg voor de tweede hoek.'); return; }
        const has = (a, b, c, dd) => pl.walls.some((q) => (q.x1 === a && q.y1 === b && q.x2 === c && q.y2 === dd) || (q.x1 === c && q.y1 === dd && q.x2 === a && q.y2 === b));
        [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(([a, b, c, dd]) => { if (!has(a, b, c, dd)) pl.walls.push({ id: EDS.uid(), x1: a, y1: b, x2: c, y2: dd }); });
        const t = { id: EDS.uid(), x: (x1 + x2) / 2, y: (y1 + y2) / 2, s: 'Kamer', size: 24 };
        pl.texts.push(t); PS.sel = { type: 'text', id: t.id }; PS.tool = 'select'; PS.room = null; live = '';
        EDS.commit(); EDS.focusField('s');
        return;
      }
      case 'deur': case 'deur2': case 'schuif': case 'doorgang': case 'raam': {
        const ot = OPEN_TOOLS[PS.tool], nw = nearestWall(pl, w.x, w.y);
        if (!nw || nw.d > 60) { EDS.toast('Klik op een muur om dit te plaatsen'); return; }
        const o = Object.assign({ id: EDS.uid(), x: nw.px, y: nw.py, rot: Math.round(deg(Math.atan2(nw.dy, nw.dx))), flip: false, mirror: false }, ot);
        if (o.type === 'deur') { const side = (w.x - nw.px) * -nw.dy + (w.y - nw.py) * nw.dx; o.flip = side > 0; }
        pl.openings.push(o); PS.sel = { type: 'open', id: o.id };
        EDS.commit();
        return;
      }
      case 'furn': {
        const F = FURN[PS.placing.furn];
        const u = { id: EDS.uid(), kind: PS.placing.furn, x: snap(w.x, 5), y: snap(w.y, 5), rot: 0, w: F.w, d: F.d };
        (pl.furn = pl.furn || []).push(u);
        PS.sel = { type: 'furn', id: u.id }; PS.tool = 'select'; PS.placing = null;
        EDS.commit();
        return;
      }
      case 'tekst': {
        const t = { id: EDS.uid(), x: snap(w.x, 5), y: snap(w.y, 5), s: 'Kamer', size: 24 };
        pl.texts.push(t); PS.sel = { type: 'text', id: t.id }; PS.tool = 'select';
        EDS.commit(); EDS.focusField('s');
        return;
      }
      case 'link': {
        const h = hitTest(w.x, w.y);
        if (!h || h.type !== 'item') { EDS.toast('Klik eerst op een schakelaar en dan op het lichtpunt'); return; }
        if (!PS.linkA) { PS.linkA = h.id; drawOverlay(); return; }
        if (PS.linkA !== h.id) {
          const ex = pl.links.findIndex((l) => (l.a === PS.linkA && l.b === h.id) || (l.b === PS.linkA && l.a === h.id));
          if (ex >= 0) pl.links.splice(ex, 1); else pl.links.push({ id: EDS.uid(), a: PS.linkA, b: h.id });
          PS.linkA = null; EDS.commit();
        }
        return;
      }
      case 'kalibreer': {
        PS.calib = PS.calib || [];
        PS.calib.push({ x: w.x, y: w.y });
        drawOverlay();
        if (PS.calib.length === 2) finishCalib();
        return;
      }
    }
  }

  function startPan(e) {
    const v = view();
    PS.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: v.px, py: v.py };
    svg.setPointerCapture(e.pointerId);
    svg.classList.add('panning');
  }

  function onMove(e) {
    const pl = curPlan(), w = toWorld(e), v = view();
    let d = PS.drag;
    if (d && (d.kind === 'tool' || d.kind === 'pick')) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) { PS.drag = { kind: 'pan', sx: d.sx, sy: d.sy, px: v.px, py: v.py }; svg.classList.add('panning'); live = ''; drawOverlay(); }
      else if (d.kind === 'pick') return;
    }
    d = PS.drag;
    if (d && d.kind === 'pan') { v.px = d.px + e.clientX - d.sx; v.py = d.py + e.clientY - d.sy; applyView(); return; }
    if (d && d.kind === 'rot') {
      const sg = selGeo();
      if (!sg) return;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
      d.moved = true;
      const o = sg.o, a = d.orig + deg(Math.atan2(w.y - o.y, w.x - o.x)) - d.a0;
      o.rot = ((snap(a, 15) % 360) + 360) % 360;
      live = `Draaiing: ${o.rot}°`;
      redraw();
      return;
    }
    if (d && d.kind === 'move') {
      const sg = selGeo();
      if (!sg) return;
      const o = sg.o, dx = w.x - d.start.x, dy = w.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) * v.z < 4) return;
      d.moved = true;
      const t = PS.sel.type;
      if (t === 'item') {
        const Sy = EDS.planSymbol(o.kind, itemProps(o));
        const sw = Sy.wall ? snapToWall(pl, d.orig.x + dx, d.orig.y + dy) : null;
        if (sw) { o.x = sw.x; o.y = sw.y; o.rot = sw.rot; } else { o.x = snap(d.orig.x + dx, 5); o.y = snap(d.orig.y + dy, 5); }
      } else if (t === 'text' || t === 'furn') { o.x = snap(d.orig.x + dx, 5); o.y = snap(d.orig.y + dy, 5); }
      else if (t === 'open') {
        const nw = nearestWall(pl, w.x, w.y);
        if (nw && nw.d < 80) { o.x = nw.px; o.y = nw.py; o.rot = Math.round(deg(Math.atan2(nw.dy, nw.dx))); }
      } else if (t === 'wall') {
        if (d.end) { const other = d.end === 1 ? { x: o.x2, y: o.y2 } : { x: o.x1, y: o.y1 }; const pt = wallPoint({ walls: pl.walls.filter((q) => q.id !== o.id) }, w.x, w.y, other); if (d.end === 1) { o.x1 = pt.x; o.y1 = pt.y; } else { o.x2 = pt.x; o.y2 = pt.y; } const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2; redraw(); drawOverlay(pill(mx, my - 20 / v.z, mtr(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)) + ' m', 1 / v.z)); return; }
        else { const sx = snap(dx, 10), sy = snap(dy, 10); o.x1 = d.orig.x1 + sx; o.y1 = d.orig.y1 + sy; o.x2 = d.orig.x2 + sx; o.y2 = d.orig.y2 + sy; }
      }
      redraw();
      return;
    }
    // voorvertoning van het actieve gereedschap
    const px = 1 / v.z;
    if (LINE_TOOLS[PS.tool]) {
      const lt = LINE_TOOLS[PS.tool], pt = wallPoint(pl, w.x, w.y, PS.chain);
      let s = `<circle cx="${pt.x}" cy="${pt.y}" r="${5 * px}" fill="var(--sel)"/>`;
      live = '';
      if (PS.chain) {
        const len = Math.hypot(pt.x - PS.chain.x, pt.y - PS.chain.y), dx = pt.x - PS.chain.x, dy = pt.y - PS.chain.y;
        const lw = lt.kind === 'muur' ? lt.d : 3 * px;
        s += `<line x1="${PS.chain.x}" y1="${PS.chain.y}" x2="${pt.x}" y2="${pt.y}" stroke="var(--sel)" stroke-width="${lw}" opacity=".5" stroke-linecap="square"/>`;
        if (len > 0) { const horiz = Math.abs(dx) >= Math.abs(dy); s += pill((pt.x + PS.chain.x) / 2 + (horiz ? 0 : 38 * px), (pt.y + PS.chain.y) / 2 - (horiz ? lw / 2 + 16 * px : 0), mtr(len) + ' m', px); }
        live = `${lt.naam}: ${mtr(len)} m`;
      }
      drawOverlay(s);
    } else if (PS.tool === 'kamer') {
      const b = { x: snap(w.x, 10), y: snap(w.y, 10) };
      let sv = `<circle cx="${b.x}" cy="${b.y}" r="${5 * px}" fill="var(--sel)"/>`;
      live = '';
      if (PS.room) {
        const x = Math.min(PS.room.x, b.x), y = Math.min(PS.room.y, b.y), ww = Math.abs(b.x - PS.room.x), hh = Math.abs(b.y - PS.room.y);
        live = `Kamer: ${mtr(ww)} × ${mtr(hh)} m (${((ww * hh) / 10000).toFixed(1).replace('.', ',')} m²)`;
        sv += `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="var(--sel-fill)" stroke="var(--sel)" stroke-width="${WALL}" opacity=".6"/>` + (ww > 0 && hh > 0 ? pill(x + ww / 2, y - 16 * px, mtr(ww) + ' m', px) + pill(x - 34 * px, y + hh / 2, mtr(hh) + ' m', px) : '');
      }
      drawOverlay(sv);
    } else if (PS.tool === 'furn' && PS.placing) {
      const F = FURN[PS.placing.furn];
      drawOverlay(EDS.svgPrims([{ t: 'g', tx: snap(w.x, 5), ty: snap(w.y, 5), items: F.draw(F.w, F.d) }], { ink: '#0b63ce' }));
    } else if (PS.tool === 'place' && PS.placing) {
      const { kind, pos, node } = placeAt(w);
      const Sy = EDS.planSymbol(kind, node ? node.props : PS.placing.props || {}), sc = pl.sym || 1.5;
      const inner = Sy.wall ? Sy.prims : [{ t: 'g', tx: -Sy.center, ty: 0, items: Sy.prims }];
      drawOverlay(EDS.svgPrims([{ t: 'g', tx: pos.x, ty: pos.y, rot: pos.rot, sc, items: inner }], { ink: '#0b63ce' }));
    } else if (OPEN_TOOLS[PS.tool]) {
      const nw = nearestWall(pl, w.x, w.y);
      if (nw && nw.d < 60) { const o = Object.assign({ flip: (w.x - nw.px) * -nw.dy + (w.y - nw.py) * nw.dx > 0 }, OPEN_TOOLS[PS.tool]); drawOverlay(EDS.svgPrims([{ t: 'g', tx: nw.px, ty: nw.py, rot: deg(Math.atan2(nw.dy, nw.dx)), items: openingPrims(o, wd(nw.w)) }], { ink: '#0b63ce' })); }
      else drawOverlay();
    }
  }

  function onUp(e) {
    const d = PS.drag;
    PS.drag = null;
    svg.classList.remove('panning');
    if (!d) return;
    if (e.type === 'pointercancel') { live = ''; if (d.kind === 'move' || d.kind === 'rot') EDS.commit(); return; }
    if (d.kind === 'tool') { toolClick(d.w); return; }
    live = '';
    if (d.kind === 'pick') { PS.sel = { type: d.h.type, id: d.h.id }; EDS.refresh(); return; }
    if (d.kind === 'rot') { const sg = selGeo(); if (sg && !d.moved) sg.o.rot = (((sg.o.rot || 0) + 90) % 360 + 360) % 360; EDS.commit(); return; }
    if (d.kind === 'move' && d.moved) EDS.commit();
  }

  function onWheel(e) {
    e.preventDefault();
    const v = view(), r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015), z = Math.max(0.08, Math.min(4, v.z * f));
    v.px = mx - ((mx - v.px) / v.z) * z; v.py = my - ((my - v.py) / v.z) * z; v.z = z;
    applyView(); drawDims(); drawOverlay();
  }

  /* rechtermuisknop: tekenen stoppen, of een keuzemenu op het aangeklikte element */
  function onContext(e) {
    e.preventDefault();
    if (PS.drag && PS.drag.kind !== 'tool') return;
    PS.drag = null;
    if (PS.tool !== 'select' || PS.chain) { live = ''; EDS.plan.setTool('select'); return; }
    const w = toWorld(e), h = hitTest(w.x, w.y);
    if (!h) return;
    if (!PS.sel || PS.sel.id !== h.id) { PS.sel = { type: h.type, id: h.id }; EDS.refresh(); }
    const sg = selGeo(), o = sg.o, t = h.type, P_ = EDS.plan;
    EDS.ctxMenu(e.clientX, e.clientY, [
      (t === 'item' || t === 'furn') && { label: 'Draaien 90°', key: 'R', run: () => P_.rotate(90) },
      t === 'open' && o.type === 'deur' && { label: 'Andere kant open', run: () => { o.flip = !o.flip; EDS.commit(); } },
      t === 'open' && o.type === 'deur' && o.soort !== 'dubbel' && { label: 'Scharnier wisselen', run: () => { o.mirror = !o.mirror; EDS.commit(); } },
      !(t === 'item' && o.nodeId) && { label: 'Dupliceren', key: 'Ctrl+D', run: () => P_.dup() },
      t === 'item' && o.nodeId && { label: 'Toon in eendraadschema', run: () => EDS.showInSchema(o.nodeId) },
      '-',
      { label: t === 'item' ? 'Van plan halen' : 'Verwijderen', key: 'Del', danger: 1, run: () => P_.del() },
    ]);
  }

  function itemProps(it) { const n = it.nodeId ? S().project.nodes[it.nodeId] : null; return n ? n.props : it.props || {}; }

  async function finishCalib() {
    const pl = curPlan(), [a, b] = PS.calib, dist = Math.hypot(b.x - a.x, b.y - a.y);
    const val = await EDS.ask({ title: 'Grondplan op schaal zetten', label: 'Werkelijke afstand tussen de twee punten (in cm)', value: Math.round(dist) });
    PS.calib = null; PS.tool = 'select';
    const real = parseFloat(String(val || '').replace(',', '.'));
    if (pl.bg && real > 0 && dist > 1) {
      const f = real / dist, g = pl.bg;
      g.x = a.x + (g.x - a.x) * f; g.y = a.y + (g.y - a.y) * f; g.w *= f; g.h *= f;
      if (pl.bgLock) {   // plan dat uit de foto is overgenomen: alles schaalt mee met de foto
        const sx = (v) => Math.round((a.x + (v - a.x) * f) / 5) * 5, sy = (v) => Math.round((a.y + (v - a.y) * f) / 5) * 5;
        pl.walls.forEach((w) => { w.x1 = sx(w.x1); w.y1 = sy(w.y1); w.x2 = sx(w.x2); w.y2 = sy(w.y2); });
        [pl.items, pl.texts, pl.openings, pl.furn || []].forEach((arr) => arr.forEach((o) => { o.x = sx(o.x); o.y = sy(o.y); }));
        pl.items.forEach((it) => { const Sy = EDS.planSymbol(it.kind, itemProps(it)); if (Sy.wall) { const sw = snapToWall(pl, it.x, it.y, 45); if (sw) { it.x = sw.x; it.y = sw.y; it.rot = sw.rot; } } });
        PS.view[pl.id].fresh = true;
      }
      EDS.commit();
    } else EDS.refresh();
  }

  EDS.plan = {
    mount(el) {
      host = el;
      el.innerHTML = `<svg class="plan-svg" tabindex="0" aria-label="Situatieschema">
        <defs><pattern id="pgrid" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M50,0 V100 M0,50 H100" stroke="var(--grid)" stroke-width="1" fill="none"/>
          <path d="M100,0 V100 H0" stroke="var(--grid-strong)" stroke-width="2" fill="none"/></pattern></defs>
        <g class="world"><rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#pgrid)"/><g class="content"></g><g class="dims"></g><g class="overlay"></g></g></svg><div class="plan-legend" aria-hidden="true"></div>`;
      svg = el.querySelector('svg'); world = svg.querySelector('.world'); content = svg.querySelector('.content'); overlay = svg.querySelector('.overlay'); dims = svg.querySelector('.dims'); legend = el.querySelector('.plan-legend');
      svg.addEventListener('contextmenu', onContext);
      svg.addEventListener('dragstart', (e) => e.preventDefault());
      svg.addEventListener('pointerdown', onDown);
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerup', onUp);
      svg.addEventListener('pointercancel', onUp);
      svg.addEventListener('wheel', onWheel, { passive: false });
      svg.addEventListener('dblclick', () => { if (LINE_TOOLS[PS.tool]) { PS.chain = null; live = ''; redraw(); } });
      svg.addEventListener('pointerleave', () => { if (!PS.drag) { live = ''; drawOverlay(); } });
    },
    redraw() {
      if (!svg) return;
      svg.dataset.tool = PS.tool;
      redraw();
      if (view().fresh && svg.getBoundingClientRect().width > 50) fitView();
    },
    fit: () => fitView(),
    zoom(f) { const v = view(), r = svg.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2, z = Math.max(0.08, Math.min(4, v.z * f)); v.px = mx - ((mx - v.px) / v.z) * z; v.py = my - ((my - v.py) / v.z) * z; v.z = z; applyView(); drawDims(); drawOverlay(); },
    setTool(t, placing) { PS.tool = t; PS.placing = placing || null; PS.chain = null; PS.room = null; PS.linkA = null; PS.calib = null; live = ''; if (t !== 'select') PS.sel = null; EDS.refresh(); },
    cancel() { live = ''; if (PS.tool !== 'select' || PS.chain) { if (LINE_TOOLS[PS.tool] && PS.chain) { PS.chain = null; redraw(); return true; } if (PS.room) { PS.room = null; redraw(); return true; } this.setTool('select'); return true; } if (PS.sel) { PS.sel = null; EDS.refresh(); return true; } return false; },
    dup() {
      const sg = selGeo();
      if (!sg) return false;
      const t = PS.sel.type, pl = curPlan();
      if (t === 'item' && sg.o.nodeId) { EDS.toast('Een element uit het eendraadschema staat maar één keer op het plan. Dupliceer het in het eendraadschema.'); return false; }
      const c = JSON.parse(JSON.stringify(sg.o));
      c.id = EDS.uid();
      if (t === 'wall') { c.x1 += 30; c.y1 += 30; c.x2 += 30; c.y2 += 30; } else if (t !== 'open') { c.x += 30; c.y += 30; } else { const a = rad(c.rot || 0); c.x += Math.cos(a) * (c.w + 20); c.y += Math.sin(a) * (c.w + 20); }
      const key = { item: 'items', wall: 'walls', open: 'openings', text: 'texts', furn: 'furn' }[t];
      (pl[key] = pl[key] || []).push(c);
      PS.sel = { type: t, id: c.id }; EDS.commit();
      return true;
    },
    del() {
      const sg = selGeo();
      if (!sg) return false;
      const pl = curPlan(), id = sg.o.id;
      const key = { item: 'items', wall: 'walls', open: 'openings', text: 'texts', furn: 'furn' }[PS.sel.type];
      pl[key] = (pl[key] || []).filter((x) => x.id !== id);
      if (PS.sel.type === 'item') pl.links = pl.links.filter((l) => l.a !== id && l.b !== id);
      PS.sel = null; EDS.commit();
      return true;
    },
    rotate(d) { const sg = selGeo(); if (!sg || (PS.sel.type !== 'item' && PS.sel.type !== 'furn')) return false; sg.o.rot = (((sg.o.rot || 0) + d) % 360 + 360) % 360; EDS.commit(); return true; },
    curPlan, itemProps,
    hint() {
      switch (PS.tool) {
        case 'muur': case 'wand': case 'lijn': case 'stip': return PS.chain ? 'Klik voor het volgende hoekpunt. De lengte staat bij de lijn. Rechtermuisknop = stoppen.' : `${LINE_TOOLS[PS.tool].naam}: klik op het beginpunt. Punten plakken aan het raster (10 cm) en aan bestaande hoeken. Rechtermuisknop = stoppen.`;
        case 'maat': return PS.chain ? 'Klik op het eindpunt van de maatlijn.' : 'Maatlijn: klik op het beginpunt en daarna op het eindpunt. De afstand komt erbij te staan.';
        case 'deur2': case 'schuif': case 'doorgang': return 'Klik op een muur om dit te plaatsen. Rechtermuisknop = stoppen.';
        case 'furn': return `${FURN[PS.placing.furn].naam}: klik op het plan. Daarna kan je draaien (R) en de afmetingen rechts aanpassen.`;
        case 'kamer': return PS.room ? 'Klik op de tegenoverliggende hoek van de kamer. De maten staan erbij.' : 'Kamer: klik op een hoek en daarna op de tegenoverliggende hoek. Er komen vier muren en een naam die je meteen kan aanpassen.';
        case 'deur': return 'Deur: klik op een muur. De deur draait open naar de kant waar je klikt.';
        case 'raam': return 'Raam: klik op een muur.';
        case 'tekst': return 'Tekst: klik waar de tekst moet komen.';
        case 'link': return PS.linkA ? 'Klik nu op het lichtpunt dat bij deze schakelaar hoort.' : 'Verbinding: klik op een schakelaar en daarna op het lichtpunt. Nog eens klikken verwijdert de verbinding.';
        case 'kalibreer': return 'Klik twee punten aan op het grondplan waarvan je de werkelijke afstand kent.';
        case 'place': { const pc = PS.placing, pr = S().project; const lab = pc.nodeId ? EDS.computeLabels(pr).lab[pc.nodeId] : EDS.planName(pc.kind, pc.props); return `${lab} plaatsen: klik op het plan. Dicht bij een muur plakt het symbool vanzelf tegen de muur. Rechtermuisknop of Esc = stoppen.`; }
        default: {
          const t = PS.sel && PS.sel.type, sg = selGeo();
          if (sg && (t === 'furn' || t === 'item')) return 'Sleep het ronde knopje boven het element om te draaien (klikken = 90° verder, of toets R). Sleep het element zelf om het te verplaatsen.';
          if (sg && t === 'open' && sg.o.type === 'deur') return 'De knopjes naast de deur wisselen de kant waar ze opendraait en de kant van het scharnier. Sleep de deur langs de muur om ze te verplaatsen.';
          return 'Slepen = het plan verschuiven, ook tijdens het tekenen. Klik op een element om het te selecteren; een geselecteerd element kan je verslepen. Scroll = zoomen, rechtermuisknop = menu.';
        }
      }
    },
  };
})();
