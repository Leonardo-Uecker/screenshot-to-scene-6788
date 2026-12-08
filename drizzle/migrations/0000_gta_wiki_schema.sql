
create type public.app_role as enum ('admin','moderator','user');
create type public.article_status as enum ('draft','pending','published','rejected');
create type public.article_reliability as enum ('official','unconfirmed','theory');

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text,
  avatar_url text,
  bio text not null default '',
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  constraint profiles_bio_len check (char_length(bio) <= 500),
  constraint profiles_display_len check (display_name is null or char_length(display_name) <= 60)
);
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Users update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$fn$;
create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin','moderator'))
$fn$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

create policy "Read own roles or admin reads all" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins grant roles" on public.user_roles for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins revoke roles" on public.user_roles for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- CATEGORIES
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_pt text not null,
  name_en text not null,
  description_pt text not null default '',
  description_en text not null default '',
  image_url text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.categories to anon;
grant select, insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;
create policy "Categories are public" on public.categories for select to anon, authenticated using (true);
create policy "Admins insert categories" on public.categories for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins update categories" on public.categories for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete categories" on public.categories for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- ARTICLES
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  search_text text not null default '',
  cover_url text,
  category_id uuid not null references public.categories(id) on delete restrict,
  author_id uuid references public.profiles(id) on delete set null,
  status public.article_status not null default 'draft',
  reliability public.article_reliability not null default 'unconfirmed',
  has_spoiler boolean not null default false,
  sources text not null default '',
  rejection_reason text,
  is_featured boolean not null default false,
  likes_count int not null default 0,
  favorites_count int not null default 0,
  comments_count int not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint articles_title_len check (char_length(title) between 3 and 160),
  constraint articles_summary_len check (char_length(summary) <= 400),
  constraint articles_sources_len check (char_length(sources) <= 3000),
  constraint articles_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create index articles_status_published_idx on public.articles (status, published_at desc);
create index articles_category_idx on public.articles (category_id);
create index articles_author_idx on public.articles (author_id);
grant select on public.articles to anon;
grant select, insert, update, delete on public.articles to authenticated;
grant all on public.articles to service_role;
alter table public.articles enable row level security;
create policy "Visitors read published articles" on public.articles for select to anon using (status = 'published');
create policy "Members read published, own, or staff reads all" on public.articles for select to authenticated
  using (status = 'published' or author_id = auth.uid() or public.is_staff(auth.uid()));
