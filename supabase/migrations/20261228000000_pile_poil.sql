-- Pile Poil (www.obsimo.com/pile-poil) : le jeu de paris d'Ovastand. Voir pile-poil/README.md.
-- Schéma à part, absent de l'API REST de Supabase : seule l'Edge Function « pile-poil » y accède. Les paris des autres
-- ne peuvent donc pas être lus depuis un navigateur avant le résultat.

create schema pilepoil;

create table pilepoil.joueurs (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  pseudo text,
  monstre jsonb not null default '{}',
  admin boolean not null default false,
  arrivee timestamptz not null default now(), -- seuls comptent les concerts qui ferment après
  depart timestamptz                          -- accès coupé, mais les paris restent
);

create table pilepoil.codes (
  id bigint generated always as identity primary key,
  joueur uuid not null references pilepoil.joueurs on delete cascade,
  empreinte text not null,
  essais int not null default 0,
  cree timestamptz not null default now(),
  expire timestamptz not null
);
create index on pilepoil.codes (joueur, id);

create table pilepoil.sessions (
  empreinte text primary key,
  joueur uuid not null references pilepoil.joueurs on delete cascade,
  vu timestamptz not null default now()
);
create index on pilepoil.sessions (joueur);

create table pilepoil.concerts (
  id int generated always as identity primary key,
  artiste text not null,
  salle text not null,
  ville text not null default '',
  date date,
  jauge int not null check (jauge between 1 and 200000),
  gros boolean not null default false,        -- relevé à J+1, pari « complet » possible
  prevente int check (prevente >= 0),
  cloture timestamptz not null,               -- mise en vente = fin des paris
  releve date not null,
  annule timestamptz,
  vendus int check (vendus >= 0),
  complet boolean not null default false,
  duree text check (duree in ('1h', '3h', 'jour', 'releve')),
  revele timestamptz,
  corrige timestamptz,
  check ((vendus is null) = (revele is null))
);

-- Une ligne par pari validé, jamais modifiée : le pari qui compte est le dernier fait avant la clôture. Si la mise en
-- vente est avancée ou repoussée, rien d'autre à changer.
create table pilepoil.paris (
  id bigint generated always as identity primary key,
  concert int not null references pilepoil.concerts on delete cascade,
  joueur uuid not null references pilepoil.joueurs on delete cascade,
  montant int not null check (montant >= 0),
  complet boolean not null default false,
  duree text check (duree in ('1h', '3h', 'jour', 'releve')),
  jauge int not null,                         -- la jauge au moment du pari, pour prévenir si elle a changé
  cree timestamptz not null default clock_timestamp()
);
create index on pilepoil.paris (concert, joueur, id desc);
create index on pilepoil.paris (joueur);

-- Révélations déjà regardées : tant qu'elle ne l'est pas, le chiffre et les points restent cachés au joueur.
create table pilepoil.vus (
  concert int not null references pilepoil.concerts on delete cascade,
  joueur uuid not null references pilepoil.joueurs on delete cascade,
  primary key (concert, joueur)
);
create index on pilepoil.vus (joueur);

create view pilepoil.paris_valides with (security_invoker = true) as
  select distinct on (p.concert, p.joueur)
    p.concert, p.joueur, p.cree, p.jauge,
    p.complet and c.gros as complet,
    case when p.complet and c.gros then p.duree end as duree,
    case when p.complet and c.gros then c.jauge else p.montant end as montant
  from pilepoil.paris p join pilepoil.concerts c on c.id = p.concert
  where p.cree < c.cloture
  order by p.concert, p.joueur, p.id desc;
