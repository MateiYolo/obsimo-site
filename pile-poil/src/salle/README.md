# La salle : le contrat entre la boucle de jeu et la 3D

Ce dossier appartient à la salle et à la révélation. Le reste de l'app n'importe que `index.js`, qui exporte deux
fonctions sans framework.

Page d'essai sans serveur ni compte : `npm run dev`, puis `/pile-poil/demo` (données inventées dans `demo.js`).

```js
ouvrirPari(el, { concert, moi, valeur }, { surChange(pari), surValider(pari), surScelle() })  → { detruire() }
ouvrirRevelation(el, { concert, vendus, complet, duree, moiId, joueurs, rumeurs }, { surFin() }) → { detruire() }
```

`el` est vide et occupe tout l'écran sous l'en-tête (pari) ou tout l'écran (révélation). `surValider` renvoie une
promesse : elle échoue si le serveur refuse (réseau, ou clôture passée entre-temps) avec un `message` à afficher tel
quel, donc l'enveloppe ne se ferme qu'une fois la promesse tenue. Un pari peut être changé jusqu'à la clôture : `valeur`
est alors le pari déjà enregistré. `surScelle` (facultatif) est appelé une fois l'enveloppe rangée, environ 2,5 s après la
réussite : c'est le moment de changer d'écran. Sans lui, la salle affiche elle-même « C'est sous enveloppe ». Après `surFin`, l'app affiche le tableau des points et le classement, avec un bouton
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
monstre = { type: 0-6, couleur: 0-5, motif: 0-3, yeux: 0-4, bouche: 0-4, pose: 0-4, acc: 0-4 }

joueurs = [{                        // ceux qui ont parié, du meilleur au pire
  id, pseudo, monstre,
  pari, complet, duree,             // pari : le montant
  points, bonus,                    // points comprend le bonus (100 ou 0)
  gagnant, plantade,                // PLUSIEURS possibles à égalité ; aucun gagnant possible si complet
  rangAvant, rangApres, moyenne,    // rangAvant null au premier pari du trimestre
}]
rumeurs = [{ joueurId, texte }]     // vide jusqu'à l'étape 4
```

Cas à tenir : `joueurs` vide ou à un seul élément, personne en `plantade` quand tout le monde a le même score, et
`vendus` au-dessus de `jauge` (rare, mais Jeanne a le dernier mot). Les paris des autres ne quittent jamais le serveur
avant le résultat.

## Dans la cuisine

Tout est vu depuis la scène : les gradins montent face à nous, le soleil porte le chiffre, et la hauteur dans la salle est
le nombre de billets. Un monstre vaut 1 à 1 000 billets selon la jauge (`echelle` dans `decor.js`), pour garder 60 places
au plus. Pendant la révélation, les places suivent l'ordre des paris sans être proportionnelles (`placer`), sinon des paris
serrés seraient illisibles.

- `index.js` : les deux fonctions du contrat
- `pari.js`, `revelation.js` : les deux écrans ; la révélation est une partition, `scenario()`, à lire de haut en bas
- `decor.js` : gradins, soleil, cadrages ; `plateau.js` : rendu, caméra, nuit, projecteurs, boucle
- `foule.js` : le public et les confettis ; `acteurs.js` : le monstre d'un joueur et son enveloppe
- `monstres.js`, `anatomie.js`, `pate.js` : les monstres, leur squelette mou et leur peau
- `encres.js` : la trame sérigraphiée, commune à tout ce qui est en 3D
- `moules/` : les monstres sculptés d'avance. Après une retouche de `anatomie.js` ou `pate.js` :
  `node src/salle/outils/cuire-moules.mjs`

`pas(dt)` et `dessiner()`, renvoyés par les deux fonctions, servent à avancer l'animation à la main (tests, captures).