create policy "Members create own articles" on public.articles for insert to authenticated with check (author_id = auth.uid());
create policy "Authors or admins update articles" on public.articles for update to authenticated
  using (author_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (author_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Authors or admins delete articles" on public.articles for delete to authenticated
  using (author_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create or replace function public.articles_guard() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_admin boolean;
  v_text text;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  new.updated_at := now();
  select string_agg(t #>> '{}', ' ') into v_text from jsonb_path_query(new.content, '$.**.text') t;
  new.search_text := coalesce(v_text, '');
  if auth.uid() is not null then
    v_admin := public.has_role(auth.uid(), 'admin');
    if not v_admin then
      if tg_op = 'INSERT' then
        new.author_id := auth.uid();
        new.is_featured := false;
        new.likes_count := 0; new.favorites_count := 0; new.comments_count := 0;
        new.rejection_reason := null;
        new.published_at := null;
      else
        new.author_id := old.author_id;
        new.is_featured := old.is_featured;
        new.likes_count := old.likes_count; new.favorites_count := old.favorites_count; new.comments_count := old.comments_count;
        new.rejection_reason := old.rejection_reason;
        new.published_at := old.published_at;
      end if;
      -- Members can never publish by themselves: anything else goes back to the approval queue.
      if new.status not in ('draft','pending') then new.status := 'pending'; end if;
    end if;
  end if;
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $fn$;
create trigger articles_guard_trg before insert or update on public.articles
  for each row execute function public.articles_guard();

-- ARTICLE IMAGES
create table public.article_images (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  url text not null,
  caption text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index article_images_article_idx on public.article_images (article_id);
grant select on public.article_images to anon;
grant select, insert, update, delete on public.article_images to authenticated;
grant all on public.article_images to service_role;
alter table public.article_images enable row level security;
create policy "Images follow article visibility (visitors)" on public.article_images for select to anon
  using (exists (select 1 from public.articles a where a.id = article_id));
create policy "Images follow article visibility (members)" on public.article_images for select to authenticated
  using (exists (select 1 from public.articles a where a.id = article_id));
create policy "Authors or admins add images" on public.article_images for insert to authenticated
  with check (exists (select 1 from public.articles a where a.id = article_id and (a.author_id = auth.uid() or public.has_role(auth.uid(), 'admin'))));
create policy "Authors or admins remove images" on public.article_images for delete to authenticated
  using (exists (select 1 from public.articles a where a.id = article_id and (a.author_id = auth.uid() or public.has_role(auth.uid(), 'admin'))));

-- FAVORITES
create table public.favorites (
  user_id uuid not null,
  article_id uuid not null references public.articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);
grant select, insert, delete on public.favorites to authenticated;
grant all on public.favorites to service_role;
alter table public.favorites enable row level security;
create policy "Read own favorites" on public.favorites for select to authenticated using (user_id = auth.uid());
create policy "Add own favorites" on public.favorites for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.articles a where a.id = article_id and a.status = 'published'));
create policy "Remove own favorites" on public.favorites for delete to authenticated using (user_id = auth.uid());

-- LIKES
create table public.likes (
  user_id uuid not null,
  article_id uuid not null references public.articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);
grant select, insert, delete on public.likes to authenticated;
grant all on public.likes to service_role;
alter table public.likes enable row level security;
create policy "Read own likes" on public.likes for select to authenticated using (user_id = auth.uid());
create policy "Add own likes" on public.likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.articles a where a.id = article_id and a.status = 'published'));
create policy "Remove own likes" on public.likes for delete to authenticated using (user_id = auth.uid());

-- COMMENTS
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  constraint comments_len check (char_length(content) between 1 and 2000)
);
create index comments_article_idx on public.comments (article_id, created_at desc);
grant select on public.comments to anon;
grant select, insert, delete on public.comments to authenticated;
grant all on public.comments to service_role;
alter table public.comments enable row level security;
create policy "Comments are public" on public.comments for select to anon, authenticated using (true);
create policy "Members comment on published articles" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.articles a where a.id = article_id and a.status = 'published'));
create policy "Authors or staff delete comments" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_staff(auth.uid()));

-- REPORTS
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  article_id uuid references public.articles(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  constraint reports_reason_len check (char_length(reason) between 3 and 1000),
  constraint reports_status check (status in ('open','resolved','dismissed')),
  constraint reports_target check (article_id is not null or comment_id is not null)
);
grant select, insert, update on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
create policy "Members file reports" on public.reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
create policy "Reporter or staff read reports" on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_staff(auth.uid()));
create policy "Staff resolve reports" on public.reports for update to authenticated using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  article_id uuid references public.articles(id) on delete cascade,
  title text not null default '',
  body text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Read own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Update own notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Delete own notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- has_role / is_staff must never be reachable by visitors through a policy
do $chk$
begin
  if exists (select 1 from pg_policies where roles && array['public','anon']::name[]
             and concat(qual, ' ', with_check) ~ '(has_role|is_staff)\(') then
    raise exception 'a policy that calls has_role/is_staff still applies to anon';
  end if;
end $chk$;

-- COUNTERS
create or replace function public.bump_article_counter() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_col text := tg_argv[0];
  v_id uuid;
  v_delta int;
begin
  if tg_op = 'INSERT' then v_id := new.article_id; v_delta := 1;
  else v_id := old.article_id; v_delta := -1; end if;
  execute format('update public.articles set %I = greatest(%I + $1, 0) where id = $2', v_col, v_col) using v_delta, v_id;
  return null;
end $fn$;
create trigger favorites_count_trg after insert or delete on public.favorites for each row execute function public.bump_article_counter('favorites_count');
create trigger likes_count_trg after insert or delete on public.likes for each row execute function public.bump_article_counter('likes_count');
create trigger comments_count_trg after insert or delete on public.comments for each row execute function public.bump_article_counter('comments_count');

-- NOTIFICATION TRIGGERS
create or replace function public.notify_article_status() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if new.author_id is not null and new.status is distinct from old.status and new.status in ('published','rejected') then
    insert into public.notifications (user_id, type, article_id, title, body)
    values (new.author_id, case when new.status = 'published' then 'article_approved' else 'article_rejected' end,
            new.id, new.title, case when new.status = 'rejected' then new.rejection_reason else null end);
  end if;
  return null;
