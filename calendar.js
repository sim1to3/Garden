'use strict';
/* Kalender: Monat, Jahresübersicht, eigene To-dos und Vorschläge aus den Pflanzen.
   Nutzt el, button, showUndo, render, go, view aus app.js und Plants. */
const Calendar = (() => {
  const MONTHS = Plants.MONTHS;
  const now = new Date();
  let month = now.getMonth() + 1;
  let year = now.getFullYear();
  let area = 'Alle';
  let draft = null;     // eigenes To-do in Bearbeitung
  let suggestion = null; // { plantId, index }

  const inRange = (t, m) => t.from <= t.to ? m >= t.from && m <= t.to : m >= t.from || m <= t.to;
  /* Bei Zeiträumen über den Jahreswechsel zählt das Startjahr. */
  const season = (t, y, m) => t.from > t.to && m <= t.to ? y - 1 : y;
  const rangeText = t => t.from === t.to ? MONTHS[t.from - 1] : `${MONTHS[t.from - 1]} bis ${MONTHS[t.to - 1]}`;

  function items(y, m) {
    const { todos, plants } = Store.get();
    const own = todos
      .filter(t => t.month === m && (t.repeat === 'yearly' ? y >= t.year : y === t.year))
      .map(t => ({
        title: t.title, area: t.area, done: !!t.done[y],
        note: t.repeat === 'yearly' ? 'jährlich' : 'einmalig',
        open: () => { draft = JSON.parse(JSON.stringify(t)); go('todo'); },
        toggle: () => Store.update(d => {
          const x = d.todos.find(i => i.id === t.id);
          if (x.done[y]) delete x.done[y]; else x.done[y] = true;
        })
      }));
    const suggested = plants.flatMap(p => p.tasks.map((t, index) => ({ p, t, index })))
      .filter(({ t }) => !t.hidden && inRange(t, m))
      .map(({ p, t, index }) => {
        const s = season(t, y, m);
        return {
          title: `${p.name}: ${Catalog.KINDS[t.kind]}`, area: p.art, done: !!(t.done && t.done[s]),
          note: rangeText(t) + (t.source === '-' ? ' · nicht geprüft' : ''),
          open: () => { suggestion = { plantId: p.id, index }; go('suggestion'); },
          toggle: () => Store.update(d => {
            const x = d.plants.find(i => i.id === p.id).tasks[index];
            x.done = x.done || {};
            if (x.done[s]) delete x.done[s]; else x.done[s] = true;
          })
        };
      });
    return [...own, ...suggested]
      .filter(i => area === 'Alle' || i.area === area)
      .sort((a, b) => a.done - b.done || a.title.localeCompare(b.title, 'de'));
  }

  const summary = list => {
    const done = list.filter(i => i.done).length;
    return `${list.length - done} offen · ${done} erledigt`;
  };

  const areaSelect = () => Plants.select('Bereich', ['Alle', ...Catalog.ARTEN].map(a => [a, a]), area,
    v => { area = v; render(); });

  function row(item) {
    const check = el('button', { type: 'button', className: 'check-button', onclick: () => { if (item.toggle()) render(); } },
      el('span', { className: 'circle', textContent: item.done ? '✓' : '' }));
    check.setAttribute('aria-label', `${item.title} ${item.done ? 'wieder öffnen' : 'abhaken'}`);
    check.setAttribute('aria-pressed', String(item.done));
    return el('div', { className: 'todo' + (item.done ? ' done' : '') }, check,
      el('button', { type: 'button', className: 'todo-text', onclick: item.open },
        el('span', { className: 'todo-title', textContent: item.title }),
        el('span', { className: 'small', textContent: item.note })));
  }

  function monthView() {
    const list = items(year, month);
    const strip = el('div', { className: 'strip' }, ...MONTHS.map((name, i) => {
      const b = button(name.slice(0, 3), () => { month = i + 1; render(); }, i + 1 === month ? 'selected' : '');
      b.setAttribute('aria-label', name);
      return b;
    }));
    requestAnimationFrame(() => {
      const chosen = strip.querySelector('.selected');
      if (chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + chosen.offsetWidth / 2;
    });
    const previous = button('‹', () => { year--; render(); }, 'outline');
    previous.setAttribute('aria-label', 'Voriges Jahr');
    const next = button('›', () => { year++; render(); }, 'outline');
    next.setAttribute('aria-label', 'Nächstes Jahr');
    return [
      el('div', { className: 'between year-row' },
        el('div', { className: 'between' }, previous, el('strong', { textContent: String(year) }), next),
        button('Alle Monate', () => { go('year'); scrollToMonth(); }, 'outline')),
      strip,
      areaSelect(),
      el('p', { className: 'small', textContent: summary(list) }),
      ...(list.length ? list.map(row) : [el('p', { className: 'muted', textContent: 'Nichts zu tun in diesem Monat.' })]),
      el('div', { className: 'sticky' }, button('To-do hinzufügen', () => {
        draft = { id: null, title: '', area: area === 'Alle' ? 'Sonstiges' : area, month, year, repeat: 'once', done: {} };
        go('todo');
      }, 'primary'))
    ];
  }

  function scrollToMonth() {
    const card = view.querySelector('.month-card.current');
    if (card) view.scrollTop = card.offsetTop - view.offsetTop - 8;
  }

  function yearView() {
    const cards = MONTHS.map((name, i) => {
      const list = items(year, i + 1);
      const card = el('button', {
        type: 'button', className: 'month-card' + (i + 1 === month ? ' current' : ''),
        onclick: () => { month = i + 1; go('calendar'); }
      },
        el('strong', { textContent: name }),
        ...list.slice(0, 5).map(item => el('span', { className: 'mini' + (item.done ? ' done' : '') },
          el('span', { className: 'dot' }), el('span', { textContent: item.title }))),
        list.length > 5 ? el('span', { className: 'mini', textContent: `+ ${list.length - 5} weitere` }) : null,
        el('span', { className: 'month-sum', textContent: summary(list) }));
      return card;
    });
    return [button('Zurück', () => go('calendar'), 'outline back'), areaSelect(), el('div', { className: 'grid year' }, ...cards)];
  }

  const monthOptions = () => MONTHS.map((m, i) => [String(i + 1), m]);

  function todoForm() {
    if (!draft) return monthView();
    const isNew = !draft.id;
    /* Vorhandene To-dos: jede Änderung wird sofort gespeichert. */
    const changed = () => {
      if (isNew || !draft.title) return;
      Store.update(d => {
        const i = d.todos.findIndex(t => t.id === draft.id);
        if (i >= 0) d.todos[i] = Object.assign({}, draft, { done: d.todos[i].done });
      });
    };
    const title = el('input', { type: 'text', value: draft.title, maxLength: 100 });
    title.oninput = () => { draft.title = title.value.trim(); };
    title.onchange = changed;
    const years = [...new Set([draft.year, ...[0, 1, 2].map(n => now.getFullYear() + n)])].sort();
    const save = () => {
      if (!draft.title) { title.focus(); return; }
      draft.id = Store.newId();
      if (!Store.update(d => { d.todos.push(draft); })) return;
      month = draft.month;
      year = draft.year;
      area = 'Alle';
      go('calendar');
    };
    const remove = () => {
      const todo = Store.get().todos.find(t => t.id === draft.id);
      if (!Store.update(d => { d.todos = d.todos.filter(t => t.id !== todo.id); })) return;
      go('calendar');
      showUndo('To-do gelöscht', () => Store.update(d => { d.todos.push(todo); }));
    };
    return [
      button(isNew ? 'Abbrechen' : 'Zurück', () => go('calendar'), 'outline back'),
      el('label', {}, 'Was ist zu tun?', title),
      Plants.select('Bereich', Catalog.ARTEN.map(a => [a, a]), draft.area, v => { draft.area = v; changed(); }),
      el('div', { className: 'filters' },
        Plants.select('Monat', monthOptions(), String(draft.month), v => { draft.month = Number(v); changed(); }),
        Plants.select('Jahr', years.map(y => [String(y), String(y)]), String(draft.year), v => { draft.year = Number(v); changed(); })),
      Plants.select('Wiederholen', [['once', 'Einmalig'], ['yearly', 'Jedes Jahr']], draft.repeat, v => { draft.repeat = v; changed(); }),
      isNew ? null : button('To-do löschen', remove, 'wide outline'),
      el('div', { className: 'sticky' }, isNew
        ? button('To-do speichern', save, 'primary')
        : button('Fertig', () => go('calendar'), 'primary'))
    ];
  }

  function suggestionForm() {
    const plant = suggestion && Store.get().plants.find(p => p.id === suggestion.plantId);
    const task = plant && plant.tasks[suggestion.index];
    if (!task) return monthView();
    const { plantId, index } = suggestion;
    const change = values => Store.update(d => {
      Object.assign(d.plants.find(p => p.id === plantId).tasks[index], values);
    });
    return [
      button('Zurück', () => go('calendar'), 'outline back'),
      el('h2', { textContent: `${plant.name}: ${Catalog.KINDS[task.kind]}` }),
      el('div', { className: 'filters' },
        Plants.select('Von', monthOptions(), String(task.from), v => { change({ from: Number(v), source: 'E' }); render(); }),
        Plants.select('Bis', monthOptions(), String(task.to), v => { change({ to: Number(v), source: 'E' }); render(); })),
      el('p', { className: 'small', textContent: `${Plants.sourceText(task.source)} · Richtwert. Änderungen gelten jedes Jahr und werden sofort gespeichert.` }),
      button('Vorschlag ausblenden', () => {
        if (!change({ hidden: true })) return;
        go('calendar');
        showUndo('Vorschlag ausgeblendet', () => change({ hidden: false }));
      }, 'wide outline'),
      el('p', { className: 'small', textContent: 'Ausgeblendete Vorschläge holst du bei der Pflanze zurück.' }),
      el('div', { className: 'sticky' }, button('Fertig', () => go('calendar'), 'primary'))
    ];
  }

  return { monthView, yearView, todoForm, suggestionForm, inRange, season, title: () => `${MONTHS[month - 1]} ${year}`, yearTitle: () => String(year) };
})();
