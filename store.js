'use strict';
/* Daten: liegen nur in diesem Gerät (localStorage). Updates der App ändern sie nicht. */
const Store = (() => {
  const KEY = 'gartenjahr.data';
  const VERSION = 1;
  let data;
  let broken = null; // Rohtext, falls gespeicherte Daten nicht lesbar sind

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function fresh() {
    return {
      app: 'gartenjahr',
      version: VERSION,
      places: ['Vorgarten', 'Hof', 'Hochbeet', 'Kübel'].map(name => ({ id: newId(), name })),
      plants: [], todos: [], beds: [],
      meta: { createdAt: null, changedAt: null, backupAt: null, remindAfter: null }
    };
  }

  function isValid(d) {
    return !!d && d.app === 'gartenjahr' &&
      Number.isInteger(d.version) && d.version >= 1 && d.version <= VERSION &&
      ['places', 'plants', 'todos', 'beds'].every(k => Array.isArray(d[k])) &&
      d.places.every(p => p && typeof p.id === 'string' && typeof p.name === 'string') &&
      d.plants.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.tasks) &&
        p.tasks.every(t => t && Number.isInteger(t.from) && t.from >= 1 && t.from <= 12 && Number.isInteger(t.to) && t.to >= 1 && t.to <= 12)) &&
      d.todos.every(t => t && typeof t.id === 'string' && typeof t.title === 'string' && Number.isInteger(t.month) &&
        Number.isInteger(t.year) && !!t.done && typeof t.done === 'object') &&
      d.beds.every(b => b && typeof b.id === 'string' && typeof b.name === 'string' && b.length > 0 && b.width > 0 &&
        Array.isArray(b.items) && b.items.every(i => i && typeof i.name === 'string' && typeof i.crop === 'string' &&
          [i.x, i.y, i.w, i.h, i.year].every(Number.isFinite))) &&
      (d.plan === undefined || (typeof d.plan === 'string' && d.plan.startsWith('data:image/'))) &&
      !!d.meta && typeof d.meta === 'object';
  }

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) { data = fresh(); return; }
      const parsed = JSON.parse(raw);
      if (!isValid(parsed)) throw new Error('ungültig');
      data = parsed; // spätere Versionen: hier alte Daten umwandeln, nie verwerfen
    } catch (e) {
      broken = raw || '';
      data = fresh();
    }
  }

  function write(next) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      data = next;
      return true;
    } catch (e) {
      alert('Speichern hat nicht geklappt. Ist der Speicher des iPhones voll?');
      return false;
    }
  }

  load();

  return {
    newId,
    isValid,
    get: () => data,
    broken: () => broken,
    /* Jede Änderung läuft hier durch und wird sofort gespeichert. */
    update(change) {
      if (broken !== null) return false; // unlesbare Daten nie überschreiben
      const next = JSON.parse(JSON.stringify(data));
      change(next);
      const now = new Date().toISOString();
      next.meta.createdAt = next.meta.createdAt || now;
      next.meta.changedAt = now;
      return write(next);
    },
    /* Vermerke zur Sicherung: zählen nicht als Änderung. */
    note(values) {
      if (broken !== null) return false;
      const next = JSON.parse(JSON.stringify(data));
      Object.assign(next.meta, values);
      return write(next);
    },
    replace(next) {
      if (!write(next)) return false;
      broken = null;
      return true;
    }
  };
})();