end $fn$;
create trigger articles_notify_trg after update on public.articles for each row execute function public.notify_article_status();

create or replace function public.notify_new_comment() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_author uuid; v_title text;
begin
  select author_id, title into v_author, v_title from public.articles where id = new.article_id;
  if v_author is not null and v_author <> new.user_id then
    insert into public.notifications (user_id, type, article_id, title, body)
    values (v_author, 'new_comment', new.article_id, v_title, left(new.content, 140));
  end if;
  return null;
end $fn$;
create trigger comments_notify_trg after insert on public.comments for each row execute function public.notify_new_comment();

-- SIGNUP: profile + default role; owner e-mail becomes admin once confirmed
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_base text; v_candidate text; v_n int := 0;
begin
  v_base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'user'), '[^a-zA-Z0-9_]', '', 'g'));
  v_base := left(v_base, 20);
  if char_length(v_base) < 3 then v_base := 'user' || v_base; end if;
  v_candidate := v_base;
  while exists (select 1 from public.profiles where username = v_candidate) and v_n < 30 loop
    v_n := v_n + 1;
    v_candidate := v_base || (floor(random() * 9000) + 1000)::int::text;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, v_candidate,
          left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', v_candidate), 60),
          new.raw_user_meta_data->>'avatar_url');
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict do nothing;
  return new;
end $fn$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.grant_owner_admin() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if new.email_confirmed_at is not null and lower(new.email) = 'leonardolimauecker@gmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $fn$;
create trigger on_auth_user_confirmed after insert or update of email_confirmed_at on auth.users for each row execute function public.grant_owner_admin();

revoke execute on function public.articles_guard() from public, anon, authenticated;
revoke execute on function public.bump_article_counter() from public, anon, authenticated;
revoke execute on function public.notify_article_status() from public, anon, authenticated;
revoke execute on function public.notify_new_comment() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.grant_owner_admin() from public, anon, authenticated;

-- STORAGE (bucket "media"): everyone can view, members write only inside their own folder
create policy "Media is viewable" on storage.objects for select to anon, authenticated using (bucket_id = 'media');
create policy "Members upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Members update own files" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Members delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- SEED: categories
insert into public.categories (slug, name_pt, name_en, description_pt, description_en, image_url, sort_order) values
('historia','História e enredo','Story and plot','Protagonistas, personagens e o que já se sabe sobre a trama de GTA VI.','Protagonists, characters and what is known so far about the plot of GTA VI.','/__l5e/assets-v1/76c76d1d-523a-4be8-a680-29de5545f084/gta-wiki-story.jpg',1),
('mapa','Mapa completo e cidades','Full map and cities','O estado de Leonida, Vice City e as regiões apresentadas oficialmente.','The state of Leonida, Vice City and the officially presented regions.','/__l5e/assets-v1/5c5a7cba-1db5-40a9-a790-e31c5abf28bf/gta-wiki-map.jpg',2),
('veiculos','Carros, motos e veículos','Cars, bikes and vehicles','Tudo o que roda, navega e voa nos materiais divulgados.','Everything that drives, sails and flies in the released material.','/__l5e/assets-v1/4697c616-9dd8-430e-ac42-0e60f44888c0/gta-wiki-vehicles.jpg',3),
('armas','Armas e equipamentos','Weapons and equipment','Arsenal e equipamentos vistos nos trailers e imagens oficiais.','Arsenal and gear seen in trailers and official images.','/__l5e/assets-v1/122eaedf-14ea-4810-a8a5-ae907db6cd4e/gta-wiki-gear.jpg',4),
('animais','Animais e vida selvagem','Animals and wildlife','A fauna de Leonida: dos pântanos às praias.','The wildlife of Leonida: from the swamps to the beaches.','/__l5e/assets-v1/943df8e7-1496-4be3-840e-147295039890/gta-wiki-wildlife.jpg',5),
('missoes','Missões e atividades','Missions and activities','Missões, golpes e atividades paralelas.','Missions, heists and side activities.','/__l5e/assets-v1/3d4fb279-d1ae-48f1-b8b7-ea848626943f/gta-wiki-missions.jpg',6),
('segredos','Segredos e Easter Eggs','Secrets and Easter Eggs','Detalhes escondidos, referências e mistérios.','Hidden details, references and mysteries.','/__l5e/assets-v1/bd144306-9904-4897-ac56-ac4e72532da7/gta-wiki-secrets.jpg',7),
('teorias','Teorias dos fãs','Fan theories','Especulações da comunidade, sempre identificadas como teorias.','Community speculation, always labeled as theories.','/__l5e/assets-v1/db62f3d5-0cba-4db7-9242-f5bad79c4126/gta-wiki-theories.jpg',8),
('comparacoes','Comparações entre GTA 5 e GTA 6','GTA 5 vs GTA 6 comparisons','O que muda de Los Santos para Leonida.','What changes from Los Santos to Leonida.','/__l5e/assets-v1/9d2f0b6a-d83f-4296-8ad7-fd0732cdedf9/gta-wiki-compare.jpg',9),
('noticias','Notícias e atualizações','News and updates','Anúncios oficiais e novidades sobre o jogo.','Official announcements and news about the game.','/__l5e/assets-v1/07e105fe-326d-444f-8283-ff3689520a38/gta-wiki-news.jpg',10),
('curiosidades','Curiosidades sobre GTA 6','GTA 6 trivia','Fatos curiosos sobre os trailers e a produção.','Fun facts about the trailers and the production.','/__l5e/assets-v1/254e3c1d-3b20-4ba3-907f-8a247f158c20/gta-wiki-trivia.jpg',11);

