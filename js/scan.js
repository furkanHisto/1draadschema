/* Draadplan – bestaand schema overnemen uit een foto of scan.
   De herkenning gebeurt door Claude (AI). Het resultaat is een aanzet die de installateur moet nakijken. */
(function () {
  'use strict';
  const EDS = window.EDS;
  const esc = EDS.esc;

  /* ---------- opdracht voor het eendraadschema ---------- */
  function schemaPrompt() {
    const L = EDS.LOADS;
    const soorten = Object.keys(L).map((k) => `"${k}" (${L[k].naam})`).join(', ');
    return `Je krijgt een foto of scan van een Belgisch eendraadschema (elektrische huisinstallatie, AREI). Zet dit schema om naar gegevens voor een tekenprogramma. Lees het hele blad zorgvuldig: elke kring (stroombaan) van links naar rechts of van onder naar boven, met zijn letter, beveiliging, kabel en alle aangesloten punten in volgorde.

Antwoord met ALLEEN één JSON-object, zonder uitleg ervoor of erna, in deze vorm:

{
  "net": "1F+N 230 V",
  "aansluitautomaat": 40,
  "voedingskabel": "EXVB 4G10",
  "bord": {
    "naam": "Hoofdbord",
    "onderdelen": [
      { "soort": "differentieel", "mA": 300, "In": 40, "polen": 2, "type": "A",
        "onderdelen": [
          { "soort": "automaat", "letter": "A", "In": 16, "polen": 2, "naam": "Verlichting gelijkvloers",
            "kabel": { "type": "XVB", "aders": "3G", "sectie": 1.5 },
            "punten": [
              { "soort": "lichtpunt", "keer": 2, "ruimte": "Keuken" },
              { "soort": "schakelaar", "type": "enkelpolig", "ruimte": "Keuken" },
              { "soort": "stopcontact", "aantal": 2, "keer": 3, "ruimte": "Woonkamer" }
            ] },
          { "soort": "differentieel", "mA": 30, "In": 40, "polen": 2, "type": "A", "onderdelen": [] }
        ] }
    ]
  },
  "onzeker": ["Kring C: doorsnede van de kabel slecht leesbaar"]
}

Regels:
- "net": "1F+N 230 V", "3F+N 400 V" of "3F 230 V". "aansluitautomaat" en "In" zijn ampère (getal). "voedingskabel" is de kabel tussen teller en bord, als tekst.
- "onderdelen" van een bord of van een differentieel staan in de volgorde van het schema. Mogelijke "soort": "differentieel" (met "mA", "In", "polen", "type" A, B, F of AC), "hoofdschakelaar" (met "In", "polen"), "automaat" (met "In", "polen", eventueel "curve" B, C of D), "zekering" (smeltveiligheid, met "In", "polen"), "diffautomaat" (differentieelautomaat, met "In", "polen", "mA", "type").
- Een differentieel bevat in "onderdelen" alles wat erachter hangt: kringen en eventueel een volgend differentieel (bv. 30 mA achter 300 mA).
- Een kring (automaat, zekering of diffautomaat) heeft: "letter" zoals op het schema (A, B, C …), "naam" als er een omschrijving bij staat, "kabel" met "type" (XVB, XGB, EXVB, EXAVB, VOB, VVB, VFVB, H07RN-F, SVV), "aders" (2x, 3G, 4G, 5G, 3x, 4x, 5x), "sectie" in mm² (getal, bv. 1.5 of 2.5) en, als het erbij staat, "plaatsing" (inbouw, opbouw, in buis, in kabelgoot, ondergronds), en "punten": de aangesloten punten in volgorde.
- Voedt een kring een bijbord, voeg dan "bijbord": { "naam": "...", "onderdelen": [ ... ] } toe aan die kring.
- Mogelijke "soort" van een punt: ${soorten}.
- Extra's bij een punt: "keer" = aantal identieke punten na elkaar (weglaten als 1); "ruimte" = kamer als die erbij staat; "notitie" = andere tekst bij het punt. Stopcontact: "aantal" = 1 tot 4 (meervoudig stopcontact, het cijfer bij het symbool), "halfwaterdicht": true bij spatwaterdicht (h). Schakelaar: "type" = "enkelpolig", "dubbelpolig", "dubbele aansteking", "wissel" of "kruis". Lichtpunt: "type" = "plafond", "wand", "TL" of "spot". Onbekend toestel: "soort": "toestel" met "tekst" (max. 3 letters) en de naam in "notitie".
- Gangbare symbolen van toestellen (een vierkant kader met erin): drie zwarte bolletjes = kookplaat; streep bovenaan en één zwart bolletje = oven; golflijnen = microgolf; één ster = koelkast; drie sterren = diepvries; kruis met een cirkel in het midden = vaatwasser; cirkel met een zwart bolletje erin = wasmachine; twee cirkeltjes boven een zwart bolletje = droogkast; twee cirkeltjes naast elkaar = ventilator; leeg kader = toestel. Cirkel met M = motor; cirkel met een zwarte driehoek = pomp.
- Verzin niets. Wat je niet kan lezen laat je weg of kies je de meest waarschijnlijke waarde, en je zet er een korte zin over in "onzeker". Laat geen enkele kring weg.`;
  }

  /* ---------- opdracht voor het situatieschema ---------- */
  function planPrompt(project) {
    const lab = EDS.computeLabels(project).lab, N = project.nodes;
    const labels = Object.keys(lab).filter((id) => EDS.cls(N[id].kind) === 'load').map((id) => lab[id]);
    const soorten = Object.keys(EDS.LOADS).concat(['teller', 'bord']).map((k) => `"${k}"`).join(', ');
    return `Je krijgt een foto of scan van een grondplan / situatieschema van een Belgische elektrische huisinstallatie. Geef de kamers en de elektrische symbolen met hun plaats terug, zodat een tekenprogramma ze over de foto kan leggen.

Antwoord met ALLEEN één JSON-object, zonder uitleg, in deze vorm:

{
  "kamers": [ { "naam": "Keuken", "x": 0.12, "y": 0.08, "b": 0.31, "h": 0.27 } ],
  "symbolen": [ { "soort": "stopcontact", "label": "B3", "x": 0.22, "y": 0.31 } ],
  "onzeker": ["..."]
}

Regels:
- Alle plaatsen zijn een deel van de afbeelding: x van 0 (linkerrand) tot 1 (rechterrand), y van 0 (bovenrand) tot 1 (onderrand).
- "kamers": elke ruimte als rechthoek langs de binnenkant van haar muren: x, y = linkerbovenhoek, b = breedte, h = hoogte. Een L-vormige ruimte geef je als twee rechthoeken met dezelfde naam. Aangrenzende kamers delen dezelfde muurlijn: gebruik daar exact dezelfde waarde.
- "symbolen": elk elektrisch symbool met zijn middelpunt. "soort" is één van: ${soorten}. "label" is de code die bij het symbool staat (bv. A1, B3), leeg als er geen staat.${labels.length ? `\n- Deze codes bestaan al in het eendraadschema; gebruik ze exact zo als je ze op het plan ziet: ${labels.join(', ')}.` : ''}
- Verzin niets; twijfelgevallen zet je in "onzeker".`;
  }

  /* ---------- antwoord lezen ---------- */
  function parseJson(text) {
    const t = String(text || '').trim();
    const tries = [t];
    const f = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (f) tries.push(f[1]);
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) tries.push(t.slice(a, b + 1));
    for (const s of tries) { try { const v = JSON.parse(s); if (v && typeof v === 'object') return v; } catch (e) { /* volgende */ } }
    return null;
  }
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/[^0-9.]/g, '')); return isFinite(n) ? n : null; };
  /* waarde passend maken voor een veld van het model (keuzelijst: dichtste of gelijke optie) */
  function coerce(field, v, def) {
    if (v == null || v === '') return def;
    if (field.t === 'select') {
      if (typeof field.o[0] === 'number') { const n = num(v); if (n == null) return def; return field.o.reduce((best, o) => (Math.abs(o - n) < Math.abs(best - n) ? o : best), field.o[0]); }
      const s = String(v).trim().toLowerCase(), hit = field.o.find((o) => String(o).toLowerCase() === s) || field.o.find((o) => o !== '' && (s.includes(String(o).toLowerCase()) || String(o).toLowerCase().includes(s)));
      return hit != null ? hit : def;
    }
    if (field.t === 'check') return v === true || v === 'true' || v === 1 || v === 'ja';
    if (field.t === 'number') { const n = num(v); return n == null ? def : n; }
    return String(v).slice(0, field.max || 80);
  }
  function propsFor(kind, src, alias) {
    const info = EDS.kindInfo(kind), out = {};
    info.fields.forEach((f) => {
      let v = src[f.k];
      if (v == null && alias && alias[f.k] != null) v = src[alias[f.k]];
      const c = coerce(f, v, undefined);
      if (c !== undefined) out[f.k] = c;
    });
    return out;
  }
  const SOORT = { hoofdschakelaar: 'scheider', scheider: 'scheider', lastscheider: 'scheider', differentieel: 'differentieel', verliesstroomschakelaar: 'differentieel', automaat: 'automaat', zekering: 'zekering', smeltveiligheid: 'zekering', diffautomaat: 'diffautomaat', differentieelautomaat: 'diffautomaat' };
  const LOAD_ALIAS = { lamp: 'lichtpunt', licht: 'lichtpunt', verlichting: 'lichtpunt', contactdoos: 'stopcontact', wcd: 'stopcontact', fornuis: 'kookplaat', vaatwas: 'vaatwasser', droger: 'droogkast', wasdroger: 'droogkast', frigo: 'koelkast', diepvriezer: 'diepvries', microgolfoven: 'microgolf', deurbel: 'bel', trafo: 'transformator', beltransformator: 'transformator', zonnepanelen: 'omvormer', laadpunt: 'laadpaal', cv: 'verwarming', verdeeldoos: 'aftakdoos', impulsschakelaar: 'teleruptor', impulsrelais: 'teleruptor', datacontactdoos: 'data', trappenhuisautomaat: 'minuterie' };

  /* JSON van de herkenning -> nieuw project. Geeft { project, kringen, punten, onzeker } */
  function toProject(data, naam) {
    const p = EDS.newProject(naam), N = p.nodes, root = N[p.rootId], bordId = EDS.mainBord(p);
    N[bordId].children.slice().forEach((c) => EDS.remove(p, c));   // het standaard-differentieel weg
    const onzeker = Array.isArray(data.onzeker) ? data.onzeker.map((s) => String(s).slice(0, 200)).slice(0, 40) : [];
    const rf = EDS.DEVICES.aansluiting.fields;
    root.props.net = coerce(rf[0], data.net, root.props.net);
    root.props.In = coerce(rf[1], data.aansluitautomaat, root.props.In);
    if (data.voedingskabel) root.props.kabel = String(data.voedingskabel).slice(0, 40);
    let kringen = 0, punten = 0;
    const kids = (o) => (Array.isArray(o.onderdelen) ? o.onderdelen : Array.isArray(o.kringen) ? o.kringen : []);

    function addLoads(kabId, list) {
      (Array.isArray(list) ? list : []).forEach((pt) => {
        if (!pt || typeof pt !== 'object') return;
        let kind = String(pt.soort || '').trim().toLowerCase();
        kind = LOAD_ALIAS[kind] || kind;
        const src = Object.assign({}, pt);
        if (!EDS.LOADS[kind]) { src.notitie = src.notitie || pt.soort || ''; src.tekst = src.tekst || String(pt.soort || '?').slice(0, 3).toUpperCase(); kind = 'toestel'; }
        const props = propsFor(kind, src), keer = Math.max(1, Math.min(40, Math.round(num(pt.keer) || 1)));
        for (let i = 0; i < keer; i++) { EDS.add(p, kabId, EDS.mk(kind, props)); punten++; }
      });
    }
    function addBord(parentKabel, b) {
      const id = EDS.add(p, parentKabel, EDS.mk('bord', { naam: String((b && b.naam) || 'Bijbord').slice(0, 40) }));
      kids(b || {}).forEach((o) => addPart(id, o));
    }
    function addPart(parentId, o) {
      if (!o || typeof o !== 'object') return;
      const kind = SOORT[String(o.soort || '').trim().toLowerCase()] || (o.punten || o.kabel ? 'automaat' : null);
      if (!kind) { onzeker.push(`Onbekend onderdeel overgeslagen: ${String(o.soort || '?').slice(0, 40)}`); return; }
      const props = propsFor(kind, o, { omschrijving: 'naam' });
      if (props.letter != null) props.letter = String(props.letter).trim().slice(0, 4);
      const id = EDS.add(p, parentId, EDS.mk(kind, props));
      if (EDS.cls(kind) === 'diff') { kids(o).forEach((c) => addPart(id, c)); return; }
      kringen++;
      const hasLoads = Array.isArray(o.punten) && o.punten.length;
      if (o.kabel || hasLoads || o.bijbord) {
        const kab = EDS.add(p, id, EDS.mk('kabel', propsFor('kabel', typeof o.kabel === 'object' && o.kabel ? o.kabel : {})));
        addLoads(kab, o.punten);
        if (o.bijbord && typeof o.bijbord === 'object') addBord(kab, o.bijbord);
      }
    }
    const b = data.bord || (Array.isArray(data.borden) ? data.borden[0] : null) || data;
    if (b.naam) N[bordId].props.naam = String(b.naam).slice(0, 40);
    kids(b).forEach((o) => addPart(bordId, o));
    // eigen letters die gelijk zijn aan de automatische nummering niet vastzetten
    Object.values(N).forEach((n) => { if (EDS.cls(n.kind) === 'kring' && n.props.letter) n.props._l = n.props.letter, n.props.letter = ''; });
    const auto = EDS.computeLabels(p).lab;
    Object.values(N).forEach((n) => { if (n.props._l != null) { n.props.letter = n.props._l === auto[n.id] ? '' : n.props._l; delete n.props._l; } });
    return { project: p, kringen, punten, onzeker };
  }

  /* JSON van het grondplan -> muren, kamernamen en symbolen op het plan, over de achtergrondfoto gelegd */
  function applyPlan(project, plan, data) {
    const g = plan.bg || { x: 0, y: 0, w: 1200, h: 850 };
    const r10 = (v) => Math.round(v / 10) * 10, fx = (v) => g.x + Math.max(0, Math.min(1, num(v) || 0)) * g.w, fy = (v) => g.y + Math.max(0, Math.min(1, num(v) || 0)) * g.h;
    const lab = EDS.computeLabels(project).lab, byLabel = {};
    Object.keys(lab).forEach((id) => { if (EDS.cls(project.nodes[id].kind) === 'load' || project.nodes[id].kind === 'bord') byLabel[String(lab[id]).toUpperCase()] = id; });
    const placed = new Set();
    project.plans.forEach((pl) => pl.items.forEach((i) => { if (i.nodeId) placed.add(i.nodeId); }));
    let kamers = 0, symbolen = 0, gekoppeld = 0;
    const has = (a, b, c, d) => plan.walls.some((w) => (w.x1 === a && w.y1 === b && w.x2 === c && w.y2 === d) || (w.x1 === c && w.y1 === d && w.x2 === a && w.y2 === b));
    (Array.isArray(data.kamers) ? data.kamers : []).slice(0, 60).forEach((k) => {
      const x1 = r10(fx(k.x)), y1 = r10(fy(k.y)), x2 = r10(fx((num(k.x) || 0) + (num(k.b) || 0))), y2 = r10(fy((num(k.y) || 0) + (num(k.h) || 0)));
      if (x2 - x1 < 40 || y2 - y1 < 40) return;
      [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(([a, b, c, d]) => { if (!has(a, b, c, d)) plan.walls.push({ id: EDS.uid(), x1: a, y1: b, x2: c, y2: d }); });
      if (k.naam) plan.texts.push({ id: EDS.uid(), x: (x1 + x2) / 2, y: (y1 + y2) / 2, s: String(k.naam).slice(0, 40), size: 24 });
      kamers++;
    });
    (Array.isArray(data.symbolen) ? data.symbolen : []).slice(0, 300).forEach((s) => {
      if (!s || typeof s !== 'object') return;
      let kind = String(s.soort || '').trim().toLowerCase();
      kind = LOAD_ALIAS[kind] || kind;
      const label = String(s.label || '').trim().slice(0, 12), nodeId = byLabel[label.toUpperCase()];
      let pos = { x: Math.round(fx(s.x) / 5) * 5, y: Math.round(fy(s.y) / 5) * 5, rot: 0 };
      const useNode = nodeId && !placed.has(nodeId);
      if (!useNode && !EDS.LOADS[kind] && !EDS.PLAN_EXTRA[kind]) return;
      const node = useNode ? project.nodes[nodeId] : null;
      const sym = EDS.planSymbol(node ? node.kind : kind, node ? node.props : EDS.LOADS[kind] ? EDS.LOADS[kind].def : {});
      if (sym.wall && EDS.planSnap) { const sw = EDS.planSnap(plan, pos.x, pos.y, 45); if (sw) pos = sw; }
      if (node) { plan.items.push({ id: EDS.uid(), nodeId, kind: node.kind, x: pos.x, y: pos.y, rot: pos.rot, tekst: '' }); placed.add(nodeId); gekoppeld++; }
      else plan.items.push({ id: EDS.uid(), nodeId: null, kind, props: EDS.LOADS[kind] ? Object.assign({}, EDS.LOADS[kind].def) : {}, x: pos.x, y: pos.y, rot: pos.rot, tekst: label });
      symbolen++;
    });
    return { kamers, symbolen, gekoppeld, onzeker: Array.isArray(data.onzeker) ? data.onzeker.map((s) => String(s).slice(0, 200)).slice(0, 40) : [] };
  }

  /* ---------- foto inlezen en verkleinen ---------- */
  function readImage(file) {
    return new Promise((res, rej) => {
      const rd = new FileReader();
      rd.onerror = () => rej(new Error('lezen'));
      rd.onload = () => {
        const img = new Image();
        img.onerror = () => rej(new Error('beeld'));
        img.onload = () => {
          const draw = (max, q) => {
            const f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
            c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
            const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
            return { c, url: c.toDataURL('image/jpeg', q) };
          };
          const big = draw(2400, 0.9), small = draw(1500, 0.7);
          big.c.toBlob((blob) => res({ blob, src: small.url, w: small.c.width, h: small.c.height }), 'image/jpeg', 0.9);
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  /* Claude vanuit de pagina: enkel beschikbaar wanneer Draadplan als Claude-artifact geopend is */
  let samplerP = null;
  function sampler() {
    if (!samplerP) {
      samplerP = (async () => {
        if (!(window.claude && window.claude.use)) return null;
        const s = await Promise.race([window.claude.use('sample'), new Promise((r) => setTimeout(() => r(null), 12000))]).catch(() => null);
        if (!s) return null;
        const lim = await s.limits().catch(() => null);
        return lim && lim.images ? s : null;
      })();
    }
    return samplerP;
  }
  const ERR = {
    not_granted: 'Je hebt Claude geen toestemming gegeven voor deze pagina. Gebruik de handmatige weg hieronder.',
    rate_limited: 'Je Claude-limiet is bereikt. Probeer het later opnieuw.',
    image_rejected: 'Claude kan deze afbeelding niet lezen. Probeer een JPG of PNG.',
    refused: 'Claude kon deze foto niet verwerken.',
    session_expired: 'Je bent afgemeld bij Claude. Meld opnieuw aan en probeer nog eens.',
  };

  /* ---------- venster ---------- */
  EDS.scanDialog = async function (mode) {
    const plan = mode === 'plan', S = EDS.state;
    const prompt = plan ? planPrompt(S.project) : schemaPrompt();
    let photo = null, ctl = null, busy = false;
    const auto = await Promise.race([sampler(), new Promise((r) => setTimeout(() => r(null), 1500))]);
    EDS.modal({
      title: plan ? 'Grondplan overnemen uit een foto' : 'Eendraadschema overnemen uit een foto', wide: true,
      html: `<p>${plan ? 'De foto komt als achtergrond op dit plan. Claude zet er de kamers en de symbolen bovenop, die je daarna kan verslepen en verbeteren.' : 'Claude (AI) leest de foto en bouwt het schema na als <b>nieuw project</b>. De foto blijft naast het schema staan om te vergelijken.'}</p>
        <div class="field"><label for="scan-file">1. Kies een foto of scan (JPG of PNG): scherp, recht van boven, het hele blad</label><input type="file" id="scan-file" accept="image/png,image/jpeg,image/webp"></div>
        <div id="scan-prev" class="scan-prev" hidden></div>
        <div id="scan-auto"${auto ? '' : ' hidden'}><div class="btnrow"><button class="btn primary" id="scan-go" disabled>2. Herkennen met Claude</button><button class="btn" id="scan-stop" hidden>Stoppen</button></div><p class="note" id="scan-status">Dit gebruikt je eigen Claude-abonnement en duurt meestal 1 tot 3 minuten.</p></div>
        <details class="sec" id="scan-man"${auto ? '' : ' open'}><summary>${auto ? 'Lukt het automatisch niet? Handmatig via een Claude-chat' : '2. Via een Claude-chat (handmatig)'}</summary>
          ${auto ? '' : '<p class="note">Automatisch herkennen werkt alleen wanneer je Draadplan opent als artifact in Claude. Op deze website gaat het in drie stappen:</p>'}
          <ol class="steps"><li>Kopieer de opdracht: <button class="btn" id="scan-copy">Opdracht kopiëren</button></li><li>Open een nieuwe chat op claude.ai, voeg je foto toe, plak de opdracht en verstuur.</li><li>Kopieer het antwoord van Claude en plak het hieronder.</li></ol>
          <textarea id="scan-prompt" rows="3" readonly aria-label="Opdracht voor Claude"></textarea>
          <div class="field"><label for="scan-json">Antwoord van Claude</label><textarea id="scan-json" rows="5" placeholder="{ … }"></textarea></div>
          <div class="btnrow"><button class="btn primary" id="scan-import">${plan ? 'Op het plan zetten' : 'Schema maken'}</button></div>
        </details>
        <p class="note"><b>Kijk het resultaat altijd na.</b> AI leest handschrift, kleine cijfers en slechte foto's soms fout. Jij blijft verantwoordelijk voor het schema.</p>`,
      buttons: [{ label: 'Sluiten', v: '' }],
      onMount(el, close) {
        const q = (id) => el.querySelector('#' + id), status = (t, bad) => { const s = q('scan-status'); s.textContent = t; s.style.color = bad ? 'var(--err)' : ''; };
        q('scan-prompt').value = prompt;
        q('scan-file').addEventListener('change', async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          try { photo = await readImage(f); } catch (err) { photo = null; EDS.toast('Deze afbeelding kan niet gelezen worden. Gebruik een JPG of PNG.'); return; }
          const pv = q('scan-prev'); pv.hidden = false; pv.innerHTML = `<img alt="Gekozen foto" src="${photo.src}">`;
          q('scan-go').disabled = false;
        });
        q('scan-copy').addEventListener('click', async (e) => {
          e.stopPropagation();
          try { await navigator.clipboard.writeText(prompt); EDS.toast('Opdracht gekopieerd. Plak ze in een Claude-chat, samen met je foto.'); }
          catch (err) { const t = q('scan-prompt'); t.focus(); t.select(); EDS.toast('Kopiëren lukt hier niet automatisch: de tekst is geselecteerd, druk Ctrl+C.'); }
        });
        const finish = (data) => {
          if (!data) { EDS.toast('In dit antwoord staat geen bruikbaar resultaat. Kopieer het volledige antwoord van Claude.'); return false; }
          let r;
          try { r = plan ? importPlan(data, photo) : importSchema(data, photo); } catch (err) { console.error(err); EDS.toast('Het resultaat kon niet omgezet worden.'); return false; }
          close('x');
          report(plan, r);
          return true;
        };
        q('scan-import').addEventListener('click', (e) => { e.stopPropagation(); finish(parseJson(q('scan-json').value)); });
        q('scan-stop').addEventListener('click', (e) => { e.stopPropagation(); if (ctl) ctl.abort(); });
        q('scan-go').addEventListener('click', async (e) => {
          e.stopPropagation();
          if (busy || !photo || !auto) return;
          busy = true; ctl = new AbortController();
          q('scan-go').disabled = true; q('scan-stop').hidden = false; status('Claude bekijkt de foto… Dit duurt meestal 1 tot 3 minuten. Laat dit venster open.');
          try {
            const r = await auto(prompt, { images: [photo.blob], modelTier: 'complex', signal: ctl.signal, onText: ({ text }) => status(`Claude schrijft het schema uit… (${text.length} tekens)`) });
            if (!el.isConnected) return;
            if (!finish(parseJson(r.text))) { q('scan-json').value = r.text; q('scan-man').open = true; status('Het antwoord kon niet gelezen worden. Het staat hieronder; probeer opnieuw.', true); }
          } catch (err) {
            if (el.isConnected) {
              const code = err && err.code;
              if (code === 'cancelled') status('Gestopt.');
              else { status(ERR[code] || 'Het is niet gelukt (' + (code || 'onbekende fout') + '). Probeer opnieuw of gebruik de handmatige weg.', true); q('scan-man').open = true; }
            }
          }
          busy = false; ctl = null;
          if (el.isConnected) { q('scan-go').disabled = !photo; q('scan-stop').hidden = true; }
        });
      },
    }).then(() => { if (ctl) ctl.abort(); });
  };

  function importSchema(data, photo) {
    const naam = 'Scan ' + new Date().toLocaleDateString('nl-BE');
    const r = toProject(data, naam);
    if (!r.kringen) throw new Error('geen kringen');
    if (photo) r.project.scan = { src: photo.src };
    EDS.openScanned(r.project);
    return r;
  }
  function importPlan(data, photo) {
    const S = EDS.state, pl = EDS.plan.curPlan();
    if (photo) { const w = 1200; pl.bg = { src: photo.src, x: 0, y: 0, w, h: (w * photo.h) / photo.w, op: 0.45 }; EDS.planState.view[pl.id] = { z: 0.6, px: 60, py: 60, fresh: true }; }
    const r = applyPlan(S.project, pl, data);
    if (pl.bg && (r.kamers || r.symbolen)) pl.bgLock = true;
    EDS.planState.sel = null;
    EDS.commit();
    return r;
  }
  function report(plan, r) {
    const head = plan
      ? `<p><b>${r.kamers}</b> kamers en <b>${r.symbolen}</b> symbolen op het plan gezet${r.gekoppeld ? `, waarvan ${r.gekoppeld} gekoppeld aan het eendraadschema` : ''}.</p><p>De plaatsen zijn een ruwe aanzet. Zet het plan eerst op schaal (rechts: <i>Op schaal zetten</i>; de muren en symbolen schalen mee), versleep dan de muren en symbolen tot ze kloppen, en voeg deuren en ramen toe.</p>`
      : `<p>Herkend: <b>${r.kringen}</b> kringen met <b>${r.punten}</b> punten. Het staat als nieuw project klaar; de foto staat erboven (knop <i>Foto</i>).</p><p>Loop elke kring na tegen de foto: letter, automaat, kabel en aantal punten. Vul daarna bij <i>Gegevens</i> de klant in.</p>`;
    const list = r.onzeker.length ? `<h3>Na te kijken volgens Claude</h3><ul class="steps">${r.onzeker.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '';
    EDS.modal({ title: 'Overgenomen uit de foto', html: head + list, buttons: [{ label: 'Nakijken', v: '', cls: 'primary' }] });
  }

  EDS.scan = { schemaPrompt, planPrompt, parseJson, toProject, applyPlan };
})();
