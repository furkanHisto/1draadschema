/* Draadplan – datamodel: project, boomstructuur van het eendraadschema,
   automatisch koppelen, nummering en AREI-controle. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});
  const LOADS = EDS.LOADS;

  let seq = 0;
  EDS.uid = () => 'n' + Date.now().toString(36).slice(-5) + (seq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  EDS.fmt = (n) => String(n).replace('.', ',');

  /* ---------- soorten ---------- */
  const A_IN = [2, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63];
  const F_POLEN = { k: 'polen', l: 'Aantal polen', t: 'select', o: [1, 2, 3, 4] };
  const F_MA = { k: 'mA', l: 'Gevoeligheid IΔn (mA)', t: 'select', o: [10, 30, 100, 300, 500] };
  const F_TYPE = { k: 'type', l: 'Type', t: 'select', o: ['A', 'F', 'B', 'AC'] };
  const F_LETTER = { k: 'letter', l: 'Kringletter (leeg = automatisch)', t: 'text', max: 4 };
  const F_NAAM = { k: 'omschrijving', l: 'Naam kring', t: 'text', ph: 'bv. Stopcontacten keuken' };
  const DEVICES = {
    aansluiting: {
      naam: 'Aansluiting en teller', cls: 'root',
      def: { net: '1F+N 230 V', In: 40, kabel: 'EXVB 3G10', aardgeleider: 16 },
      fields: [
        { k: 'net', l: 'Net', t: 'select', o: ['1F+N 230 V', '3F+N 400 V', '3F 230 V'] },
        { k: 'In', l: 'Aansluitautomaat (A)', t: 'select', o: [16, 20, 25, 32, 40, 50, 63, 80, 100] },
        { k: 'kabel', l: 'Voedingskabel teller → bord', t: 'text', ph: 'bv. EXVB 4G10' },
        { k: 'aardgeleider', l: 'Aardgeleider (mm²)', t: 'select', o: [6, 10, 16, 25, 35] },
      ],
    },
    bord: { naam: 'Verdeelbord', cls: 'bord', def: { naam: 'Bord' }, fields: [{ k: 'naam', l: 'Naam', t: 'text' }] },
    differentieel: {
      naam: 'Differentieel', cls: 'diff', def: { mA: 300, In: 40, polen: 2, type: 'A' },
      fields: [F_MA, { k: 'In', l: 'Nominale stroom (A)', t: 'select', o: [25, 40, 63, 80, 100, 125] }, F_POLEN, F_TYPE],
    },
    scheider: {
      naam: 'Hoofdschakelaar', cls: 'diff', def: { In: 63, polen: 2 },
      fields: [{ k: 'In', l: 'Nominale stroom (A)', t: 'select', o: [25, 40, 63, 80, 100, 125] }, F_POLEN],
    },
    automaat: {
      naam: 'Automaat', cls: 'kring', def: { In: 20, polen: 2, curve: 'C', kA: 3, omschrijving: '' },
      fields: [
        { k: 'In', l: 'Nominale stroom (A)', t: 'select', o: A_IN }, F_POLEN,
        { k: 'curve', l: 'Curve', t: 'select', o: ['B', 'C', 'D'] },
        { k: 'kA', l: 'Kortsluitvermogen (kA)', t: 'select', o: [3, 4.5, 6, 10] },
        F_LETTER, F_NAAM,
      ],
    },
    zekering: {
      naam: 'Smeltveiligheid', cls: 'kring', def: { In: 16, polen: 2, omschrijving: '' },
      fields: [{ k: 'In', l: 'Nominale stroom (A)', t: 'select', o: A_IN }, F_POLEN, F_LETTER, F_NAAM],
    },
    diffautomaat: {
      naam: 'Differentieelautomaat', cls: 'kring', def: { In: 20, polen: 2, curve: 'C', kA: 3, mA: 30, type: 'A', omschrijving: '' },
      fields: [
        { k: 'In', l: 'Nominale stroom (A)', t: 'select', o: A_IN }, F_POLEN, F_MA, F_TYPE,
        { k: 'curve', l: 'Curve', t: 'select', o: ['B', 'C', 'D'] },
        { k: 'kA', l: 'Kortsluitvermogen (kA)', t: 'select', o: [3, 4.5, 6, 10] },
        F_LETTER, F_NAAM,
      ],
    },
    kabel: {
      naam: 'Kabel', cls: 'kabel', def: { type: 'XVB', aders: '3G', sectie: 2.5, plaatsing: '', lengte: '', naam: '' },
      fields: [
        { k: 'naam', l: 'Naam subkring / leiding', t: 'text', ph: 'bv. Keuken' },
        { k: 'type', l: 'Kabeltype', t: 'select', o: ['XVB', 'XGB', 'EXVB', 'EXAVB', 'VOB', 'VVB', 'VFVB', 'H07RN-F', 'SVV'] },
        { k: 'aders', l: 'Geleiders', t: 'select', o: ['2x', '3G', '4G', '5G', '3x', '4x', '5x'] },
        { k: 'sectie', l: 'Doorsnede (mm²)', t: 'select', o: [0.8, 1.5, 2.5, 4, 6, 10, 16, 25, 35] },
        { k: 'plaatsing', l: 'Plaatsingswijze', t: 'select', o: ['', 'inbouw', 'opbouw', 'in buis', 'in kabelgoot', 'ondergronds'] },
        { k: 'lengte', l: 'Lengte (m, optioneel)', t: 'text' },
      ],
    },
  };
  EDS.DEVICES = DEVICES;
  EDS.kindInfo = (k) => DEVICES[k] || LOADS[k];
  EDS.cls = (k) => (DEVICES[k] ? DEVICES[k].cls : LOADS[k] ? 'load' : '?');
  EDS.kabelLabel = (p) => `${p.type} ${p.aders}${EDS.fmt(p.sectie)}`;

  /* Standaardkring per soort verbruiker */
  const PROFIEL = {
    licht: { In: 16, sectie: 1.5 },
    stop: { In: 20, sectie: 2.5 },
    kook: { In: 32, sectie: 6 },
  };

  /* ---------- project ---------- */
  function mk(kind, props) {
    const info = EDS.kindInfo(kind);
    return { id: EDS.uid(), kind, props: Object.assign({}, info.def, props), children: [], parent: null };
  }
  EDS.mk = mk;

  EDS.newPlan = (naam) => ({ id: EDS.uid(), naam: naam || 'Gelijkvloers', bg: null, sym: 1.5, walls: [], openings: [], items: [], links: [], texts: [] });

  EDS.newProject = function (naam) {
    const p = {
      v: 1, id: EDS.uid(), naam: naam || 'Nieuw project', updated: Date.now(),
      klant: { naam: '', straat: '', postcode: '', gemeente: '', tel: '', email: '' },
      installatie: { zelfde: true, straat: '', postcode: '', gemeente: '', type: 'Wooneenheid', ean: '', ra: '', datum: new Date().toISOString().slice(0, 10), opmerking: '' },
      installateur: { bedrijf: '', naam: '', straat: '', postcode: '', gemeente: '', btw: '', tel: '', email: '' },
      nodes: {}, rootId: null, plans: [EDS.newPlan('Gelijkvloers')],
    };
    const root = mk('aansluiting'), bord = mk('bord', { naam: 'Hoofdbord' }), d = mk('differentieel');
    p.nodes[root.id] = root; p.rootId = root.id;
    add(p, root.id, bord); add(p, bord.id, d);
    return p;
  };

  function add(p, parentId, node, index) {
    const par = p.nodes[parentId];
    node.parent = parentId;
    p.nodes[node.id] = node;
    if (index == null || index > par.children.length) par.children.push(node.id);
    else par.children.splice(index, 0, node.id);
    return node.id;
  }
  EDS.add = add;

  EDS.mainBord = (p) => p.nodes[p.rootId].children[0];

  EDS.subtree = function (p, id, out) {
    out = out || [];
    out.push(id);
    p.nodes[id].children.forEach((c) => EDS.subtree(p, c, out));
    return out;
  };

  EDS.canDelete = (p, id) => id !== p.rootId && id !== EDS.mainBord(p);

  EDS.remove = function (p, id) {
    if (!EDS.canDelete(p, id)) return false;
    const n = p.nodes[id], par = p.nodes[n.parent];
    par.children = par.children.filter((c) => c !== id);
    const gone = new Set(EDS.subtree(p, id));
    gone.forEach((g) => delete p.nodes[g]);
    p.plans.forEach((pl) => {
      const goneItems = new Set(pl.items.filter((i) => i.nodeId && gone.has(i.nodeId)).map((i) => i.id));
      pl.items = pl.items.filter((i) => !goneItems.has(i.id));
      pl.links = pl.links.filter((l) => !goneItems.has(l.a) && !goneItems.has(l.b));
    });
    return true;
  };

  EDS.move = function (p, id, delta) {
    const n = p.nodes[id];
    if (!n.parent) return false;
    const arr = p.nodes[n.parent].children, i = arr.indexOf(id), j = i + delta;
    if (j < 0 || j >= arr.length) return false;
    arr.splice(i, 1); arr.splice(j, 0, id);
    return true;
  };

  EDS.duplicate = function (p, id) {
    if (!EDS.canDelete(p, id)) return null;
    const src = p.nodes[id];
    const copy = (sid, parentId, index) => {
      const s = p.nodes[sid];
      const n = { id: EDS.uid(), kind: s.kind, props: Object.assign({}, s.props), children: [], parent: null };
      add(p, parentId, n, index);
      s.children.forEach((c) => copy(c, n.id));
      return n.id;
    };
    const arr = p.nodes[src.parent].children;
    return copy(id, src.parent, arr.indexOf(id) + 1);
  };

  /* Kopie van een deelboom (zonder ids) en terug invoegen */
  EDS.copyTree = function (p, id) {
    const n = p.nodes[id], props = Object.assign({}, n.props);
    if (EDS.cls(n.kind) === 'kring') props.letter = '';   // een kopie krijgt een eigen, automatische letter
    return { kind: n.kind, props, children: n.children.map((c) => EDS.copyTree(p, c)) };
  };
  EDS.addTree = function (p, parentId, tree, index) {
    const n = { id: EDS.uid(), kind: tree.kind, props: Object.assign({}, tree.props), children: [], parent: null };
    add(p, parentId, n, index);
    (tree.children || []).forEach((c) => EDS.addTree(p, n.id, c));
    return n.id;
  };

  /* ---------- nummering: kringen A, B, C … en elementen A1, A2 … ---------- */
  const letters = (i) => { let s = ''; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  EDS.computeLabels = function (p) {
    const lab = {}, kringen = [], borden = [];
    let ki = 0;
    const walk = (id, kring, bord) => {
      const n = p.nodes[id], c = EDS.cls(n.kind);
      if (c === 'kring') {
        const auto = letters(ki++), eigen = String(n.props.letter || '').trim();
        kring = { id, letter: eigen || auto, loads: [], kabel: null, bord };
        lab[id] = kring.letter; kringen.push(kring);
      } else if (c === 'load' && kring) {
        kring.loads.push(id); lab[id] = kring.letter + kring.loads.length;
      } else if (c === 'kabel' && kring && !kring.kabel) kring.kabel = id;
      else if (c === 'bord') { lab[id] = n.props.naam || 'Bord'; borden.push(id); bord = id; kring = null; }
      n.children.forEach((ch) => walk(ch, kring, bord));
    };
    walk(p.rootId, null, null);
    return { lab, kringen, borden };
  };

  EDS.ancestors = function (p, id) {
    const out = [];
    let n = p.nodes[id];
    while (n && n.parent) { n = p.nodes[n.parent]; out.push(n); }
    return out;
  };

  /* de kring (beveiliging) waartoe een element hoort; null voor borden en differentiëlen */
  EDS.kringOf = function (p, id) {
    let n = p.nodes[id];
    while (n) {
      const c = EDS.cls(n.kind);
      if (c === 'kring') return n.id;
      if (c === 'bord' || c === 'diff' || c === 'root') return null;
      n = p.nodes[n.parent];
    }
    return null;
  };

  /* ---------- automatisch koppelen ----------
     tool = { kind, props }. Geeft { ok, msg, run() } terug; run() voert uit en geeft het nieuwe id. */
  EDS.planAttach = function (p, tool, targetId) {
    const t = p.nodes[targetId];
    if (!t) return { ok: false, msg: '' };
    const clip = tool.clip || null, kind = clip ? clip.kind : tool.kind;
    const tc = EDS.cls(kind), c = EDS.cls(t.kind);
    const fail = (msg) => ({ ok: false, msg });
    const naam = clip ? 'Kopie' : EDS.kindInfo(kind).naam;
    // put: nieuw element (of de gekopieerde deelboom) onder parentId zetten
    const put = (parentId, index, after) => {
      if (clip) return EDS.addTree(p, parentId, clip, index);
      const n = mk(kind, tool.props);
      if (tc === 'load' && !n.props.ruimte && after && p.nodes[after] && p.nodes[after].props.ruimte) n.props.ruimte = p.nodes[after].props.ruimte;
      return add(p, parentId, n, index);
    };
    const hoofdDiff = (bordId) => p.nodes[bordId].children.find((ch) => EDS.cls(p.nodes[ch].kind) === 'diff');

    if (tc === 'diff' || tc === 'kring') {
      if (c === 'root') return EDS.planAttach(p, tool, EDS.mainBord(p));
      if (c === 'bord') {
        const hd = tc === 'kring' ? hoofdDiff(targetId) : null;
        if (hd) return { ok: true, via: hd, msg: `${naam} als nieuwe kring onder het eerste differentieel van ${t.props.naam}`, run: () => put(hd) };
        return { ok: true, msg: `${naam} toevoegen in ${t.props.naam}`, run: () => put(targetId) };
      }
      if (c === 'diff') return { ok: true, msg: `${naam} toevoegen achter dit ${t.kind === 'scheider' ? 'toestel' : 'differentieel'}`, run: () => put(targetId) };
      if (c === 'kring') {
        const arr = p.nodes[t.parent].children;
        return { ok: true, msg: `${naam} toevoegen net onder deze kring`, run: () => put(t.parent, arr.indexOf(targetId) + 1) };
      }
      return fail(`${naam}: klik op een bord, een differentieel of een bestaande kring`);
    }

    if (tc === 'kabel') {
      const label = EDS.kabelLabel(Object.assign({}, DEVICES.kabel.def, clip ? clip.props : tool.props));
      if (c === 'kring') {
        const ex = t.children[0];
        if (ex && clip) return fail('Deze kring heeft al een kabel');
        if (ex) return { ok: true, mod: 1, msg: `Kabel van deze kring wijzigen naar ${label}`, run: () => { Object.assign(p.nodes[ex].props, tool.props); return ex; } };
        return { ok: true, msg: `${label} aansluiten op deze beveiliging`, run: () => put(targetId) };
      }
      if (c === 'kabel' && !clip) return { ok: true, mod: 1, msg: `Deze kabel wijzigen naar ${label}`, run: () => { Object.assign(t.props, tool.props); return targetId; } };
      if (c === 'load') return { ok: true, msg: `Aftakking met ${label} vanaf dit punt`, run: () => put(targetId) };
      return fail('Kabel: klik op een automaat (nieuwe kring) of op een verbruiker (aftakking)');
    }

    if (tc === 'load' || tc === 'bord') {
      const prof = tc === 'bord' ? { In: 40, sectie: 10 } : PROFIEL[LOADS[kind].profiel];
      const mkKabel = () => mk('kabel', { sectie: prof.sectie });
      const appendTo = (kabId) => {
        const kids = p.nodes[kabId].children, last = kids[kids.length - 1];
        const endsBord = last && p.nodes[last].kind === 'bord';
        if (tc === 'bord') return endsBord ? null : put(kabId);
        return put(kabId, endsBord ? kids.length - 1 : undefined, endsBord ? kids[kids.length - 2] : last);
      };
      if (c === 'kabel') {
        if (tc === 'bord' && t.children.some((ch) => p.nodes[ch].kind === 'bord')) return fail('Deze kabel voedt al een bord');
        return { ok: true, msg: `${naam} achteraan op deze kabel plaatsen`, run: () => appendTo(targetId) };
      }
      if (c === 'load') {
        if (tc === 'bord') return fail('Bord: klik op een kabel of op een automaat');
        const arr = p.nodes[t.parent].children;
        return { ok: true, msg: `${naam} invoegen na dit element`, run: () => put(t.parent, arr.indexOf(targetId) + 1, targetId) };
      }
      if (c === 'kring') {
        const ex = t.children[0];
        if (ex) {
          if (tc === 'bord' && p.nodes[ex].children.some((ch) => p.nodes[ch].kind === 'bord')) return fail('Deze kring voedt al een bord');
          return { ok: true, msg: `${naam} achteraan in deze kring plaatsen`, run: () => appendTo(ex) };
        }
        return { ok: true, msg: `${naam} in deze kring plaatsen (kabel wordt automatisch toegevoegd)`, run: () => appendTo(add(p, targetId, mkKabel())) };
      }
      if (c === 'diff' || c === 'bord' || c === 'root') {
        let parent = targetId;
        if (c === 'root') parent = EDS.mainBord(p);
        if (EDS.cls(p.nodes[parent].kind) === 'bord') parent = hoofdDiff(parent) || parent;
        return {
          ok: true, via: parent !== targetId ? parent : null, msg: `Nieuwe kring met ${prof.In} A automaat, kabel en ${naam.toLowerCase()}`,
          run: () => {
            const a = add(p, parent, mk('automaat', { In: prof.In }));
            return appendTo(add(p, a, mkKabel()));
          },
        };
      }
    }
    return fail('Hier kan dit niet geplaatst worden');
  };

  /* Beveiliging (of gekopieerde kring) op een vaste plaats op de rail van een bord of differentieel zetten.
     index = plaats tussen de bestaande onderdelen. Geeft { ok, msg, run() } zoals planAttach. */
  EDS.planInsert = function (p, tool, parentId, index) {
    const par = p.nodes[parentId];
    const clip = tool.clip || null, kind = clip ? clip.kind : tool.kind, tc = EDS.cls(kind);
    if (!par || (tc !== 'diff' && tc !== 'kring')) return { ok: false, msg: '' };
    const c = EDS.cls(par.kind);
    if (c !== 'bord' && c !== 'diff') return { ok: false, msg: '' };
    const hasDiff = par.children.some((ch) => EDS.cls(p.nodes[ch].kind) === 'diff');
    if (c === 'bord' && tc === 'kring' && kind !== 'diffautomaat' && hasDiff) return { ok: false, msg: 'Zet een kring achter een differentieel, niet rechtstreeks op de rail van het bord' };
    const naam = clip ? 'Kopie' : EDS.kindInfo(kind).naam, lab = EDS.computeLabels(p).lab;
    const prev = index > 0 ? p.nodes[par.children[index - 1]] : null;
    const waar = !prev ? (c === 'bord' ? `vooraan in ${par.props.naam}` : `als eerste achter dit ${par.kind === 'scheider' ? 'toestel' : 'differentieel'}`) : EDS.cls(prev.kind) === 'kring' ? `onder kring ${lab[prev.id]}` : 'onder het vorige onderdeel';
    return { ok: true, msg: `${naam} ${waar} plaatsen`, run: () => (clip ? EDS.addTree(p, parentId, clip, index) : add(p, parentId, mk(kind, tool.props), index)) };
  };

  /* ---------- AREI-controle (hulpmiddel, geen garantie) ---------- */
  const MAX_AUTOMAAT = { 1.5: 16, 2.5: 20, 4: 25, 6: 40, 10: 63, 16: 80, 25: 100, 35: 125 };
  const MAX_ZEKERING = { 1.5: 10, 2.5: 16, 4: 20, 6: 32, 10: 50, 16: 63, 25: 80, 35: 100 };
  const NAT = ['wasmachine', 'droogkast', 'vaatwasser'];
  const LICHT = ['lichtpunt'];

  EDS.checkArei = function (p) {
    const out = [];
    const push = (niveau, msg, id) => out.push({ niveau, msg, id });
    const N = p.nodes, { lab, kringen } = EDS.computeLabels(p);
    const mainBord = N[EDS.mainBord(p)];

    // Hoofddifferentieel
    if (!mainBord.children.length) push('fout', 'Het hoofdbord is leeg. Begin met een differentieel van max. 300 mA.', mainBord.id);
    mainBord.children.forEach((id) => {
      const n = N[id], c = EDS.cls(n.kind);
      if (c === 'kring' && n.kind !== 'diffautomaat') push('fout', `Kring ${lab[id]} zit niet achter een differentieel. Elke kring moet beschermd zijn door een differentieel (max. 300 mA aan het begin van de installatie).`, id);
    });
    const checkDiff = (n) => {
      if (n.props.type === 'AC') push('fout', `Differentieel ${n.props.mA} mA is van type AC. In huishoudelijke installaties is minstens type A vereist.`, n.id);
      if (n.kind === 'differentieel' && +n.props.In < 40) push('let op', `Differentieel ${n.props.mA} mA heeft een nominale stroom van ${n.props.In} A. In huishoudelijke installaties is minstens 40 A gebruikelijk/vereist.`, n.id);
    };
    Object.values(N).forEach((n) => {
      if (n.kind === 'differentieel' || n.kind === 'diffautomaat') checkDiff(n);
      if (n.kind === 'differentieel') {
        const boven = EDS.ancestors(p, n.id).some((a) => a.kind === 'differentieel');
        if (!boven && +n.props.mA > 300) push('fout', `Het differentieel aan het begin van de installatie is ${n.props.mA} mA. Maximaal 300 mA is toegelaten.`, n.id);
        if (!n.children.length) push('info', `Differentieel ${n.props.mA} mA heeft nog geen kringen.`, n.id);
      }
    });

    const ra = parseFloat(String(p.installatie.ra).replace(',', '.'));
    if (ra > 100) push('fout', `Aardspreidingsweerstand ${EDS.fmt(ra)} Ω is hoger dan 100 Ω. De aarding moet verbeterd worden.`, p.rootId);
    else if (ra > 30) push('let op', `Aardspreidingsweerstand ${EDS.fmt(ra)} Ω ligt boven 30 Ω. Dan zijn bijkomende differentiëlen nodig (o.a. 100 mA voor verlichting en 30 mA per groep stopcontacten). Kijk dit na in het AREI.`, p.rootId);

    let lichtKringen = 0, lichtpunten = 0;
    kringen.forEach((k) => {
      const a = N[k.id], kab = k.kabel ? N[k.kabel] : null, L = k.letter;
      const anc = EDS.ancestors(p, k.id);
      const mA = Math.min(...[a.kind === 'diffautomaat' ? +a.props.mA : Infinity].concat(anc.filter((x) => x.kind === 'differentieel' || x.kind === 'diffautomaat').map((x) => +x.props.mA)));
      if (+a.props.polen < 2) push('fout', `Kring ${L}: beveiliging is eenpolig. In huishoudelijke installaties moeten alle actieve geleiders (ook de nul) onderbroken worden: minstens 2-polig.`, k.id);
      if (a.props.kA != null && +a.props.kA < 3) push('fout', `Kring ${L}: kortsluitvermogen lager dan 3 kA.`, k.id);
      if (!kab) { push('info', `Kring ${L} heeft nog geen kabel.`, k.id); return; }
      const loads = k.loads.map((id) => N[id]);
      if (!loads.length && !kab.children.length) push('info', `Kring ${L} heeft nog geen verbruikers.`, k.id);

      // doorsnede tegenover beveiliging (alle kabels in de kring, ook aftakkingen)
      const kabels = [];
      (function walk(id) { const n = N[id]; if (n.kind === 'bord') return; if (n.kind === 'kabel') kabels.push(n); n.children.forEach(walk); })(k.id);
      kabels.forEach((kb) => {
        const s = +kb.props.sectie, tab = a.kind === 'zekering' ? MAX_ZEKERING : MAX_AUTOMAAT, max = tab[s];
        if (max == null) { if (s < 1.5) push('fout', `Kring ${L}: doorsnede ${EDS.fmt(s)} mm² is te klein voor een vermogenskring (min. 1,5 mm²).`, kb.id); return; }
        if (+a.props.In > max) push('fout', `Kring ${L}: ${a.kind === 'zekering' ? 'smeltveiligheid' : 'automaat'} ${a.props.In} A is te groot voor ${EDS.fmt(s)} mm² (max. ${max} A).`, kb.id);
      });

      const stops = loads.filter((n) => n.kind === 'stopcontact');
      if (stops.length > 8) push('fout', `Kring ${L}: ${stops.length} stopcontacten. Maximaal 8 enkelvoudige of meervoudige stopcontacten per kring.`, k.id);
      if (stops.length && +kab.props.sectie < 2.5) push('let op', `Kring ${L}: stopcontacten op ${EDS.fmt(kab.props.sectie)} mm². Normaal is 2,5 mm² vereist; 1,5 mm² kan enkel in bepaalde gevallen (bv. gemengde kring met max. 16 A). Kijk dit na.`, k.kabel);

      loads.forEach((n) => {
        const ruimte = String(n.props.ruimte || '').toLowerCase();
        const nat = NAT.includes(n.kind), bad = /badkamer|douche|bad\b|stortbad/.test(ruimte);
        if ((nat || bad) && !(mA <= 30)) push('fout', `${lab[n.id]} (${EDS.loadName(n.kind, n.props).toLowerCase()}${bad ? ', ' + n.props.ruimte : ''}) moet achter een bijkomend differentieel van max. 30 mA zitten.`, n.id);
      });
      const lp = loads.filter((n) => LICHT.includes(n.kind));
      if (lp.length) { lichtKringen++; lichtpunten += lp.length; }
    });
    if (lichtpunten > 1 && lichtKringen < 2) push('let op', 'Alle lichtpunten zitten op één kring. De verlichting moet over minstens 2 kringen verdeeld zijn.', null);

    // Gegevens die op de schema's moeten staan
    const mis = [];
    if (!p.klant.naam.trim()) mis.push('naam van de eigenaar/klant');
    const adres = p.installatie.zelfde ? p.klant : p.installatie;
    if (!adres.straat.trim() || !adres.gemeente.trim()) mis.push('adres van de installatie');
    if (!p.installateur.bedrijf.trim() && !p.installateur.naam.trim()) mis.push('naam van de installateur');
    if (mis.length) push('let op', 'Nog in te vullen bij Gegevens: ' + mis.join(', ') + '.', '#gegevens');

    // Situatieschema
    const placed = new Set();
    p.plans.forEach((pl) => pl.items.forEach((i) => i.nodeId && placed.add(i.nodeId)));
    const total = kringen.reduce((s, k) => s + k.loads.length, 0);
    const done = kringen.reduce((s, k) => s + k.loads.filter((id) => placed.has(id)).length, 0);
    if (total && done < total) push('info', `Situatieschema: ${total - done} van de ${total} elementen staan nog niet op het plan.`, '#situatie');
    return out;
  };
})();