-- SEED helpers (dropped at the end)
create function public._seed_txt(t text) returns jsonb language sql immutable as $fn$
  select jsonb_build_array(jsonb_build_object('type','text','text',t))
$fn$;
create function public._seed_doc(src text) returns jsonb language plpgsql as $fn$
declare
  v_blocks text[]; b text; v_out jsonb := '[]'::jsonb; v_items jsonb; ln text;
begin
  v_blocks := regexp_split_to_array(trim(src), E'\n\\s*\n');
  foreach b in array v_blocks loop
    b := trim(b);
    if b = '' then continue; end if;
    if b like '## %' then
      v_out := v_out || jsonb_build_object('type','heading','attrs',jsonb_build_object('level',2),'content',public._seed_txt(substr(b,4)));
    elsif b like '### %' then
      v_out := v_out || jsonb_build_object('type','heading','attrs',jsonb_build_object('level',3),'content',public._seed_txt(substr(b,5)));
    elsif b like '- %' then
      v_items := '[]'::jsonb;
      foreach ln in array regexp_split_to_array(b, E'\n') loop
        v_items := v_items || jsonb_build_object('type','listItem','content',jsonb_build_array(jsonb_build_object('type','paragraph','content',public._seed_txt(regexp_replace(trim(ln),'^- ','')))));
      end loop;
      v_out := v_out || jsonb_build_object('type','bulletList','content',v_items);
    elsif b like '> %' then
      v_out := v_out || jsonb_build_object('type','blockquote','content',jsonb_build_array(jsonb_build_object('type','paragraph','content',public._seed_txt(substr(b,3)))));
    else
      v_out := v_out || jsonb_build_object('type','paragraph','content',public._seed_txt(regexp_replace(b, E'\\s*\n\\s*', ' ', 'g')));
    end if;
  end loop;
  return jsonb_build_object('type','doc','content',v_out);
end $fn$;
create function public._seed_article(p_slug text, p_title text, p_summary text, p_cat text, p_rel public.article_reliability, p_cover text, p_featured boolean, p_days int, p_spoiler boolean, p_body text)
returns void language sql as $fn$
  insert into public.articles (slug, title, summary, content, cover_url, category_id, status, reliability, has_spoiler, is_featured, sources, published_at, created_at)
  select p_slug, p_title, p_summary, public._seed_doc(p_body), p_cover, c.id, 'published', p_rel, p_spoiler, p_featured,
         E'Trailer 1 de Grand Theft Auto VI (dezembro de 2023)\nTrailer 2 de Grand Theft Auto VI (maio de 2025)\nSite oficial da Rockstar Games (rockstargames.com/VI)',
         now() - make_interval(days => p_days), now() - make_interval(days => p_days)
  from public.categories c where c.slug = p_cat
