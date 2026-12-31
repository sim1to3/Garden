'use strict';
/* Grundgerüst: Ansichten, Orte, Sicherungsseite, Rückgängig. */
const APP_VERSION = 'Etappe 4';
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

function placesSection() {
  const rows = Store.get().places.map((place, index) => {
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
    return el('div', { className: 'row' }, input, remove);
  });

  const input = el('input', { type: 'text', placeholder: 'Neuer Ort', maxLength: 40 });
  input.setAttribute('aria-label', 'Neuer Ort');
  const add = () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    if (Store.update(d => { d.places.push({ id: Store.newId(), name }); })) render();
  };
  input.onkeydown = e => { if (e.key === 'Enter') add(); };

  return [button('Zurück', () => go('plants'), 'outline back'), ...rows,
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
  places: { title: 'Meine Orte', tab: 'plants', content: placesSection },
  calendar: { title: Calendar.title, content: Calendar.monthView },
  year: { title: Calendar.yearTitle, tab: 'calendar', content: Calendar.yearView },
  todo: { title: () => 'To-do', tab: 'calendar', content: Calendar.todoForm },
  suggestion: { title: () => 'Vorschlag', tab: 'calendar', content: Calendar.suggestionForm },
  beds: { title: 'Beete', content: Beds.plan },
  bed: { title: 'Beet', tab: 'beds', content: Beds.bedForm },
  patch: { title: 'Fläche', tab: 'beds', content: Beds.patch },
  backup: { title: 'Sicherung', content: backupView }
};

function render() {
  const { title, content, tab = current } = VIEWS[current];
  const scroll = view.scrollTop;
  document.getElementById('title').textContent = typeof title === 'function' ? title() : title;
  document.getElementById('backup-button').hidden = current === 'backup';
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

document.querySelectorAll('nav button').forEach(b => { b.onclick = () => go(b.dataset.view); });
document.getElementById('backup-button').onclick = () => go('backup');
render();

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then(ok => { persistent = ok; if (current === 'backup') render(); }).catch(() => {});
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
