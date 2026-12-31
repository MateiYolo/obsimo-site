-- Pile Poil : l'équipe s'inscrit toute seule avec un lien secret, que Jeanne envoie et peut changer.
create table pilepoil.invitation (
  seule boolean primary key default true check (seule), -- une seule ligne : un seul lien à la fois
  secret text not null default left(replace(gen_random_uuid()::text, '-', ''), 20)
);
insert into pilepoil.invitation default values;

-- Un code peut partir vers quelqu'un qui n'est pas encore joueur : son compte se crée quand il rentre le bon code.
alter table pilepoil.codes alter column joueur drop not null;
alter table pilepoil.codes add column email text;
alter table pilepoil.codes add check ((joueur is null) <> (email is null));
create index on pilepoil.codes (email, id) where email is not null;
