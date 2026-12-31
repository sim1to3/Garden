'use strict';
/* Daten für den Beetplan.
   Nachbarn: BUND "Mischkultur Gemüse" (Auswahl). Bei Widerspruch zählt "schlecht".
   Familien und Nährstoffbedarf: allgemeines Gartenwissen, nicht einzeln geprüft. */
const BedData = (() => {
  /* Katalogname -> Gruppe in der BUND-Tabelle */
  const GROUP = {
    'Pflücksalat': 'Salat', 'Eissalat': 'Salat', 'Zuckererbse': 'Erbse', 'Rettich': 'Radieschen',
    'Grünkohl': 'Kohl', 'Brokkoli': 'Kohl', 'Kohlrabi': 'Kohl', 'Schalotte': 'Zwiebel'
  };
  /* Gruppe: [gute Nachbarn, schlechte Nachbarn] */
  const NEIGHBORS = {
    'Möhre': ['Zwiebel Tomate Erbse Dill Lauch Knoblauch Radieschen Mangold', ''],
    'Salat': ['Zwiebel Tomate Stangenbohne Buschbohne Kohl Dill Radieschen Gurke Fenchel Erdbeere Erbse Lauch', 'Petersilie'],
    'Spinat': ['Tomate Stangenbohne Sellerie Radieschen Kohl Kartoffel Erdbeere', 'Mangold', 'Rote_Bete'],
    'Erbse': ['Radieschen Salat Kohl Fenchel Dill Möhre', 'Tomate Stangenbohne Lauch Knoblauch Kartoffel'],
    'Stangenbohne': ['Zucchini Spinat Sellerie Radieschen Salat Kohl Gurke', 'Zwiebel Lauch Knoblauch Fenchel Erbse'],
    'Buschbohne': ['Tomate Sellerie Kohl Kartoffel', 'Zwiebel Lauch Knoblauch Fenchel Erbse'],
    'Tomate': ['Sellerie Spinat Kohl Möhre', 'Kartoffel Fenchel Erbse'],
    'Kartoffel': ['Spinat Dill Buschbohne', 'Tomate Sellerie Erbse Rote_Bete Kohl'],
    'Gurke': ['Zwiebel Stangenbohne Sellerie Kohl Dill', 'Radieschen'],
    'Zwiebel': ['Zucchini Möhre Erdbeere', 'Stangenbohne Kohl Buschbohne'],
    'Zucchini': ['Zwiebel Stangenbohne', ''],
    'Kürbis': ['Buschbohne Stangenbohne Kohl Erbse Zwiebel', 'Gurke Tomate'],
    'Radieschen': ['Tomate Stangenbohne Spinat Salat Petersilie Mangold Kohl Möhre Erdbeere Erbse Buschbohne', 'Gurke'],
    'Kohl': ['Tomate Stangenbohne Spinat Sellerie Buschbohne Salat Gurke Radieschen Mangold Lauch Erdbeere Erbse', 'Zwiebel Knoblauch Kartoffel'],
    'Fenchel': ['Salbei Salat Gurke Erbse', 'Buschbohne Stangenbohne Tomate'],
    'Rote_Bete': ['Zwiebel Salat Kohl Knoblauch Gurke Erdbeere Dill Buschbohne', 'Lauch Kartoffel'],
    'Mangold': ['Radieschen Kohl Möhre Buschbohne', 'Spinat'],
    'Paprika': ['Möhre Zwiebel Lauch Gurke Erdbeere', 'Fenchel'],
    'Erdbeere': ['Radieschen Rote_Bete Petersilie Lauch Knoblauch Buschbohne Salat Zwiebel Spinat', 'Kohl Kartoffel Tomate Himbeere']
  };
  NEIGHBORS.Spinat = [NEIGHBORS.Spinat[0], 'Mangold Rote_Bete'];

  const groupOf = crop => (GROUP[crop] || crop).replace(' ', '_');

  /* 'gut', 'schlecht' oder '' */
  function relation(a, b) {
    const x = groupOf(a), y = groupOf(b);
    const has = (from, to, i) => !!NEIGHBORS[from] && NEIGHBORS[from][i].split(' ').includes(to);
    if (has(x, y, 1) || has(y, x, 1)) return 'schlecht';
    if (has(x, y, 0) || has(y, x, 0)) return 'gut';
    return '';
  }

  const FAMILIES = {
    'Nachtschattengewächse': 'Tomate,Paprika,Kartoffel',
    'Kreuzblütler': 'Grünkohl,Brokkoli,Kohlrabi,Radieschen,Rettich',
    'Doldenblütler': 'Möhre,Pastinake,Fenchel,Petersilie,Dill,Sellerie',
    'Kürbisgewächse': 'Gurke,Zucchini,Kürbis',
    'Hülsenfrüchte': 'Buschbohne,Stangenbohne,Zuckererbse',
    'Korbblütler': 'Pflücksalat,Eissalat',
    'Fuchsschwanzgewächse': 'Spinat,Mangold,Rote Bete',
    'Lauchgewächse': 'Zwiebel,Schalotte,Lauch,Knoblauch'
  };
  const familyOf = crop => Object.keys(FAMILIES).find(f => FAMILIES[f].split(',').includes(crop)) || '';

  const NEEDS = {
    'Starkzehrer': 'Tomate,Paprika,Gurke,Zucchini,Kürbis,Kartoffel,Grünkohl,Brokkoli,Lauch,Sellerie',
    'Mittelzehrer': 'Möhre,Pastinake,Fenchel,Mangold,Rote Bete,Kohlrabi,Zwiebel,Schalotte,Eissalat,Rettich',
    'Schwachzehrer': 'Buschbohne,Stangenbohne,Zuckererbse,Radieschen,Pflücksalat,Spinat,Feldsalat,Petersilie,Dill,Knoblauch'
  };
  const needOf = crop => Object.keys(NEEDS).find(n => NEEDS[n].split(',').includes(crop)) || '';

  return { relation, familyOf, needOf };
})();
