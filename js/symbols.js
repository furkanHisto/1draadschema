/* Draadplan – symbolen. Elke symboolfunctie geeft een lijst tekenprimitieven
   terug in lokale coördinaten: oorsprong = aansluitpunt links op de lijn (y = 0). */
(function () {
  'use strict';
  const EDS = (window.EDS = window.EDS || {});

  const L = (x1, y1, x2, y2, o) => Object.assign({ t: 'l', x1, y1, x2, y2 }, o);
  const R = (x, y, w, h, o) => Object.assign({ t: 'r', x, y, w, h }, o);
  const C = (cx, cy, r, o) => Object.assign({ t: 'c', cx, cy, r }, o);
  const E = (cx, cy, rx, ry, o) => Object.assign({ t: 'e', cx, cy, rx, ry }, o);
  const P = (d, o) => Object.assign({ t: 'p', d }, o);
  const T = (x, y, s, o) => Object.assign({ t: 't', x, y, s }, o);
  EDS.prim = { L, R, C, E, P, T };

  const FILL = { fill: '#000' };
  const r2 = (n) => Math.round(n * 100) / 100;

  /* ---------- schakelaars ---------- */
  function blade(ang, ticks, side) {
    const a = (ang * Math.PI) / 180, cx = 14, ux = Math.cos(a), uy = -Math.sin(a);
    const out = [L(r2(cx + 4 * ux), r2(4 * uy), r2(cx + 20 * ux), r2(20 * uy))];
    const px = side * -uy, py = side * ux;
    for (let i = 0; i < ticks; i++) {
      const d = 20 - i * 5, bx = cx + d * ux, by = d * uy;
      out.push(L(r2(bx), r2(by), r2(bx + 6 * px), r2(by + 6 * py)));
    }
    return out;
  }
  function schakelaar(p) {
    const a = [L(0, 0, 10, 0), C(14, 0, 4)];
    switch (p.type) {
      case 'rolluik': a.push(...blade(60, 1, 1), P('M30,-11.5 L33,-16.5 L36,-11.5 Z', FILL), P('M30,-9 L33,-4 L36,-9 Z', FILL)); break;
      case 'met verklikkerlamp': a.push(...blade(60, 1, 1), L(11.6, -2.4, 16.4, 2.4, { w: 0.9 }), L(11.6, 2.4, 16.4, -2.4, { w: 0.9 })); break;
      case 'dubbelpolig': a.push(...blade(60, 2, 1)); break;
      case 'dubbele aansteking': a.push(...blade(60, 1, 1), ...blade(120, 1, -1)); break;
      case 'wissel': a.push(...blade(60, 1, 1), ...blade(240, 1, 1)); break;
      case 'kruis': a.push(...blade(60, 1, 1), ...blade(240, 1, 1), ...blade(120, 1, -1), ...blade(300, 1, -1)); break;
      default: a.push(...blade(60, 1, 1));
    }
    return a;
  }

  /* ---------- toestellen in een kader ---------- */
  const box = (...inner) => [L(0, 0, 8, 0), R(8, -13, 26, 26), ...inner];
  const boxText = (s) => box(T(21, 3.6, s, { anchor: 'middle', size: s.length > 2 ? 8.5 : 10.5, bold: 1 }));
  const star = (cx, cy, r) => [0, 60, 120].map((d) => {
    const a = (d * Math.PI) / 180, dx = r * Math.cos(a), dy = r * Math.sin(a);
    return L(r2(cx - dx), r2(cy - dy), r2(cx + dx), r2(cy + dy), { w: 1 });
  });

  const SOCK = 14;   // afstand tussen de stopcontacten van een meervoudig stopcontact
  const wide = (...inner) => [L(0, 0, 8, 0), R(8, -9, 30, 18), ...inner];
  /* Verbruikers. w = breedte, out = x waar de lijn verder loopt,
     center = x van het midden (voor het situatieschema), wall = plakt tegen een muur. */
  const LOADS = {
    stopcontact: {
      naam: 'Stopcontact', groep: 'Stopcontacten en schakelaars', w: 30, out: 24, center: 17, wall: true, profiel: 'stop',
      def: { aantal: 1, aarding: true, kinderveilig: true, halfwaterdicht: false },
      fields: [
        { k: 'aantal', l: 'Aantal in één doos', t: 'select', o: [1, 2, 3, 4] },
        { k: 'aarding', l: 'Met aarding', t: 'check' },
        { k: 'kinderveilig', l: 'Kinderveiligheid', t: 'check' },
        { k: 'halfwaterdicht', l: 'Spatwaterdicht (IP44)', t: 'check' },
      ],
      /* meervoudig: de stopcontacten staan naast elkaar op dezelfde lijn */
      dims(p) { const e = (Math.max(1, Math.min(4, +p.aantal || 1)) - 1) * SOCK; return e ? { w: 30 + e, out: 24 + e, center: 17 + e / 2 } : null; },
      draw(p) {
        const n = Math.max(1, Math.min(4, +p.aantal || 1)), a = [L(0, 0, 10 + (n - 1) * SOCK, 0)];
        for (let i = 0; i < n; i++) {
          const d = i * SOCK;
          a.push(P(`M${24 + d},-14 A14,14 0 0 0 ${24 + d},14`));
          if (p.aarding !== false) a.push(L(10 + d, -14, 10 + d, 14));
          if (p.kinderveilig !== false) a.push(L(24 + d, -19, 24 + d, -14), L(24 + d, 14, 24 + d, 19));
        }
        if (p.halfwaterdicht) a.push(T(29 + (n - 1) * SOCK, -9, 'h', { size: 8.5 }));
        return a;
      },
      variant: (p) => (p.aantal > 1 ? `${p.aantal} stopcontacten` : 'Stopcontact') + (p.aarding === false ? ' zonder aarding' : '') + (p.halfwaterdicht ? ' (spatwaterdicht)' : ''),
    },
    data: {
      naam: 'Datacontactdoos', groep: 'Stopcontacten en schakelaars', w: 24, out: 20, center: 14, wall: true, profiel: 'licht',
      draw: () => [L(0, 0, 10, 0), P('M20,-11 L10,-11 L10,11 L20,11')],
    },
    schakelaar: {
      naam: 'Schakelaar', groep: 'Stopcontacten en schakelaars', w: 32, out: 18, center: 14, wall: true, profiel: 'licht',
      def: { type: 'enkelpolig' },
      fields: [{ k: 'type', l: 'Type', t: 'select', o: ['enkelpolig', 'dubbelpolig', 'dubbele aansteking', 'wissel', 'kruis', 'rolluik', 'met verklikkerlamp'] }],
      dims(p) { return p.type === 'rolluik' ? { w: 38, out: 18, center: 14 } : null; },
      draw: schakelaar,
      variant: (p) => 'Schakelaar ' + (p.type || 'enkelpolig'),
    },
    drukknop: {
      naam: 'Drukknop', groep: 'Stopcontacten en schakelaars', w: 22, out: 20, center: 14, wall: true, profiel: 'licht',
      draw: () => [L(0, 0, 7, 0), C(14, 0, 7), C(14, 0, 3)],
    },
    dimmer: {
      naam: 'Dimmer', groep: 'Stopcontacten en schakelaars', w: 36, out: 18, center: 14, wall: true, profiel: 'licht',
      draw: () => [...schakelaar({}), P('M25,-6 L34,-6 L34,-12 Z', { w: 1 })],
    },
    teleruptor: {
      naam: 'Impulsschakelaar (teleruptor)', groep: 'Stopcontacten en schakelaars', w: 40, out: 38, center: 23, wall: false, profiel: 'licht',
      draw: () => wide(P('M14,4.5 L21,4.5 L21,-4.5'), P('M25,-4.5 L25,4.5 L32,4.5')),
    },
    tijdschakelaar: {
      naam: 'Tijdschakelaar', groep: 'Stopcontacten en schakelaars', w: 40, out: 38, center: 23, wall: false, profiel: 'licht',
      draw: () => wide(C(16, 0, 5.2, { w: 1 }), L(16, 0, 16, -3.6, { w: 1 }), L(16, 0, 18.8, 0, { w: 1 }), L(23.5, 0, 27, 0, { w: 1 }), L(27, 0, 32.5, -3.2, { w: 1 }), L(32.5, 0, 36, 0, { w: 1 })),
    },
    minuterie: {
      naam: 'Minuterie (trappenhuisautomaat)', groep: 'Stopcontacten en schakelaars', w: 40, out: 38, center: 23, wall: false, profiel: 'licht',
      draw: () => wide(T(23, 3.6, 't', { anchor: 'middle', size: 11 })),
    },
    bewegingsmelder: {
      naam: 'Bewegingsmelder', groep: 'Stopcontacten en schakelaars', w: 36, out: 34, center: 21, wall: true, profiel: 'licht',
      draw: () => boxText('PIR'),
    },
    lichtpunt: {
      naam: 'Lichtpunt', groep: 'Verlichting', w: 30, out: 15, center: 15, wall: false, profiel: 'licht',
      def: { type: 'plafond', aantal: 1 },
      fields: [
        { k: 'type', l: 'Type', t: 'select', o: ['plafond', 'wand', 'TL', 'spot', 'LED', 'noodverlichting centraal', 'noodverlichting decentraal'] },
        { k: 'aantal', l: 'Aantal lampen', t: 'number', min: 1, max: 50 },
      ],
      dims(p) { return { TL: { w: 40, out: 36, center: 22 }, spot: { w: 30, out: 27, center: 20 }, LED: { w: 28, out: 22, center: 15 }, 'noodverlichting decentraal': { w: 30, out: 26, center: 15 } }[p.type] || null; },
      draw(p) {
        const cross = [L(7, -8, 23, 8), L(7, 8, 23, -8)];
        let a, tx = 26;
        switch (p.type) {
          case 'TL': a = [L(0, 0, 8, 0), L(8, 0, 36, 0, { w: 2.2 }), L(8, -5.5, 8, 5.5, { w: 2.2 }), L(36, -5.5, 36, 5.5, { w: 2.2 })]; tx = 22; break;
          case 'spot': a = [L(0, 0, 9.5, 0), P('M13.25,-8.04 A10.5,10.5 0 0 0 13.25,8.04'), C(20, 0, 7), L(15.05, -4.95, 24.95, 4.95), L(15.05, 4.95, 24.95, -4.95)]; tx = 29; break;
          case 'LED': a = [L(0, 0, 12, 0), P('M12,-6.5 L22,0 L12,6.5 Z', FILL), L(22, -6.5, 22, 6.5)]; break;
          case 'noodverlichting centraal': a = [L(0, 0, 15, 0), ...cross, C(15, 0, 4.6, FILL)]; break;
          case 'noodverlichting decentraal': a = [L(0, 0, 4, 0), R(4, -11, 22, 22), ...cross, C(15, 0, 4.6, FILL)]; tx = 28; break;
          default:
            a = [L(0, 0, 15, 0), ...cross];
            if (p.type === 'wand') a.push(L(4, -9, 4, 9, { w: 2 }));
        }
        if (p.aantal > 1) a.push(T(tx, -11.5, '×' + p.aantal, { size: 8.5, bold: 1, anchor: p.type === 'TL' ? 'middle' : 'start' }));
        return a;
      },
      variant: (p) => ({ wand: 'Wandlamp', TL: 'TL-verlichting', spot: 'Spot', LED: 'LED', 'noodverlichting centraal': 'Noodverlichting (centraal)', 'noodverlichting decentraal': 'Noodverlichting (decentraal)' }[p.type] || 'Lichtpunt'),
    },
    /* De toestellen volgen de gangbare symbolen op Belgische schema's (zoals in Trikker). */
    kookplaat: {
      naam: 'Fornuis / kookplaat', profiel: 'kook',
      draw: () => box(C(15, -6, 3.2, FILL), C(27, -6, 3.2, FILL), C(27, 6, 3.2, FILL)),
    },
    oven: { naam: 'Oven', draw: () => box(L(8, -7, 34, -7), C(21, 5, 3.2, FILL)) },
    microgolf: {
      naam: 'Microgolfoven',
      draw: () => box(...[-7.5, 0, 7.5].map((y) => P(`M13,${y} Q15,${y - 4.5} 17,${y} Q19,${y + 4.5} 21,${y} Q23,${y - 4.5} 25,${y} Q27,${y + 4.5} 29,${y}`, { w: 1 }))),
    },
    koelkast: { naam: 'Koelkast', draw: () => box(...star(21, 0, 5.5)) },
    vaatwasser: { naam: 'Vaatwasmachine', draw: () => box(L(8, -13, 34, 13, { w: 1 }), L(8, 13, 34, -13, { w: 1 }), C(21, 0, 8.5, { fill: '#fff' })) },
    diepvries: { naam: 'Diepvriezer', draw: () => box(...star(14, 0, 3.4), ...star(21, 0, 3.4), ...star(28, 0, 3.4)) },
    wasmachine: { naam: 'Wasmachine', draw: () => box(C(21, 0, 8.5), C(21, 0, 3.4, FILL)) },
    droogkast: { naam: 'Droogkast', draw: () => box(C(16.5, -5, 4.2), C(25.5, -5, 4.2), C(21, 6, 3.2, FILL)) },
    dampkap: { naam: 'Dampkap', draw: () => box(C(16.2, 0, 4.6), C(25.8, 0, 4.6)) },
    boiler: {
      naam: 'Boiler', w: 36, out: 33, center: 21,
      draw: () => [L(0, 0, 9, 0), C(21, 0, 12), L(10.1, -5, 31.9, -5, { w: 1 }), L(9, 0, 33, 0, { w: 1 }), L(10.1, 5, 31.9, 5, { w: 1 })],
    },
    verwarming: {
      naam: 'Elektrische verwarming', w: 40, out: 38, center: 23,
      draw: () => [L(0, 0, 8, 0), R(8, -9, 30, 18), ...[13, 18, 23, 28, 33].map((x) => L(x, -9, x, 9, { w: 1 }))],
    },
    warmtepomp: { naam: 'Warmtepomp', draw: () => boxText('WP') },
    airco: { naam: 'Airco', draw: () => boxText('AC') },
    ventilator: {
      naam: 'Ventilator', wall: false, profiel: 'licht',
      draw: () => box(C(16.2, 0, 4.6), C(25.8, 0, 4.6)),
    },
    motor: {
      naam: 'Motor', w: 36, out: 33, center: 21,
      draw: () => [L(0, 0, 9, 0), C(21, 0, 12), T(21, 4.2, 'M', { anchor: 'middle', size: 12, bold: 1 })],
    },
    pomp: {
      naam: 'Pomp', w: 36, out: 33, center: 21,
      draw: () => [L(0, 0, 9, 0), C(21, 0, 12), P('M15.5,-9 L31.5,0 L15.5,9 Z', FILL)],
    },
    ventiel: {
      naam: 'Ventiel (gemotoriseerd)', w: 36, out: 32, center: 21,
      draw: () => [L(0, 0, 10, 0), P('M10,-6.5 L10,6.5 L32,-6.5 L32,6.5 Z'), L(21, 0, 21, -7), C(21, -12.5, 5.5), T(21, -9.9, 'M', { anchor: 'middle', size: 7, bold: 1 })],
    },
    laadpaal: {
      naam: 'Laadpaal (EV)',
      /* autootje met een stekker */
      draw: () => box(
        P('M12.5,5 L12.5,0.5 Q12.5,-2 14.5,-2.5 L16,-6.5 Q16.5,-8 18,-8 L24,-8 Q25.5,-8 26,-6.5 L27.5,-2.5 Q29.5,-2 29.5,0.5 L29.5,5 Z', { w: 1.1 }),
        L(16.3,-2.5, 25.7,-2.5, { w: 0.9 }),
        R(13.5, 5, 3, 2.6, FILL), R(25.5, 5, 3, 2.6, FILL),
        C(15.4, 1.6, 1.1, FILL), C(26.6, 1.6, 1.1, FILL),
        L(29.5, -10, 29.5, -8, { w: 0.9 }), L(31.5, -10, 31.5, -8, { w: 0.9 }), P('M28.5,-8 L32.5,-8 L32.5,-6.5 Q32.5,-5 30.5,-5 Q28.5,-5 28.5,-6.5 Z', FILL), P('M30.5,-5 L30.5,-3.5 Q30.5,-2.5 29.5,-2', { w: 0.9 })
      ),
    },
    detector: {
      naam: 'Detector (rook, CO, …)', wall: false, profiel: 'licht',
      def: { tekst: '' },
      fields: [{ k: 'tekst', l: 'Tekst in het kader (optioneel, max. 4)', t: 'text', max: 4 }],
      draw: (p) => (p.tekst ? boxText(String(p.tekst).slice(0, 4)) : box()),
      variant: (p) => 'Detector' + (p.tekst ? ' "' + String(p.tekst).slice(0, 4) + '"' : ''),
    },
    omvormer: {
      naam: 'Omvormer (zonnepanelen)',
      draw: () => box(L(8, 13, 34, -13, { w: 1 }), T(14.5, -3, '=', { anchor: 'middle', size: 10, bold: 1 }), T(27.5, 9.5, '~', { anchor: 'middle', size: 11, bold: 1 })),
    },
    batterij: {
      naam: 'Thuisbatterij',
      draw: () => box(L(15, -7, 15, 7), L(19, -3.5, 19, 3.5, { w: 2 }), L(23, -7, 23, 7), L(27, -3.5, 27, 3.5, { w: 2 })),
    },
    transformator: {
      naam: 'Transformator (bel)', w: 34, out: 32, center: 20, profiel: 'licht',
      draw: () => [L(0, 0, 8, 0), C(15, 0, 7), C(25, 0, 7)],
    },
    bel: {
      naam: 'Bel / zoemer', w: 24, out: 20, center: 14, wall: true, profiel: 'licht',
      draw: () => [L(0, 0, 10, 0), L(10, -10, 10, 10), P('M10,-10 A10,10 0 0 1 10,10')],
    },
    deurslot: {
      naam: 'Deurslot (elektrisch)', w: 38, out: 34, center: 21, profiel: 'licht',
      draw: () => [L(0, 0, 8, 0), P('M8,-9 L28,-9 L34,9 L8,9 Z'), P('M12.5,4 Q12.5,-4 16.5,-4 Q20.5,-4 20.5,4 Q20.5,-4 24.5,-4 Q28.5,-4 28.5,4', { w: 1 })],
    },
    thermostaat: { naam: 'Thermostaat', wall: true, profiel: 'licht', draw: () => boxText('t°') },
    aansluitpunt: {
      naam: 'Vast aansluitpunt', w: 22, out: 18, center: 14, wall: true,
      draw: () => [L(0, 0, 10, 0), R(10, -4, 8, 8, FILL)],
    },
    aftakdoos: {
      naam: 'Aftakdoos', w: 22, out: 20, center: 15, wall: false,
      draw: () => [L(0, 0, 10, 0), C(15, 0, 5), C(15, 0, 1.6, FILL)],
    },
    toestel: {
      naam: 'Overig toestel',
      def: { tekst: '' },
      fields: [{ k: 'tekst', l: 'Tekst in het kader (optioneel, max. 4)', t: 'text', max: 4 }],
      draw: (p) => (p.tekst ? boxText(String(p.tekst).slice(0, 4)) : box()),
      variant: (p) => (p.tekst ? 'Toestel "' + String(p.tekst).slice(0, 4) + '"' : 'Overig toestel'),
    },
  };
  Object.keys(LOADS).forEach((k) => {
    const s = LOADS[k];
    if (!s.groep) s.groep = 'Toestellen';
    if (s.w == null) { s.w = 36; s.out = 34; s.center = 21; }
    if (s.wall == null) s.wall = true;
    if (!s.profiel) s.profiel = 'stop';
    s.def = Object.assign({ ruimte: '', notitie: '' }, s.def);
    s.fields = [{ k: 'ruimte', l: 'Ruimte / plaats', t: 'text', ph: 'bv. Keuken' }, { k: 'notitie', l: 'Beschrijving (optioneel)', t: 'text', ph: 'bv. boven aanrecht' }].concat(s.fields || []);
  });
  EDS.LOADS = LOADS;

  /* Symbool van een verbruiker: { prims, w, out, center, wall } */
  EDS.loadSymbol = function (kind, props) {
    const s = LOADS[kind];
    if (!s) return { prims: boxText('?'), w: 36, out: 34, center: 21, wall: true };
    const p = props || s.def;
    const d = (s.dims && s.dims(p)) || s;
    const wall = kind === 'lichtpunt' ? p.type === 'wand' : s.wall;
    return { prims: s.draw(p), w: d.w, out: d.out, center: d.center, wall };
  };
  EDS.loadName = function (kind, props) {
    const s = LOADS[kind];
    if (!s) return kind;
    return s.variant ? s.variant(props || s.def) : s.naam;
  };

  /* ---------- beveiligingen (in het bord, op de lijn) ---------- */
  const DEV_W = (EDS.DEV_W = 92);
  function poles(n) {
    const out = [], x0 = 15 - ((n - 1) * 4) / 2;
    for (let i = 0; i < n; i++) out.push(L(x0 + i * 4 - 2.5, 5, x0 + i * 4 + 2.5, -5, { w: 1 }));
    return out;
  }
  const BLADE = [L(0, 0, 34, 0), L(34, 0, 56, -13), L(58, 0, DEV_W, 0)];
  const FLAG = P('M46.9,-7.6 L52.1,-10.7 L49.5,-15 L44.4,-11.9 Z', FILL);
  const TOROID = E(74, 0, 4.5, 9.5);
  EDS.protSymbol = function (kind, p) {
    p = p || {};
    const n = Math.max(1, Math.min(4, +p.polen || 2));
    switch (kind) {
      case 'zekering': return [L(0, 0, 34, 0), R(34, -5.5, 24, 11), L(34, 0, 58, 0, { w: 1 }), L(58, 0, DEV_W, 0), ...poles(n)];
      case 'differentieel': return [...BLADE, TOROID, ...poles(n)];
      case 'diffautomaat': return [...BLADE, FLAG, TOROID, ...poles(n)];
      case 'scheider': return [...BLADE, L(58, -4.5, 58, 4.5), ...poles(n)];
      default: return [...BLADE, FLAG, ...poles(n)];
    }
  };

  /* ---------- losse symbolen voor het situatieschema ---------- */
  EDS.PLAN_EXTRA = {
    bord: { naam: 'Verdeelbord', w: 14, center: 7, wall: true, draw: () => [R(0, -22, 14, 44), P('M0,-22 L14,-22 L14,22 Z', FILL)] },
    teller: { naam: 'Teller (kWh)', w: 30, center: 15, wall: true, draw: () => [R(2, -13, 24, 26), T(14, 3.3, 'kWh', { anchor: 'middle', size: 8.5, bold: 1 })] },
    aarding: { naam: 'Aardingsonderbreker', w: 26, center: 12, wall: true, draw: () => [L(2, 0, 12, 0), L(12, -9, 12, 9), L(16, -6, 16, 6), L(20, -3, 20, 3)] },
  };
  EDS.planSymbol = function (kind, props) {
    const x = EDS.PLAN_EXTRA[kind];
    if (x) return { prims: x.draw(props || {}), w: x.w, center: x.center, wall: x.wall };
    return EDS.loadSymbol(kind, props);
  };
  EDS.planName = function (kind, props) {
    return EDS.PLAN_EXTRA[kind] ? EDS.PLAN_EXTRA[kind].naam : EDS.loadName(kind, props);
  };
})();
