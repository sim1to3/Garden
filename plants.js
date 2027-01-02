'use strict';
/* Pflanzen: Übersicht, Katalog, Formular. Nutzt el, button, showUndo, render, go aus app.js. */
const Plants = (() => {
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const ICONS = {
    insect: ['Insektenfreundlich', 'M8 14a4 5 0 1 0 8 0a4 5 0 1 0-8 0M8.5 12h7M8.5 16h7M12 9C9 9 4 8 4 5s6-2 8 4M12 9c3 0 8-1 8-4s-6-2-8 4M12 19v2'],
    staude: ['Staude', 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5'],
    Gemüse: ['Gemüse', 'M4 20l5-11c2-3 8 3 5 5zM13 10l3-6M14 11l6-3'],
    Blumen: ['Blume', 'M9.10 4.20a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0M13.67 7.52a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0M11.92 12.88a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0M6.28 12.88a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0M4.53 7.52a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0M10.5 9a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M12 17v6M12 21c3 0 4-1 5-3c-3 0-5 1-5 3'],
    Gehölze: ['Gehölz', 'M12 21v-7M12 14c-5 2-9-1-8-5 0-2 2-3 4-2 0-4 8-4 8 0 2-1 4 0 4 2 1 4-3 7-8 5'],
    Bäume: ['Baum', 'M12 22v-8M12 16a6 6 0 0 1-4-11a5 5 0 0 1 8 0a6 6 0 0 1-4 11'],
    native: ['Heimisch', 'M3 11l9-7 9 7M6 10v10h12V10M10 20v-5h4v5'],
    S: ['Sonne', 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'],
    H: ['Halbschatten', 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16M12 4v16', 'M12 4a8 8 0 0 1 0 16z'],
    T: ['Schatten', 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16', 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16']
  };
  ICONS.poison = ['Giftig', 'M12 4L2.5 20h19zM12 10v4.5M12 17.5v.01'];
  /* Reihenfolge der Bilder in pflanzen.webp (8 x 8 Felder). Feld 0 ist ein Blatt für eigene Pflanzen. */
  const PICTURES = ('Blatt|Tomate|Paprika|Gurke|Zucchini|Kürbis|Buschbohne|Stangenbohne|Zuckererbse|Möhre|Pastinake|Radieschen|Rettich|Kartoffel|Pflücksalat|Eissalat|Spinat|Mangold|Grünkohl|Brokkoli|Fenchel|Schalotte|Zwiebel|Rote Bete|Kohlrabi|Schnittlauch|Petersilie|Basilikum|Dill|Salbei|Zitronenmelisse|Oregano|Minze|Thymian|Dahlie|Ringelblume|Kornblume|Sonnenblume|Lavendel|Echinacea|Aster|Pfingstrose|Akelei|Fetthenne|Frauenmantel|Krokus|Zierapfel|Apfel|Kirsche|Walnuss|Himbeere|Johannisbeere|Erdbeere|Hecke (Laubgehölz)|Holunder|Feldsalat|Lauch|Knoblauch|Sellerie|Tulpe|Narzisse (Osterglocke)|Gladiole|Schwertlilie|Schmucklilie|Schneeglöckchen|Winterling|Rose|Zaubernuss|Schmetterlingsflieder|Flieder|Forsythie|Kirschlorbeer|Portugiesischer Lorbeer|Thuja|Oleander|Kiwi|Heidelbeere|Olivenbaum').split('|');
  const pictureIndex = plant => Math.max(0, PICTURES.indexOf((Catalog.match(plant) || {}).name));
  function picture(plant) {
    const i = pictureIndex(plant);
    const node = el('span', { className: 'pic' });
    node.style.backgroundPosition = `${(i % 8) * 100 / 7}% ${Math.floor(i / 8) * 100 / 9}%`;
    return node;
  }
  const VIEW_ICONS = {
    Kacheln: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    Liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'
  };
  function viewButton(label, value) {
    const b = button('', () => setView(value), asList === value ? 'view-button selected' : 'view-button');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', VIEW_ICONS[label]);
    svg.append(path);
    b.append(svg);
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(asList === value));
    return b;
  }

  const filter = { art: 'Alle', place: 'Alle' };
  /* Kacheln oder Liste: reine Anzeige-Vorliebe, keine Gartendaten. */
  let asList = false;
  try { asList = localStorage.getItem('gartenjahr.ansicht') === 'liste'; } catch (e) { /* Standard: Kacheln */ }
  const setView = list => {
    asList = list;
    try { localStorage.setItem('gartenjahr.ansicht', list ? 'liste' : 'kacheln'); } catch (e) { /* gilt dann bis zum Schließen */ }
    render();
  };
  const catFilter = { art: 'Alle', sun: 'Alle', insect: 'Alle', native: 'Alle', q: '' };
  let draft = null;
  let isNew = false;

  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', key === 'poison' ? 'icon poison' : 'icon');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', ICONS[key][0]);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[key][1]);
    svg.append(path);
    if (ICONS[key][2]) {
      const fill = document.createElementNS(ns, 'path');
      fill.setAttribute('d', ICONS[key][2]);
      fill.setAttribute('class', 'full');
      svg.append(fill);
    }
    return svg;
  }
  const iconKeys = p => [Catalog.poisonOf(p) && 'poison', p.art, p.staude && 'staude', p.insect && 'insect', Catalog.nativeOf(p) && 'native', ...Catalog.sunOf(p)]
    .filter(k => ICONS[k]);
  const legend = items => {
    const used = Object.keys(ICONS).filter(k => items.some(p => iconKeys(p).includes(k)));
    return used.length ? el('div', { className: 'legend' }, ...used.map(k => el('span', {}, icon(k), ICONS[k][0]))) : null;
  };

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
    const tiles = shown.map(p => el('button', { type: 'button', className: asList ? 'line' : 'tile', onclick: () => edit(p) },
      picture(p),
      el('span', { className: 'text' },
        el('span', { className: 'tile-name', textContent: p.name }),
        el('span', { className: 'small', textContent: nextTask(p) }),
        placeName(p.placeId) && el('span', { className: 'small', textContent: placeName(p.placeId) })),
      el('span', { className: 'icons' }, ...iconKeys(p).map(icon))));
    const compact = (label, options, value, onchange) => {
      const box = select('', options.map(([v, text]) => [v, v === 'Alle' ? `${label}: Alle` : text]), value, onchange);
      box.querySelector('select').setAttribute('aria-label', label);
      return box;
    };
    return [
      el('div', { className: 'toolbar' },
        compact('Art', ['Alle', ...Catalog.ARTEN].map(a => [a, a]), filter.art, v => { filter.art = v; render(); }),
        compact('Ort', [['Alle', 'Alle'], ...places.map(p => [p.id, p.name])], filter.place, v => { filter.place = v; render(); }),
        viewButton('Kacheln', false), viewButton('Liste', true)),
      legend(shown),
      tiles.length
        ? el('div', { className: asList ? 'lines' : 'grid' }, ...tiles)
        : el('p', { className: 'muted', textContent: plants.length ? 'Für diesen Filter gibt es keine Pflanze.' : 'Noch keine Pflanzen. Füge unten deine erste hinzu.' }),
      el('div', { className: 'sticky' }, button('Pflanze hinzufügen', () => go('catalog'), 'primary'))
    ];
  }

  /* ---------- Katalog ---------- */
  function catalog() {
    const list = el('div', {});
    const search = el('input', { type: 'text', placeholder: 'Suchen', autocomplete: 'off', value: catFilter.q });
    search.setAttribute('aria-label', 'Katalog durchsuchen');
    const added = new Set(Store.get().plants.map(p => (Catalog.match(p) || {}).name));
    const fill = () => {
      catFilter.q = search.value;
      const q = search.value.trim().toLocaleLowerCase('de');
      const hits = Catalog.list
        .filter(c => c.name.toLocaleLowerCase('de').includes(q))
        .filter(c => catFilter.art === 'Alle' || c.art === catFilter.art)
        .filter(c => catFilter.sun === 'Alle' || c.sun.includes(catFilter.sun))
        .filter(c => catFilter.insect === 'Alle' || c.insect)
        .filter(c => catFilter.native === 'Alle' || c.native);
      list.replaceChildren(...hits.map(c => el('button', { type: 'button', className: added.has(c.name) ? 'entry added' : 'entry', onclick: () => create(c) },
        el('span', {},
          el('span', { textContent: c.name }),
          el('span', { className: 'icons' }, ...iconKeys(c).map(icon))),
        added.has(c.name) ? el('span', { className: 'badge', textContent: '✓ dabei' }) : null)));
      if (hits.length) list.prepend(legend(hits));
      else list.append(el('p', { className: 'muted', textContent: 'Nichts gefunden. Ändere die Filter oder lege die Pflanze selbst an.' }));
    };
    const choose = (label, key, options) => select(label, options, catFilter[key], v => { catFilter[key] = v; fill(); });
    search.oninput = fill;
    fill();
    return [
      button('Zurück', () => go('plants'), 'outline back'),
      el('div', { className: 'row' }, search),
      el('div', { className: 'filters' },
        choose('Art', 'art', ['Alle', ...Catalog.ARTEN].map(a => [a, a])),
        choose('Standort', 'sun', [['Alle', 'Alle'], ...Object.entries(Catalog.SUN)])),
      el('div', { className: 'filters' },
        choose('Insekten', 'insect', [['Alle', 'Alle'], ['ja', 'Insektenfreundlich']]),
        choose('Herkunft', 'native', [['Alle', 'Alle'], ['ja', 'Heimisch']])),
      el('button', { type: 'button', className: 'wide', textContent: 'Eigene Pflanze anlegen',
        onclick: () => create({ name: search.value.trim(), art: 'Sonstiges', staude: false, insect: '', native: false, sun: [], tasks: [], spacing: null }) }),
      list,
      el('p', { className: 'small', textContent: 'Standort und heimisch sind Richtwerte, nicht einzeln geprüft.' })
    ];
  }

  function create(template) {
    draft = JSON.parse(JSON.stringify(template));
    if (Catalog.list.includes(template)) draft.catalog = template.name;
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

  function poisonNote(plant) {
    const poison = Catalog.poisonOf(plant);
    if (!poison) return null;
    return el('div', { className: 'card warning' },
      el('p', { textContent: `Giftig. ${poison[1]}`.trim() }),
      el('p', { textContent: 'Giftnotruf Mainz: 06131 19240. Bei Bewusstlosigkeit: 112.' }),
      el('p', { className: 'small', textContent: (poison[0] === 'G' ? 'Quelle: GIZ Bonn oder BfR.' : 'Nicht geprüft.') + ' Ohne Warnzeichen heißt eine Pflanze nicht sicher ungiftig.' }));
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
      poisonNote(draft),
      select('Art', Catalog.ARTEN.map(a => [a, a]), draft.art, v => { draft.art = v; changed(); }),
      select('Ort', [['', 'Kein Ort'], ...Store.get().places.map(p => [p.id, p.name])],
        Store.get().places.some(p => p.id === draft.placeId) ? draft.placeId : '', v => { draft.placeId = v; changed(); }),
      checkbox('Staude', draft.staude, v => { draft.staude = v; changed(); }),
      checkbox('Insektenfreundlich' + (draft.insect ? ` (${sourceText(draft.insect)})` : ''), !!draft.insect,
        v => { draft.insect = v ? 'E' : ''; changed(); }),
      checkbox('Heimisch', Catalog.nativeOf(draft), v => { draft.native = v; changed(); }),
      el('h2', { textContent: 'Standort' }),
      ...Object.entries(Catalog.SUN).map(([key, label]) => checkbox(label, Catalog.sunOf(draft).includes(key), v => {
        const set = new Set(Catalog.sunOf(draft));
        if (v) set.add(key); else set.delete(key);
        draft.sun = Object.keys(Catalog.SUN).filter(k => set.has(k));
        changed();
      })),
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

  return { overview, catalog, form, select, sourceText, pictureIndex, MONTHS };
})();
