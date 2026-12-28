-- Pile Poil : les accessoires de monstre déjà fêtés. Les règles sont dans pile-poil/server/accessoires.js et tout se
-- recalcule à partir des paris ; cette table garde seulement ce qui a été annoncé, pour que rien ne soit repris après coup.
create table pilepoil.gains (
  joueur uuid not null references pilepoil.joueurs on delete cascade,
  accessoire text not null,
  cree timestamptz not null default now(),
  primary key (joueur, accessoire)
);
