# La salle : le contrat entre la boucle de jeu et la 3D

Ce dossier appartient à la salle et à la révélation. Le reste de l'app n'importe que `index.js`, qui exporte
cinq fonctions sans framework.

Page d'essai sans serveur ni compte : `npm run dev`, puis `/pile-poil/demo/salle` (données inventées dans `demo.js`).

```js
ouvrirPari(el, { concert, moi, valeur }, { surChange(pari), surValider(pari), surScelle() })  → { detruire() }
ouvrirRevelation(el, { concert, vendus, complet, duree, moiId, joueurs, rumeurs, tour }, { surGagnant(), surFin() }) → { detruire() }
preparerRevelation([monstre])  // télécharge d'avance ce qu'il faudra à la révélation
ouvrirMonstre(el, { monstre, palette, humeur }, { surPret(), surPanne() }) → { changer({ monstre, palette, humeur }), detruire() } ou null
portraits([monstre], { palette, taille }) → Promise de [url], ou de null
```

`el` est vide et occupe tout l'écran sous l'en-tête (pari) ou tout l'écran (révélation). `surValider` renvoie une
promesse : elle échoue si le serveur refuse (réseau, ou clôture passée entre-temps) avec un `message` à afficher tel
quel, donc l'enveloppe ne se ferme qu'une fois la promesse tenue. `surScelle` est appelé ensuite, une fois l'enveloppe
rangée (environ 2,5 s) : l'app passe à l'écran « pari posé ». Un pari peut être changé jusqu'à la clôture : `valeur` est
alors le pari déjà enregistré. `surGagnant` est appelé dès que le gagnant est à l'écran : à partir de là, quitter ne fait
plus tout recommencer. Après `surFin`, l'app affiche le tableau des points et le classement, avec un bouton
pour rejouer.

```js
pari = { montant, complet, duree }
// montant : entier de 0 à concert.jauge
// complet et duree : seulement si concert.gros. complet → montant = jauge, et duree obligatoire :
//   '1h' | '3h' | 'jour' | 'releve' (complet en moins d'1 h, moins de 3 h, dans la journée, avant le relevé)
// sinon complet = false et duree = null

concert = {
  id, artiste, salle, ville,        // ville peut être vide
  date,                             // date du concert 'AAAA-MM-JJ', ou null
  jauge,                            // de 50 à 20 000
  gros,                             // relevé à J+1, pari « complet » possible
  prevente,                         // billets déjà partis avant la mise en vente, ou null
  palette,                          // 0 à 3, tourne d'un concert à l'autre (src/palettes.js)
  cloture, releve,                  // fin des paris (ISO) ; jour du relevé 'AAAA-MM-JJ'
}
moi = { id, pseudo, monstre }
monstre = { type: 0-15, couleur: 0-5, motif: 0-3, yeux: 0-4, bouche: 0-4, pose: 0-4,
            tete, visage, main }     // accessoires portés : un id de server/accessoires.js par place, ou null

joueurs = [{                        // ceux qui ont parié, du meilleur au pire
  id, pseudo, monstre,
  pari, complet, duree,             // pari : le montant
  points, bonus,                    // points comprend le bonus (100 ou 0)
  gagnant, plantade,                // PLUSIEURS possibles à égalité, ou tous ceux qui ont dit complet
  rangAvant, rangApres, moyenne,    // rangAvant null au premier pari du trimestre
}]
rumeurs = [{ joueurId, texte }]     // vide jusqu'à l'étape 4
tour                                // place du concert dans la suite des relevés (0, 1, 2…) : choisit la révélation
```

Cas à tenir : `joueurs` vide ou à un seul élément, personne en `plantade` quand tout le monde a le même score, et
`vendus` au-dessus de `jauge` (rare, mais Jeanne a le dernier mot). Les paris des autres ne quittent jamais le serveur
avant le résultat.

## Les monstres hors de la salle

`portraits` renvoie des bustes carrés à fond transparent, dans l'ordre de la liste, gardés en mémoire. `taille` est en
pixels CSS : c'est aussi elle qui règle la finesse de la trame, donc demander la taille affichée.

