'use strict';
/* Grundgerüst: Ansichten, Orte, Sicherungsseite, Rückgängig. */
const APP_VERSION = 'Etappe 11';
const view = document.getElementById('view');
let current = 'plants';
let persistent = null;

/* Baut ein Element. Texte werden nie als HTML gelesen. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children.filter(Boolean));
  return node;
}
const button = (label, onclick, className = '') => el('button', { type: 'button', textContent: label, onclick, className });

let toastTimer;
function showUndo(text, undo) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-text').textContent = text;
  document.getElementById('toast-undo').onclick = () => { toast.hidden = true; undo(); render(); };
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 10000);
}

/* Orte: am Griff ziehen (oder Pfeiltasten) zum Sortieren. */
function placesSection() {
  const list = el('div', {});
  const saveOrder = () => {
    const ids = [...list.children].map(row => row.dataset.id);
    Store.update(d => { d.places.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); });
  };
  Store.get().places.forEach((place, index) => {
    const input = el('input', { type: 'text', value: place.name, maxLength: 40 });
    input.setAttribute('aria-label', 'Name des Ortes');
    input.onchange = () => {
      const name = input.value.trim();
      if (name) Store.update(d => { d.places.find(p => p.id === place.id).name = name; });
      else render();
    };
    const remove = button('Löschen', () => {
      if (!Store.update(d => { d.places = d.places.filter(p => p.id !== place.id); })) return;
      render();
      showUndo(`„${place.name}“ gelöscht`, () => Store.update(d => { d.places.splice(index, 0, place); }));
    });
    const handle = button('≡', null, 'handle');
    handle.setAttribute('aria-label', `${place.name} verschieben`);
    const row = el('div', { className: 'row' }, handle, input, remove);
    row.dataset.id = place.id;
    /* Die gezogene Zeile bleibt im Dokument stehen, die Nachbarn rücken um sie herum. */
    const step = up => {
      const other = up ? row.previousElementSibling : row.nextElementSibling;
      if (other) list.insertBefore(other, up ? row.nextElementSibling : row);
      return !!other;
    };
    handle.onpointerdown = e => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      row.classList.add('dragging');
      const move = event => {
        const middle = node => { const r = node.getBoundingClientRect(); return r.top + r.height / 2; };
        while (row.previousElementSibling && event.clientY < middle(row.previousElementSibling)) step(true);
        while (row.nextElementSibling && event.clientY > middle(row.nextElementSibling)) step(false);
      };
      const end = () => {
        handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
        row.classList.remove('dragging');
        saveOrder();
      };
      handle.onpointermove = move;
      handle.onpointerup = handle.onpointercancel = end;
    };
    handle.onkeydown = e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      if (step(e.key === 'ArrowUp')) saveOrder();
    };
    list.append(row);
  });

  const input = el('input', { type: 'text', placeholder: 'Neuer Ort', maxLength: 40 });
  input.setAttribute('aria-label', 'Neuer Ort');
  const add = () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    if (Store.update(d => { d.places.push({ id: Store.newId(), name }); })) render();
  };
  input.onkeydown = e => { if (e.key === 'Enter') add(); };

  return [el('h2', { textContent: 'Meine Orte' }),
    el('p', { className: 'small', textContent: 'Zum Sortieren am Zeichen ≡ ziehen.' }),
    list,
    el('div', { className: 'row' }, input, button('Hinzufügen', add))];
}

function reminder() {
  if (!Backup.reminderDue()) return null;
  return el('div', { className: 'card warning' },
    el('p', { textContent: 'Deine letzte Sicherung ist länger her. Jetzt eine Kopie speichern?' }),
    el('div', { className: 'row' },
      button('Jetzt sichern', async () => { await Backup.exportData(); render(); }, 'primary'),
      button('Später', () => { Backup.later(); render(); })));
}

const formatDate = iso => iso
  ? new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
  : 'noch nie';