$fn$;

select public._seed_article('lucia-e-jason','Lucia e Jason: os protagonistas de GTA VI','Quem são Lucia Caminos e Jason Duval, a dupla no centro da história, segundo o material oficial.','historia','official','/__l5e/assets-v1/76c76d1d-523a-4be8-a680-29de5545f084/gta-wiki-story.jpg',true,2,false,$a$
GTA VI acompanha dois protagonistas: Lucia Caminos e Jason Duval. Este artigo reúne apenas o que foi apresentado nos trailers e no site oficial da Rockstar Games, e separa isso do que ainda é especulação.

## O que é oficial

### Jason Duval

Segundo o site oficial, Jason cresceu cercado de golpistas e criminosos. Depois de uma passagem pelo Exército, foi parar nas Leonida Keys, onde trabalha para traficantes locais. O segundo trailer o mostra em seu dia a dia nas Keys antes de os planos mudarem.

### Lucia Caminos

Lucia aprendeu a lutar com o pai ainda criança. O material oficial diz que ela foi presa na Penitenciária de Leonida por defender a família e que saiu de lá por pura sorte. O primeiro trailer abre justamente com Lucia em uma entrevista dentro da prisão.

### A premissa

A sinopse oficial fala de um golpe fácil que dá errado. A partir daí, o casal se vê no meio de uma conspiração criminosa que atravessa todo o estado de Leonida, e os dois precisam confiar um no outro para sair vivos.

## O que ainda não foi confirmado

- Como exatamente os dois se conheceram.
- Se será possível alternar livremente entre os personagens, como em GTA V.
- Quanto tempo de história se passa dentro e fora de Vice City.

## Teorias dos fãs

> As ideias abaixo são especulação da comunidade e não têm confirmação oficial.

Parte dos fãs acredita que a relação do casal será testada por uma traição ao longo da trama. Não há nenhuma evidência oficial disso: trata-se apenas de uma leitura de cenas rápidas dos trailers.
$a$);

select public._seed_article('vice-city','Vice City: a capital do sol e do neon','A cidade mais famosa de Leonida volta à série. Veja o que os trailers e o site oficial mostram.','mapa','official','/__l5e/assets-v1/e20144cc-4663-44e1-890a-d06725dcc5cf/gta-wiki-hero.jpg',true,4,false,$a$
Vice City é a principal cidade apresentada em GTA VI. A cidade já havia aparecido na série, mas agora surge em uma versão contemporânea, dentro do estado fictício de Leonida.

## O que é oficial

- Vice City faz parte do estado de Leonida.
- Os trailers mostram praias lotadas, hotéis em estilo art déco, avenidas com palmeiras, marinas e bairros residenciais.
- O site oficial descreve a cidade como um lugar de glamour, agitação e ganância.
- Várias cenas dos trailers imitam vídeos de redes sociais gravados pelos próprios moradores.

## Inspiração

A cidade é claramente inspirada em Miami, na Flórida. Essa leitura é consenso entre os fãs e é coerente com tudo o que foi mostrado, embora os nomes de bairros e pontos turísticos do jogo sejam fictícios.

## O que ainda não foi confirmado

- O tamanho total da cidade em comparação com Los Santos.
- A lista completa de bairros e seus nomes.
- Quantos interiores poderão ser explorados.

Sempre que novas informações oficiais forem divulgadas, este artigo pode ser atualizado pela comunidade.
$a$);

select public._seed_article('estado-de-leonida','O estado de Leonida e suas regiões','Um guia das regiões de Leonida apresentadas oficialmente pela Rockstar Games.','mapa','official','/__l5e/assets-v1/5c5a7cba-1db5-40a9-a790-e31c5abf28bf/gta-wiki-map.jpg',true,6,false,$a$
Leonida é o estado fictício onde se passa GTA VI. Ele é inspirado na Flórida e vai muito além de Vice City.

## Regiões apresentadas oficialmente

O site oficial da Rockstar Games apresenta seis áreas:

- Vice City: a grande metrópole do estado.
- Leonida Keys: um arquipélago tropical, onde Jason vive no início da história.
- Grassrivers: uma região de pântanos e natureza selvagem.
- Port Gellhorn: uma cidade costeira que já viveu dias melhores.
- Ambrosia: uma área ligada à indústria e à vida do interior.
- Mount Kalaga National Park: um parque nacional com montanhas e áreas de caça e pesca.

## O que ainda não foi confirmado

- O mapa completo não foi divulgado oficialmente.
- Não se sabe como as regiões se conectam nem as distâncias entre elas.
- Mapas que circulam na internet são montagens feitas por fãs a partir dos trailers.

> Mapas feitos pela comunidade são estimativas. Trate qualquer mapa não oficial como especulação.
$a$);

