# Ce qui fait une bonne pub Gate Away

Étude de décembre 2026, à partir de résumés de recherche web (articles non lus en entier). Ce sont des pistes à tester,
pas des preuves. Rien de fiable trouvé sur les pubs de plugins audio en particulier, ni sur le rythme des coupes.

## Constats sourcés

L'étude Meta/Toluna porte sur une centaine de pubs Reels. Les multiplicateurs sont des chances d'être dans le top 20 %
en intention d'achat : des corrélations, pas des ventes. [Source](https://ppc.land/meta-and-toluna-study-finds-emojis-lift-reels-purchase-intent-2-5x/)

- Marque et message principal dans les 5 premières secondes : 1,7×
- Dire ce que fait le produit et ce qu'il a d'unique : 5,3×
- Montrer le produit plusieurs fois (pubs de conversion) : 2,7×
- Vraies personnes et situations familières, plutôt qu'un contenu abstrait : 1,5×
- Accroche visuelle et sonore à la fois : 1,5×
- Voix + musique : 2,1×

Autres :
- Changer seulement l'accroche est une itération, pas un nouveau concept : varier l'idée, l'image et le format.
  [Source](https://jfrost.co/meta-ad-creative-best-practices/)
- Textes dans la zone sûre des Reels : rien d'important dans les 14 % du haut ni les 35 % du bas
  (ici : entre y = 270 et y = 1248). À vérifier dans Ads Manager.

## Nos choix (à valider par les tests)

Structure d'environ 15 s :
1. 0-2 s : la prod qui claque, interface et nom du plugin visibles
2. 2-5 s : plugin coupé, le son redevient plat
3. 5-10 s : on glisse une boucle de batterie, ça repart
4. 10-15 s : une phrase claire, puis « Try it in your browser »

- Concepts : plugin on/off en pleine prod ; 1 son, 5 grooves ; démo filmée au téléphone dans Ableton
- Avant/après honnête : le vrai moteur, le même gain sur toute la vidéo, jamais de triche sur le volume
- Dire « macOS » dans la pub, pour ne pas payer des clics Windows
- N'utiliser que des sons dont on a les droits pour de la pub

## TikTok pour tester, Instagram pour les gagnantes

1. Publier toutes les variantes sur TikTok, un vrai concept différent à chaque fois.
2. Sponsoriser les meilleures en **Spark Ads** : le post existant devient la pub et garde ses vues et ses likes. Minimum
   annoncé : plus de 20 $ par jour et par groupe, 50 $ si on fixe un budget de campagne ; à vérifier dans TikTok Ads
   Manager. [Source](https://reloop.so/blog/article/tiktok-spark-ads/)
3. Lancer les gagnantes sur Instagram en pubs hors profil (section suivante).

- Exporter depuis Remotion pour chaque plateforme : pas de filigrane TikTok sur Instagram, zones sûres différentes.
- Accroche et promesse dans les 3 premières secondes. [Source](https://selzee.com/blog/tiktok-ads-best-practices)
- Musique : seulement des sons dont Obsimo a tous les droits, publiés en son original. TikTok peut demander une
  confirmation de droits. [Source](https://audiodrome.net/for-creators/music-for-tiktok-ads/)
- Une vidéo qui marche sur TikTok est un bon signe, pas une garantie qu'elle vende sur Instagram.

## Instagram : tester sans publier sur le profil

- **Pubs créées dans Ads Manager** (« dark posts ») : elles n'apparaissent pas sur le profil.
  [Source](https://influee.co/blog/dark-post-on-instagram)
- **Exclure les abonnés** : pas de bouton dédié, il faut créer une audience personnalisée à partir du compte Instagram
  puis l'exclure. [Source](https://theautomate.ai/blog/meta-ads-exclusions/)
- **Trial reels** : montrés d'abord aux non-abonnés, hors de la grille. Il faudrait 200 abonnés pour un compte pro, mais
  les sources divergent ; un abonné peut quand même tomber dessus. [Source](https://outfeed.ai/blog/instagram-trial-reels/)

## Lire les résultats

- Hook rate = vues de 3 s / impressions. Moyenne d'environ 25 % selon Billo, les sources divergent : comparer surtout
  nos pubs entre elles. [Source](https://billo.app/blog/hook-rate/)
- Ensuite : coût par essai de la démo, puis coût par vente. À partir de 15 € la vente, la marge est faible.
- Ventes : Gumroad accepte le pixel Meta. [Source](https://gumroad.com/help/article/174-third-party-analytics)

## Premier test payant avec un petit budget

- D'abord TikTok gratuit, pour ne payer que 2 ou 3 vidéos déjà choisies.
- Une seule plateforme et un seul groupe de pubs : couper un petit budget en deux empêche de conclure.
- Seuil de rentabilité = coût du clic / prix de vente. À 0,40 € le clic et 15 € la vente : 2,7 %, soit 1 vente pour
  37 clics, hors frais Gumroad.
- 0 vente sur 300 clics : le vrai taux est très probablement sous 1 %, donc non rentable tel quel.
- Quelques ventes ne donnent pas un taux précis : regarder aussi la part de visiteurs qui lancent la démo et qui
  cliquent sur « Buy ».
- Avant de payer : mesurer clic sur la pub, lecture de la démo, clic sur « Buy » et vente. Un lien UTM par vidéo.

## Suivi avec Umami

Événements de la page `/gateaway/`, comptés une fois par chargement de page, sur obsimo.com uniquement :

| Événement | Quand |
|---|---|
| `gateaway-demo-play` | le son de la démo démarre |
| `gateaway-demo-loop` | une boucle est chargée dans le plugin (`loop`) |
| `gateaway-video-open` | la vidéo est ouverte |
| `gateaway-buy-click` | clic vers Gumroad (`button` : `top`, `hero` ou `bottom`) |

Un lien par vidéo, avec l'identifiant de la pub dans `utm_content` :

    https://www.obsimo.com/gateaway/?utm_source=tiktok&utm_medium=paid&utm_campaign=test1&utm_content=bypass-a

`utm_medium` : `paid` pour une pub, `organic` pour un post. `utm_source` : `tiktok` ou `instagram`.
Les ventes se lisent dans Gumroad ; elles ne sont pas reliées automatiquement à une vidéo.

## Angle « le producteur derrière le morceau »

- Ouvrir sur le passage le plus connu d'un morceau d'Obsimo, avec le nombre d'écoutes affiché, puis montrer le plugin.
- Ne dire « fait avec Gate Away » que si le plugin est vraiment dans le morceau. Sinon : « le producteur de X a créé un
  plugin » ou « je refais mon morceau avec mon plugin ».
- Dire que c'est son plugin : c'est plus crédible, et la pub reste transparente.
- Chiffre d'écoutes exact et vérifiable sur Spotify le jour de la mise en ligne.
- Vérifier les droits pub du morceau : label, distributeur, coauteurs, samples.
- Prix : pas de fausse promo. Une réduction doit partir d'un prix réellement pratiqué.
