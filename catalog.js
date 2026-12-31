'use strict';
/* Pflanzenkatalog. Alle Termine und Abstände sind Richtwerte.
   Quelle je Angabe: D = Gartenakademie Rheinland-Pfalz, L = LWG Bayern, N = NABU, - = nicht geprüft.

   Zeile: Name | Art | Merkmale (s = Staude, i = insektenfreundlich laut NABU, j = insektenfreundlich, nicht geprüft)
          | Termine (Art:Monat[-Monat]:Quelle) | Abstand in cm (Reihe x Pflanze : Quelle)
   Termine: V Vorziehen, A Aussaat, P Auspflanzen, S Schnitt, E Ernte, W Winterschutz, L Einlagern */
const Catalog = (() => {
  const ARTEN = ['Gemüse', 'Blumen', 'Gehölze', 'Bäume', 'Sonstiges'];
  const KINDS = { V: 'Vorziehen', A: 'Aussaat', P: 'Auspflanzen', S: 'Schnitt', E: 'Ernte', W: 'Winterschutz', L: 'Einlagern' };
  const SOURCES = { D: 'Gartenakademie RLP', L: 'LWG Bayern', N: 'NABU', '-': 'nicht geprüft', E: 'eigene Angabe' };

  const ROWS = `
Tomate|0||V:3:- P:5:L E:7-10:L|60x50:L
Paprika|0||V:2-3:- P:5:L E:8-10:L|60x40:L
Gurke|0||V:4:- P:5:L E:7:L|60x30:L
Zucchini|0||V:4:D P:5:D E:7-10:D|100x100:D
Kürbis|0||V:4:- P:5:- E:9-10:-|100x100:-
Buschbohne|0||A:5:L E:7-8:L|40x6:L
Stangenbohne|0||A:5:L E:7-10:L|60x50:L
Zuckererbse|0||A:3:D E:7:D|40x3:D
Möhre|0||A:3:L E:6-7:L|25x2:L
Pastinake|0||A:4:D E:9-11:D|30x15:D
Radieschen|0||A:3-5:L E:4-6:L|15x4:L
Rettich|0||A:3-4:L E:5-6:L|20x15:L
Kartoffel|0||P:4:L E:7:L|60x30:L
Pflücksalat|0||P:3-4:L E:4-6:L|25x25:L
Eissalat|0||A:4-7:D E:5-9:D|30x35:D
Spinat|0||A:3:L E:5:L|20x10:L
Mangold|0||A:4-5:D E:6-10:D|30x20:D
Grünkohl|0||A:5:D P:7:D E:11-12:D|40x40:D
Brokkoli|0||A:4:D E:7-10:D|50x50:D
Fenchel|0|i|A:7:D E:10-11:D|40x25:D
Schalotte|0||P:3:D E:7:D|20x12:D
Zwiebel|0||P:3-4:- E:8:-|30x10:-
Rote Bete|0||A:4-6:- E:7-10:-|30x10:-
Kohlrabi|0||V:3:- P:4:- E:6-7:-|30x30:-
Schnittlauch|4|si|S:4-9:-|25x25:-
Petersilie|4||A:3-7:- E:6-10:-|25x10:-
Basilikum|4||V:4:- P:5:- E:6-9:-|25x25:-
Dill|4|i|A:4-6:- E:6-9:-|25x10:-
Salbei|4|si|S:3-4:- E:5-9:-|
Zitronenmelisse|4|si|E:5-9:- S:10:-|
Oregano|4|si|E:6-9:- S:3:-|
Minze|4|si|E:5-9:- S:10:-|
Thymian|4|sj|S:4:- E:5-9:-|
Dahlie|1|j|V:3:- P:5:- L:10-11:-|
Ringelblume|1|i|A:4-5:- S:6-9:-|
Kornblume|1|i|A:3-4:-|
Sonnenblume|1|j|A:4-5:-|
Lavendel|1|sj|S:3-4:- S:7-8:-|
Echinacea|1|sj|S:3:-|
Aster|1|sj|S:3:-|
Pfingstrose|1|sj|S:10-11:-|
Akelei|1|si|S:6-7:-|
Fetthenne|1|sj|S:3:-|
Frauenmantel|1|s|S:7:-|
Krokus|1|si|P:9-10:-|
Zierapfel|3|j|S:2-3:-|
Apfel|3|i|S:2-3:- E:8-10:-|
Kirsche|3|j|E:6-7:- S:7-8:-|
Walnuss|3||S:8:- E:9-10:-|
Himbeere|2|i|E:6-9:- S:8-10:-|
Johannisbeere|2|j|E:6-7:- S:7-8:-|
Erdbeere|4|sj|P:8:- W:11:- E:6-7:-|60x30:-
Hecke (Laubgehölz)|2||S:6-7:-|
Holunder|2|i|E:8-9:- S:2:-|
Feldsalat|0||A:8-9:- E:10-12:-|15x5:-
Lauch|0||P:5-6:- E:9-11:-|30x15:-
Knoblauch|0||P:10:- E:7:-|25x10:-
Sellerie|0||V:3:- P:5:- E:9-10:-|40x40:-`;

  const list = ROWS.trim().split('\n').map(row => {
    const [name, art, flags, tasks, space] = row.split('|');
    const [size, spaceSource] = space.split(':');
    return {
      name,
      art: ARTEN[Number(art)],
      staude: flags.includes('s'),
      insect: flags.includes('i') ? 'N' : flags.includes('j') ? '-' : '',
      tasks: tasks.split(' ').map(t => {
        const [kind, months, source] = t.split(/:(?=[^:]*(?::|$))/);
        const [from, to] = months.split('-').map(Number);
        return { kind, from, to: to || from, source };
      }),
      spacing: size ? { row: Number(size.split('x')[0]), plant: Number(size.split('x')[1]), source: spaceSource } : null
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));

  /* Standort und "heimisch" sind Gartenwissen, nicht einzeln geprüft.
     Heimisch = die Art kommt in Deutschland auch wild vor; Zuchtsorten können abweichen. */
  const HALF = ('Möhre,Radieschen,Rettich,Pflücksalat,Eissalat,Spinat,Mangold,Feldsalat,Rote Bete,Kohlrabi,Brokkoli,Grünkohl,' +
    'Pastinake,Lauch,Sellerie,Zuckererbse,Schnittlauch,Petersilie,Zitronenmelisse,Minze,Ringelblume,Akelei,Frauenmantel,' +
    'Krokus,Johannisbeere,Himbeere,Holunder,Pfingstrose,Hecke (Laubgehölz)').split(',');
  const NATIVE = 'Akelei,Feldsalat,Himbeere,Holunder,Johannisbeere,Kirsche,Kornblume,Möhre,Oregano,Pastinake,Schnittlauch'.split(',');
  list.forEach(c => {
    c.sun = HALF.includes(c.name) ? ['S', 'H'] : ['S'];
    c.native = NATIVE.includes(c.name);
  });

  /* Katalogeintrag zu einer eigenen Pflanze, auch wenn sie z. B. "Tomate Roma" heißt. */
  const match = plant => list.find(c => c.name === plant.catalog) ||
    list.find(c => plant.name === c.name || plant.name.startsWith(c.name + ' '));
  const sunOf = p => p.sun || (match(p) || {}).sun || [];
  const nativeOf = p => p.native !== undefined ? p.native : !!(match(p) || {}).native;
  const SUN = { S: 'Sonne', H: 'Halbschatten', T: 'Schatten' };

  return { ARTEN, KINDS, SOURCES, SUN, list, match, sunOf, nativeOf };
})();