select public._seed_article('personagens-secundarios','Personagens secundários já apresentados','Cal, Boobie Ike, Dre''Quan, Real Dimez, Raul e Brian: quem é quem no material oficial.','historia','official','/__l5e/assets-v1/07e105fe-326d-444f-8283-ff3689520a38/gta-wiki-news.jpg',false,8,false,$a$
Além de Lucia e Jason, a Rockstar Games apresentou outros personagens em seu site oficial. As descrições abaixo resumem esse material.

## Personagens apresentados

- Cal Hampton: amigo de Jason, adepto de teorias da conspiração.
- Boobie Ike: figura conhecida de Vice City, com negócios que vão de imóveis a um estúdio de gravação.
- Dre'Quan Priest: empresário do ramo musical ligado à gravadora Only Raw Records.
- Real Dimez: dupla de rap formada por Bae-Luxe e Roxy.
- Raul Bautista: assaltante de bancos experiente.
- Brian Heder: contrabandista veterano das Keys, para quem Jason trabalha.

## O que ainda não foi confirmado

- O papel exato de cada personagem nas missões.
- Quais deles são aliados e quais são antagonistas ao longo da história.
- Se haverá outros personagens importantes ainda não revelados.
$a$);

select public._seed_article('veiculos-vistos-nos-trailers','Veículos vistos nos trailers','Um panorama dos tipos de veículos que aparecem nos trailers. Nomes e listas completas ainda não são oficiais.','veiculos','unconfirmed','/__l5e/assets-v1/4697c616-9dd8-430e-ac42-0e60f44888c0/gta-wiki-vehicles.jpg',true,9,false,$a$
Os trailers de GTA VI mostram uma grande variedade de veículos. Este artigo descreve apenas tipos de veículos visíveis nas cenas. A lista oficial de modelos e nomes não foi divulgada.

## O que dá para ver nos trailers

- Carros esportivos e conversíveis circulando pela orla.
- Muscle cars, picapes e utilitários.
- Motocicletas.
- Lanchas e barcos de pesca.
- Airboats, os barcos de hélice típicos de regiões pantanosas.
- Aviões e helicópteros.

## O que ainda não foi confirmado

- Os nomes dos modelos. Listas com nomes que circulam na internet são identificações feitas por fãs, com base em jogos anteriores.
- O número total de veículos.
- Detalhes de personalização e de dirigibilidade.

> Tudo o que não aparece em material oficial deve ser tratado como não confirmado.
$a$);

select public._seed_article('animais-e-vida-selvagem','Animais e vida selvagem de Leonida','Jacarés, flamingos e outros animais que aparecem nos trailers de GTA VI.','animais','unconfirmed','/__l5e/assets-v1/943df8e7-1496-4be3-840e-147295039890/gta-wiki-wildlife.jpg',true,11,false,$a$
A natureza tem bastante destaque nos trailers de GTA VI, especialmente nas áreas de pântano e litoral.

## Animais vistos nos trailers

- Jacarés, inclusive em situações inusitadas dentro da cidade.
- Flamingos.
- Golfinhos.
- Pelicanos e outras aves costeiras.
- Cães.

## O que ainda não foi confirmado

- A lista completa de espécies do jogo.
- Se haverá caça, pesca ou outras atividades ligadas aos animais.
- Como os animais reagem ao jogador.

O site oficial menciona o Mount Kalaga National Park como área de caça e pesca, mas os detalhes de como isso funciona no jogo não foram apresentados.
$a$);

