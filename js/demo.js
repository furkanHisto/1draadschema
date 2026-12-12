/* Draadplan – voorbeeldproject (fictieve woning) zodat de app niet leeg opent. */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});

  EDS.demoProject = function () {
    const p = EDS.newProject('Voorbeeld – woning Peeters');
    p.demo = true;
    p.klant = { naam: 'Familie Peeters (voorbeeld)', straat: 'Lindestraat 12', postcode: '3000', gemeente: 'Leuven', tel: '', email: '' };
    p.installatie = Object.assign(p.installatie, { type: 'Eengezinswoning', ean: '5414 4890 0000 0000 00', ra: '18' });
    p.installateur = { bedrijf: 'Voorbeeld Elektro bv', naam: 'J. Janssens', straat: 'Stationsstraat 5', postcode: '3000', gemeente: 'Leuven', btw: 'BE 0123.456.789', tel: '016 00 00 00', email: 'info@voorbeeld-elektro.be' };
    const bord = EDS.mainBord(p), d300 = p.nodes[bord].children[0];
    const d30 = EDS.add(p, d300, EDS.mk('differentieel', { mA: 30 }));
    const ids = {};
    const kring = (parent, letter, In, sectie, omschrijving, loads, index) => {
      const a = EDS.add(p, parent, EDS.mk('automaat', { In, omschrijving }), index);
      const k = EDS.add(p, a, EDS.mk('kabel', { sectie, plaatsing: 'inbouw' }));
      loads.forEach(([kind, ruimte, props], i) => { ids[letter + (i + 1)] = EDS.add(p, k, EDS.mk(kind, Object.assign({ ruimte }, props))); });
    };
    let n = 0;
    kring(d300, 'A', 16, 1.5, 'Verlichting gelijkvloers', [
      ['schakelaar', 'Inkom'], ['lichtpunt', 'Inkom'],
      ['schakelaar', 'Woonkamer', { type: 'dubbele aansteking' }], ['lichtpunt', 'Woonkamer'], ['lichtpunt', 'Woonkamer'],
      ['schakelaar', 'Keuken'], ['lichtpunt', 'Keuken', { type: 'TL' }],
      ['schakelaar', 'Berging'], ['lichtpunt', 'Berging'],
    ], n++);
    kring(d300, 'B', 20, 2.5, 'Stopcontacten woonkamer', [
      ['stopcontact', 'Woonkamer'], ['stopcontact', 'Woonkamer'], ['stopcontact', 'Woonkamer', { aantal: 2 }], ['stopcontact', 'Woonkamer'], ['stopcontact', 'Woonkamer'], ['stopcontact', 'Inkom'],
    ], n++);
    kring(d300, 'C', 20, 2.5, 'Stopcontacten keuken', [
      ['stopcontact', 'Keuken', { aantal: 2 }], ['stopcontact', 'Keuken', { aantal: 2 }], ['stopcontact', 'Keuken'], ['koelkast', 'Keuken'], ['dampkap', 'Keuken'],
    ], n++);
    kring(d300, 'D', 20, 2.5, 'Oven', [['oven', 'Keuken']], n++);
    kring(d300, 'E', 32, 6, 'Kookplaat', [['kookplaat', 'Keuken']], n++);
    kring(d30, 'F', 20, 2.5, 'Wasmachine', [['wasmachine', 'Berging']]);
    kring(d30, 'G', 20, 2.5, 'Droogkast', [['droogkast', 'Berging']]);
    kring(d30, 'H', 20, 2.5, 'Vaatwasser', [['vaatwasser', 'Keuken']]);
    kring(d30, 'I', 20, 2.5, 'Badkamer', [['stopcontact', 'Badkamer', { halfwaterdicht: true }], ['schakelaar', 'Badkamer'], ['lichtpunt', 'Badkamer']]);

    const pl = p.plans[0];
    const wall = (x1, y1, x2, y2) => pl.walls.push({ id: EDS.uid(), x1, y1, x2, y2 });
    wall(0, 0, 1000, 0); wall(1000, 0, 1000, 800); wall(1000, 800, 0, 800); wall(0, 800, 0, 0);
    wall(600, 0, 600, 800); wall(0, 500, 1000, 500); wall(300, 500, 300, 800);
    const open = (type, x, y, rot, w, flip, mirror) => pl.openings.push({ id: EDS.uid(), type, x, y, rot, w, flip: !!flip, mirror: !!mirror });
    open('deur', 150, 800, 0, 90, false); open('deur', 100, 500, 0, 90, false); open('deur', 600, 250, 90, 90, true);
    open('deur', 300, 660, 90, 80, false); open('deur', 690, 500, 0, 80, true);
    open('raam', 300, 0, 0, 180); open('raam', 800, 0, 0, 120); open('raam', 1000, 300, 90, 120); open('raam', 1000, 690, 90, 80);
    [['Woonkamer', 300, 330], ['Keuken', 800, 330], ['Inkom', 195, 550], ['Berging', 450, 690], ['Badkamer', 800, 740]].forEach(([s, x, y]) => pl.texts.push({ id: EDS.uid(), x, y, s, size: 24 }));
    const it = {};
    const put = (key, x, y, rot) => { const node = p.nodes[ids[key] || key]; const id = EDS.uid(); it[key] = id; pl.items.push({ id, nodeId: node.id, kind: node.kind, x, y, rot: rot || 0, tekst: '' }); };
    put(bord, 593, 560, 180);
    put('A1', 7, 745, 0); put('A2', 150, 620); put('A3', 250, 493, 270); put('A4', 180, 190); put('A5', 420, 190);
    put('A6', 607, 345, 0); put('A7', 800, 190); put('A8', 307, 570, 0); put('A9', 460, 610);
    put('B1', 7, 100, 0); put('B2', 7, 380, 0); put('B3', 120, 7, 90); put('B4', 480, 7, 90); put('B5', 593, 430, 180); put('B6', 7, 600, 0);
    put('C1', 690, 7, 90); put('C2', 920, 7, 90); put('C3', 607, 120, 0); put('C5', 993, 130, 180);
    put('D1', 920, 493, 270); put('E1', 800, 493, 270);
    put('F1', 400, 793, 270); put('G1', 520, 793, 270);
    put('I1', 993, 590, 180); put('I2', 790, 507, 90); put('I3', 800, 640);
    [['A1', 'A2'], ['A3', 'A4'], ['A3', 'A5'], ['A6', 'A7'], ['A8', 'A9'], ['I2', 'I3']].forEach(([a, b]) => pl.links.push({ id: EDS.uid(), a: it[a], b: it[b] }));
    p.plans.push(EDS.newPlan('Verdieping'));
    return p;
  };
})();
