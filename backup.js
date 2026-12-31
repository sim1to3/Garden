'use strict';
/* Sicherung als Datei: exportieren, importieren, erinnern. */
const Backup = (() => {
  const DAY = 24 * 60 * 60 * 1000;
  const REMIND_DAYS = 30;
  const MAX_BYTES = 5 * 1024 * 1024;

  function fileName() {
    const d = new Date();
    const two = n => String(n).padStart(2, '0');
    return `gartenjahr-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  function download(file) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  /* true = Datei wurde weitergegeben */
  async function exportData() {
    const now = new Date().toISOString();
    const broken = Store.broken();
    const data = JSON.parse(JSON.stringify(Store.get()));
    data.meta.backupAt = now;
    const text = broken !== null ? broken : JSON.stringify(data, null, 2);
    const options = [['.json', 'application/json'], ['.txt', 'text/plain']]
      .map(([ext, type]) => new File([text], fileName() + ext, { type }));
    const shareable = navigator.canShare && options.find(f => navigator.canShare({ files: [f] }));
    if (shareable) {
      try {
        await navigator.share({ files: [shareable] });
      } catch (e) {
        if (e.name === 'AbortError') return false; // abgebrochen
        download(options[0]);
      }
    } else {
      download(options[0]);
    }
    Store.note({ backupAt: now, remindAfter: null });
    return true;
  }

  async function readFile(file) {
    if (file.size > MAX_BYTES) throw new Error('Die Datei ist zu groß.');
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch (e) { throw new Error('Das ist keine lesbare Sicherungsdatei.'); }
    if (!Store.isValid(parsed)) throw new Error('Diese Datei passt nicht zu dieser App.');
    return parsed;
  }

  function reminderDue() {
    const { createdAt, changedAt, backupAt, remindAfter } = Store.get().meta;
    if (!changedAt) return false;
    if (backupAt && changedAt <= backupAt) return false;
    if (remindAfter && Date.now() < Date.parse(remindAfter)) return false;
    return Date.now() - Date.parse(backupAt || createdAt) >= REMIND_DAYS * DAY;
  }

  function later() {
    Store.note({ remindAfter: new Date(Date.now() + 7 * DAY).toISOString() });
  }

  return { exportData, readFile, reminderDue, later };
})();