function backupView() {
  const meta = Store.get().meta;
  const picker = el('input', { type: 'file' });
  picker.onchange = async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    try {
      const next = await Backup.readFile(file);
      if (!confirm('Die Daten in der App durch die Daten aus der Datei ersetzen?')) return;
      const previous = Store.broken() === null ? Store.get() : null;
      if (!Store.replace(next)) return;
      render();
      if (previous) showUndo('Sicherung eingelesen', () => Store.replace(previous));
    } catch (e) {
      alert(e.message);
    }
  };
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  return [
    el('h2', { textContent: 'Sicherung' }),
    el('div', { className: 'card' },
      el('p', { textContent: 'Änderungen werden automatisch gespeichert. Die Sicherungsdatei ist eine zweite Kopie für den Notfall.' }),
      el('p', { className: 'muted', textContent: `Letzte Änderung: ${formatDate(meta.changedAt)}` }),
      el('p', { className: 'muted', textContent: `Letzte Sicherung: ${formatDate(meta.backupAt)}` })),
    button('Sicherung speichern', async () => { await Backup.exportData(); render(); }, 'primary'),
    button('Sicherung einlesen', () => picker.click(), 'wide'),
    picker,
    el('h2', { textContent: 'Status' }),
    standalone ? null : el('div', { className: 'card warning' },
      el('p', { textContent: 'Du bist im Browser. Die App auf dem Home-Bildschirm hat einen eigenen Speicher. Trag deine Daten nur dort ein.' })),
    el('p', { className: 'muted', textContent: `Dauerhafter Speicher: ${persistent === null ? 'unbekannt' : persistent ? 'zugesagt' : 'nicht zugesagt'}` }),
    el('p', { className: 'muted', textContent: `Version: ${APP_VERSION}` })
  ];
}

const VIEWS = {
  plants: { title: 'Pflanzen', content: Plants.overview },
  catalog: { title: 'Katalog', tab: 'plants', content: Plants.catalog },
  form: { title: 'Pflanze', tab: 'plants', content: Plants.form },
  calendar: { title: Calendar.title, content: Calendar.monthView },
  year: { title: Calendar.yearTitle, tab: 'calendar', content: Calendar.yearView },
  todo: { title: () => 'To-do', tab: 'calendar', content: Calendar.todoForm },
  suggestion: { title: () => 'Vorschlag', tab: 'calendar', content: Calendar.suggestionForm },
  beds: { title: 'Beete', content: Beds.overview },
  bedplan: { title: 'Beet', tab: 'beds', content: Beds.plan },
  bed: { title: 'Beet', tab: 'beds', content: Beds.bedForm },
  patch: { title: 'Fläche', tab: 'beds', content: Beds.patch },
  settings: { title: 'Einstellungen', content: () => [...placesSection(), ...backupView()] }
};

function render() {
  const { title, content, tab = current } = VIEWS[current];
  const scroll = view.scrollTop;
  document.getElementById('title').textContent = typeof title === 'function' ? title() : title;
  document.getElementById('settings-button').hidden = current === 'settings';
  const broken = Store.broken() !== null && el('div', { className: 'card warning' },
    el('p', { textContent: 'Die gespeicherten Daten sind nicht lesbar. Sie werden nicht überschrieben. Speichere unter „Sicherung“ eine Kopie und lies dann eine ältere Sicherung ein.' }));
  view.replaceChildren(...[broken, current === 'plants' || current === 'calendar' ? reminder() : null, ...content()].filter(Boolean));
  view.scrollTop = scroll;
  document.querySelectorAll('nav button').forEach(b => {
    if (b.dataset.view === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

function go(name) {
  current = name;
  render();
  view.scrollTop = 0;
}

/* Vom linken Rand nach rechts wischen = Zurück. */
let swipe = null;
view.addEventListener('touchstart', e => {
  const t = e.touches[0];
  swipe = e.touches.length === 1 && t.clientX < 36 && !e.target.closest('.strip') ? { x: t.clientX, y: t.clientY } : null;
}, { passive: true });
view.addEventListener('touchend', e => {
  if (!swipe) return;
  const t = e.changedTouches[0];
  const back = view.querySelector('.back');
  if (back && t.clientX - swipe.x > 70 && Math.abs(t.clientY - swipe.y) < 50) back.click();
  swipe = null;
}, { passive: true });

Beds.syncPlants();
document.querySelectorAll('nav button').forEach(b => { b.onclick = () => go(b.dataset.view); });
document.getElementById('settings-button').onclick = () => go('settings');
render();

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then(ok => { persistent = ok; if (current === 'settings') render(); }).catch(() => {});
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