select public._seed_article('curiosidades-dos-trailers','Curiosidades dos trailers de GTA VI','Músicas, datas e detalhes dos dois primeiros trailers.','curiosidades','official','/__l5e/assets-v1/254e3c1d-3b20-4ba3-907f-8a247f158c20/gta-wiki-trivia.jpg',true,1,false,$a$
Os dois primeiros trailers de GTA VI renderam muita conversa. Aqui estão algumas curiosidades baseadas em informações públicas.

## Trailer 1

- Foi publicado em dezembro de 2023.
- A música é "Love Is a Long Road", de Tom Petty.
- Abre com Lucia em uma entrevista dentro da prisão.
- Várias cenas imitam vídeos de celular e transmissões ao vivo.

## Trailer 2

- Foi publicado em maio de 2025.
- A música é "Hot Together", do grupo The Pointer Sisters.
- Dá mais espaço para Jason e para a relação do casal.
- Segundo a Rockstar Games, o trailer foi capturado em um PlayStation 5.

## Vale lembrar

Datas de lançamento podem mudar. Para informações atualizadas, consulte sempre os canais oficiais da Rockstar Games.
$a$);

select public._seed_article('gta-v-vs-gta-vi','GTA V x GTA VI: o que muda','Cenário, protagonistas e época: uma comparação com base no que já é público.','comparacoes','unconfirmed','/__l5e/assets-v1/9d2f0b6a-d83f-4296-8ad7-fd0732cdedf9/gta-wiki-compare.jpg',false,13,false,$a$
Comparar GTA V e GTA VI ajuda a entender o tamanho da mudança. Esta comparação usa apenas fatos públicos e sinaliza o que ainda é incerto.

## Cenário

- GTA V: Los Santos e Blaine County, no estado de San Andreas, inspirados no sul da Califórnia.
- GTA VI: Vice City e outras regiões do estado de Leonida, inspirado na Flórida.

## Protagonistas

- GTA V: três protagonistas jogáveis, Michael, Franklin e Trevor.
- GTA VI: dois protagonistas, Lucia e Jason.

## Plataformas

- GTA V: lançado originalmente em 2013 e relançado em gerações seguintes.
- GTA VI: anunciado para PlayStation 5 e Xbox Series X|S.

## O que ainda não foi confirmado

- Diferenças de tamanho entre os mapas.
- Como funcionará a troca entre personagens.
- Detalhes do modo online.
$a$);

select public._seed_article('teorias-sobre-a-historia','Teorias dos fãs sobre a história','As teorias mais comentadas pela comunidade. Nada aqui é confirmado.','teorias','theory','/__l5e/assets-v1/db62f3d5-0cba-4db7-9242-f5bad79c4126/gta-wiki-theories.jpg',false,3,true,$a$
> Este artigo reúne teorias de fãs. Nenhuma delas foi confirmada pela Rockstar Games.

## Teoria: a conspiração envolve gente poderosa do estado

A sinopse oficial cita uma conspiração criminosa que atravessa Leonida. Fãs especulam que ela envolva figuras influentes, mas não há detalhes oficiais sobre quem está por trás dela.

## Teoria: um dos protagonistas esconde algo do outro

A partir de cenas rápidas do segundo trailer, parte da comunidade acredita que haverá um segredo entre Lucia e Jason. É uma interpretação, não um fato.

## Teoria: ligações com jogos anteriores

Alguns fãs procuram referências a personagens antigos de Vice City. Até agora, nenhum retorno de personagem foi anunciado.

## Como ler teorias

- Verifique se a fonte é oficial.
- Desconfie de "vazamentos" sem comprovação.
- Lembre que trailers são editados para criar expectativa.
$a$);

select public._seed_article('missoes-e-atividades-o-que-se-sabe','Missões e atividades: o que se sabe','O que os trailers sugerem sobre missões e atividades, e o que ainda é dúvida.','missoes','unconfirmed','/__l5e/assets-v1/3d4fb279-d1ae-48f1-b8b7-ea848626943f/gta-wiki-missions.jpg',false,15,false,$a$
A Rockstar Games ainda não detalhou a estrutura de missões de GTA VI. O que existe são cenas dos trailers e descrições do site oficial.

## O que o material oficial sugere

- A história começa com um golpe que dá errado.
- Há cenas de assaltos, perseguições e fugas em diferentes regiões.
- Raul Bautista é descrito como um assaltante de bancos experiente, o que indica que roubos têm peso na trama.

## O que ainda não foi confirmado

- O número de missões principais.
- Como funcionam os golpes e seu planejamento.
- Quais atividades paralelas estarão disponíveis.
$a$);

