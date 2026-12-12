/* Draadplan – bediening: tabs, tekentools, eigenschappen, projecten, opslag. */
(function () {
  'use strict';
  const EDS = window.EDS;
  const $ = (id) => document.getElementById(id);
  const esc = EDS.esc;
  const { L, T } = EDS.prim;

  const S = (EDS.state = { project: null, tab: 'eendraad', tool: null, sel: null, zoom: 1, planId: null, undo: [], redo: [], snap: '', dirty: false, pdfOpt: { format: 'A4', legende: true, maten: true }, reveal: false, clip: null, open: {} });
  const PS = EDS.planState;
  let fileHandle = null, fileDirty = false;

  /* ---------- opslag (in deze browser) ---------- */
  const KEY = 'draadplan.';
  const store = {
    get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(KEY + k); } catch (e) { /* niets */ } },
  };
  let warned = false;
  function saveNow() {
    const p = S.project;
    if (!p) return;
    const ok = store.set('p.' + p.id, p);
    const idx = store.get('index', []).filter((x) => x.id !== p.id);
    idx.unshift({ id: p.id, naam: p.naam, updated: p.updated });
    store.set('index', idx); store.set('current', p.id);
    const il = p.installateur;
    if (!p.demo && (il.bedrijf || il.naam)) store.set('installateur', il);
    if (!ok && !warned) { warned = true; EDS.toast('Opslaan in de browser lukt niet (geheugen vol of geblokkeerd). Exporteer het project als bestand via Project.'); }
  }
  let saveT = 0;
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 500); };

  function setProject(p, handle) {
    fileHandle = handle || null; fileDirty = false;
    if (handle) handles.set(p.id, handle);
    else if (FS_OK) handles.get(p.id).then((h) => { if (h && S.project && S.project.id === p.id && !fileHandle) { fileHandle = h; fileDirty = true; renderTop(); } });
    S.project = p; S.snap = JSON.stringify(p); S.undo = []; S.redo = []; S.sel = null; S.tool = null; S.dirty = false;
    S.planId = p.plans[0].id; PS.sel = null; PS.tool = 'select'; PS.placing = null; PS.view = {};
    saveNow(); renderGegevens(); EDS.refresh();
  }

  EDS.commit = function () {
    const p = S.project;
    p.updated = Date.now(); if (p.demo && S.undo.length > 3) delete p.demo;
    S.undo.push(S.snap); if (S.undo.length > 120) S.undo.shift();
    S.snap = JSON.stringify(p); S.redo = []; S.dirty = false; fileDirty = true;
    saveSoon(); EDS.refresh();
  };
  const flush = () => { if (S.dirty) EDS.commit(); };
  function touch() { S.dirty = true; fileDirty = true; saveSoon(); if (S.tab === 'eendraad') drawSchema(); else if (S.tab === 'situatie') EDS.plan.redraw(); renderTop(); }
  function undo(dir) {
    flush();
    const from = dir < 0 ? S.undo : S.redo, to = dir < 0 ? S.redo : S.undo;
    if (!from.length) return;
    to.push(S.snap); S.snap = from.pop(); S.project = JSON.parse(S.snap);
    if (S.sel && !S.project.nodes[S.sel]) S.sel = null;
    if (!S.project.plans.some((x) => x.id === S.planId)) S.planId = S.project.plans[0].id;
    PS.sel = null; fileDirty = true; saveSoon(); renderGegevens(); EDS.refresh();
  }

  /* ---------- melding en vensters ---------- */
  let toastT = 0;
  EDS.toast = function (msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3800); };
  EDS.modal = function ({ title, html, buttons, onMount, wide }) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"${wide ? ' style="width:min(720px,100%)"' : ''}><header><h2>${esc(title)}</h2><button class="tbtn" data-v="" aria-label="Sluiten">✕</button></header><div class="body">${html}</div><footer>${(buttons || [{ label: 'Sluiten', v: '' }]).map((b) => `<button class="btn ${b.cls || ''}" data-v="${esc(b.v)}">${esc(b.label)}</button>`).join('')}</footer></div>`;
      const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(''); } if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const pr = back.querySelector('.btn.primary'); if (pr) close(pr.dataset.v); } };
      back.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) close(b.dataset.v); else if (e.target === back) close(''); });
      document.addEventListener('keydown', onKey, true);
      $('modal-root').appendChild(back);
      if (onMount) onMount(back, close);
      const f = back.querySelector('input,select,textarea') || back.querySelector('.btn.primary') || back.querySelector('button');
      if (f) { f.focus(); if (f.select) f.select(); }
    });
  };
  EDS.ask = async function ({ title, label, value }) {
    let inp;
    const v = await EDS.modal({ title, html: `<div class="field"><label for="ask-in">${esc(label)}</label><input type="text" id="ask-in" value="${esc(value == null ? '' : value)}"></div>`, buttons: [{ label: 'Annuleren', v: '' }, { label: 'OK', v: 'ok', cls: 'primary' }], onMount: (el) => { inp = el.querySelector('input'); } });
    return v === 'ok' ? inp.value : null;
  };
  EDS.confirm = async (title, text, yes) => (await EDS.modal({ title, html: `<p>${esc(text)}</p>`, buttons: [{ label: 'Annuleren', v: '' }, { label: yes || 'OK', v: 'ok', cls: 'primary' }] })) === 'ok';

  /* klein keuzemenu bij de muis. items: [{ label, key, danger, run }] of '-' als scheiding */
  let ctxEl = null;
  function closeCtx() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
  EDS.ctxMenu = function (x, y, items) {
    closeCtx();
    items = items.filter(Boolean);
    if (!items.length) return;
    const el = (ctxEl = document.createElement('div'));
    el.className = 'ctx'; el.setAttribute('role', 'menu');
    el.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button role="menuitem" data-i="${i}"${it.danger ? ' class="danger"' : ''}><span>${esc(it.label)}</span>${it.key ? `<kbd>${esc(it.key)}</kbd>` : ''}</button>`).join('');
    document.body.appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 6)) + 'px';
    el.style.top = Math.max(4, Math.min(y, window.innerHeight - r.height - 6)) + 'px';
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const it = items[+b.dataset.i]; closeCtx(); it.run(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  EDS.closeCtx = closeCtx;

  /* ---------- bestanden opslaan ---------- */
  const dlCap = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : null;
  async function saveFile(filename, data, mime) {
    if (dlCap) {
      const d = await Promise.race([dlCap, new Promise((r) => setTimeout(() => r(null), 6000))]);
      if (!d) throw new Error('Downloaden is in deze weergave niet beschikbaar. Open Draadplan in de Claude-app of in je browser op claude.ai.');
      try { await d.save({ filename, data }); return true; }
      catch (e) { if (e && e.code === 'declined') return false; throw new Error('Opslaan is niet gelukt (' + ((e && e.code) || 'onbekende fout') + ').'); }
    }
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }
  const fileBase = () => (S.project.naam || 'project').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'project';

  /* ---------- rechtstreeks in een bestand werken, bv. in een Google Drive-map (Chrome en Edge) ---------- */
  const FS_OK = !!(window.showSaveFilePicker && window.showOpenFilePicker) && !dlCap;
  const FTYPES = [{ description: 'Draadplan-project', accept: { 'application/json': ['.json'] } }];
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      let rq;
      try { rq = indexedDB.open('draadplan', 1); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = () => rq.result.createObjectStore('handles');
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = () => { try { const tx = rq.result.transaction('handles', mode), r = fn(tx.objectStore('handles')); tx.oncomplete = () => res(r.result); tx.onerror = () => rej(tx.error); } catch (e) { rej(e); } };
    });
  }
  const handles = {
    get: (id) => idb('readonly', (s) => s.get(id)).catch(() => null),
    set: (id, h) => idb('readwrite', (s) => s.put(h, id)).catch(() => null),
    del: (id) => idb('readwrite', (s) => s.delete(id)).catch(() => null),
  };
  async function saveToFile(as) {
    flush();
    try {
      if (!fileHandle || as) {
        fileHandle = await window.showSaveFilePicker({ suggestedName: fileBase() + '.draadplan.json', types: FTYPES });
        handles.set(S.project.id, fileHandle);
      } else if (fileHandle.queryPermission && (await fileHandle.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await fileHandle.requestPermission({ mode: 'readwrite' })) !== 'granted') {
        EDS.toast('Geen toestemming om in het bestand te schrijven.'); return false;
      }
      const w = await fileHandle.createWritable();
      await w.write(JSON.stringify(S.project)); await w.close();
      fileDirty = false; saveNow(); renderTop();
      EDS.toast('Opgeslagen in ' + fileHandle.name);
      return true;
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      if (e && e.name === 'NotFoundError') { handles.del(S.project.id); fileHandle = null; renderTop(); EDS.toast('Het bestand is verplaatst of gewist. Klik nog eens op Opslaan en kies een plaats.'); return false; }
      console.error(e); EDS.toast('Opslaan in het bestand is niet gelukt.');
      return false;
    }
  }
  async function openFile() {
    if (!FS_OK) { $('file-import').click(); return; }
    try {
      const [h] = await window.showOpenFilePicker({ types: FTYPES });
      loadProjectText(await (await h.getFile()).text(), h);
    } catch (e) { if (!e || e.name !== 'AbortError') EDS.toast('Dit bestand kan niet geopend worden.'); }
  }
  /* Opent een projectbestand. Is de kopie in deze browser recenter dan het bestand, dan kiest de gebruiker. */
  async function loadProjectText(text, handle) {
    let p;
    try {
      p = JSON.parse(text);
      if (!p || !p.nodes || !p.rootId || !p.nodes[p.rootId] || !Array.isArray(p.plans)) throw new Error('geen project');
    } catch (e) { EDS.toast('Dit bestand is geen Draadplan-project.'); return; }
    delete p.demo;
    flush(); saveNow();
    const local = store.get('p.' + p.id, null);
    if (local && local.nodes && (local.updated || 0) > (p.updated || 0) + 1000) {
      const v = await EDS.modal({
        title: 'Welke versie wil je gebruiken?',
        html: `<p>Van dit project staat in deze browser een <b>recentere versie</b> dan in het bestand.</p><p>In deze browser: ${esc(datum(local.updated))}<br>In het bestand: ${esc(datum(p.updated))}</p><p class="note">Kies je de browserversie, sla ze dan op: zo komt ze ook in het bestand.</p>`,
        buttons: [{ label: 'Annuleren', v: '' }, { label: 'Versie uit het bestand', v: 'file' }, { label: 'Versie uit deze browser', v: 'local', cls: 'primary' }],
      });
      if (!v) return;
      if (v === 'local') { setProject(local, handle); fileDirty = true; renderTop(); EDS.toast('Browserversie geopend. Vergeet niet op te slaan.'); return; }
    }
    setProject(p, handle);
    EDS.toast('Project geopend' + (handle ? ' uit ' + handle.name : '') + '.');
  }

  /* ---------- formulieren ---------- */
  function fieldHtml(f, val, extra) {
    const id = 'f-' + (extra && extra.o ? extra.o + '-' : '') + f.k, attr = `id="${id}" data-k="${f.k}"${extra && extra.o ? ` data-o="${extra.o}"` : ''}`;
    if (f.t === 'check') return `<div class="field check"><input type="checkbox" ${attr}${val ? ' checked' : ''}><label for="${id}">${esc(f.l)}</label></div>`;
    let inp;
    if (f.t === 'select') {
      const opts = f.o.slice();
      if (val != null && val !== '' && !opts.some((o) => String(o) === String(val))) opts.push(val);
      inp = `<select ${attr}${typeof f.o[0] === 'number' ? ' data-num="1"' : ''}>${opts.map((o) => `<option value="${esc(o)}"${String(o) === String(val) ? ' selected' : ''}>${esc(o === '' ? '(niet vermeld)' : typeof o === 'number' ? EDS.fmt(o) : o)}</option>`).join('')}</select>`;
    } else if (f.t === 'textarea') inp = `<textarea ${attr} rows="2">${esc(val)}</textarea>`;
    else inp = `<input type="${f.t || 'text'}" ${attr} value="${esc(val == null ? '' : val)}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}${f.max && f.t === 'text' ? ` maxlength="${f.max}"` : ''}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null && f.t !== 'text' ? ` max="${f.max}"` : ''}${f.step ? ` step="${f.step}"` : ''}>`;
    return `<div class="field"><label for="${id}">${esc(f.l)}</label>${inp}</div>`;
  }
  const fieldVal = (el) => el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' || el.dataset.num ? (el.value === '' ? '' : +el.value) : el.value;
  /* Koppelt een formulier: set(k, v, el) past het model aan. Tijdens typen wordt enkel de tekening ververst. */
  function bindForm(root, set) {
    root.addEventListener('input', (e) => { const el = e.target; if (!el.dataset.k || el.tagName === 'SELECT' || el.type === 'checkbox') return; set(el.dataset.k, fieldVal(el), el); touch(); });
    // vastleggen gebeurt net na de wissel van veld, zodat het veld waar je naartoe klikt de focus houdt
    root.addEventListener('change', (e) => { const el = e.target; if (!el.dataset.k) return; set(el.dataset.k, fieldVal(el), el); S.dirty = true; setTimeout(flush, 0); });
  }
  /* inhoud van een eigenschappenpaneel vervangen en de cursor in hetzelfde veld laten staan */
  function setPanel(el, h) {
    const a = document.activeElement, keep = a && a.dataset && a.dataset.k && el.contains(a) ? { k: a.dataset.k, o: a.dataset.o || '', s: null, e: null } : null;
    if (keep) { try { keep.s = a.selectionStart; keep.e = a.selectionEnd; } catch (e) { /* bv. getalveld */ } }
    el.innerHTML = h;
    if (!keep) return;
    const n = el.querySelector(`[data-k="${keep.k}"]${keep.o ? `[data-o="${keep.o}"]` : ':not([data-o])'}`);
    if (n) { n.focus(); try { if (keep.s != null) n.setSelectionRange(keep.s, keep.e); } catch (e) { /* niets */ } }
  }
  EDS.focusField = function (k) { setTimeout(() => { const el = document.querySelector(`.view.on .inspector [data-k="${k}"]`); if (el) { el.focus(); if (el.select) el.select(); } }, 30); };

  /* ---------- pictogrammen ---------- */
  const icon = (prims, vb) => `<svg viewBox="${vb}" aria-hidden="true">${EDS.svgPrims(prims, { ink: 'currentColor', sw: 1.5 })}</svg>`;
  const loadIcon = (kind, props) => { const s = EDS.loadSymbol(kind, Object.assign({}, EDS.LOADS[kind].def, props)); return icon(s.prims, `${-8 - (46 - s.w) / 2} -22 62 44`); };
  const protIcon = (kind, props) => icon(EDS.protSymbol(kind, props || { polen: 2 }), '0 -26 92 44');
  const cableIcon = (txt) => icon([L(2, 6, 60, 6), T(31, 0, txt, { anchor: 'middle', size: 12, bold: 1 })], '0 -16 62 32');
  const bordIcon = icon([{ t: 'r', x: 6, y: -15, w: 50, h: 30, dash: '4 3' }, L(0, 0, 14, 0), L(14, -9, 14, 9), L(14, -9, 30, -9), L(14, 9, 30, 9)], '0 -22 62 44');

  const kabel = (type, aders, sectie, extra) => ({ kind: 'kabel', props: Object.assign({ type, aders, sectie }, extra), naam: `${type} ${aders}${EDS.fmt(sectie)}`, ic: cableIcon(aders + EDS.fmt(sectie)) });
  const ld = (kind, props, naam) => ({ kind, props: props || {}, naam: naam || EDS.LOADS[kind].naam, ic: loadIcon(kind, props) });
  const TOOLS = [
    { g: 'Bord en beveiliging', items: [
      { kind: 'differentieel', props: { mA: 300, In: 40 }, naam: 'Differentieel 300 mA', ic: protIcon('differentieel') },
      { kind: 'differentieel', props: { mA: 30, In: 40 }, naam: 'Differentieel 30 mA', ic: protIcon('differentieel') },
      { kind: 'automaat', props: { In: 16 }, naam: 'Automaat 16 A', ic: protIcon('automaat') },
      { kind: 'automaat', props: { In: 20 }, naam: 'Automaat 20 A', ic: protIcon('automaat') },
      { kind: 'automaat', props: { In: 32 }, naam: 'Automaat 32 A', ic: protIcon('automaat') },
      { kind: 'automaat', props: { In: 20, polen: 4 }, naam: 'Automaat 4P', ic: protIcon('automaat', { polen: 4 }) },
      { kind: 'diffautomaat', props: {}, naam: 'Differentieel-automaat', ic: protIcon('diffautomaat') },
      { kind: 'zekering', props: {}, naam: 'Smelt-veiligheid', ic: protIcon('zekering') },
      { kind: 'scheider', props: {}, naam: 'Hoofd-schakelaar', ic: protIcon('scheider') },
      { kind: 'bord', props: { naam: 'Bijbord' }, naam: 'Bijbord', ic: bordIcon },
    ] },
    { g: 'Kabels', items: [
      kabel('XVB', '3G', 1.5), kabel('XVB', '3G', 2.5), kabel('XVB', '5G', 2.5), kabel('XVB', '3G', 4), kabel('XVB', '3G', 6), kabel('XVB', '5G', 6),
      kabel('XVB', '5G', 10), kabel('EXVB', '3G', 2.5), kabel('XGB', '3G', 2.5), kabel('VOB', '3x', 2.5, { plaatsing: 'in buis' }),
    ] },
    { g: 'Stopcontacten en schakelaars', items: [
      ld('stopcontact'), ld('stopcontact', { aantal: 2 }, 'Dubbel stopcontact'), ld('stopcontact', { halfwaterdicht: true }, 'Stopcontact spatwaterdicht'),
      ld('schakelaar', { type: 'enkelpolig' }, 'Schakelaar enkelpolig'), ld('schakelaar', { type: 'dubbelpolig' }, 'Schakelaar dubbelpolig'), ld('schakelaar', { type: 'dubbele aansteking' }, 'Dubbele aansteking'),
      ld('schakelaar', { type: 'wissel' }, 'Wissel-schakelaar'), ld('schakelaar', { type: 'kruis' }, 'Kruis-schakelaar'), ld('drukknop'), ld('dimmer'), ld('bewegingsmelder'),
      ld('stopcontact', { aantal: 3 }, '3 stopcontacten'), ld('stopcontact', { aarding: false }, 'Stopcontact zonder aarding'), ld('data'),
      ld('schakelaar', { type: 'rolluik' }, 'Rolluik-schakelaar'), ld('schakelaar', { type: 'met verklikkerlamp' }, 'Schakelaar met verklikker'),
      ld('teleruptor', null, 'Impuls-schakelaar'), ld('tijdschakelaar'), ld('minuterie', null, 'Minuterie'),
    ] },
    { g: 'Verlichting', items: [ld('lichtpunt'), ld('lichtpunt', { type: 'wand' }, 'Wandlamp'), ld('lichtpunt', { type: 'TL' }, 'TL-verlichting'), ld('lichtpunt', { type: 'spot' }, 'Spot'),
      ld('lichtpunt', { type: 'LED' }, 'LED'), ld('lichtpunt', { type: 'noodverlichting centraal' }, 'Nood-verlichting centraal'), ld('lichtpunt', { type: 'noodverlichting decentraal' }, 'Nood-verlichting decentraal')] },
    { g: 'Toestellen', items: Object.keys(EDS.LOADS).filter((k) => EDS.LOADS[k].groep === 'Toestellen').map((k) => ld(k)) },
  ];
  const FLAT = [].concat(...TOOLS.map((g) => g.items));

  /* ---------- bovenbalk ---------- */
  let checks = [];
  function renderTop() {
    $('proj-name').textContent = S.project.naam;
    document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === S.tab));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + S.tab));
    $('btn-undo').disabled = !S.undo.length && !S.dirty; $('btn-redo').disabled = !S.redo.length;
    const sb = $('btn-save');
    sb.hidden = !FS_OK;
    if (FS_OK) {
      sb.className = 'save-btn' + (!fileHandle ? ' nofile' : fileDirty ? ' dirty' : '');
      $('save-lbl').textContent = !fileHandle ? 'Opslaan als bestand' : fileDirty ? 'Opslaan' : 'Opgeslagen';
      sb.title = fileHandle ? `${fileDirty ? 'Niet-opgeslagen wijzigingen. ' : ''}Opslaan in ${fileHandle.name} (Ctrl+S)` : 'Kies een plaats voor het projectbestand, bijvoorbeeld je Google Drive-map (Ctrl+S)';
    }
    checks = EDS.checkArei(S.project);
    const nf = checks.filter((c) => c.niveau === 'fout').length, nw = checks.filter((c) => c.niveau === 'let op').length;
    const b = $('btn-arei');
    b.className = 'arei-btn' + (nf ? ' err' : nw ? ' warn' : '');
    $('arei-n').textContent = nf + nw ? String(nf + nw) : '✓';
    b.title = nf + nw ? `${nf} fouten, ${nw} aandachtspunten` : 'Geen fouten gevonden';
  }
  function checksHtml(list) {
    if (!list.length) return '<div class="chk goed"><b>In orde</b>Geen fouten of aandachtspunten gevonden.</div>';
    return list.map((c) => `<button class="chk ${c.niveau === 'fout' ? 'fout' : c.niveau === 'let op' ? 'letop' : 'info'}" data-goto="${esc(c.id || '')}"><b>${c.niveau === 'fout' ? 'Fout' : c.niveau === 'let op' ? 'Let op' : 'Info'}</b>${esc(c.msg)}</button>`).join('');
  }
  function gotoCheck(id) {
    if (!id) return;
    if (id[0] === '#') { setTab(id.slice(1)); return; }
    if (S.project.nodes[id]) { S.sel = id; S.tool = null; S.reveal = true; setTab('eendraad'); }
  }
  const DISCLAIMER = 'Dit is een hulpmiddel dat een aantal veelvoorkomende AREI-regels voor huishoudelijke installaties nakijkt. Het vervangt de keuring niet en is niet volledig: de installateur blijft verantwoordelijk.';

  /* ---------- eendraadschema ---------- */
  function renderPalette() {
    const el = $('pal-eendraad');
    let i = 0;
    el.innerHTML = `<div class="tools"><button class="tool wide" data-tool="-1"><svg viewBox="0 0 20 20"><path d="M4,2 L4,16 L8,12.5 L10.8,18 L13,17 L10.3,11.6 L15.5,11.4 Z" fill="currentColor"/></svg>Selecteren</button></div>` +
      TOOLS.map((g) => `<h3>${esc(g.g)}</h3><div class="tools">${g.items.map((t) => `<button class="tool" data-tool="${i++}" title="${esc(t.naam.replace('-', ''))}">${t.ic}<span>${esc(t.naam)}</span></button>`).join('')}</div>`).join('');
  }
  function syncPalette() {
    const idx = S.tool ? (S.tool.clip ? -2 : FLAT.indexOf(S.tool)) : -1;
    $('pal-eendraad').querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', +b.dataset.tool === idx));
  }
  const TOOLHINT = { diff: 'klik op een bord of differentieel', kring: 'klik op een differentieel, een bord of een bestaande kring', kabel: 'klik op een automaat of op een verbruiker (aftakking)', load: 'klik op een kabel, een automaat, een differentieel of een bestaand element', bord: 'klik op een kabel of een automaat' };
  function setHint(msg, cls) { const h = $('hint-eendraad'); h.className = 'hint' + (cls ? ' ' + cls : ''); h.innerHTML = msg; }
  function defaultHint() {
    if (S.tool) setHint(`<b>${esc(S.tool.naam.replace('-', ''))}</b>: klik op een blauw bolletje, of ${TOOLHINT[EDS.cls(S.tool.kind)]}. <kbd>Rechtermuisknop</kbd> of <kbd>Esc</kbd> = stoppen.`);
    else setHint('Kies links een symbool en klik op een blauw bolletje. Klik een element aan om het aan te passen, dubbelklik = hele kring. Slepen = schuiven, muiswiel = zoomen. <kbd>Rechtermuisknop</kbd> = menu, <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>V</kbd> = kopiëren en plakken.');
  }
  let lay = null;
  /* zoom zo dat het schema in beeld past: liggend op de breedte, staand ook op de hoogte */
  function fitSchema() {
    const sc = $('schema-scroll'), l = EDS.layoutSchema(S.project);
    let z = (sc.clientWidth - 40) / l.w;
    if (l.staand) z = Math.min(z, (sc.clientHeight - 40) / l.h);
    S.zoom = Math.max(0.3, Math.min(1.6, z));
  }
  function drawSchema() {
    lay = EDS.layoutSchema(S.project);
    const z = S.zoom, paper = $('schema-paper');
    paper.classList.toggle('armed', !!S.tool);
    const p = S.project, sub = S.sel && p.nodes[S.sel] ? new Set(EDS.subtree(p, S.sel)) : new Set();
    let dots = '';
    if (S.tool) {
      const tc = EDS.cls(S.tool.kind), rail = tc === 'kring' || tc === 'diff';
      const dot = (a, attr) => `<g class="dot" ${attr}>${a.fx != null && (a.fx !== a.x || a.fy !== a.y) ? `<line x1="${a.fx}" y1="${a.fy}" x2="${a.x}" y2="${a.y}"/>` : ''}<circle class="halo" cx="${a.x}" cy="${a.y}" r="11"/><circle class="pt" cx="${a.x}" cy="${a.y}" r="5"/></g>`;
      // beveiligingen en gekopieerde kringen: een bolletje op elke plaats van de rail (vooraan, tussenin, achteraan)
      if (rail) lay.slots.forEach((sl, i) => { if (EDS.planInsert(p, S.tool, sl.parent, sl.index).ok) dots += dot(sl, `data-slot="${i}"`); });
      Object.values(lay.anchors).forEach((a) => {
        const c = EDS.cls(p.nodes[a.id].kind);
        if (rail) return;
        if (c === 'load' && tc !== 'kabel') return;
        const plan = EDS.planAttach(p, S.tool, a.id);
        if (!plan.ok || plan.mod || plan.via) return;
        dots += dot(a, `data-id="${a.id}"`);
      });
    }
    paper.innerHTML = `<svg width="${Math.round(lay.w * z)}" height="${Math.round(lay.h * z)}" viewBox="0 0 ${lay.w} ${lay.h}" role="img" aria-label="Eendraadschema">${EDS.svgPrims(lay.prims)}${lay.hits.map((h) => `<rect class="hit${h.id === S.sel ? ' sel' : sub.has(h.id) ? ' sel2' : ''}" data-id="${h.id}" x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="4"/>`).join('')}${dots}</svg>`;
    if (S.reveal) { S.reveal = false; const r = paper.querySelector('.hit.sel'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function renderBarEendraad() {
    $('bar-eendraad').innerHTML = `<button class="chip" data-z="-">−</button><span style="min-width:44px;text-align:center;font-variant-numeric:tabular-nums">${Math.round(S.zoom * 100)}%</span><button class="chip" data-z="+">+</button><button class="chip" data-z="fit">Passend</button><span class="sep"></span><button class="chip${S.project.vorm === 'staand' ? '' : ' on'}" data-z="liggend" title="Kringen onder elkaar, van links naar rechts">Liggend</button><button class="chip${S.project.vorm === 'staand' ? ' on' : ''}" data-z="staand" title="Bord onderaan, kringen naast elkaar naar boven, punten genummerd per kring">Staand</button><span class="sep"></span><button class="chip" data-z="scan" title="Een bestaand schema overnemen uit een foto of scan">Foto scannen…</button>${S.project.scan ? `<button class="chip${S.showScan ? ' on' : ''}" data-z="foto" title="De gescande foto tonen om te vergelijken">Foto</button>` : ''}<span class="sep"></span>` +
      (S.tool ? `<span class="armed">${(S.tool.ic || CLIP_IC).replace('<svg ', '<svg style="width:44px;height:24px" ')} ${esc(S.tool.naam.replace('-', ''))}</span><button class="chip" data-z="stop">Stoppen (Esc of rechtermuisknop)</button>` : `<span style="color:var(--muted)">${lay ? lay.info.kringen.length : 0} kringen · ${lay ? lay.info.kringen.reduce((s, k) => s + k.loads.length, 0) : 0} punten</span>`);
  }
  const CLIP_IC = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7,4 H5 V17 H15 V4 H13 M7,3 H13 V6 H7 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  /* de gescande foto boven het schema, om kring per kring te vergelijken */
  function renderScanRef() {
    const el = $('scan-ref'), sc = S.project.scan, on = !!(sc && S.showScan);
    el.hidden = !on;
    if (!on) { el.innerHTML = ''; return; }
    if (el.dataset.src !== sc.src.slice(-40)) { el.dataset.src = sc.src.slice(-40); el.innerHTML = `<img alt="Gescande foto van het bestaande schema" src="${sc.src}"><div class="scan-tools"><button class="chip" data-sr="zoom">Groter / kleiner</button><button class="chip" data-sr="del">Foto wissen</button></div>`; }
  }
  EDS.openScanned = function (p) {
    const il = store.get('installateur', null);
    if (il) p.installateur = Object.assign(p.installateur, il);
    flush(); saveNow();
    S.showScan = true;
    setProject(p); setTab('eendraad');
  };
  function nodeTitle(n) {
    const lab = lay.info.lab[n.id], c = EDS.cls(n.kind);
    if (c === 'load') return [`${lab} · ${EDS.loadName(n.kind, n.props)}`, 'Verbruiker in kring ' + lab.replace(/\d+$/, '')];
    if (c === 'kring') return [`Kring ${lab} · ${EDS.DEVICES[n.kind].naam}`, 'Beveiliging van de kring'];
    if (c === 'kabel') return [`Kabel ${EDS.kabelLabel(n.props)}`, n.parent && EDS.cls(S.project.nodes[n.parent].kind) === 'load' ? 'Aftakking' : 'Leiding van de kring'];
    if (c === 'bord') return [n.props.naam || 'Bord', n.id === EDS.mainBord(S.project) ? 'Hoofdverdeelbord' : 'Bijbord'];
    if (c === 'root') return ['Aansluiting en teller', 'Begin van de installatie'];
    return [EDS.DEVICES[n.kind].naam, 'Beveiliging in het bord'];
  }
  function renderInspector() {
    const el = $('insp-eendraad'), p = S.project, n = S.sel && p.nodes[S.sel];
    let h = '';
    if (n) {
      const [t, sub] = nodeTitle(n), info = EDS.kindInfo(n.kind), c = EDS.cls(n.kind);
      h += `<div class="sel-title">${esc(t)}</div><div class="sel-sub">${esc(sub)}</div>` + info.fields.map((f) => fieldHtml(f, n.props[f.k])).join('');
      if (c === 'root') h += fieldHtml({ k: 'ra', l: 'Aardspreidingsweerstand RA (Ω)', t: 'text' }, p.installatie.ra, { o: 'installatie' });
      const kid = c === 'load' || c === 'kabel' ? EDS.kringOf(p, n.id) : null;
      if (kid) {
        const kr = p.nodes[kid], par = p.nodes[n.parent];
        h += `<h3>Kring ${esc(lay.info.lab[kid])}</h3>` + fieldHtml({ k: 'omschrijving', l: 'Naam kring', t: 'text', ph: 'bv. Stopcontacten keuken' }, kr.props.omschrijving, { o: 'kring' });
        if (c === 'load' && par && par.kind === 'kabel') h += fieldHtml({ k: 'naam', l: 'Naam subkring / leiding', t: 'text', ph: 'bv. Keuken' }, par.props.naam, { o: 'lijn' });
        h += fieldHtml({ k: 'letter', l: 'Kringletter (leeg = automatisch)', t: 'text', max: 4 }, kr.props.letter, { o: 'kring' });
        h += '<div class="btnrow"><button class="btn" data-act="selkring">Hele kring selecteren</button><button class="btn" data-act="copy">Kopiëren</button></div>';
      } else if (c !== 'root' && EDS.canDelete(p, n.id)) h += '<div class="btnrow"><button class="btn" data-act="copy">Kopiëren (Ctrl+C)</button></div>';
      if (EDS.canDelete(p, n.id)) {
        const arr = p.nodes[n.parent].children, i = arr.indexOf(n.id), hor = c === 'load' || (c === 'bord');
        h += `<div class="btnrow"><button class="btn" data-act="up"${i === 0 ? ' disabled' : ''}>${hor ? '← Eerder' : '↑ Omhoog'}</button><button class="btn" data-act="down"${i === arr.length - 1 ? ' disabled' : ''}>${hor ? 'Later →' : '↓ Omlaag'}</button><button class="btn" data-act="dup">Dupliceren</button><button class="btn danger" data-act="del">Verwijderen</button></div>`;
      }
      if (c === 'load' || c === 'bord') {
        const where = p.plans.find((pl) => pl.items.some((i) => i.nodeId === n.id));
        h += `<div class="note">${where ? 'Staat op het situatieschema: ' + esc(where.naam) + '.' : 'Staat nog niet op het situatieschema.'} <button class="btn" data-act="toplan" style="margin-top:6px">${where ? 'Toon op plan' : 'Plaats op plan'}</button></div>`;
      }
    } else h += '<div class="sel-title">Niets geselecteerd</div><p class="empty">Kies links een symbool en klik op het schema: het wordt vanzelf juist gekoppeld. Klik een element aan om de eigenschappen te wijzigen.</p>';
    h += `<h3>AREI-controle</h3><div class="checks">${checksHtml(checks)}</div><p class="note">${DISCLAIMER}</p>`;
    setPanel(el, h);
  }
  function selectNode(id) { flush(); S.sel = id; EDS.refresh(); }
  function setTool(t) { flush(); S.tool = t; if (t) S.sel = null; EDS.refresh(); }
  const clipName = (c) => { const k = EDS.cls(c.kind); return k === 'kring' ? 'kring' : k === 'load' ? EDS.loadName(c.kind, c.props).toLowerCase() : k === 'kabel' ? 'kabel met alles erop' : k === 'bord' ? 'bord' : 'differentieel met kringen'; };
  function copyNode(id) {
    const p = S.project;
    id = id || S.sel;
    if (!id || !p.nodes[id]) { EDS.toast('Selecteer eerst een onderdeel om te kopiëren.'); return; }
    if (!EDS.canDelete(p, id)) { EDS.toast('Dit onderdeel kan niet gekopieerd worden.'); return; }
    flush();
    S.clip = EDS.copyTree(p, id);
    armPaste();
    EDS.toast(`Gekopieerd: ${clipName(S.clip)}. Klik op een blauw bolletje om te plakken.`);
  }
  function armPaste() {
    if (!S.clip) { EDS.toast('Er is nog niets gekopieerd. Selecteer een onderdeel en druk Ctrl+C.'); return; }
    setTool({ clip: S.clip, kind: S.clip.kind, naam: 'Plakken: ' + clipName(S.clip) });
  }
  function selectKring(id) {
    const k = EDS.kringOf(S.project, id);
    selectNode(k || id);
    if (k) setHint('Hele kring geselecteerd. <kbd>Ctrl</kbd>+<kbd>C</kbd> = kopiëren, daarna klik je op een blauw bolletje om de kring daar te plakken.');
  }
  function nodeMenu(id, x, y) {
    const p = S.project, n = p.nodes[id];
    if (!n) return;
    const can = EDS.canDelete(p, id), k = EDS.kringOf(p, id);
    const paste = S.clip ? EDS.planAttach(p, { clip: S.clip, kind: S.clip.kind }, id) : null;
    EDS.ctxMenu(x, y, [
      can && { label: 'Kopiëren', key: 'Ctrl+C', run: () => copyNode(id) },
      paste && paste.ok && { label: 'Hier plakken', key: 'Ctrl+V', run: () => { const nid = paste.run(); if (nid) { S.sel = nid; S.reveal = true; EDS.commit(); } } },
      k && k !== id && { label: 'Hele kring selecteren', key: 'dubbelklik', run: () => selectKring(id) },
      can && { label: 'Dupliceren', key: 'Ctrl+D', run: () => { S.sel = id; nodeAction('dup'); } },
      (EDS.cls(n.kind) === 'load' || EDS.cls(n.kind) === 'bord') && { label: 'Tonen / plaatsen op plan', run: () => { S.sel = id; nodeAction('toplan'); } },
      can && '-',
      can && { label: 'Verwijderen', key: 'Del', danger: 1, run: () => { S.sel = id; nodeAction('del'); } },
    ]);
  }
  function nodeAction(act) {
    const p = S.project, id = S.sel;
    if (!id || !p.nodes[id]) return;
    if (act === 'del') { if (!EDS.canDelete(p, id)) { EDS.toast('Dit onderdeel kan niet verwijderd worden.'); return; } const cnt = EDS.subtree(p, id).length; const par = p.nodes[id].parent; EDS.remove(p, id); S.sel = null; EDS.commit(); if (cnt > 1) EDS.toast(`${cnt} onderdelen verwijderd. Ctrl+Z zet ze terug.`); void par; }
    else if (act === 'up' || act === 'down') { if (EDS.move(p, id, act === 'up' ? -1 : 1)) { S.reveal = true; EDS.commit(); } }
    else if (act === 'copy') copyNode(id);
    else if (act === 'selkring') selectKring(id);
    else if (act === 'dup') { const nid = EDS.duplicate(p, id); if (nid) { S.sel = nid; S.reveal = true; EDS.commit(); } }
    else if (act === 'toplan') {
      const where = p.plans.find((pl) => pl.items.some((i) => i.nodeId === id));
      if (where) { S.planId = where.id; PS.tool = 'select'; PS.sel = { type: 'item', id: where.items.find((i) => i.nodeId === id).id }; }
      else { PS.tool = 'place'; PS.placing = { nodeId: id }; PS.sel = null; }
      setTab('situatie');
    }
  }
  function schemaPointer(e, isDown) {
    const r = e.target.closest && e.target.closest('.hit,.dot'), paper = $('schema-paper');
    paper.querySelectorAll('.ok,.bad').forEach((x) => x.classList.remove('ok', 'bad'));
    if (!S.tool) {
      if (!isDown) return;
      const id = r ? r.dataset.id : null, now = Date.now();
      if (id && lastClick.id === id && now - lastClick.t < 420) { lastClick = { id: null, t: 0 }; selectKring(id); return; }
      lastClick = { id, t: now };
      selectNode(id);
      return;
    }
    if (!r) { defaultHint(); return; }
    const sl = r.dataset.slot != null ? lay.slots[+r.dataset.slot] : null;
    const plan = sl ? EDS.planInsert(S.project, S.tool, sl.parent, sl.index) : EDS.planAttach(S.project, S.tool, r.dataset.id);
    if (!isDown) { r.classList.add(plan.ok ? 'ok' : 'bad'); setHint(esc(plan.ok ? 'Klik: ' + plan.msg : plan.msg), plan.ok ? 'ok' : 'bad'); return; }
    if (!plan.ok) { EDS.toast(plan.msg); return; }
    const nid = plan.run();
    if (!nid) { EDS.toast('Hier kan dit niet geplaatst worden.'); return; }
    S.sel = nid; S.reveal = true;
    if (S.tool.clip) S.tool = null;
    EDS.commit();
  }
  let lastClick = { id: null, t: 0 };

  /* ---------- situatieschema ---------- */
  const pi = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
  const PT = [
    ['muur', 'Muur', '<path d="M3,17 L3,5 L17,5" stroke="currentColor" stroke-width="3.2" fill="none"/>'],
    ['wand', 'Dunne wand', '<path d="M3,17 L3,5 L17,5" stroke="currentColor" stroke-width="1.6" fill="none"/>'],
    ['kamer', 'Kamer', '<rect x="3" y="4" width="14" height="12" stroke="currentColor" stroke-width="2.5" fill="none"/>'],
    ['deur', 'Deur', '<path d="M4,16 L4,4 M4,4 A12,12 0 0 1 16,16" stroke="currentColor" stroke-width="1.6" fill="none"/>'],
    ['deur2', 'Dubbele deur', '<path d="M2,15 V7 M18,15 V7 M2,7 A8,8 0 0 1 10,15 M18,7 A8,8 0 0 0 10,15" stroke="currentColor" stroke-width="1.5" fill="none"/>'],
    ['schuif', 'Schuifdeur', '<path d="M2,8 V14 M18,8 V14" stroke="currentColor" stroke-width="2.4" fill="none"/><path d="M2,6 H11" stroke="currentColor" stroke-width="2.2"/><path d="M11,6 H18" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/>'],
    ['doorgang', 'Doorgang', '<path d="M1,10 H6 M14,10 H19" stroke="currentColor" stroke-width="3.2"/><path d="M6,7 V13 M14,7 V13" stroke="currentColor" stroke-width="1.4"/>'],
    ['raam', 'Raam', '<path d="M2,7 H18 V13 H2 Z M2,10 H18" stroke="currentColor" stroke-width="1.5" fill="none"/>'],
    ['lijn', 'Lijn', '<path d="M3,16 L17,4" stroke="currentColor" stroke-width="1.6" fill="none"/>'],
    ['stip', 'Stippellijn', '<path d="M3,16 L17,4" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5" fill="none"/>'],
    ['maat', 'Maatlijn', '<path d="M3,12 H17 M3,8.5 V15.5 M17,8.5 V15.5" stroke="currentColor" stroke-width="1.4" fill="none"/><text x="10" y="8.5" text-anchor="middle" font-size="7" font-weight="bold" fill="currentColor">m</text>'],
    ['tekst', 'Tekst', '<path d="M4,5 H16 M10,5 V16" stroke="currentColor" stroke-width="2.2" fill="none"/>'],
    ['link', 'Verbinding', '<path d="M3,15 Q8,2 17,8" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" fill="none"/><circle cx="3" cy="15" r="2" fill="currentColor"/><circle cx="17" cy="8" r="2" fill="currentColor"/>'],
  ];
  /* losse symbolen (zonder kring) en interieur, als tegels per groep */
  const planIcon = (kind) => { const s = EDS.planSymbol(kind, {}); return icon(s.prims, `${-8 - (46 - s.w) / 2} -22 62 44`); };
  const LOS = [{ g: 'Teller en aarding', items: [{ kind: 'teller', props: {}, naam: 'Teller (kWh)', ic: planIcon('teller') }, { kind: 'aarding', props: {}, naam: 'Aardings-onderbreker', ic: planIcon('aarding') }] }].concat(TOOLS.slice(2));
  const LOSFLAT = [].concat(...LOS.map((g) => g.items));
  const furnIcon = (k) => { const F = EDS.FURN[k], m = Math.max(F.w, F.d) / 2 + 8; return `<svg viewBox="${-m * 1.45} ${-m} ${m * 2.9} ${m * 2}" aria-hidden="true">${EDS.svgPrims(F.draw(F.w, F.d).map((q) => Object.assign({}, q, q.sw ? { sw: m / 9 } : { w: m / 11 })), { ink: 'currentColor' })}</svg>`; };
  function renderPlanPalette() {
    const el = $('pal-situatie'), rows = EDS.planList(S.project), keep = el.scrollTop;
    let grp = '', list = '';
    rows.forEach((r) => {
      if (r.groep !== grp) { grp = r.groep; list += `<div class="grp">${esc(grp)}</div>`; }
      const on = PS.tool === 'place' && PS.placing && PS.placing.nodeId === r.id;
      list += `<button class="prow${r.placed ? ' done' : ''}${on ? ' on' : ''}" data-node="${r.id}"><b>${esc(EDS.fit(r.label, 34, 12, 1))}</b><span class="nm">${esc(r.naam)}${r.ruimte ? ' · ' + esc(r.ruimte) : ''}</span><span class="st">${r.placed ? '✓' : 'plaats'}</span></button>`;
    });
    const todo = rows.filter((r) => !r.placed).length;
    const losOn = PS.tool === 'place' && PS.placing && PS.placing.los != null ? PS.placing.los : -1;
    const furnOn = PS.tool === 'furn' && PS.placing ? PS.placing.furn : '';
    let li = 0;
    const sec = (key, title, body, force) => `<details class="sec" data-sec="${key}"${S.open[key] || force ? ' open' : ''}><summary>${esc(title)}</summary>${body}</details>`;
    el.innerHTML = `<div class="tools"><button class="tool wide${PS.tool === 'select' ? ' on' : ''}" data-pt="select"><svg viewBox="0 0 20 20"><path d="M4,2 L4,16 L8,12.5 L10.8,18 L13,17 L10.3,11.6 L15.5,11.4 Z" fill="currentColor"/></svg>Selecteren</button></div>
      <h3>Grondplan tekenen</h3><div class="tools">${PT.map(([k, n, d]) => `<button class="tool${PS.tool === k ? ' on' : ''}" data-pt="${k}">${pi(d)}<span>${n}</span></button>`).join('')}</div>
      ${sec('int', 'Interieur (meubels, sanitair, trap)', `<div class="tools">${Object.keys(EDS.FURN).map((k) => `<button class="tool${furnOn === k ? ' on' : ''}" data-furn="${k}">${furnIcon(k)}<span>${esc(EDS.FURN[k].naam)}</span></button>`).join('')}</div>`, !!furnOn)}
      ${sec('los', 'Losse symbolen (zonder kring)', '<p class="empty" style="padding-top:0">Voor symbolen die niet in het eendraadschema staan, bv. de teller.</p>' + LOS.map((g) => `<h4>${esc(g.g)}</h4><div class="tools">${g.items.map((t) => `<button class="tool${losOn === li ? ' on' : ''}" data-los="${li++}" title="${esc(t.naam.replace('-', ''))}">${t.ic}<span>${esc(t.naam)}</span></button>`).join('')}</div>`).join(''), losOn >= 0)}
      <h3>Uit het eendraadschema</h3><p class="empty" style="padding-top:0">${rows.length ? (todo ? `Nog ${todo} te plaatsen. Klik een regel aan en klik dan op het plan.` : 'Alles staat op het plan.') : 'Het eendraadschema bevat nog geen elementen.'}</p><div class="plist">${list}</div>`;
    el.scrollTop = keep;
  }
  function renderBarSituatie() {
    const p = S.project, pl = EDS.plan.curPlan();
    $('bar-situatie').innerHTML = p.plans.map((x) => `<button class="chip${x.id === pl.id ? ' on' : ''}" data-plan="${x.id}">${esc(x.naam)}</button>`).join('') +
      `<button class="chip" data-pa="add" title="Verdieping toevoegen">+ Verdieping</button><span class="sep"></span><button class="chip" data-pa="zo">−</button><button class="chip" data-pa="zi">+</button><button class="chip" data-pa="fit">Passend</button><span class="sep"></span><button class="chip" data-pa="scan" title="Kamers en symbolen overnemen uit een foto van een bestaand plan">Foto scannen…</button><button class="chip${pl.maten === true ? ' on' : ''}" data-pa="maten" title="Aan: de lengte staat altijd bij elke muur, ook in de PDF. Uit: alleen tijdens het tekenen en bij de muur die je aanklikt.">Maten</button><button class="chip" data-pa="bg">${pl.bg ? 'Andere achtergrond…' : 'Grondplan-afbeelding laden…'}</button>`;
  }
  function renderPlanInspector() {
    const el = $('insp-situatie'), p = S.project, pl = EDS.plan.curPlan(), sg = EDS.planSelObj();
    let h = '';
    if (sg) {
      const o = sg.o, t = PS.sel.type;
      if (t === 'item') {
        const node = o.nodeId ? p.nodes[o.nodeId] : null, lab = EDS.computeLabels(p).lab;
        h += `<div class="sel-title">${esc(node ? lab[node.id] + ' · ' + (node.kind === 'bord' ? 'Verdeelbord' : EDS.loadName(node.kind, node.props)) : EDS.planName(o.kind, o.props))}</div><div class="sel-sub">${node ? 'Gekoppeld aan het eendraadschema' : 'Los symbool'}</div>`;
        if (!node) h += fieldHtml({ k: 'tekst', l: 'Label bij het symbool', t: 'text' }, o.tekst);
        h += fieldHtml({ k: 'rot', l: 'Draaiing (graden)', t: 'number', step: 15 }, o.rot || 0);
        h += `<div class="btnrow"><button class="btn" data-pact="rl">↺ 90°</button><button class="btn" data-pact="rr">↻ 90°</button>${node ? '<button class="btn" data-pact="schema">Toon in eendraadschema</button>' : '<button class="btn" data-pact="dup">Dupliceren</button>'}<button class="btn danger" data-pact="del">Van plan halen</button></div>`;
      } else if (t === 'wall') {
        const len = Math.round(Math.hypot(o.x2 - o.x1, o.y2 - o.y1));
        h += `<div class="sel-title">${esc(EDS.wallName(o))}</div><div class="sel-sub">Sleep de bolletjes om een uiteinde te verplaatsen</div>` + fieldHtml({ k: 'len', l: 'Lengte (cm)', t: 'number', min: 10, step: 10 }, len);
        if (EDS.isWall(o)) h += fieldHtml({ k: 'd', l: 'Dikte (cm)', t: 'select', o: [7, 10, 14, 20, 30, 40] }, o.d || 14);
        h += '<div class="btnrow"><button class="btn" data-pact="dup">Dupliceren</button><button class="btn danger" data-pact="del">Verwijderen</button></div>';
      } else if (t === 'open') {
        h += `<div class="sel-title">${esc(EDS.openName(o))}</div><div class="sel-sub">Sleep langs de muur om te verplaatsen</div>` + fieldHtml({ k: 'w', l: 'Breedte (cm)', t: 'number', min: 40, max: 600, step: 5 }, o.w);
        if (o.type === 'deur') h += fieldHtml({ k: 'soort', l: 'Soort deur', t: 'select', o: ['enkel', 'dubbel', 'schuif'] }, o.soort || 'enkel') + `<div class="btnrow"><button class="btn" data-pact="flip">Andere kant</button>${o.soort === 'dubbel' ? '' : '<button class="btn" data-pact="mirror">Scharnier wisselen</button>'}</div>`;
        h += '<div class="btnrow"><button class="btn danger" data-pact="del">Verwijderen</button></div>';
      } else if (t === 'furn') {
        h += `<div class="sel-title">${esc(EDS.FURN[o.kind].naam)}</div><div class="sel-sub">Interieur, op ware grootte</div><div class="row2">${fieldHtml({ k: 'w', l: 'Breedte (cm)', t: 'number', min: 10, max: 1000, step: 5 }, o.w)}${fieldHtml({ k: 'd', l: 'Diepte (cm)', t: 'number', min: 10, max: 1000, step: 5 }, o.d)}</div>` + fieldHtml({ k: 'rot', l: 'Draaiing (graden)', t: 'number', step: 15 }, o.rot || 0) + '<div class="btnrow"><button class="btn" data-pact="rl">↺ 90°</button><button class="btn" data-pact="rr">↻ 90°</button><button class="btn" data-pact="dup">Dupliceren</button><button class="btn danger" data-pact="del">Verwijderen</button></div>';
      } else {
        h += '<div class="sel-title">Tekst</div><div class="sel-sub">Bijvoorbeeld de naam van een kamer</div>' + fieldHtml({ k: 's', l: 'Tekst', t: 'text' }, o.s) + fieldHtml({ k: 'size', l: 'Grootte (cm op plan)', t: 'number', min: 8, max: 120, step: 2 }, o.size || 24) + '<div class="btnrow"><button class="btn danger" data-pact="del">Verwijderen</button></div>';
      }
    } else {
      h += `<div class="sel-title">${esc(pl.naam)}</div><div class="sel-sub">Instellingen van dit plan</div>` + fieldHtml({ k: 'naam', l: 'Naam van de verdieping', t: 'text' }, pl.naam) + fieldHtml({ k: 'sym', l: 'Grootte van de symbolen', t: 'range', min: 0.8, max: 3.5, step: 0.1 }, pl.sym || 1.5);
      if (pl.bg) h += '<h3>Achtergrond</h3>' + fieldHtml({ k: 'bgop', l: 'Zichtbaarheid', t: 'range', min: 0.1, max: 1, step: 0.05 }, pl.bg.op) + fieldHtml({ k: 'bgw', l: 'Breedte van de afbeelding (cm)', t: 'number', min: 50, step: 10 }, Math.round(pl.bg.w)) + '<div class="btnrow"><button class="btn" data-pact="calib">Op schaal zetten…</button><button class="btn danger" data-pact="bgdel">Achtergrond wissen</button></div><p class="note">Op schaal zetten: klik twee punten aan waarvan je de echte afstand kent, bijvoorbeeld een muur van 4 m.</p>';
      else h += '<p class="note">Tip: laad een foto of scan van het grondplan als achtergrond en teken er de symbolen bovenop. Of teken zelf muren met Muur en Kamer.</p>';
      if (p.plans.length > 1) h += '<div class="btnrow" style="margin-top:12px"><button class="btn danger" data-pact="plandel">Deze verdieping verwijderen</button></div>';
    }
    setPanel(el, h);
  }
  function planSet(k, v) {
    const pl = EDS.plan.curPlan(), sg = EDS.planSelObj();
    if (sg) {
      const o = sg.o;
      if (k === 'len') { const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); if (len > 0 && v >= 10) { const f = v / len; o.x2 = Math.round(o.x1 + (o.x2 - o.x1) * f); o.y2 = Math.round(o.y1 + (o.y2 - o.y1) * f); } }
      else if (k === 'rot') o.rot = ((+v || 0) % 360 + 360) % 360;
      else if (k === 'w' || k === 'size' || k === 'd') { if (+v > 0) o[k] = +v; }
      else if (k === 'soort') { if (v === 'enkel') delete o.soort; else o.soort = v; }
      else o[k] = v;
    } else if (k === 'naam') pl.naam = v || 'Plan';
    else if (k === 'sym') pl.sym = +v;
    else if (k === 'bgop' && pl.bg) pl.bg.op = +v;
    else if (k === 'bgw' && pl.bg && +v > 20) { const f = +v / pl.bg.w; pl.bg.w *= f; pl.bg.h *= f; }
  }
  async function planAction(a) {
    const p = S.project, pl = EDS.plan.curPlan(), sg = EDS.planSelObj();
    if (a === 'del') EDS.plan.del();
    else if (a === 'rl') EDS.plan.rotate(-90);
    else if (a === 'rr') EDS.plan.rotate(90);
    else if (a === 'flip' && sg) { sg.o.flip = !sg.o.flip; EDS.commit(); }
    else if (a === 'mirror' && sg) { sg.o.mirror = !sg.o.mirror; EDS.commit(); }
    else if (a === 'dup') EDS.plan.dup();
    else if (a === 'schema' && sg) EDS.showInSchema(sg.o.nodeId);
    else if (a === 'calib') EDS.plan.setTool('kalibreer');
    else if (a === 'bgdel') { pl.bg = null; EDS.commit(); }
    else if (a === 'plandel') {
      if (!(await EDS.confirm('Verdieping verwijderen', `"${pl.naam}" en alles wat erop getekend is verwijderen?`, 'Verwijderen'))) return;
      p.plans = p.plans.filter((x) => x.id !== pl.id); S.planId = p.plans[0].id; PS.sel = null; EDS.commit();
    }
  }
  EDS.showInSchema = function (id) { S.sel = id; S.tool = null; S.reveal = true; setTab('eendraad'); };
  function loadBackground(file) {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1800, f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        const pl = EDS.plan.curPlan(), w = 1200;
        pl.bg = { src: c.toDataURL('image/jpeg', 0.72), x: 0, y: 0, w, h: (w * c.height) / c.width, op: 0.55 };
        PS.view[pl.id] = { z: 0.6, px: 60, py: 60, fresh: true }; PS.sel = null;
        EDS.commit(); EDS.toast('Achtergrond geladen. Zet ze rechts op schaal met "Op schaal zetten".');
      };
      img.onerror = () => EDS.toast('Deze afbeelding kan niet gelezen worden. Gebruik een JPG of PNG.');
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  }

  /* ---------- gegevens ---------- */
  const G = {
    klant: [{ k: 'naam', l: 'Naam eigenaar / klant' }, { k: 'straat', l: 'Straat en nummer' }, [{ k: 'postcode', l: 'Postcode' }, { k: 'gemeente', l: 'Gemeente' }], { k: 'tel', l: 'Telefoon', t: 'tel' }, { k: 'email', l: 'E-mail', t: 'email' }],
    installateur: [{ k: 'bedrijf', l: 'Bedrijfsnaam' }, { k: 'naam', l: 'Naam uitvoerende elektricien' }, { k: 'straat', l: 'Straat en nummer' }, [{ k: 'postcode', l: 'Postcode' }, { k: 'gemeente', l: 'Gemeente' }], { k: 'btw', l: 'BTW-nummer', ph: 'BE 0123.456.789' }, { k: 'tel', l: 'Telefoon', t: 'tel' }, { k: 'email', l: 'E-mail', t: 'email' }],
  };
  const gform = (o, defs) => defs.map((f) => Array.isArray(f) ? `<div class="row3">${f.map((x) => fieldHtml(x, S.project[o][x.k], { o })).join('')}</div>` : fieldHtml(f, S.project[o][f.k], { o })).join('');
  function renderGegevens() {
    const p = S.project, ins = p.installatie, root = p.nodes[p.rootId].props;
    $('gegevens').innerHTML = `<div class="page-head"><h1>Gegevens</h1><p>Deze gegevens komen in het kader onderaan elk blad van de PDF.</p></div>
      <div class="cards">
        <div class="card full"><h3>Project</h3><div class="row2">${fieldHtml({ k: 'naam', l: 'Naam van het project' }, p.naam, { o: '_p' })}${fieldHtml({ k: 'datum', l: 'Datum van de schema\'s', t: 'date' }, ins.datum, { o: 'installatie' })}</div></div>
        <div class="card"><h3>Eigenaar / klant</h3>${gform('klant', G.klant)}</div>
        <div class="card"><h3>Installatie</h3>
          ${fieldHtml({ k: 'zelfde', l: 'Zelfde adres als de klant', t: 'check' }, ins.zelfde, { o: 'installatie' })}
          ${ins.zelfde ? '' : fieldHtml({ k: 'straat', l: 'Straat en nummer' }, ins.straat, { o: 'installatie' }) + `<div class="row3">${fieldHtml({ k: 'postcode', l: 'Postcode' }, ins.postcode, { o: 'installatie' })}${fieldHtml({ k: 'gemeente', l: 'Gemeente' }, ins.gemeente, { o: 'installatie' })}</div>`}
          ${fieldHtml({ k: 'type', l: 'Soort installatie', t: 'select', o: ['Wooneenheid', 'Eengezinswoning', 'Appartement', 'Gemene delen', 'Handelszaak', 'Andere'] }, ins.type, { o: 'installatie' })}
          ${fieldHtml({ k: 'ean', l: 'EAN-code', ph: '5414…' }, ins.ean, { o: 'installatie' })}
          <div class="row2">${fieldHtml(EDS.DEVICES.aansluiting.fields[0], root.net, { o: '_root' })}${fieldHtml(EDS.DEVICES.aansluiting.fields[1], root.In, { o: '_root' })}</div>
          ${fieldHtml({ k: 'ra', l: 'Aardspreidingsweerstand RA (Ω)', ph: 'bv. 18' }, ins.ra, { o: 'installatie' })}
        </div>
        <div class="card"><h3>Installateur</h3>${gform('installateur', G.installateur)}<p class="note">Deze gegevens worden onthouden voor je volgende projecten in deze browser.</p></div>
      </div>`;
  }
  function gegevensSet(el) {
    const p = S.project, o = el.dataset.o, k = el.dataset.k, v = fieldVal(el);
    if (o === '_p') p[k] = v || 'Naamloos project';
    else if (o === '_root') p.nodes[p.rootId].props[k] = v;
    else p[o][k] = v;
  }

  /* ---------- PDF ---------- */
  function renderPdf() {
    const pages = EDS.buildPages(S.project, S.pdfOpt), nf = checks.filter((c) => c.niveau === 'fout').length;
    $('pdf').innerHTML = `<div class="pdf-wrap"><div class="pdf-side card">
        <h3>PDF maken</h3>
        ${fieldHtml({ k: 'format', l: 'Papierformaat (liggend)', t: 'select', o: ['A4', 'A3'] }, S.pdfOpt.format)}
        ${fieldHtml({ k: 'legende', l: 'Blad met legende en kringenlijst', t: 'check' }, S.pdfOpt.legende)}
        <button class="btn primary big" id="btn-pdf" style="width:100%">PDF downloaden</button>
        <p class="note">${pages.length} ${pages.length === 1 ? 'blad' : 'bladen'}: eendraadschema, situatieschema${S.pdfOpt.legende ? ' en legende' : ''}. Elk blad krijgt het kader met klant, adres, installateur, datum en plaats voor de handtekening.</p>
        ${nf ? `<button class="chk fout" data-goto="#eendraad" style="margin-top:8px"><b>Let op</b>De AREI-controle vindt nog ${nf} ${nf === 1 ? 'fout' : 'fouten'}. Kijk die na voor je het schema afgeeft.</button>` : ''}
      </div><div class="pdf-pages">${pages.map((pg) => `<div class="pdf-page">${EDS.pageSvg(pg)}</div>`).join('')}</div></div>`;
  }
  async function downloadPdf() {
    const b = $('btn-pdf');
    b.disabled = true; b.textContent = 'PDF wordt gemaakt…';
    try {
      const blob = await EDS.makePdf(S.project, S.pdfOpt);
      if (await saveFile(fileBase() + '-schemas.pdf', blob, 'application/pdf')) EDS.toast('PDF klaar.');
    } catch (e) { console.error(e); EDS.toast(e.message || 'De PDF kon niet gemaakt worden.'); }
    if ($('btn-pdf')) { $('btn-pdf').disabled = false; $('btn-pdf').textContent = 'PDF downloaden'; }
  }

  /* ---------- projecten ---------- */
  const datum = (t) => { try { return new Date(t).toLocaleString('nl-BE', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
  function newProject(naam) {
    const p = EDS.newProject(naam), il = store.get('installateur', null);
    try { if (localStorage.getItem('draadplan.vorm') === 'staand') p.vorm = 'staand'; } catch (err) { /* geen opslag */ }
    if (il) p.installateur = Object.assign(p.installateur, il);
    return p;
  }
  function projectsDialog() {
    flush(); saveNow();
    const list = () => store.get('index', []).map((x) => `<div class="plrow${x.id === S.project.id ? ' cur' : ''}"><div><div class="nm">${esc(x.naam)}</div><div class="dt">Laatst gewijzigd: ${esc(datum(x.updated))}</div></div><div class="btnrow" style="margin:0">${x.id === S.project.id ? '' : `<button class="btn" data-pr="open" data-id="${x.id}">Openen</button>`}<button class="btn" data-pr="copy" data-id="${x.id}">Kopie</button><button class="btn danger" data-pr="del" data-id="${x.id}">Wissen</button></div></div>`).join('');
    EDS.modal({
      title: 'Projecten', wide: true,
      html: `<div id="pr-list">${list()}</div><p class="note">Projecten worden bewaard in deze browser op dit toestel. Bewaar belangrijke projecten ook als bestand: zo kan je ze terugzetten of op een andere computer openen.</p>`,
      buttons: [{ label: 'Schema uit foto…', v: 'scan' }, { label: 'Bestand openen…', v: 'import' }, { label: FS_OK ? 'Opslaan als…' : 'Dit project als bestand bewaren', v: 'export' }, { label: 'Voorbeeld laden', v: 'demo' }, { label: 'Nieuw project', v: 'new', cls: 'primary' }],
      onMount(el, close) {
        el.querySelector('#pr-list').addEventListener('click', async (e) => {
          const b = e.target.closest('[data-pr]');
          if (!b) return;
          e.stopPropagation();
          const id = b.dataset.id, p = store.get('p.' + id, null);
          if (b.dataset.pr === 'open') { if (p) { setProject(p); close('x'); } else EDS.toast('Dit project kan niet meer gelezen worden.'); }
          else if (b.dataset.pr === 'copy' && p) { p.id = EDS.uid(); p.naam += ' (kopie)'; p.updated = Date.now(); delete p.demo; setProject(p); close('x'); }
          else if (b.dataset.pr === 'del') {
            close('x');
            const idx = store.get('index', []), it = idx.find((x) => x.id === id);
            if (!(await EDS.confirm('Project wissen', `"${it ? it.naam : ''}" definitief wissen uit deze browser?`, 'Wissen'))) return;
            store.del('p.' + id); store.set('index', idx.filter((x) => x.id !== id));
            if (id === S.project.id) { const rest = store.get('index', []); const np = rest.length ? store.get('p.' + rest[0].id, null) : null; setProject(np || newProject()); }
            EDS.toast('Project gewist.');
          }
        });
      },
    }).then(async (v) => {
      if (v === 'new') { const naam = await EDS.ask({ title: 'Nieuw project', label: 'Naam van het project (bv. klant + gemeente)', value: 'Nieuw project' }); if (naam != null) { setProject(newProject(naam.trim() || 'Nieuw project')); setTab('gegevens'); } }
      else if (v === 'demo') setProject(EDS.demoProject());
      else if (v === 'export' && FS_OK) saveToFile(true);
      else if (v === 'export') { try { if (await saveFile(fileBase() + '.draadplan.json', JSON.stringify(S.project), 'application/json')) EDS.toast('Project bewaard als bestand.'); } catch (e) { EDS.toast(e.message); } }
      else if (v === 'import') openFile();
      else if (v === 'scan') EDS.scanDialog('eendraad');
    });
  }
  function importFile(file) {
    const rd = new FileReader();
    rd.onload = () => loadProjectText(rd.result, null);
    rd.readAsText(file);
  }

  /* ---------- verversen ---------- */
  function setTab(t) {
    flush();
    if (!['gegevens', 'eendraad', 'situatie', 'pdf'].includes(t)) t = 'eendraad';
    S.tab = t;
    try { if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; }
    if (t === 'gegevens') renderGegevens();
    EDS.refresh();
  }
  EDS.refresh = function () {
    renderTop();
    if (S.tab === 'eendraad') { syncPalette(); drawSchema(); renderBarEendraad(); renderInspector(); defaultHint(); renderScanRef(); }
    else if (S.tab === 'situatie') { renderPlanPalette(); renderBarSituatie(); EDS.plan.redraw(); renderPlanInspector(); $('hint-situatie').textContent = EDS.plan.hint(); }
    else if (S.tab === 'pdf') renderPdf();
  };

  /* ---------- gebeurtenissen ---------- */
  function init() {
    renderPalette();
    EDS.plan.mount($('plan-host'));

    $('tabs').addEventListener('click', (e) => { const a = e.target.closest('a[data-tab]'); if (a) { e.preventDefault(); setTab(a.dataset.tab); } });
    window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t && t !== S.tab) setTab(t); });
    $('btn-undo').addEventListener('click', () => undo(-1));
    $('btn-redo').addEventListener('click', () => undo(1));
    $('btn-projects').addEventListener('click', projectsDialog);
    $('btn-save').addEventListener('click', () => saveToFile(false));
    $('btn-arei').addEventListener('click', () => {
      EDS.modal({ title: 'AREI-controle', wide: true, html: `<div class="checks">${checksHtml(checks)}</div><p class="note">${DISCLAIMER}</p>`, onMount(el, close) { el.querySelector('.checks').addEventListener('click', (e) => { const b = e.target.closest('[data-goto]'); if (b) { e.stopPropagation(); close('x'); gotoCheck(b.dataset.goto); } }); } });
    });

    // eendraad
    $('pal-eendraad').addEventListener('click', (e) => { const b = e.target.closest('.tool'); if (!b) return; const t = FLAT[+b.dataset.tool] || null; setTool(t && t === S.tool ? null : t); });
    const paper = $('schema-paper');
    paper.addEventListener('pointermove', (e) => { if (S.tool && !(pan && pan.moved)) schemaPointer(e, false); });
    paper.addEventListener('pointerleave', () => { paper.querySelectorAll('.ok,.bad').forEach((x) => x.classList.remove('ok', 'bad')); if (S.tool) defaultHint(); });
    $('schema-scroll').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (S.tool) { setTool(null); return; }
      const r = e.target.closest && e.target.closest('.hit');
      if (r) { if (S.sel !== r.dataset.id) selectNode(r.dataset.id); nodeMenu(r.dataset.id, e.clientX, e.clientY); }
      else if (S.clip) EDS.ctxMenu(e.clientX, e.clientY, [{ label: 'Plakken… (klik daarna op een bolletje)', key: 'Ctrl+V', run: armPaste }]);
    });
    document.addEventListener('pointerdown', (e) => { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); }, true);
    window.addEventListener('blur', closeCtx);
    window.addEventListener('resize', closeCtx);
    /* linkermuisknop: slepen = schema verschuiven, klikken = kiezen of plaatsen (bij het loslaten); muiswiel = zoomen */
    const sc = $('schema-scroll');
    let pan = null;
    sc.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target === sc && (e.offsetX >= sc.clientWidth || e.offsetY >= sc.clientHeight)) return;   // schuifbalk
      pan = { x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop, target: e.target, moved: false, id: e.pointerId };
    });
    sc.addEventListener('pointermove', (e) => {
      if (!pan) return;
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dy) < 5) return;
      if (!pan.moved) { pan.moved = true; sc.classList.add('panning'); try { sc.setPointerCapture(pan.id); } catch (err) { /* niet nodig */ } }
      sc.scrollLeft = pan.sl - dx; sc.scrollTop = pan.st - dy;
    });
    const endPan = (cancel) => {
      if (!pan) return;
      const q = pan; pan = null; sc.classList.remove('panning');
      if (q.moved || cancel) return;
      if (paper.contains(q.target)) schemaPointer({ target: q.target }, true);
      else if (q.target === sc && !S.tool && S.sel) selectNode(null);
    };
    sc.addEventListener('pointerup', () => endPan(false));
    sc.addEventListener('pointercancel', () => endPan(true));
    sc.addEventListener('dragstart', (e) => e.preventDefault());
    sc.addEventListener('wheel', (e) => {
      if (!lay) return;
      e.preventDefault();
      const z0 = S.zoom, z1 = Math.max(0.3, Math.min(3, z0 * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      if (z1 === z0) return;
      const r = paper.querySelector('svg').getBoundingClientRect(), px = (e.clientX - r.left) / z0, py = (e.clientY - r.top) / z0;
      S.zoom = z1; drawSchema(); renderBarEendraad();
      const r2 = paper.querySelector('svg').getBoundingClientRect();
      sc.scrollLeft += r2.left + px * z1 - e.clientX; sc.scrollTop += r2.top + py * z1 - e.clientY;
    }, { passive: false });
    $('bar-eendraad').addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      const z = b.dataset.z;
      if (z === 'stop') { setTool(null); return; }
      if (z === 'scan') { flush(); EDS.scanDialog('eendraad'); return; }
      if (z === 'foto') { S.showScan = !S.showScan; EDS.refresh(); return; }
      if (z === 'liggend' || z === 'staand') {
        if ((S.project.vorm === 'staand') === (z === 'staand')) return;
        S.project.vorm = z; try { localStorage.setItem('draadplan.vorm', z); } catch (err) { /* geen opslag */ }
        EDS.commit(); fitSchema(); drawSchema(); renderBarEendraad(); return;
      }
      if (z === 'fit') fitSchema();
      else S.zoom = Math.max(0.3, Math.min(3, Math.round((S.zoom + (z === '+' ? 0.1 : -0.1)) * 10) / 10));
      drawSchema(); renderBarEendraad();
    });
    $('scan-ref').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-sr]');
      if (!b) return;
      if (b.dataset.sr === 'zoom') $('scan-ref').classList.toggle('big');
      else if (await EDS.confirm('Foto wissen', 'De gescande foto uit dit project verwijderen? Het schema zelf blijft staan.', 'Wissen')) { delete S.project.scan; S.showScan = false; EDS.commit(); }
    });
    const insp = $('insp-eendraad');
    bindForm(insp, (k, v, el) => {
      const p = S.project, o = el.dataset.o, n = S.sel && p.nodes[S.sel];
      if (o === 'installatie') p.installatie[k] = v;
      else if (!n) return;
      else if (o === 'kring') { const kid = EDS.kringOf(p, n.id); if (kid) p.nodes[kid].props[k] = v; }
      else if (o === 'lijn') { if (p.nodes[n.parent]) p.nodes[n.parent].props[k] = v; }
      else n.props[k] = v;
    });
    insp.addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (a) { nodeAction(a.dataset.act); return; } const g = e.target.closest('[data-goto]'); if (g) gotoCheck(g.dataset.goto); });

    // situatie
    $('pal-situatie').addEventListener('click', (e) => {
      const t = e.target.closest('[data-pt]');
      if (t) { flush(); EDS.plan.setTool(PS.tool === t.dataset.pt ? 'select' : t.dataset.pt); return; }
      const fu = e.target.closest('[data-furn]');
      if (fu) { flush(); if (PS.tool === 'furn' && PS.placing.furn === fu.dataset.furn) EDS.plan.setTool('select'); else EDS.plan.setTool('furn', { furn: fu.dataset.furn }); return; }
      const lo = e.target.closest('[data-los]');
      if (lo) {
        flush();
        const i = +lo.dataset.los, it = LOSFLAT[i];
        if (PS.tool === 'place' && PS.placing && PS.placing.los === i) EDS.plan.setTool('select');
        else EDS.plan.setTool('place', { kind: it.kind, los: i, props: EDS.LOADS[it.kind] ? Object.assign({}, EDS.LOADS[it.kind].def, it.props) : {} });
        return;
      }
      const r = e.target.closest('[data-node]');
      if (!r) return;
      flush();
      const id = r.dataset.node, where = S.project.plans.find((pl) => pl.items.some((i) => i.nodeId === id));
      if (where) { S.planId = where.id; PS.tool = 'select'; PS.placing = null; PS.sel = { type: 'item', id: where.items.find((i) => i.nodeId === id).id }; EDS.refresh(); }
      else EDS.plan.setTool('place', { nodeId: id });
    });
    $('pal-situatie').addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.sec) S.open[d.dataset.sec] = d.open; }, true);
    $('bar-situatie').addEventListener('click', async (e) => {
      const c = e.target.closest('[data-plan]');
      if (c) { flush(); S.planId = c.dataset.plan; PS.sel = null; EDS.refresh(); return; }
      const a = e.target.closest('[data-pa]'); if (!a) return;
      const k = a.dataset.pa;
      if (k === 'zi') EDS.plan.zoom(1.25); else if (k === 'zo') EDS.plan.zoom(0.8); else if (k === 'fit') EDS.plan.fit();
      else if (k === 'bg') $('file-bg').click();
      else if (k === 'scan') { flush(); EDS.scanDialog('plan'); }
      else if (k === 'maten') { const pl = EDS.plan.curPlan(); pl.maten = pl.maten !== true; EDS.commit(); }
      else if (k === 'add') { const naam = await EDS.ask({ title: 'Verdieping toevoegen', label: 'Naam', value: 'Verdieping ' + S.project.plans.length }); if (naam != null) { const pl = EDS.newPlan(naam.trim() || 'Verdieping'); S.project.plans.push(pl); S.planId = pl.id; PS.sel = null; EDS.commit(); } }
    });
    const pinsp = $('insp-situatie');
    bindForm(pinsp, planSet);
    pinsp.addEventListener('click', (e) => { const a = e.target.closest('[data-pact]'); if (a) planAction(a.dataset.pact); });
    $('plan-host').addEventListener('pointerdown', flush, true);
    $('plan-host').addEventListener('pointermove', () => { const h = $('hint-situatie'), t = EDS.plan.hint(); if (h.textContent !== t) h.textContent = t; });
    $('file-bg').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadBackground(f); });
    $('file-import').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });

    // gegevens
    const gg = $('gegevens');
    gg.addEventListener('input', (e) => { const el = e.target; if (!el.dataset.k || el.tagName === 'SELECT' || el.type === 'checkbox') return; gegevensSet(el); S.dirty = true; saveSoon(); $('proj-name').textContent = S.project.naam; });
    gg.addEventListener('change', (e) => { const el = e.target; if (!el.dataset.k) return; gegevensSet(el); S.dirty = true; EDS.commit(); if (el.dataset.k === 'zelfde') renderGegevens(); });

    // pdf
    const pdf = $('pdf');
    pdf.addEventListener('change', (e) => { const el = e.target; if (!el.dataset.k) return; S.pdfOpt[el.dataset.k] = fieldVal(el); renderPdf(); });
    pdf.addEventListener('click', (e) => { if (e.target.id === 'btn-pdf') downloadPdf(); const g = e.target.closest('[data-goto]'); if (g) gotoCheck(g.dataset.goto); });

    // toetsenbord
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('.modal-back')) return;
      const tag = e.target.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); if (FS_OK) saveToFile(false); else projectsDialog(); return; }
      if (mod && k === 'z' && !typing) { e.preventDefault(); undo(e.shiftKey ? 1 : -1); return; }
      if (mod && k === 'y' && !typing) { e.preventDefault(); undo(1); return; }
      if (e.key === 'Escape') { if (ctxEl) { closeCtx(); return; } if (typing) { e.target.blur(); return; } if (S.tab === 'eendraad') { if (S.tool) setTool(null); else if (S.sel) selectNode(null); } else if (S.tab === 'situatie') EDS.plan.cancel(); return; }
      if (typing || mod) {
        if (!mod || typing || e.altKey) return;
        if (S.tab === 'eendraad') {
          if (k === 'd' && S.sel) { e.preventDefault(); nodeAction('dup'); }
          else if (k === 'c' && S.sel) { e.preventDefault(); copyNode(); }
          else if (k === 'v' && S.clip) { e.preventDefault(); armPaste(); }
        } else if (S.tab === 'situatie' && k === 'd') { e.preventDefault(); EDS.plan.dup(); }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') { if (S.tab === 'eendraad' && S.sel) { e.preventDefault(); nodeAction('del'); } else if (S.tab === 'situatie' && EDS.plan.del()) e.preventDefault(); return; }
      if (S.tab === 'situatie' && k === 'r') { EDS.plan.rotate(e.shiftKey ? -90 : 90); return; }
      if (S.tab === 'situatie' && e.key === 'Enter') EDS.plan.cancel();
    });
    window.addEventListener('beforeunload', (e) => { if (S.dirty) { S.project.updated = Date.now(); } saveNow(); if (FS_OK && fileHandle && fileDirty) { e.preventDefault(); e.returnValue = ''; } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

    // start
    const cur = store.get('current', null), saved = cur ? store.get('p.' + cur, null) : null;
    const h = location.hash.slice(1);
    if (['gegevens', 'eendraad', 'situatie', 'pdf'].includes(h)) S.tab = h;
    setProject(saved && saved.nodes && saved.rootId ? saved : EDS.demoProject());
    if (!saved) setTimeout(() => EDS.toast('Dit is een voorbeeldproject. Via Project start je een eigen project.'), 600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
