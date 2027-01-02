'use strict';
/* Beetplan: Beete, Draufsicht, Platzieren, Nachbarn, Fruchtfolge, Nachkultur.
   Maße in cm. Die kürzere Seite liegt waagerecht. */
const Beds = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const NEAR = 30; // bis zu diesem Abstand gelten Flächen als Nachbarn
  let bedId = null;
  let year = new Date().getFullYear();
  let pick = '';      // gewählte Pflanze (Name)
  let selected = null; // id der geöffneten Fläche
  let moving = false;
  let draft = null;
  let ignoreClicks = 0; // nach dem Ziehen keinen Tipp auslösen
  const SNAP = 5;

  /* Eigene kleine Zeichnungen (24 x 24) */
  const SHAPES = {
    root: 'M9 9h6l-3 13zM12 9V3M12 7L8 3M12 7l4-4',
    leaf: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8',
    head: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16M12 20c-4-4-4-9-1-12M12 20c4-4 5-8 3-11',
    fruit: 'M12 7a7 7 0 1 0 0 14a7 7 0 0 0 0-14M12 7V3M8 5l4 2 4-2',
    long: 'M6 21c-3-3 1-7 6-12s7-8 9-6s-2 5-7 10s-5 11-8 8zM17 4l3-2',
    pod: 'M4 18C12 18 18 12 20 4C10 6 4 10 4 18zM9 14h.1M12 11h.1M15 8h.1',
    bulb: 'M12 8c10 5 9 13 0 13S2 13 12 8zM12 8V2M12 12v9',
    herb: 'M12 22V4M12 9L7 5M12 9l5-4M12 15l-5-4M12 15l5-4',
    flower: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6M12 9c-3-8 3-8 0 0M15 12c8-3 8 3 0 0M12 15c3 8-3 8 0 0M9 12c-8 3-8-3 0 0',
    berry: 'M12 21C3 15 4 7 12 8c8-1 9 7 0 13zM12 8V4M8 5l4 3 4-3M9 12h.1M14 12h.1M12 16h.1'
  };
  /* Form | Farbe | Pflanzen */
  const LOOKS = [
    ['fruit', '#E58B6B', 'Tomate'], ['fruit', '#E0705A', 'Paprika'], ['fruit', '#E3A04F', 'Kürbis'],
    ['long', '#9CCB7A', 'Gurke,Zucchini'], ['pod', '#B5D67E', 'Buschbohne,Stangenbohne,Zuckererbse'],
    ['root', '#EBA058', 'Möhre'], ['root', '#E3D3A0', 'Pastinake,Rettich,Sellerie'], ['root', '#E58A9B', 'Radieschen,Rote Bete'],
    ['bulb', '#D9B779', 'Zwiebel,Schalotte,Kartoffel'], ['bulb', '#D6D3C4', 'Knoblauch'], ['leaf', '#A9C9B0', 'Lauch'],
    ['head', '#C4DD8C', 'Pflücksalat,Eissalat,Feldsalat,Kohlrabi'], ['head', '#8FBFA3', 'Grünkohl,Brokkoli'],
    ['leaf', '#8FC98F', 'Spinat,Mangold,Fenchel'], ['herb', '#B9D9A0', 'Schnittlauch,Petersilie,Basilikum,Dill,Salbei,Zitronenmelisse,Oregano,Minze,Thymian'],
    ['berry', '#E57A78', 'Erdbeere,Himbeere,Johannisbeere,Holunder'],
    ['flower', '#E7C45E', 'Ringelblume,Sonnenblume'], ['flower', '#9DB7E8', 'Kornblume,Akelei,Aster,Lavendel,Krokus'],
    ['flower', '#E3A3C4', 'Dahlie,Echinacea,Pfingstrose,Fetthenne']
  ];
  function lookOf(crop) {
    const hit = LOOKS.find(l => l[2].split(',').includes(crop));
    return hit ? { shape: hit[0], color: hit[1] } : { shape: 'leaf', color: '#C9DDA8' };
  }

  const beds = () => Store.get().beds;
  const currentBed = () => beds().find(b => b.id === bedId) || beds()[0];
  const sizeOf = bed => ({ W: Math.min(bed.length, bed.width), H: Math.max(bed.length, bed.width) });
  const clamp = (v, max) => Math.max(0, Math.min(v, Math.max(0, max)));
  const catalogEntry = crop => Catalog.list.find(c => c.name === crop);

  const cropOf = plant => (Catalog.match(plant) || {}).name || plant.name;

  function choices() {
    const fits = p => p.art !== 'Bäume' && p.art !== 'Gehölze';
    const own = Store.get().plants.filter(fits).map(p => ({ name: p.name, crop: cropOf(p) }));
    const catalog = Catalog.list.filter(fits).map(c => ({ name: c.name, crop: c.name }));
    return { own, catalog };
  }

  function svg(tag, attributes = {}, ...children) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attributes).forEach(([k, v]) => node.setAttribute(k, v));
    node.append(...children);
    return node;
  }

  function updateBed(change) {
    const id = currentBed().id;
    return Store.update(d => change(d.beds.find(b => b.id === id)));
  }

  const near = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h), 0) <= NEAR;
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  function pairs(items) {
    const found = [];
    items.forEach((a, i) => items.slice(i + 1).forEach(b => {
      const kind = a.crop !== b.crop && near(a, b) && BedData.relation(a.crop, b.crop);
      if (kind) found.push({ a, b, kind });
    }));
    return found;
  }

  /* Gleiche Pflanzenfamilie an derselben Stelle in den 3 Jahren davor */
  function rotation(bed, item) {
    const family = BedData.familyOf(item.crop);
    if (!family) return null;
    const earlier = bed.items
      .filter(o => o.year < item.year && o.year >= item.year - 3 && BedData.familyOf(o.crop) === family && overlaps(o, item))
      .sort((a, b) => b.year - a.year)[0];
    return earlier ? `${item.name}: ${earlier.year} stand hier schon ${earlier.name} (${family}).` : null;
  }

  function followUps(item) {
    const own = catalogEntry(item.crop);
    const harvest = own && own.tasks.find(t => t.kind === 'E');
    if (!harvest) return { text: 'Kein Erntetermin bekannt.', list: [] };
    const end = harvest.to;
    const list = Catalog.list.filter(c =>
      c.art === 'Gemüse' && c.name !== item.crop &&
      BedData.familyOf(c.name) !== BedData.familyOf(item.crop) &&
      c.tasks.some(t => (t.kind === 'A' || t.kind === 'P') && t.from <= end + 1 && t.to >= end));
    return {
      text: list.length ? `Nach der Ernte (bis ${Plants.MONTHS[end - 1]}) passen:` : 'Für danach ist nichts Passendes im Katalog.',
      list
    };
  }

  function spacingOf(crop) {
    const c = catalogEntry(crop);
    return c && c.spacing;
  }

  function patchNode(item, fontSize, onopen, warning) {
    const s = spacingOf(item.crop);
    const { shape, color } = lookOf(item.crop);
    const group = svg('g', { class: warning ? 'patch warn' : 'patch', tabindex: '0', role: 'button', 'aria-label': warning ? `${item.name}, Fruchtfolge beachten` : item.name });
    const rx = Math.min(4, item.w / 4);
    group.append(svg('rect', { class: 'area', x: item.x, y: item.y, width: item.w, height: item.h, rx, fill: color, stroke: color }));
    const cols = Math.max(1, Math.floor(item.w / (s ? s.plant : 30)));
    const rows = Math.max(1, Math.floor(item.h / (s ? s.row : 30)));
    if (cols * rows <= 600) {
      const radius = Math.max(0.6, Math.min(item.w / cols, item.h / rows) * 0.4);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        group.append(svg('circle', { class: 'dot-plant', stroke: color, cx: item.x + (c + 0.5) * item.w / cols, cy: item.y + (r + 0.5) * item.h / rows, r: radius }));
      }
    }
    /* Symbol über dem Namen; bei flachen Feldern daneben. */
    const size = Math.min(fontSize * 1.9, item.w, item.h * 0.85);
    const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    const stacked = item.h >= size + fontSize * 1.4;
    const iconX = stacked ? cx - size / 2 : item.x + 1;
    const iconY = stacked ? cy - (size + fontSize * 1.2) / 2 : cy - size / 2;
    group.append(svg('circle', { class: 'icon-back', cx: iconX + size / 2, cy: iconY + size / 2, r: size / 2 }));
    group.append(svg('svg', { x: iconX + size * 0.12, y: iconY + size * 0.12, width: size * 0.76, height: size * 0.76, viewBox: '0 0 24 24' },
      svg('path', { class: 'glyph', d: SHAPES[shape], stroke: color })));
    const label = svg('text', { x: cx, y: stacked ? iconY + size + fontSize * 0.7 : cy, 'font-size': fontSize });
    label.textContent = item.name;
    group.append(label);
    if (warning) {
      const r = Math.min(fontSize * 0.8, item.h / 2, item.w / 2);
      const mark = svg('text', { class: 'mark', x: item.x + item.w - r, y: item.y + r, 'font-size': r * 1.4 });
      mark.textContent = '!';
      group.append(svg('circle', { class: 'mark-back', cx: item.x + item.w - r, cy: item.y + r, r }), mark);
    }
    group.onclick = e => {
      if (moving) return;
      e.stopPropagation();
      if (Date.now() > ignoreClicks) onopen();
    };
    group.onkeydown = e => { if (e.key === 'Enter') onopen(); };
    return group;
  }

  const pointIn = (root, e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse());

  /* Ziehen: mit dem Finger kurz halten, dann ziehen (so bleibt Scrollen möglich). Mit der Maus sofort. */
  function makeDraggable(root, group, bed, item) {
    group.onpointerdown = down => {
      if (moving || !down.isPrimary || down.button > 0) return;
      const start = pointIn(root, down);
      let active = false;
      let delta = null;
      const activate = () => { active = true; root.dragging = true; group.classList.add('lifted'); root.append(group); };
      const timer = down.pointerType === 'mouse' ? null : setTimeout(activate, 250);
      const move = e => {
        if (e.pointerId !== down.pointerId) return;
        const far = Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 8;
        if (!active) {
          if (!far) return;
          if (timer) { end(); return; } // Wischen: die Seite scrollt
          activate();
        }
        const now = pointIn(root, e);
        const { W, H } = sizeOf(bed);
        const snap = v => Math.round(v / SNAP) * SNAP;
        delta = {
          x: clamp(snap(item.x + now.x - start.x), W - item.w) - item.x,
          y: clamp(snap(item.y + now.y - start.y), H - item.h) - item.y
        };
        root.querySelectorAll('line.gut, line.schlecht').forEach(l => l.remove());
        group.setAttribute('transform', `translate(${delta.x} ${delta.y})`);
      };
      const end = e => {
        if (e && e.pointerId !== down.pointerId) return;
        clearTimeout(timer);
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end);
        if (!active) return;
        root.dragging = false;
        ignoreClicks = Date.now() + 400;
        if (delta && (!e || e.type !== 'pointercancel')) {
          updateBed(b => {
            const x = b.items.find(i => i.id === item.id);
            Object.assign(x, freeSpot(b, x, item.x + delta.x + x.w / 2, item.y + delta.y + x.h / 2));
          });
        }
        setTimeout(render, 0);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    };
  }

  /* Nächste freie Stelle, damit Flächen nicht übereinander liegen.
     Ist nirgends Platz, bleibt die angetippte Stelle. */
  function freeSpot(bed, item, x, y) {
    const { W, H } = sizeOf(bed);
    const snap = v => Math.round(v / SNAP) * SNAP;
    const wanted = { x: clamp(snap(x - item.w / 2), W - item.w), y: clamp(snap(y - item.h / 2), H - item.h) };
    const others = bed.items.filter(o => o.year === item.year && o.id !== item.id);
    const steps = (max, around) => [around, 0, Math.max(0, max),
      ...others.flatMap(o => max === W - item.w ? [o.x - item.w, o.x + o.w] : [o.y - item.h, o.y + o.h])]
      .filter(v => v >= 0 && v <= Math.max(0, max));
    const free = [];
    steps(W - item.w, wanted.x).forEach(px => steps(H - item.h, wanted.y).forEach(py => {
      const spot = { x: px, y: py, w: item.w, h: item.h };
      if (!others.some(o => overlaps(spot, o))) free.push(spot);
    }));
    const distance = s => Math.hypot(s.x - wanted.x, s.y - wanted.y);
    free.sort((a, b) => distance(a) - distance(b));
    return free[0] ? { x: free[0].x, y: free[0].y } : wanted;
  }

  function place(bed, x, y) {
    const { W, H } = sizeOf(bed);
    if (moving) {
      updateBed(b => {
        const item = b.items.find(i => i.id === selected);
        Object.assign(item, freeSpot(b, item, x, y));
      });
      moving = false;
      render();
      return;
    }
    const all = choices();
    const choice = [...all.own, ...all.catalog].find(c => c.name === pick);
    if (!choice) { alert('Wähle zuerst oben eine Pflanze.'); return; }
    const s = spacingOf(choice.crop) || { row: 30, plant: 30 };
    /* Dicht gesäte Kulturen als Reihe quer übers Beet, große einzeln. */
    const w = Math.min(W, s.plant <= 15 ? W : s.plant);
    const h = Math.min(H, Math.max(10, s.row));
    updateBed(b => {
      const item = { id: Store.newId(), year, name: choice.name, crop: choice.crop, w, h };
      b.items.push(Object.assign(item, freeSpot(b, item, x, y)));
    });
    render();
  }

  function drawing(bed, items) {
    const { W, H } = sizeOf(bed);
    const fontSize = Math.max(W, 60) / 24;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bed', role: 'group', 'aria-label': `Draufsicht ${bed.name}` });
    root.append(svg('rect', { x: 0, y: 0, width: W, height: H, class: 'soil' }));
    for (let x = 10; x < W; x += 10) root.append(svg('line', { class: x % 50 ? 'grid-line' : 'grid-line strong', x1: x, y1: 0, x2: x, y2: H }));
    for (let y = 10; y < H; y += 10) root.append(svg('line', { class: y % 50 ? 'grid-line' : 'grid-line strong', x1: 0, y1: y, x2: W, y2: y }));
    items.forEach(item => {
      const node = patchNode(item, fontSize, () => { selected = item.id; go('patch'); }, !!rotation(bed, item));
      makeDraggable(root, node, bed, item);
      root.append(node);
    });
    pairs(items).forEach(({ a, b, kind }) => {
      const ax = a.x + a.w / 2, ay = a.y + a.h / 2, dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
      root.append(svg('line', { x1: ax + dx * 0.3, y1: ay + dy * 0.3, x2: ax + dx * 0.7, y2: ay + dy * 0.7, class: kind }));
    });
    root.addEventListener('touchmove', e => { if (root.dragging) e.preventDefault(); }, { passive: false });
    root.addEventListener('contextmenu', e => e.preventDefault());
    root.onclick = e => {
      if (Date.now() < ignoreClicks) return;
      const point = pointIn(root, e);
      place(bed, point.x, point.y);
    };
    return root;
  }

  function editBed(bed) {
    draft = bed
      ? { id: bed.id, name: bed.name, length: bed.length, width: bed.width }
      : { id: null, name: beds().length ? '' : 'Hochbeet', length: beds().length ? '' : 232, width: beds().length ? '' : 80 };
    go('bed');
  }

  function yearRow() {
    const previous = button('‹', () => { year--; moving = false; render(); }, 'outline');
    previous.setAttribute('aria-label', 'Voriges Jahr');
    const next = button('›', () => { year++; moving = false; render(); }, 'outline');
    next.setAttribute('aria-label', 'Nächstes Jahr');
    return el('div', { className: 'between year-row' }, previous, el('strong', { textContent: `Jahr ${year}` }), next);
  }

  function plan() {
    const bed = currentBed();
    if (!bed) return [
      el('p', { className: 'muted', textContent: 'Noch kein Beet angelegt.' }),
      button('Erstes Beet anlegen', () => editBed(), 'primary')
    ];
    bedId = bed.id;
    const items = bed.items.filter(i => i.year === year);
    const all = choices();
    if (![...all.own, ...all.catalog].some(c => c.name === pick)) pick = '';
    const picker = el('select', { onchange: () => { pick = picker.value; moving = false; } },
      el('option', { value: '', textContent: 'Bitte wählen' }));
    for (const [label, list] of [['Meine Pflanzen', all.own], ['Katalog', all.catalog]]) {
      if (list.length) picker.append(el('optgroup', { label },
        ...list.map(c => el('option', { value: c.name, textContent: c.name }))));
    }
    picker.value = pick;
    const relations = pairs(items);
    const warnings = items.map(i => rotation(bed, i)).filter(Boolean);
    const { W, H } = sizeOf(bed);
    return [
      button('Übersicht', () => go('beds'), 'outline back'),
      Plants.select('Beet', beds().map(b => [b.id, b.name]), bed.id, v => { bedId = v; moving = false; render(); }),
      el('div', { className: 'filters' },
        button('Beet bearbeiten', () => editBed(bed), 'wide outline'),
        button('Neues Beet', () => editBed(), 'wide outline')),
      yearRow(),
      el('label', {}, 'Pflanze zum Setzen', picker),
      el('p', { className: 'small', textContent: moving ? 'Tippe auf die neue Stelle.' : `Tippe ins Beet, um zu setzen. Tippe auf ein Feld für Details. Zum Ziehen kurz halten. ${H} × ${W} cm, Raster 10 cm.` }),
      drawing(bed, items),
      warnings.length ? el('p', { className: 'bad-text', textContent: '! = Fruchtfolge beachten (siehe unten)' }) : null,
      el('h2', { textContent: 'Nachbarn' }),
      ...(relations.length
        ? relations.map(r => el('p', { className: r.kind === 'schlecht' ? 'bad-text' : '', textContent:
          `${r.a.name} und ${r.b.name}: ${r.kind}e Nachbarn (${r.kind === 'gut' ? 'durchgezogene' : 'gestrichelte'} Linie)` }))
        : [el('p', { className: 'muted', textContent: 'Noch keine bekannten Nachbarschaften.' })]),
      el('p', { className: 'small', textContent: 'Nach BUND. Erfahrungswerte, wissenschaftlich wenig belegt.' }),
      el('h2', { textContent: 'Fruchtfolge' }),
      ...(warnings.length
        ? warnings.map(text => el('p', { className: 'bad-text', textContent: text }))
        : [el('p', { className: 'muted', textContent: bed.items.some(i => i.year < year) ? 'Keine Konflikte mit früheren Jahren.' : 'Noch keine früheren Jahre eingetragen.' })])
    ];
  }

  function patch() {
    const bed = currentBed();
    const item = bed && bed.items.find(i => i.id === selected);
    if (!item) return plan();
    const { W, H } = sizeOf(bed);
    const s = spacingOf(item.crop);
    const count = s ? Math.max(1, Math.floor(item.w / s.plant)) * Math.max(1, Math.floor(item.h / s.row)) : null;
    const resize = (key, delta, max) => {
      updateBed(b => {
        const x = b.items.find(i => i.id === item.id);
        x[key] = Math.max(Math.min(10, max), Math.min(max, x[key] + delta));
        x.x = clamp(x.x, W - x.w);
        x.y = clamp(x.y, H - x.h);
      });
      render();
    };
    const stepper = (label, key, max) => el('div', { className: 'between card' },
      el('span', { textContent: `${label}: ${item[key]} cm` }),
      el('span', { className: 'between' },
        Object.assign(button('−', () => resize(key, -10, max)), { ariaLabel: `${label} kleiner` }),
        Object.assign(button('+', () => resize(key, 10, max)), { ariaLabel: `${label} größer` })));
    const after = followUps(item);
    const warning = rotation(bed, item);
    const need = BedData.needOf(item.crop);
    const family = BedData.familyOf(item.crop);
    return [
      button('Zurück', () => go('bedplan'), 'outline back'),
      el('h2', { textContent: item.name }),
      el('p', { textContent: s
        ? `Abstand: ${s.row} cm zwischen den Reihen, ${s.plant} cm in der Reihe (${Plants.sourceText(s.source)}). Platz für etwa ${count}.`
        : 'Abstand unbekannt.' }),
      family || need ? el('p', { className: 'muted', textContent: [family, need].filter(Boolean).join(' · ') }) : null,
      warning ? el('p', { className: 'bad-text', textContent: warning }) : null,
      stepper('Breite', 'w', W),
      stepper('Länge', 'h', H),
      button('Duplizieren', () => {
        const copy = Object.assign({}, item, { id: Store.newId() });
        const id = bed.id;
        const trial = Object.assign({}, copy, freeSpot(bed, copy, item.x + item.w / 2, item.y + item.h * 1.5));
        const fits = !bed.items.some(o => o.year === trial.year && overlaps(trial, o));
        if (!fits) { alert('Im Beet ist kein freier Platz in dieser Größe.'); return; }
        if (!updateBed(b => { b.items.push(trial); })) return;
        go('bedplan');
        showUndo(`${copy.name} dupliziert`, () => Store.update(d => {
          const b = d.beds.find(b => b.id === id);
          b.items = b.items.filter(i => i.id !== copy.id);
        }));
      }, 'wide'),
      button('Verschieben', () => { moving = true; go('bedplan'); }, 'wide'),
      button('Entfernen', () => {
        const copy = Object.assign({}, item);
        const id = bed.id;
        if (!updateBed(b => { b.items = b.items.filter(i => i.id !== copy.id); })) return;
        go('bedplan');
        showUndo(`${copy.name} entfernt`, () => Store.update(d => { d.beds.find(b => b.id === id).items.push(copy); }));
      }, 'wide outline'),
      el('h2', { textContent: 'Nachkultur' }),
      el('p', { textContent: after.text }),
      after.list.length ? el('p', { textContent: after.list.map(c => c.name).join(', ') }) : null,
      el('p', { className: 'small', textContent: 'Richtwerte aus den Katalogterminen. Bei 300 m eher früh säen oder vorziehen.' })
    ];
  }

  function bedForm() {
    if (!draft) return plan();
    const isNew = !draft.id;
    const valid = () => draft.name && [draft.length, draft.width].every(n => n >= 20 && n <= 2000);
    /* Vorhandene Beete: gültige Änderungen werden sofort gespeichert. */
    const changed = () => {
      if (isNew || !valid()) return;
      Store.update(d => {
        const b = d.beds.find(x => x.id === draft.id);
        Object.assign(b, { name: draft.name, length: draft.length, width: draft.width });
        const { W, H } = sizeOf(b);
        b.items.forEach(i => {
          i.w = Math.min(i.w, W);
          i.h = Math.min(i.h, H);
          i.x = clamp(i.x, W - i.w);
          i.y = clamp(i.y, H - i.h);
        });
      });
    };
    const field = (label, key, number) => {
      const input = el('input', { type: 'text', value: draft[key], maxLength: 40, inputMode: number ? 'numeric' : 'text' });
      input.oninput = () => { draft[key] = number ? Math.round(Number(input.value.replace(',', '.'))) : input.value.trim(); };
      input.onchange = changed;
      return el('label', {}, label, input);
    };
    const save = () => {
      if (!valid()) { alert('Bitte Name und Maße zwischen 20 und 2000 cm eintragen.'); return; }
      const bed = { id: Store.newId(), name: draft.name, length: draft.length, width: draft.width, items: [] };
      if (!Store.update(d => { d.beds.push(bed); })) return;
      bedId = bed.id;
      go('bedplan');
    };
    const remove = () => {
      const bed = beds().find(b => b.id === draft.id);
      if (!Store.update(d => { d.beds = d.beds.filter(b => b.id !== bed.id); })) return;
      go('beds');
      showUndo(`„${bed.name}“ gelöscht`, () => Store.update(d => { d.beds.push(bed); }));
    };
    return [
      button(isNew ? 'Abbrechen' : 'Zurück', () => go(isNew ? 'beds' : 'bedplan'), 'outline back'),
      field('Name', 'name'),
      field('Länge in cm', 'length', true),
      field('Breite in cm', 'width', true),
      isNew ? null : button('Beet löschen', remove, 'wide outline'),
      el('div', { className: 'sticky' }, isNew
        ? button('Beet speichern', save, 'primary')
        : button('Fertig', () => go('bedplan'), 'primary'))
    ];
  }

  /* ---------- Übersicht mit Gartenplan ---------- */
  /* Das Planbild liegt nur in den Daten auf dem Gerät, nie im App-Code. */
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Das Bild konnte nicht gelesen werden.'));
      const reader = new FileReader();
      reader.onerror = fail;
      reader.onload = () => {
        const image = new Image();
        image.onerror = fail;
        image.onload = () => {
          const scale = Math.min(1, 1700 / Math.max(image.width, image.height));
          const canvas = el('canvas', { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* Zoom und Ausschnitt des Plans (bleibt beim Neuzeichnen erhalten). */
  const zoom = { s: 1, x: 0, y: 0 };
  const MAX = 5;

  function planView(plan) {
    const image = el('img', { src: plan, alt: 'Gartenplan', draggable: false });
    const stage = el('div', { className: 'stage' }, image);
    const map = el('div', { className: 'map' }, stage);
    const apply = () => {
      zoom.s = Math.max(1, Math.min(MAX, zoom.s));
      const slack = (size, frame) => {
        const over = size * zoom.s - frame;
        return over > 0 ? over / 2 : 0;
      };
      const mx = slack(stage.offsetWidth, map.clientWidth), my = slack(stage.offsetHeight, map.clientHeight);
      zoom.x = Math.max(-mx, Math.min(mx, zoom.x));
      zoom.y = Math.max(-my, Math.min(my, zoom.y));
      stage.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`;
      stage.querySelectorAll('.marker').forEach(m => { m.style.transform = `translate(-50%, -50%) scale(${1 / zoom.s})`; });
    };
    /* Faktor um einen Punkt (gemessen ab Mitte des Ausschnitts) */
    const zoomAt = (factor, px, py) => {
      const next = Math.max(1, Math.min(MAX, zoom.s * factor));
      zoom.x = px - (px - zoom.x) * next / zoom.s;
      zoom.y = py - (py - zoom.y) * next / zoom.s;
      zoom.s = next;
      apply();
    };
    const fit = () => {
      map.style.height = `${Math.max(260, view.clientHeight - 56)}px`;
      const ratio = image.naturalWidth / image.naturalHeight;
      const width = Math.min(map.clientWidth, map.clientHeight * ratio);
      stage.style.width = `${width}px`;
      stage.style.height = `${width / ratio}px`;
      apply();
    };
    image.onload = fit;

    const centred = touch => {
      const box = map.getBoundingClientRect();
      return { x: touch.clientX - box.left - box.width / 2, y: touch.clientY - box.top - box.height / 2 };
    };
    let last = null;
    const read = touches => {
      const a = centred(touches[0]);
      if (touches.length < 2) return { n: 1, x: a.x, y: a.y };
      const b = centred(touches[1]);
      return { n: 2, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const restart = e => {
      const onMarker = e.touches.length === 1 && e.target.closest('.marker');
      last = e.touches.length && !onMarker ? read(e.touches) : null;
    };
    map.addEventListener('touchstart', restart, { passive: true });
    map.addEventListener('touchend', restart);
    map.addEventListener('touchcancel', restart);
    /* Ein Finger scrollt die Seite, solange nicht hineingezoomt ist. */
    map.addEventListener('touchmove', e => {
      if (!last || (e.touches.length < 2 && zoom.s === 1)) return;
      e.preventDefault();
      const now = read(e.touches);
      if (now.n === last.n) {
        zoom.x += now.x - last.x;
        zoom.y += now.y - last.y;
        if (now.n === 2 && last.d) zoomAt(now.d / last.d, now.x, now.y);
        else apply();
      }
      last = now;
    }, { passive: false });

    const control = (text, label, action) => {
      const b = button(text, action);
      b.setAttribute('aria-label', label);
      return b;
    };
    map.append(el('div', { className: 'zoom' },
      control('+', 'Vergrößern', () => zoomAt(1.6, 0, 0)),
      control('−', 'Verkleinern', () => zoomAt(1 / 1.6, 0, 0))));
    return { map, stage };
  }

  const open = id => { bedId = id; moving = false; go('bedplan'); };
  const spotOf = (bed, index) => bed.spot || { x: 0.5, y: 0.2 + (index % 8) * 0.08 };

  function marker(map, bed, index) {
    const spot = spotOf(bed, index);
    const node = button(bed.name, null, 'marker');
    const show = p => { node.style.left = `${p.x * 100}%`; node.style.top = `${p.y * 100}%`; };
    show(spot);
    let dragged = false;
    node.onpointerdown = down => {
      if (!down.isPrimary || down.button > 0) return;
      dragged = false;
      let next = null;
      node.setPointerCapture(down.pointerId);
      node.onpointermove = e => {
        if (!dragged && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 8) return;
        dragged = true;
        const box = map.getBoundingClientRect();
        const limit = v => Math.max(0.03, Math.min(0.97, v));
        next = {
          x: limit(spot.x + (e.clientX - down.clientX) / box.width),
          y: limit(spot.y + (e.clientY - down.clientY) / box.height)
        };
        show(next);
      };
      node.onpointerup = node.onpointercancel = e => {
        node.onpointermove = node.onpointerup = node.onpointercancel = null;
        if (next && e.type === 'pointerup') Store.update(d => { d.beds.find(b => b.id === bed.id).spot = next; });
        if (next) setTimeout(render, 0);
      };
    };
    node.onclick = () => { if (!dragged) open(bed.id); dragged = false; };
    return node;
  }

  function overview() {
    const plan = Store.get().plan;
    const picker = el('input', { type: 'file', accept: 'image/*' });
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value = '';
      if (!file) return;
      try {
        const image = await readImage(file);
        if (Store.update(d => { d.plan = image; })) render();
      } catch (e) {
        alert(e.message);
      }
    };
    let map = null;
    if (plan) {
      const parts = planView(plan);
      map = parts.map;
      parts.stage.append(...beds().map((bed, i) => marker(parts.stage, bed, i)));
    }
    return [
      map,
      map && beds().length ? el('p', { className: 'small', textContent: 'Beet antippen oder ziehen. Mit zwei Fingern zoomen.' }) : null,
      ...beds().map(bed => el('button', { type: 'button', className: 'entry', onclick: () => open(bed.id) },
        el('span', { textContent: bed.name }), el('span', { className: 'small', textContent: `${bed.length} × ${bed.width} cm` }))),
      beds().length ? null : el('p', { className: 'muted', textContent: 'Noch kein Beet angelegt.' }),
      button('Neues Beet', () => editBed(), 'wide'),
      button(plan ? 'Plan ersetzen' : 'Gartenplan laden', () => picker.click(), 'wide outline'),
      plan ? button('Plan entfernen', () => {
        if (!Store.update(d => { delete d.plan; })) return;
        render();
        showUndo('Plan entfernt', () => Store.update(d => { d.plan = plan; }));
      }, 'wide outline') : null,
      picker
    ];
  }

  return { overview, plan, patch, bedForm };
})();
