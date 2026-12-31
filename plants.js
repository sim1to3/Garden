'use strict';
/* Pflanzen: Übersicht, Katalog, Formular. Nutzt el, button, showUndo, render, go aus app.js. */
const Plants = (() => {
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const ICONS = {
    insect: ['Insektenfreundlich', 'M12 7v12M12 9C9 4 3 5 4 10c1 3 5 3 8 1M12 9c3-5 9-4 8 1-1 3-5 3-8 1M10 4l2 3 2-3'],
    staude: ['Staude', 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5'],
    Gemüse: ['Gemüse', 'M4 20l5-11c2-3 8 3 5 5zM13 10l3-6M14 11l6-3'],
    Blumen: ['Blume', 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6M12 9c-3-8 3-8 0 0M15 12c8-3 8 3 0 0M12 15c3 8-3 8 0 0M9 12c-8 3-8-3 0 0'],
    Gehölze: ['Gehölz', 'M12 21v-7M12 14c-5 2-9-1-8-5 0-2 2-3 4-2 0-4 8-4 8 0 2-1 4 0 4 2 1 4-3 7-8 5'],
    Bäume: ['Baum', 'M12 22v-8M12 16a6 6 0 0 1-4-11a5 5 0 0 1 8 0a6 6 0 0 1-4 11'],
    Sonstiges: ['Sonstiges', 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8']
  };
  const filter = { art: 'Alle', place: 'Alle' };
  let draft = null;
  let isNew = false;

  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', ICONS[key][0]);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[key][1]);
    svg.append(path);
    return svg;
  }
  const iconKeys = p => [p.art, p.staude && 'staude', p.insect && 'insect'].filter(k => ICONS[k]);

  /* Der nächste offene Termin aus dem Kalender, ab dem laufenden Monat. */
  function nextTask(plant, date = new Date()) {
    for (let i = 0; i < 12; i++) {
      const m = (date.getMonth() + i) % 12 + 1;
      const y = date.getFullYear() + Math.floor((date.getMonth() + i) / 12);
      const t = plant.tasks.find(t => !t.hidden && Calendar.inRange(t, m) && !(t.done && t.done[Calendar.season(t, y, m)]));
      if (t) return `${MONTHS[m - 1]}: ${Catalog.KINDS[t.kind]}`;
    }
    return 'Keine Termine';
  }

  function select(label, options, value, onchange) {
    const node = el('select', { onchange: () => onchange(node.value) },
      ...options.map(([v, text]) => el('option', { value: v, textContent: text })));
    node.value = value;
    return el('label', {}, label, node);
  }

  /* ---------- Übersicht ---------- */
  function overview() {
    const { plants, places } = Store.get();
    if (filter.place !== 'Alle' && !places.some(p => p.id === filter.place)) filter.place = 'Alle';
    const shown = plants
      .filter(p => filter.art === 'Alle' || p.art === filter.art)
      .filter(p => filter.place === 'Alle' || p.placeId === filter.place)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const placeName = id => (places.find(p => p.id === id) || {}).name;
    const tiles = shown.map(p => el('button', { type: 'button', className: 'tile', onclick: () => edit(p) },
      el('span', { className: 'icons' }, ...iconKeys(p).map(icon)),
      el('span', {},
        el('span', { className: 'tile-name', textContent: p.name }),
        el('span', { className: 'small', textContent: nextTask(p) }),
        placeName(p.placeId) && el('span', { className: 'small', textContent: placeName(p.placeId) }))));
    const used = Object.keys(ICONS).filter(k => shown.some(p => iconKeys(p).includes(k)));
    return [
      el('div', { className: 'filters' },
        select('Art', ['Alle', ...Catalog.ARTEN].map(a => [a, a]), filter.art, v => { filter.art = v; render(); }),
        select('Ort', [['Alle', 'Alle'], ...places.map(p => [p.id, p.name])], filter.place, v => { filter.place = v; render(); })),
      tiles.length
        ? el('div', { className: 'grid' }, ...tiles)
        : el('p', { className: 'muted', textContent: plants.length ? 'Für diesen Filter gibt es keine Pflanze.' : 'Noch keine Pflanzen. Füge unten deine erste hinzu.' }),
      used.length ? el('div', { className: 'legend' }, ...used.map(k => el('span', {}, icon(k), ICONS[k][0]))) : null,
      button('Orte verwalten', () => go('places'), 'wide outline'),
      el('div', { className: 'sticky' }, button('Pflanze hinzufügen', () => go('catalog'), 'primary'))
    ];
  }

  /* ---------- Katalog ---------- */
  function catalog() {
    const list = el('div', {});
    const search = el('input', { type: 'text', placeholder: 'Suchen', autocomplete: 'off' });
    search.setAttribute('aria-label', 'Katalog durchsuchen');
    const fill = () => {
      const q = search.value.trim().toLocaleLowerCase('de');
      const hits = Catalog.list.filter(c => c.name.toLocaleLowerCase('de').includes(q));
      list.replaceChildren(...hits.map(c => el('button', { type: 'button', className: 'entry', onclick: () => create(c) },
        el('span', { textContent: c.name }), el('span', { className: 'small', textContent: c.art }))));
      if (!hits.length) list.append(el('p', { className: 'muted', textContent: 'Nicht im Katalog. Lege sie selbst an.' }));
    };
    search.oninput = fill;
    fill();
    return [
      button('Zurück', () => go('plants'), 'outline back'),
      el('div', { className: 'row' }, search),
      button('Eigene Pflanze anlegen', () => create({ name: search.value.trim(), art: 'Sonstiges', staude: false, insect: '', tasks: [], spacing: null }), 'wide'),
      list
    ];
  }

  function create(template) {
    draft = JSON.parse(JSON.stringify(template));
    draft.id = Store.newId();
    draft.placeId = filter.place === 'Alle' ? '' : filter.place;
    draft.note = '';
    isNew = true;
    go('form');
  }

  function edit(plant) {
    draft = JSON.parse(JSON.stringify(plant));
    isNew = false;
    go('form');
  }

  /* ---------- Formular ---------- */
  /* Bei vorhandenen Pflanzen wird jede Änderung sofort gespeichert. */
  function changed() {
    if (isNew || !draft.name) return;
    Store.update(d => {
      const i = d.plants.findIndex(p => p.id === draft.id);
      if (i >= 0) d.plants[i] = JSON.parse(JSON.stringify(draft));
    });
  }

  const sourceText = s => s === '-' ? 'nicht geprüft' : s === 'E' ? 'eigene Angabe' : `Quelle: ${Catalog.SOURCES[s]}`;

  function checkbox(label, checked, onchange) {
    const box = el('input', { type: 'checkbox', checked });
    box.onchange = () => onchange(box.checked);
    return el('label', { className: 'check' }, box, label);
  }

  function taskRow(task, index) {
    const months = MONTHS.map((m, i) => [String(i + 1), m]);
    const source = el('span', { className: 'small', textContent: sourceText(task.source) });
    const set = (key, value) => {
      task[key] = value;
      task.source = 'E';
      source.textContent = sourceText('E');
      changed();
    };
    return el('div', { className: 'card' },
      select('Was', Object.entries(Catalog.KINDS), task.kind, v => set('kind', v)),
      el('div', { className: 'filters' },
        select('Von', months, String(task.from), v => set('from', Number(v))),
        select('Bis', months, String(task.to), v => set('to', Number(v)))),
      task.hidden ? el('div', { className: 'between' }, el('span', { className: 'small', textContent: 'Im Kalender ausgeblendet' }),
        button('Wieder anzeigen', () => { task.hidden = false; changed(); render(); })) : null,
      el('div', { className: 'between' }, source,
        button('Entfernen', () => {
          draft.tasks.splice(index, 1);
          changed();
          render();
          showUndo('Termin entfernt', () => { draft.tasks.splice(index, 0, task); changed(); });
        })));
  }

  function form() {
    if (!draft) return overview();
    const name = el('input', { type: 'text', value: draft.name, maxLength: 60 });
    name.oninput = () => { draft.name = name.value.trim(); };
    name.onchange = changed;
    const note = el('textarea', { value: draft.note || '', rows: 3, maxLength: 1000 });
    note.onchange = () => { draft.note = note.value; changed(); };
    const s = draft.spacing;
    const save = () => {
      if (!draft.name) { name.focus(); return; }
      if (!Store.update(d => { d.plants.push(draft); })) return;
      isNew = false;
      filter.art = 'Alle';
      filter.place = 'Alle';
      go('plants');
    };
    const remove = () => {
      const plant = Store.get().plants.find(p => p.id === draft.id);
      if (!Store.update(d => { d.plants = d.plants.filter(p => p.id !== plant.id); })) return;
      go('plants');
      showUndo(`„${plant.name}“ gelöscht`, () => Store.update(d => { d.plants.push(plant); }));
    };
    return [
      button(isNew ? 'Abbrechen' : 'Zurück', () => go(isNew ? 'catalog' : 'plants'), 'outline back'),
      el('label', {}, 'Name', name),
      select('Art', Catalog.ARTEN.map(a => [a, a]), draft.art, v => { draft.art = v; changed(); }),
      select('Ort', [['', 'Kein Ort'], ...Store.get().places.map(p => [p.id, p.name])],
        Store.get().places.some(p => p.id === draft.placeId) ? draft.placeId : '', v => { draft.placeId = v; changed(); }),
      checkbox('Staude', draft.staude, v => { draft.staude = v; changed(); }),
      checkbox('Insektenfreundlich' + (draft.insect ? ` (${sourceText(draft.insect)})` : ''), !!draft.insect,
        v => { draft.insect = v ? 'E' : ''; changed(); }),
      s ? el('p', { className: 'muted', textContent: `Abstand: ${s.row} cm zwischen den Reihen, ${s.plant} cm in der Reihe (${sourceText(s.source)})` }) : null,
      el('h2', { textContent: 'Termine (Richtwerte)' }),
      el('p', { className: 'small', textContent: 'Bei 300 m und Spätfrost: Empfindliches erst nach den Eisheiligen (Mitte Mai) raus.' }),
      ...draft.tasks.map(taskRow),
      button('Termin hinzufügen', () => {
        const month = new Date().getMonth() + 1;
        draft.tasks.push({ kind: 'S', from: month, to: month, source: 'E' });
        changed();
        render();
      }, 'wide'),
      el('label', {}, 'Notiz', note),
      isNew ? null : button('Pflanze löschen', remove, 'wide outline'),
      el('div', { className: 'sticky' }, isNew
        ? button('Pflanze speichern', save, 'primary')
        : button('Fertig', () => go('plants'), 'primary'))
    ];
  }

  return { overview, catalog, form, select, sourceText, MONTHS };
})();