`ouvrirMonstre` remplit `el`, qui doit avoir une taille. Le monstre a les pieds en bas, il lui faut à peu près un carré.
Humeurs : `calme`, `content`, `fier`, `depite`, `impatient`, et quatre caractères pour des monstres côte à côte : `nerveux`,
`assure`, `inquiet`, `curieux` (`voisin: { x, y }` dit de quel côté regarder l'autre). Il suit la souris des yeux partout sur la page (pas le doigt), s'écrase sous
l'appui et saute au lâcher ; deux tapes de suite, il fait sa pose, ou chante s'il a un micro. `changer` accepte un monstre partiel
(`{ monstre: { yeux: 2 } }`) et n'agit que sur ce qui est donné.

Les deux renvoient `null` sans WebGL. Le repli dessiné peut rester en place jusqu'à `surPret`, et pour de bon après
`surPanne` (réseau coupé). Tous partagent un seul rendu WebGL (`vivant.js`), libéré quand plus rien ne s'en sert.

## Dans la cuisine

**Le pari** : un billet géant au-dessus de la scène porte le chiffre et s'encre de gauche à droite, dans le même sens que
le curseur (`billet.js`). Une seule grande forme, exprès : une salle qui se remplissait de monstres, puis de tickets, était
illisible. On règle le chiffre au curseur (chiffres ronds, avec plus de place pour les petits), avec − et + (au billet près), en touchant le billet ou au
clavier. Le monstre du joueur ne quitte pas la scène. À la validation, le talon se détache et part dans l'enveloppe.

**La révélation** : il y en a cinq, qui tournent d'un concert à l'autre (`mises.js`), jamais deux fois la même de suite et
la même pour toute l'équipe. Trois sont un compte à rebours : le nombre de billets vendus, une affiche par joueur du dernier
au premier, puis les deux meilleurs face à face. Elles diffèrent par leur finale (`finales.js`) : `projecteur` (la lumière
hésite), `podium` (une seule marche continue de monter), `paris` (les deux chiffres d'abord, les noms après). Les deux
autres sont le théâtre et la course. Règle : on doit tout comprendre sans calculer, donc pas d'écart en billets à l'écran pendant le compte à rebours.

**Le théâtre** : la salle vue depuis la scène. Les gradins montent face à nous, le soleil porte le chiffre, et la hauteur
est le nombre de billets. Les monstres sont réservés aux joueurs, le reste des places se remplit de tickets. Les places
suivent l'ordre des paris sans être proportionnelles (`placer`), sinon des paris serrés seraient illisibles.

**La course** : l'ordre d'arrivée est le classement. Le nombre de billets vendus n'apparaît qu'après la course, et rien avant
ne doit le trahir (pas même qu'un concert est complet). Jusqu'à quatre des plus loin ont un pépin (`PEPINS`), les deux
meilleurs finissent côte à côte. Tout ce qui précède l'arrivée est tiré au sort avec le numéro du concert. La question du
début couvre le chargement. Avec les animations réduites, la course laisse la place au compte à rebours.

- `index.js` : les fonctions du contrat, chargées à la demande
- `pari.js` : l'écran de pari ; `revelation.js` : le théâtre, une partition, `scenario()`, à lire de haut en bas
- `mises.js` : quelle révélation pour quel concert ; `rebours.js` : le compte à rebours ; `finales.js` : ses trois fins
- `course.js` : la course, sa caméra et ses pépins ; `piste.js` : la piste, le ruban d'arrivée et la lumière qui suit
- `billet.js` : le décor du pari ; `decor.js` : celui du théâtre ; `plateau.js` : rendu, caméra, nuit, projecteurs, boucle
- `tickets.js` : les tickets qui remplissent la salle et les confettis ; `acteurs.js` : le monstre d'un joueur et son enveloppe
- `monstres.js`, `anatomie.js`, `pate.js` : les monstres, leur squelette mou et leur peau
- `accessoires.js` : ce que les monstres portent, posé d'après la fiche de chaque forme
- `encres.js` : la trame sérigraphiée, commune à tout ce qui est en 3D
- Ajouter une forme : une fiche à la fin de `FICHES` et son nom à la fin de `TYPES` (`anatomie.js`), son fichier dans
  `moules.js`, `TRAITS` dans `ecrans/Moi.jsx`, `CORPS` dans `Tete.jsx`, et `MONSTRE` dans `server/app.js` (API à redéployer).
  Ne jamais changer l'ordre : les joueurs ont enregistré un numéro.
- Ajouter un accessoire : une ligne dans `server/accessoires.js` (sa place, sa règle, et le `gagner(…)` qui va avec), son
  dessin sous le même id dans `TETE` ou `VISAGE` (`accessoires.js`). `vives(m)` donne les encres qui se voient sur le monstre
  et sur sa pastille, `CREUX` dit de combien un chapeau s'enfonce sur les têtes pointues. Le vérifier sur les 16 formes : portrait, profil et révélation.
- Ce qui tombe sur le plus loin tourne d'un concert à l'autre (`GAGES`, `gage()` dans `server/accessoires.js`). Pour en
  ajouter un : un accessoire de plus, son id dans `GAGES`, et son dessin plat dans `OBJETS` (`rebours.js`).
- `moules/` : les monstres sculptés d'avance. Après une retouche de `anatomie.js` ou `pate.js` :
  `node src/salle/outils/cuire-moules.mjs`

`pas(dt)` et `dessiner()`, renvoyés par `creerPari` et `creerRevelation`, servent à avancer l'animation à la main (tests, captures).
