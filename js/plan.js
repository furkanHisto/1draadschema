/* Draadplan – situatieschema: tekenprimitieven + editor (muren, deuren, ramen, symbolen plaatsen). Eenheid: cm. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});
  const { L, P, T } = EDS.prim;
  const WALL = 14, HALF = WALL / 2;
  const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
  const rot = (x, y, a) => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [x * c - y * s, x * s + y * c]; };
  const snap = (v, g) => Math.round(v / g) * g;

  function openingPrims(o) {
    const w = o.w || 90, h = w / 2, thin = { w: 2 };
    const a = [EDS.RECT(-h, -HALF - 1, w, WALL + 2, { fill: '#fff', nostroke: 1 })];
    if (o.type === 'raam') {
      a.push(EDS.RECT(-h, -HALF, w, WALL, { sw: 2 }), L(-h, 0, h, 0, thin));
    } else {
      const f = o.flip ? 1 : -1, m = o.mirror ? -1 : 1;
      a.push(L(-h, -HALF, -h, HALF, thin), L(h, -HALF, h, HALF, thin));
      a.push(L(-h * m, 0, -h * m, f * w, thin));
      const sweep = (f < 0) === (m > 0) ? 1 : 0;
      a.push(P(`M${-h * m},${f * w} A${w},${w} 0 0 ${sweep} ${h * m},0`, { w: 1.5, dash: '6 5' }));
    }
    return a;
  }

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
    plan.walls.forEach((w) => { out.push(L(w.x1, w.y1, w.x2, w.y2, { w: WALL, cap: 'square', c: '#1d1d1d' })); ext(w.x1, w.y1, HALF); ext(w.x2, w.y2, HALF); });
    plan.openings.forEach((o) => { out.push({ t: 'g', tx: o.x, ty: o.y, rot: o.rot, items: openingPrims(o) }); ext(o.x, o.y, (o.w || 90)); });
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

  /* ---------- geometrie ---------- */
  function nearestWall(plan, x, y) {
    let best = null;
    plan.walls.forEach((w) => {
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
    return { x: Math.round((nw.px + nx * HALF) * 10) / 10, y: Math.round((nw.py + ny * HALF) * 10) / 10, rot: Math.round(deg(Math.atan2(ny, nx))), wall: nw };
  }

  /* ---------- editor ---------- */
  const PS = (EDS.planState = { tool: 'select', placing: null, sel: null, chain: null, linkA: null, calib: null, view: {}, drag: null });
  let host = null, svg = null, world = null, content = null, overlay = null;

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
    const arr = { item: pl.items, wall: pl.walls, open: pl.openings, text: pl.texts }[s.type];
    const o = arr && arr.find((x) => x.id === s.id);
    return o ? { o, arr } : null;
  }
  EDS.planSelObj = selGeo;

  function drawOverlay(preview) {
    const pl = curPlan(), v = view(), px = 1 / v.z, parts = [];
    const sg = selGeo();
    if (sg) {
      const o = sg.o, c = 'var(--sel)';
      if (PS.sel.type === 'item') { const g = itemGeo(pl, o); parts.push(`<circle cx="${g.cx}" cy="${g.cy}" r="${g.r + 4}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/>`); }
      if (PS.sel.type === 'wall') {
        parts.push(`<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${c}" stroke-width="${WALL + 6 * px}" opacity=".35" stroke-linecap="square"/>`);
        [[o.x1, o.y1], [o.x2, o.y2]].forEach(([hx, hy]) => parts.push(`<circle cx="${hx}" cy="${hy}" r="${6 * px}" fill="#fff" stroke="${c}" stroke-width="${2 * px}"/>`));
      }
      if (PS.sel.type === 'open') parts.push(`<circle cx="${o.x}" cy="${o.y}" r="${(o.w || 90) / 2 + 6}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/>`);
      if (PS.sel.type === 'text') { const w = EDS.tw(o.s, o.size || 24) + 14, h = (o.size || 24) * 1.4; parts.push(`<rect x="${o.x - w / 2}" y="${o.y - h * 0.78}" width="${w}" height="${h}" fill="var(--sel-fill)" stroke="${c}" stroke-width="${1.5 * px}"/>`); }
    }
    if (PS.linkA) { const a = pl.items.find((i) => i.id === PS.linkA); if (a) { const g = itemGeo(pl, a); parts.push(`<circle cx="${g.cx}" cy="${g.cy}" r="${g.r + 4}" fill="none" stroke="var(--ok)" stroke-width="${2 * px}"/>`); } }
    if (PS.calib && PS.calib.length) PS.calib.forEach((c) => parts.push(`<circle cx="${c.x}" cy="${c.y}" r="${5 * px}" fill="var(--err)"/>`));
    if (preview) parts.push(preview);
    overlay.innerHTML = parts.join('');
  }

  function redraw() {
    if (!svg) return;
    const pl = curPlan();
    content.innerHTML = EDS.svgPrims(EDS.planPrims(S().project, pl).prims);
    applyView();
    drawOverlay();
  }

  function hitTest(x, y) {
    const pl = curPlan(), tol = 8 / view().z;
    if (PS.sel && PS.sel.type === 'wall') {
      const sg = selGeo();
      if (sg) {
        if (Math.hypot(x - sg.o.x1, y - sg.o.y1) < tol + 4) return { type: 'wall', id: sg.o.id, end: 1 };
        if (Math.hypot(x - sg.o.x2, y - sg.o.y2) < tol + 4) return { type: 'wall', id: sg.o.id, end: 2 };
      }
    }
    for (let i = pl.items.length - 1; i >= 0; i--) { const g = itemGeo(pl, pl.items[i]); if (Math.hypot(x - g.cx, y - g.cy) < g.r + 3) return { type: 'item', id: pl.items[i].id }; }
    for (let i = pl.texts.length - 1; i >= 0; i--) { const t = pl.texts[i], w = EDS.tw(t.s, t.size || 24) / 2 + 8, h = (t.size || 24); if (Math.abs(x - t.x) < w && y > t.y - h && y < t.y + h * 0.4) return { type: 'text', id: t.id }; }
    for (let i = pl.openings.length - 1; i >= 0; i--) { const o = pl.openings[i]; if (Math.hypot(x - o.x, y - o.y) < (o.w || 90) / 2) return { type: 'open', id: o.id }; }
    const nw = nearestWall(pl, x, y);
    if (nw && nw.d < HALF + tol) return { type: 'wall', id: nw.w.id };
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
    const kind = node ? node.kind : pc.kind, props = node ? node.props : {};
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

  function onDown(e) {
    if (e.button === 1 || (e.button === 0 && e.altKey)) { startPan(e); return; }
    if (e.button !== 0) return;
    const pl = curPlan(), w = toWorld(e), proj = S().project;
    svg.setPointerCapture(e.pointerId);
    switch (PS.tool) {
      case 'place': {
        const { kind, pos, node } = placeAt(w);
        const it = { id: EDS.uid(), nodeId: node ? node.id : null, kind, props: node ? undefined : {}, x: pos.x, y: pos.y, rot: pos.rot, tekst: PS.placing.tekst || '' };
        if (node) { proj.plans.forEach((q) => { const old = q.items.filter((i) => i.nodeId === node.id).map((i) => i.id); q.items = q.items.filter((i) => i.nodeId !== node.id); q.links = q.links.filter((l) => !old.includes(l.a) && !old.includes(l.b)); }); }
        pl.items.push(it);
        if (node) { const nx = nextUnplaced(node.id); if (nx) PS.placing = { nodeId: nx }; else { PS.tool = 'select'; PS.placing = null; PS.sel = { type: 'item', id: it.id }; } }
        EDS.commit();
        return;
      }
      case 'muur': {
        const pt = wallPoint(pl, w.x, w.y, PS.chain);
        if (PS.chain) {
          if (pt.x !== PS.chain.x || pt.y !== PS.chain.y) {
            pl.walls.push({ id: EDS.uid(), x1: PS.chain.x, y1: PS.chain.y, x2: pt.x, y2: pt.y });
            const closed = PS.chain0 && pt.x === PS.chain0.x && pt.y === PS.chain0.y;
            PS.chain = closed ? null : pt;
            EDS.commit();
          } else { PS.chain = null; redraw(); }
        } else { PS.chain = pt; PS.chain0 = pt; redraw(); }
        return;
      }
      case 'kamer': PS.drag = { kind: 'room', a: { x: snap(w.x, 10), y: snap(w.y, 10) } }; return;
      case 'deur': case 'raam': {
        const nw = nearestWall(pl, w.x, w.y);
        if (!nw || nw.d > 60) { EDS.toast('Klik op een muur om een ' + PS.tool + ' te plaatsen'); return; }
        const o = { id: EDS.uid(), type: PS.tool, x: nw.px, y: nw.py, rot: Math.round(deg(Math.atan2(nw.dy, nw.dx))), w: PS.tool === 'deur' ? 90 : 120, flip: false, mirror: false };
        if (o.type === 'deur') { const side = (w.x - nw.px) * -nw.dy + (w.y - nw.py) * nw.dx; o.flip = side > 0; }
        pl.openings.push(o); PS.sel = { type: 'open', id: o.id };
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
      default: {
        const h = hitTest(w.x, w.y);
        if (!h) { if (PS.sel) { PS.sel = null; EDS.refresh(); } startPan(e); return; }
        const changed = !PS.sel || PS.sel.id !== h.id;
        PS.sel = { type: h.type, id: h.id };
        if (changed) EDS.refresh();
        const sg = selGeo();
        PS.drag = { kind: 'move', end: h.end, start: w, orig: JSON.parse(JSON.stringify(sg.o)), moved: false };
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
    const pl = curPlan(), w = toWorld(e), v = view(), d = PS.drag;
    if (d && d.kind === 'pan') { v.px = d.px + e.clientX - d.sx; v.py = d.py + e.clientY - d.sy; applyView(); return; }
    if (d && d.kind === 'room') {
      const b = { x: snap(w.x, 10), y: snap(w.y, 10) }; d.b = b;
      const x = Math.min(d.a.x, b.x), y = Math.min(d.a.y, b.y), ww = Math.abs(b.x - d.a.x), hh = Math.abs(b.y - d.a.y);
      drawOverlay(`<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="var(--sel-fill)" stroke="var(--sel)" stroke-width="${WALL}" opacity=".6"/><text x="${x + ww / 2}" y="${y + hh / 2}" text-anchor="middle" font-size="${14 / v.z}" fill="var(--sel)">${(ww / 100).toFixed(2)} × ${(hh / 100).toFixed(2)} m</text>`);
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
      } else if (t === 'text') { o.x = snap(d.orig.x + dx, 5); o.y = snap(d.orig.y + dy, 5); }
      else if (t === 'open') {
        const nw = nearestWall(pl, w.x, w.y);
        if (nw && nw.d < 80) { o.x = nw.px; o.y = nw.py; o.rot = Math.round(deg(Math.atan2(nw.dy, nw.dx))); }
      } else if (t === 'wall') {
        if (d.end) { const other = d.end === 1 ? { x: o.x2, y: o.y2 } : { x: o.x1, y: o.y1 }; const pt = wallPoint({ walls: pl.walls.filter((q) => q.id !== o.id) }, w.x, w.y, other); if (d.end === 1) { o.x1 = pt.x; o.y1 = pt.y; } else { o.x2 = pt.x; o.y2 = pt.y; } }
        else { const sx = snap(dx, 10), sy = snap(dy, 10); o.x1 = d.orig.x1 + sx; o.y1 = d.orig.y1 + sy; o.x2 = d.orig.x2 + sx; o.y2 = d.orig.y2 + sy; }
      }
      redraw();
      return;
    }
    // voorvertoning van het actieve gereedschap
    const px = 1 / v.z;
    if (PS.tool === 'muur') {
      const pt = wallPoint(pl, w.x, w.y, PS.chain);
      let s = `<circle cx="${pt.x}" cy="${pt.y}" r="${5 * px}" fill="var(--sel)"/>`;
      if (PS.chain) { const len = Math.hypot(pt.x - PS.chain.x, pt.y - PS.chain.y); s += `<line x1="${PS.chain.x}" y1="${PS.chain.y}" x2="${pt.x}" y2="${pt.y}" stroke="var(--sel)" stroke-width="${WALL}" opacity=".5" stroke-linecap="square"/><text x="${(pt.x + PS.chain.x) / 2}" y="${(pt.y + PS.chain.y) / 2 - 14 * px}" text-anchor="middle" font-size="${14 * px}" font-weight="bold" fill="var(--sel)">${(len / 100).toFixed(2)} m</text>`; }
      drawOverlay(s);
    } else if (PS.tool === 'place' && PS.placing) {
      const { kind, pos, node } = placeAt(w);
      const Sy = EDS.planSymbol(kind, node ? node.props : {}), sc = pl.sym || 1.5;
      const inner = Sy.wall ? Sy.prims : [{ t: 'g', tx: -Sy.center, ty: 0, items: Sy.prims }];
      drawOverlay(EDS.svgPrims([{ t: 'g', tx: pos.x, ty: pos.y, rot: pos.rot, sc, items: inner }], { ink: '#0b63ce' }));
    } else if (PS.tool === 'deur' || PS.tool === 'raam') {
      const nw = nearestWall(pl, w.x, w.y);
      if (nw && nw.d < 60) { const o = { type: PS.tool, w: PS.tool === 'deur' ? 90 : 120, flip: (w.x - nw.px) * -nw.dy + (w.y - nw.py) * nw.dx > 0 }; drawOverlay(EDS.svgPrims([{ t: 'g', tx: nw.px, ty: nw.py, rot: deg(Math.atan2(nw.dy, nw.dx)), items: openingPrims(o) }], { ink: '#0b63ce' })); }
      else drawOverlay();
    }
  }

  function onUp(e) {
    const d = PS.drag;
    PS.drag = null;
    svg.classList.remove('panning');
    if (!d) return;
    const pl = curPlan();
    if (d.kind === 'room' && d.b) {
      const x1 = Math.min(d.a.x, d.b.x), y1 = Math.min(d.a.y, d.b.y), x2 = Math.max(d.a.x, d.b.x), y2 = Math.max(d.a.y, d.b.y);
      if (x2 - x1 >= 50 && y2 - y1 >= 50) {
        const has = (a, b, c, dd) => pl.walls.some((w) => (w.x1 === a && w.y1 === b && w.x2 === c && w.y2 === dd) || (w.x1 === c && w.y1 === dd && w.x2 === a && w.y2 === b));
        [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(([a, b, c, dd]) => { if (!has(a, b, c, dd)) pl.walls.push({ id: EDS.uid(), x1: a, y1: b, x2: c, y2: dd }); });
        const t = { id: EDS.uid(), x: (x1 + x2) / 2, y: (y1 + y2) / 2, s: 'Kamer', size: 24 };
        pl.texts.push(t); PS.sel = { type: 'text', id: t.id }; PS.tool = 'select';
        EDS.commit(); EDS.focusField('s');
      } else drawOverlay();
    } else if (d.kind === 'move' && d.moved) EDS.commit();
  }

  function onWheel(e) {
    e.preventDefault();
    const v = view(), r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015), z = Math.max(0.08, Math.min(4, v.z * f));
    v.px = mx - ((mx - v.px) / v.z) * z; v.py = my - ((my - v.py) / v.z) * z; v.z = z;
    applyView(); drawOverlay();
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
        <g class="world"><rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#pgrid)"/><g class="content"></g><g class="overlay"></g></g></svg>`;
      svg = el.querySelector('svg'); world = svg.querySelector('.world'); content = svg.querySelector('.content'); overlay = svg.querySelector('.overlay');
      svg.addEventListener('pointerdown', onDown);
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerup', onUp);
      svg.addEventListener('pointercancel', onUp);
      svg.addEventListener('wheel', onWheel, { passive: false });
      svg.addEventListener('dblclick', () => { if (PS.tool === 'muur') { PS.chain = null; redraw(); } });
      svg.addEventListener('pointerleave', () => { if (!PS.drag) drawOverlay(); });
    },
    redraw() {
      if (!svg) return;
      svg.dataset.tool = PS.tool;
      redraw();
      if (view().fresh && svg.getBoundingClientRect().width > 50) fitView();
    },
    fit: () => fitView(),
    zoom(f) { const v = view(), r = svg.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2, z = Math.max(0.08, Math.min(4, v.z * f)); v.px = mx - ((mx - v.px) / v.z) * z; v.py = my - ((my - v.py) / v.z) * z; v.z = z; applyView(); drawOverlay(); },
    setTool(t, placing) { PS.tool = t; PS.placing = placing || null; PS.chain = null; PS.linkA = null; PS.calib = null; if (t !== 'select') PS.sel = null; EDS.refresh(); },
    cancel() { if (PS.tool !== 'select' || PS.chain) { if (PS.tool === 'muur' && PS.chain) { PS.chain = null; redraw(); return true; } this.setTool('select'); return true; } if (PS.sel) { PS.sel = null; EDS.refresh(); return true; } return false; },
    del() {
      const sg = selGeo();
      if (!sg) return false;
      const pl = curPlan(), id = sg.o.id;
      const key = { item: 'items', wall: 'walls', open: 'openings', text: 'texts' }[PS.sel.type];
      pl[key] = pl[key].filter((x) => x.id !== id);
      if (PS.sel.type === 'item') pl.links = pl.links.filter((l) => l.a !== id && l.b !== id);
      PS.sel = null; EDS.commit();
      return true;
    },
    rotate(d) { const sg = selGeo(); if (!sg || PS.sel.type !== 'item') return false; sg.o.rot = (((sg.o.rot || 0) + d) % 360 + 360) % 360; EDS.commit(); return true; },
    curPlan, itemProps,
    hint() {
      switch (PS.tool) {
        case 'muur': return PS.chain ? 'Klik voor het volgende hoekpunt. Dubbelklik of Esc om de muur te beëindigen.' : 'Muur: klik op het beginpunt. Punten plakken aan het raster (10 cm) en aan bestaande hoeken.';
        case 'kamer': return 'Kamer: sleep een rechthoek. Er komen vier muren en een naam die je meteen kan aanpassen.';
        case 'deur': return 'Deur: klik op een muur. De deur draait open naar de kant waar je klikt.';
        case 'raam': return 'Raam: klik op een muur.';
        case 'tekst': return 'Tekst: klik waar de tekst moet komen.';
        case 'link': return PS.linkA ? 'Klik nu op het lichtpunt dat bij deze schakelaar hoort.' : 'Verbinding: klik op een schakelaar en daarna op het lichtpunt. Nog eens klikken verwijdert de verbinding.';
        case 'kalibreer': return 'Klik twee punten aan op het grondplan waarvan je de werkelijke afstand kent.';
        case 'place': { const pc = PS.placing, pr = S().project; const lab = pc.nodeId ? EDS.computeLabels(pr).lab[pc.nodeId] : EDS.planName(pc.kind); return `${lab} plaatsen: klik op het plan. Dicht bij een muur plakt het symbool vanzelf tegen de muur. Esc = stoppen.`; }
        default: return 'Klik op een element om het te selecteren en te verslepen. Sleep in het lege vlak om te schuiven, scroll om te zoomen. R = draaien, Delete = wissen.';
      }
    },
  };
})();