select public._seed_article('armas-e-equipamentos-nos-trailers','Armas e equipamentos nos trailers','Um resumo cauteloso do que aparece nos trailers. Não existe lista oficial de armas.','armas','unconfirmed','/__l5e/assets-v1/122eaedf-14ea-4810-a8a5-ae907db6cd4e/gta-wiki-gear.jpg',false,17,false,$a$
Os trailers mostram personagens armados em várias cenas, mas a Rockstar Games não divulgou a lista de armas nem como o arsenal funciona no jogo.

## O que dá para ver

- Pistolas e armas longas em cenas de ação.
- Cenas de assalto com personagens usando máscaras.

## O que ainda não foi confirmado

- Nomes, categorias e quantidade de armas.
- Sistema de personalização.
- Limites de armas que o personagem pode carregar.

Qualquer lista detalhada que circule na internet deve ser tratada como especulação.
$a$);

select public._seed_article('detalhes-escondidos-nos-trailers','Detalhes escondidos nos trailers','Pequenos detalhes que os fãs notaram nos trailers e o que eles podem ou não significar.','segredos','unconfirmed','/__l5e/assets-v1/bd144306-9904-4897-ac56-ac4e72532da7/gta-wiki-secrets.jpg',false,5,false,$a$
Fãs assistem aos trailers quadro a quadro em busca de pistas. Este artigo lista o tipo de detalhe que costuma ser encontrado, sem afirmar o que não foi confirmado.

## O que os fãs costumam notar

- Placas, outdoors e marcas fictícias ao fundo das cenas.
- Programas de TV e perfis de redes sociais fictícios.
- Personagens que aparecem em mais de uma cena.

## Cuidado com conclusões

> Um detalhe em um trailer não garante que ele exista da mesma forma no jogo final.

Easter eggs de verdade só podem ser confirmados dentro do jogo. Até lá, este espaço fica aberto para a comunidade registrar descobertas com fontes.
$a$);

select public._seed_article('onde-acompanhar-novidades-oficiais','Onde acompanhar novidades oficiais','Como saber se uma notícia sobre GTA VI é oficial.','noticias','official','/__l5e/assets-v1/07e105fe-326d-444f-8283-ff3689520a38/gta-wiki-news.jpg',false,0,false,$a$
Com tanta expectativa, é comum surgirem boatos. Esta página explica onde encontrar informações oficiais.

## Fontes oficiais

- O site da Rockstar Games e a página dedicada a GTA VI.
- O Rockstar Newswire, canal de notícias da empresa.
- Os perfis oficiais da Rockstar Games nas redes sociais.

## Como identificar boatos

- A notícia cita uma fonte oficial?
- A imagem ou o vídeo aparece em algum canal oficial?
- O texto usa termos como "supostamente" ou "segundo rumores"?

Nesta wiki, todo artigo traz um selo: oficial, não confirmado ou teoria.
$a$);

insert into public.article_images (article_id, url, caption, sort_order)
select a.id, v.url, v.caption, v.ord from public.articles a
join (values
  ('vice-city','/__l5e/assets-v1/4697c616-9dd8-430e-ac42-0e60f44888c0/gta-wiki-vehicles.jpg','Ilustração original criada para a wiki',1),
  ('vice-city','/__l5e/assets-v1/254e3c1d-3b20-4ba3-907f-8a247f158c20/gta-wiki-trivia.jpg','Ilustração original criada para a wiki',2),
  ('vice-city','/__l5e/assets-v1/07e105fe-326d-444f-8283-ff3689520a38/gta-wiki-news.jpg','Ilustração original criada para a wiki',3),
  ('estado-de-leonida','/__l5e/assets-v1/943df8e7-1496-4be3-840e-147295039890/gta-wiki-wildlife.jpg','Ilustração original criada para a wiki',1),
  ('estado-de-leonida','/__l5e/assets-v1/3d4fb279-d1ae-48f1-b8b7-ea848626943f/gta-wiki-missions.jpg','Ilustração original criada para a wiki',2)
) as v(slug, url, caption, ord) on v.slug = a.slug;

drop function public._seed_article(text, text, text, text, public.article_reliability, text, boolean, int, boolean, text);
drop function public._seed_doc(text);
drop function public._seed_txt(text);
