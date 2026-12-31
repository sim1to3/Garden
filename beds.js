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

  const beds = () => Store.get().beds;
  const currentBed = () => beds().find(b => b.id === bedId) || beds()[0];
  const sizeOf = bed => ({ W: Math.min(bed.length, bed.width), H: Math.max(bed.length, bed.width) });
  const clamp = (v, max) => Math.max(0, Math.min(v, Math.max(0, max)));
  const catalogEntry = crop => Catalog.list.find(c => c.name === crop);

  function cropOf(name, plant) {
    if (plant && plant.catalog) return plant.catalog;
    const hit = Catalog.list.filter(c => name === c.name || name.startsWith(c.name + ' '))[0];
    return hit ? hit.name : name;
  }

  function choices() {
    const fits = p => p.art !== 'Bäume' && p.art !== 'Gehölze';
    const own = Store.get().plants.filter(fits).map(p => ({ name: p.name, crop: cropOf(p.name, p) }));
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

  function patchNode(item, fontSize, onopen) {
    const s = spacingOf(item.crop);
    const group = svg('g', { class: 'patch', tabindex: '0', role: 'button', 'aria-label': item.name });
    group.append(svg('rect', { x: item.x, y: item.y, width: item.w, height: item.h, rx: Math.min(4, item.w / 4) }));
    const cols = Math.max(1, Math.floor(item.w / (s ? s.plant : 30)));
    const rows = Math.max(1, Math.floor(item.h / (s ? s.row : 30)));
    if (cols * rows <= 600) {
      const radius = Math.max(0.6, Math.min(item.w / cols, item.h / rows) * 0.4);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        group.append(svg('circle', { cx: item.x + (c + 0.5) * item.w / cols, cy: item.y + (r + 0.5) * item.h / rows, r: radius }));
      }
    }
    const label = svg('text', { x: item.x + item.w / 2, y: item.y + item.h / 2, 'font-size': fontSize });
    label.textContent = item.name;
    group.append(label);
    group.onclick = e => { if (!moving) { e.stopPropagation(); onopen(); } };
    group.onkeydown = e => { if (e.key === 'Enter') onopen(); };
    return group;
  }

  /* Nächste freie Stelle, damit Flächen nicht übereinander liegen.
     Ist nirgends Platz, bleibt die angetippte Stelle. */
  function freeSpot(bed, item, x, y) {
    const { W, H } = sizeOf(bed);
    const wanted = { x: clamp(Math.round(x - item.w / 2), W - item.w), y: clamp(Math.round(y - item.h / 2), H - item.h) };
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
    items.forEach(item => root.append(patchNode(item, fontSize, () => { selected = item.id; go('patch'); })));
    pairs(items).forEach(({ a, b, kind }) => root.append(svg('line', {
      x1: a.x + a.w / 2, y1: a.y + a.h / 2 + fontSize, x2: b.x + b.w / 2, y2: b.y + b.h / 2 - fontSize, class: kind
    })));
    root.onclick = e => {
      const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse());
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
      Plants.select('Beet', beds().map(b => [b.id, b.name]), bed.id, v => { bedId = v; moving = false; render(); }),
      el('div', { className: 'filters' },
        button('Beet bearbeiten', () => editBed(bed), 'wide outline'),
        button('Neues Beet', () => editBed(), 'wide outline')),
      yearRow(),
      el('label', {}, 'Pflanze zum Setzen', picker),
      el('p', { className: 'small', textContent: moving ? 'Tippe auf die neue Stelle.' : `Tippe ins Beet, um zu setzen. Tippe auf eine Fläche für Details. ${H} × ${W} cm.` }),
      drawing(bed, items),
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
      button('Zurück', () => go('beds'), 'outline back'),
      el('h2', { textContent: item.name }),
      el('p', { textContent: s
        ? `Abstand: ${s.row} cm zwischen den Reihen, ${s.plant} cm in der Reihe (${Plants.sourceText(s.source)}). Platz für etwa ${count}.`
        : 'Abstand unbekannt.' }),
      family || need ? el('p', { className: 'muted', textContent: [family, need].filter(Boolean).join(' · ') }) : null,
      warning ? el('p', { className: 'bad-text', textContent: warning }) : null,
      stepper('Breite', 'w', W),
      stepper('Länge', 'h', H),
      button('Verschieben', () => { moving = true; go('beds'); }, 'wide'),
      button('Entfernen', () => {
        const copy = Object.assign({}, item);
        const id = bed.id;
        if (!updateBed(b => { b.items = b.items.filter(i => i.id !== copy.id); })) return;
        go('beds');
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
      go('beds');
    };
    const remove = () => {
      const bed = beds().find(b => b.id === draft.id);
      if (!Store.update(d => { d.beds = d.beds.filter(b => b.id !== bed.id); })) return;
      go('beds');
      showUndo(`„${bed.name}“ gelöscht`, () => Store.update(d => { d.beds.push(bed); }));
    };
    return [
      button(isNew ? 'Abbrechen' : 'Zurück', () => go('beds'), 'outline back'),
      field('Name', 'name'),
      field('Länge in cm', 'length', true),
      field('Breite in cm', 'width', true),
      isNew ? null : button('Beet löschen', remove, 'wide outline'),
      el('div', { className: 'sticky' }, isNew
        ? button('Beet speichern', save, 'primary')
        : button('Fertig', () => go('beds'), 'primary'))
    ];
  }

  return { plan, patch, bedForm };
})();
