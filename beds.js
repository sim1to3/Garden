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
  let month = 0;       // 0 = ganzes Jahr
  let next = '';       // gewählte Folgekultur
  let ignoreClicks = 0; // nach dem Ziehen keinen Tipp auslösen
  const SNAP = 5;

  /* Feldfarbe je Pflanze */
  const COLORS = [
    ['#E58B6B', 'Tomate'],
    ['#E0705A', 'Paprika'],
    ['#E3A04F', 'Kürbis'],
    ['#9CCB7A', 'Gurke,Zucchini'],
    ['#B5D67E', 'Buschbohne,Stangenbohne,Zuckererbse'],
    ['#EBA058', 'Möhre'],
    ['#E3D3A0', 'Pastinake,Rettich,Sellerie'],
    ['#E58A9B', 'Radieschen,Rote Bete'],
    ['#D9B779', 'Zwiebel,Schalotte,Kartoffel'],
    ['#D6D3C4', 'Knoblauch'],
    ['#A9C9B0', 'Lauch'],
    ['#C4DD8C', 'Pflücksalat,Eissalat,Feldsalat,Kohlrabi'],
    ['#8FBFA3', 'Grünkohl,Brokkoli'],
    ['#8FC98F', 'Spinat,Mangold,Fenchel'],
    ['#B9D9A0', 'Schnittlauch,Petersilie,Basilikum,Dill,Salbei,Zitronenmelisse,Oregano,Minze,Thymian'],
    ['#E57A78', 'Erdbeere,Himbeere,Johannisbeere,Holunder'],
    ['#E7C45E', 'Ringelblume,Sonnenblume'],
    ['#9DB7E8', 'Kornblume,Akelei,Aster,Lavendel,Krokus'],
    ['#E3A3C4', 'Dahlie,Echinacea,Pfingstrose,Fetthenne']
  ];
  const colorOf = crop => (COLORS.find(c => c[1].split(',').includes(crop)) || ['#C9DDA8'])[0];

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

  /* Zeitraum einer Pflanzung. Ältere Einträge ohne Angabe bekommen den Richtwert aus dem Katalog. */
  function defaultSpan(crop) {
    const c = catalogEntry(crop);
    if (!c || c.staude || c.art === 'Gehölze' || c.art === 'Bäume') return { from: 1, to: 12 };
    const task = kind => c.tasks.find(t => t.kind === kind);
    const start = task('P') || task('A');
    const end = task('E') || task('L');
    let from = start ? start.from : 1;
    const to = end ? (end.kind === 'E' ? end.to : end.from) : 12;
    if (to < from) from = 1; // im Herbst vorher gesetzt
    return { from, to };
  }
  const span = item => {
    const d = defaultSpan(item.crop);
    const from = item.from || d.from;
    return { from, to: Math.max(from, item.to || d.to) };
  };
  const sameTime = (a, b) => span(a).from <= span(b).to && span(b).from <= span(a).to;
  const short = m => Plants.MONTHS[m - 1].slice(0, 3);
  const spanText = item => {
    const s = span(item);
    return s.from === 1 && s.to === 12 ? 'ganzes Jahr' : s.from === s.to ? short(s.from) : `${short(s.from)} bis ${short(s.to)}`;
  };
  const followersOf = (bed, item) => bed.items
    .filter(o => o.year === item.year && o.id !== item.id && overlaps(o, item) && span(o).from > span(item).to)
    .sort((a, b) => span(a).from - span(b).from);
  const isFollower = (bed, item) => bed.items
    .some(o => o.year === item.year && o.id !== item.id && overlaps(o, item) && span(o).to < span(item).from);
  /* Was im gewählten Monat steht; in der Jahresansicht je Stelle die erste Pflanzung. */
  const visible = (bed, items) => items.filter(i => month ? span(i).from <= month && month <= span(i).to : !isFollower(bed, i));

  function pairs(items) {
    const found = [];
    items.forEach((a, i) => items.slice(i + 1).forEach(b => {
      const kind = a.crop !== b.crop && sameTime(a, b) && near(a, b) && BedData.relation(a.crop, b.crop);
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
    if (earlier) return `${item.name}: ${earlier.year} stand hier schon ${earlier.name} (${family}).`;
    const before = bed.items.find(o => o.year === item.year && o.id !== item.id && o.crop !== item.crop &&
      span(o).to < span(item).from && BedData.familyOf(o.crop) === family && overlaps(o, item));
    return before ? `${item.name}: direkt davor steht hier ${before.name} (${family}).` : null;
  }

  function followUps(item) {
    const end = span(item).to;
    if (end >= 12) return { text: 'Diese Pflanze bleibt bis Jahresende stehen.', list: [] };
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

  function patchNode(item, fontSize, onopen, warning, after) {
    const s = spacingOf(item.crop);
    const color = colorOf(item.crop);
    const group = svg('g', { class: warning ? 'patch warn' : 'patch', tabindex: '0', role: 'button', 'aria-label': [item.name, warning && 'Fruchtfolge beachten', after && `danach ${after}`].filter(Boolean).join(', ') });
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
    /* Bild über dem Namen; bei flachen Feldern nur das Bild. */
    const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    const named = item.name.length * fontSize * 0.52 <= item.w;
    const size = Math.max(4, Math.min(fontSize * 3.4, item.w * 0.95, item.h * 0.95));
    const stacked = named && item.h >= size + fontSize * 1.3;
    const beside = named && !stacked && item.w >= size + item.name.length * fontSize * 0.56;
    const total = item.name.length * fontSize * 0.52 + size;
    const iconX = beside ? cx - total / 2 : cx - size / 2;
    const iconY = stacked ? cy - (size + fontSize * 1.1) / 2 : cy - size / 2;
    const index = Plants.pictureIndex({ name: item.crop, catalog: item.crop });
    group.append(svg('rect', { class: 'paper', x: iconX, y: iconY, width: size, height: size, rx: size / 10 }));
    group.append(svg('svg', { x: iconX + size * 0.05, y: iconY + size * 0.05, width: size * 0.9, height: size * 0.9,
      viewBox: `${(index % 8) * 192} ${Math.floor(index / 8) * 192} 192 192` },
      svg('image', { href: 'pflanzen.webp', width: 1536, height: 1920 })));
    if (stacked || beside) {
      const label = svg('text', { x: beside ? iconX + size + (total - size) / 2 : cx, y: stacked ? iconY + size + fontSize * 0.65 : cy, 'font-size': fontSize });
      label.textContent = item.name;
      group.append(label);
    }
    if (warning) {
      const r = Math.min(fontSize * 0.8, item.h / 2, item.w / 2);
      const mark = svg('text', { class: 'mark', x: item.x + item.w - r, y: item.y + r, 'font-size': r * 1.4 });
      mark.textContent = '!';
      group.append(svg('circle', { class: 'mark-back', cx: item.x + item.w - r, cy: item.y + r, r }), mark);
    }
    if (after) {
      const r = Math.min(fontSize * 0.8, item.h / 2, item.w / 2);
      const mark = svg('text', { class: 'mark', x: item.x + r, y: item.y + r, 'font-size': r * 1.6 });
      mark.textContent = '›';
      group.append(svg('circle', { class: 'next-back', cx: item.x + r, cy: item.y + r, r }), mark);
    }
    group.onclick = e => {
      if (moving) return;
      e.stopPropagation();
      if (Date.now() > ignoreClicks) onopen();
    };
    group.onkeydown = e => { if (e.key === 'Enter') onopen(); };
    return group;
  }

  const pointIn = (root, e) => {
    const box = root.getBoundingClientRect(), view = root.viewBox.baseVal;
    return { x: (e.clientX - box.left) / box.width * view.width, y: (e.clientY - box.top) / box.height * view.height };
  };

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
    const others = bed.items.filter(o => o.year === item.year && o.id !== item.id && sameTime(o, item));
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

  /* Was ins Beet kommt, steht auch unter "Meine Pflanzen" (falls es dort noch fehlt). */
  function addToPlants(d, crop, bedName) {
    d.meta.bedPlants = true;
    const c = catalogEntry(crop);
    if (!c || d.plants.some(p => (Catalog.match(p) || {}).name === crop)) return null;
    const spot = d.places.find(p => p.name === bedName);
    const plant = Object.assign(JSON.parse(JSON.stringify(c)), { catalog: c.name, id: Store.newId(), placeId: spot ? spot.id : '', note: '' });
    d.plants.push(plant);
    return plant.id;
  }

  /* Einmalig nach dem Update: bereits gesetzte Beet-Pflanzen nachtragen. Fügt nur hinzu. */
  function syncPlants() {
    if (Store.get().meta.bedPlants || !beds().some(b => b.items.length)) return;
    Store.update(d => {
      d.beds.forEach(b => b.items.forEach(i => addToPlants(d, i.crop, b.name)));
    });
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
      let { from, to } = defaultSpan(choice.crop);
      if (month) {
        /* Im Monat gepflanzt: erst nach dem, was an dieser Stelle vorher stand. */
        if (month < from || month > to) { from = month; if (to < month) to = 12; }
        const spot = { x: clamp(x - w / 2, W - w), y: clamp(y - h / 2, H - h), w, h };
        b.items.filter(o => o.year === year && overlaps(spot, o) && span(o).to < month)
          .forEach(o => { from = Math.max(from, span(o).to + 1); });
      }
      Object.assign(item, { from, to });
      b.items.push(Object.assign(item, freeSpot(b, item, x, y)));
    });
    Store.update(d => { addToPlants(d, choice.crop, bed.name); });
    render();
  }

  function drawing(bed, items) {
    const { W, H } = sizeOf(bed);
    const fontSize = Math.max(W, 60) / 14;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bed', role: 'group', 'aria-label': `Draufsicht ${bed.name}` });
    root.append(svg('rect', { x: 0, y: 0, width: W, height: H, class: 'soil' }));
    for (let x = 10; x < W; x += 10) root.append(svg('line', { class: x % 50 ? 'grid-line' : 'grid-line strong', x1: x, y1: 0, x2: x, y2: H }));
    for (let y = 10; y < H; y += 10) root.append(svg('line', { class: y % 50 ? 'grid-line' : 'grid-line strong', x1: 0, y1: y, x2: W, y2: y }));
    const shown = visible(bed, items);
    shown.forEach(item => {
      const after = followersOf(bed, item).map(o => o.name).join(', ');
      const node = patchNode(item, fontSize, () => { selected = item.id; go('patch'); }, !!rotation(bed, item), after);
      makeDraggable(root, node, bed, item);
      root.append(node);
    });
    pairs(shown).forEach(({ a, b, kind }) => {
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

  /* Zoom und Ausschnitt (bleiben beim Neuzeichnen erhalten). */
  const planZoom = { s: 1, x: 0, y: 0 };
  const bedZoom = { s: 1, x: 0, y: 0, id: null };
  const MAX = 5;

  /* Passt den Inhalt ganz in den Ausschnitt; mit zwei Fingern oder +/− zoomen. */
  function zoomable(content, zoom, className, ratioOf, heightOf) {
    const stage = el('div', { className: 'stage' }, content);
    const map = el('div', { className }, stage);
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
      const ratio = ratioOf();
      map.style.height = `${heightOf(map, ratio)}px`;
      const width = Math.min(map.clientWidth, map.clientHeight * ratio);
      stage.style.width = `${width}px`;
      stage.style.height = `${width / ratio}px`;
      apply();
    };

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
    let gesture = false;
    const restart = e => {
      if (e.touches.length > 1) gesture = true;
      if (!e.touches.length) {
        if (gesture) ignoreClicks = Date.now() + 400; // nach Zoomen oder Schieben nichts setzen
        gesture = false;
      }
      const onMarker = e.touches.length === 1 && e.target.closest('.marker');
      last = e.touches.length && !onMarker ? read(e.touches) : null;
    };
    map.addEventListener('touchstart', restart, { passive: true });
    map.addEventListener('touchend', restart);
    map.addEventListener('touchcancel', restart);
    /* Ein Finger scrollt die Seite, solange nicht hineingezoomt ist. */
    map.addEventListener('touchmove', e => {
      if (content.dragging || !last || (e.touches.length < 2 && zoom.s === 1)) return;
      e.preventDefault();
      gesture = true;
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
    return { map, stage, fit };
  }

  function planView(plan) {
    const image = el('img', { src: plan, alt: 'Gartenplan', draggable: false });
    const parts = zoomable(image, planZoom, 'map', () => image.naturalWidth / image.naturalHeight,
      (map, ratio) => Math.max(260, Math.min(view.clientHeight - 56, map.clientWidth / ratio)));
    image.onload = parts.fit;
    return parts;
  }

  function bedView(bed, items) {
    if (bedZoom.id !== bed.id) Object.assign(bedZoom, { s: 1, x: 0, y: 0, id: bed.id });
    const { W, H } = sizeOf(bed);
    const parts = zoomable(drawing(bed, items), bedZoom, 'map bed-map', () => W / H,
      (map, ratio) => {
        const above = map.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop;
        return Math.max(240, Math.min(view.clientHeight - above - 8, map.clientWidth / ratio));
      });
    requestAnimationFrame(parts.fit);
    return parts.map;
  }

  function editBed(bed) {
    draft = bed
      ? { id: bed.id, name: bed.name, length: bed.length, width: bed.width }
      : { id: null, name: beds().length ? '' : 'Hochbeet', length: beds().length ? '' : 232, width: beds().length ? '' : 80 };
    go('bed');
  }

  function iconButton(label, d, onclick, className = '') {
    const b = button('', onclick, `icon-button ${className}`.trim());
    b.setAttribute('aria-label', label);
    b.append(svg('svg', { viewBox: '0 0 24 24', class: 'icon' }, svg('path', { d })));
    return b;
  }

  function yearRow() {
    const previous = button('‹', () => { year--; moving = false; render(); }, 'outline');
    previous.setAttribute('aria-label', 'Voriges Jahr');
    const next = button('›', () => { year++; moving = false; render(); }, 'outline');
    next.setAttribute('aria-label', 'Nächstes Jahr');
    return el('div', { className: 'between year-row' }, previous, el('strong', { textContent: String(year) }), next);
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
    const strip = el('div', { className: 'strip' }, ...['Jahr', ...Plants.MONTHS.map(m => m.slice(0, 3))].map((name, i) => {
      const b = button(name, () => { month = i; render(); }, i === month ? 'selected' : '');
      b.setAttribute('aria-label', i ? Plants.MONTHS[i - 1] : 'Ganzes Jahr');
      b.setAttribute('aria-pressed', String(i === month));
      return b;
    }));
    requestAnimationFrame(() => {
      const chosen = strip.querySelector('.selected');
      if (chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + chosen.offsetWidth / 2;
    });
    const sequences = items.filter(i => !isFollower(bed, i) && followersOf(bed, i).length)
      .map(i => [i, ...followersOf(bed, i)].map(o => `${o.name} (${spanText(o)})`).join(', dann '));
    const bedSelect = Plants.select('', beds().map(b => [b.id, b.name]), bed.id, v => { bedId = v; moving = false; render(); });
    bedSelect.querySelector('select').setAttribute('aria-label', 'Beet');
    const pickLabel = el('label', {}, picker);
    picker.setAttribute('aria-label', 'Pflanze zum Setzen');
    picker.firstChild.textContent = 'Pflanze zum Setzen wählen';
    return [
      el('div', { className: 'bed-head' },
        iconButton('Zurück zur Übersicht', 'M20 12H5M11 5l-7 7 7 7', () => go('beds'), 'back'),
        bedSelect,
        iconButton('Beet bearbeiten', 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3', () => editBed(bed)),
        iconButton('Neues Beet', 'M12 5v14M5 12h14', () => editBed())),
      el('div', { className: 'bed-tools' }, yearRow(), pickLabel),
      moving ? el('p', { className: 'small', textContent: 'Tippe auf die neue Stelle.' }) : null,
      strip,
      bedView(bed, items),
      el('p', { className: 'small', textContent: `Tippen setzt, kurz halten zieht. ${H} × ${W} cm, Raster 10 cm.` }),
      sequences.length && !month ? el('p', { className: 'small', textContent: '› = danach folgt noch etwas' }) : null,
      warnings.length ? el('p', { className: 'bad-text', textContent: '! = Fruchtfolge beachten (siehe unten)' }) : null,
      sequences.length ? el('h2', { textContent: 'Nacheinander' }) : null,
      ...sequences.map(textContent => el('p', { textContent })),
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
    const period = span(item);
    const setPeriod = values => {
      updateBed(b => { Object.assign(b.items.find(i => i.id === item.id), period, values); });
      render();
    };
    const months = Plants.MONTHS.map((m, i) => [String(i + 1), m]);
    const clash = bed.items.find(o => o.year === item.year && o.id !== item.id && sameTime(o, item) && overlaps(o, item));
    const followers = followersOf(bed, item);

    const picker = el('select', { onchange: () => { next = picker.value; } }, el('option', { value: '', textContent: 'Bitte wählen' }));
    const all = choices();
    const suited = after.list.map(c => ({ name: c.name, crop: c.name }));
    for (const [label, list] of [['Passt danach', suited], ['Meine Pflanzen', all.own], ['Katalog', all.catalog]]) {
      if (list.length) picker.append(el('optgroup', { label }, ...list.map(c => el('option', { value: c.name, textContent: c.name }))));
    }
    picker.value = next;
    const plantAfter = () => {
      const choice = [...all.own, ...all.catalog].find(c => c.name === picker.value);
      if (!choice) { alert('Wähle zuerst die Folgekultur.'); return; }
      const from = period.to + 1;
      const usual = defaultSpan(choice.crop).to;
      const follower = { id: Store.newId(), year: item.year, name: choice.name, crop: choice.crop,
        x: item.x, y: item.y, w: item.w, h: item.h, from, to: usual >= from ? usual : 12 };
      const busy = bed.items.filter(o => o.year === item.year && overlaps(follower, o) && span(o).to >= from);
      if (busy.some(o => span(o).from <= from)) { alert(`Dort steht dann schon ${busy[0].name}.`); return; }
      busy.forEach(o => { follower.to = Math.min(follower.to, span(o).from - 1); });
      const id = bed.id;
      /* Den Zeitraum der Vorkultur festhalten, damit die Reihenfolge bleibt. */
      if (!updateBed(b => { Object.assign(b.items.find(i => i.id === item.id), period); b.items.push(follower); })) return;
      let added = null;
      Store.update(d => { added = addToPlants(d, choice.crop, bed.name); });
      next = '';
      month = from;
      go('bedplan');
      showUndo(`${choice.name} ab ${Plants.MONTHS[from - 1]} gepflanzt`, () => Store.update(d => {
        const b = d.beds.find(b => b.id === id);
        b.items = b.items.filter(i => i.id !== follower.id);
        if (added) d.plants = d.plants.filter(p => p.id !== added);
      }));
    };
    return [
      button('Zurück', () => go('bedplan'), 'outline back'),
      el('h2', { textContent: item.name }),
      el('div', { className: 'filters' },
        Plants.select('Im Beet von', months, String(period.from), v => setPeriod({ from: Number(v), to: Math.max(Number(v), period.to) })),
        Plants.select('bis', months, String(period.to), v => setPeriod({ to: Number(v), from: Math.min(Number(v), period.from) }))),
      el('p', { className: 'small', textContent: 'Der Zeitraum ist ein Richtwert aus dem Katalog. Du kannst ihn ändern.' }),
      clash ? el('p', { className: 'bad-text', textContent: `Überschneidet sich mit ${clash.name} (${spanText(clash)}).` }) : null,
      el('p', { textContent: s
        ? `Abstand: ${s.row} cm zwischen den Reihen, ${s.plant} cm in der Reihe (${Plants.sourceText(s.source)}). Platz für etwa ${count}.`
        : 'Abstand unbekannt.' }),
      family || need ? el('p', { className: 'muted', textContent: [family, need].filter(Boolean).join(' · ') }) : null,
      warning ? el('p', { className: 'bad-text', textContent: warning }) : null,
      stepper('Breite', 'w', W),
      stepper('Länge', 'h', H),
      button('Duplizieren', () => {
        const copy = Object.assign({}, item, span(item), { id: Store.newId() });
        const id = bed.id;
        const trial = Object.assign({}, copy, freeSpot(bed, copy, item.x + item.w / 2, item.y + item.h * 1.5));
        const fits = !bed.items.some(o => o.year === trial.year && sameTime(trial, o) && overlaps(trial, o));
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
      el('h2', { textContent: 'Danach an dieser Stelle' }),
      ...followers.map(o => el('button', { type: 'button', className: 'entry', onclick: () => { selected = o.id; go('patch'); } },
        el('span', { textContent: o.name }), el('span', { className: 'small', textContent: spanText(o) }))),
      ...(period.to < 12 ? [
        el('p', { textContent: after.text }),
        el('label', {}, 'Folgekultur', picker),
        button('Danach pflanzen', plantAfter, 'wide'),
        el('p', { className: 'small', textContent: 'Richtwerte aus den Katalogterminen. Bei 300 m eher früh säen oder vorziehen.' })
      ] : [el('p', { className: 'muted', textContent: after.text })])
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

  const open = id => { bedId = id; moving = false; month = 0; next = ''; go('bedplan'); };
  const spotOf = (bed, index) => bed.spot || { x: 0.5, y: 0.2 + (index % 8) * 0.08 };

  function marker(map, bed, index) {
    const spot = spotOf(bed, index);
    const node = button(String(index + 1), null, 'marker');
    node.setAttribute('aria-label', bed.name);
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
    const legend = map && beds().length ? el('ol', { className: 'plan-legend' }, ...beds().map((bed, i) => el('li', {},
      el('button', { type: 'button', onclick: () => open(bed.id) },
        el('span', { className: 'number', textContent: String(i + 1) }), el('span', { textContent: bed.name }))))) : null;
    return [
      map && el('div', { className: 'plan-row' }, map, legend),
      map && beds().length ? el('p', { className: 'small', textContent: 'Nummer antippen oder ziehen. Mit zwei Fingern zoomen.' }) : null,
      ...(map ? [] : beds()).map(bed => el('button', { type: 'button', className: 'entry', onclick: () => open(bed.id) },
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

  return { overview, plan, patch, bedForm, syncPlants };
})();
