-- Pile Poil : prévenir ceux qui ont déjà parié quand la prévente change, et toute l'équipe quand les paris rouvrent.
alter table pilepoil.paris add column prevente int; -- la prévente au moment du pari, comme la jauge
update pilepoil.paris p set prevente = c.prevente from pilepoil.concerts c where c.id = p.concert;
alter table pilepoil.concerts add column rouvert timestamptz; -- mise en vente repoussée alors que les paris étaient fermés

create or replace view pilepoil.paris_valides with (security_invoker = true) as
  select distinct on (p.concert, p.joueur)
    p.concert, p.joueur, p.cree, p.jauge,
    p.complet and c.gros as complet,
    case when p.complet and c.gros then p.duree end as duree,
    case when p.complet and c.gros then c.jauge else p.montant end as montant,
    p.prevente
  from pilepoil.paris p join pilepoil.concerts c on c.id = p.concert
  where p.cree < c.cloture
  order by p.concert, p.joueur, p.id desc;
