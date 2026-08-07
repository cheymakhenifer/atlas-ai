-- =============================================================================
-- Atlas AI — Migration 0009
-- Documents : stockage cloisonné et texte exploitable par les agents
--
-- ADDITIVE et REJOUABLE.
--
-- PÉRIMÈTRE V1 : téléverser, stocker, extraire le texte, l'injecter dans le
-- contexte des agents. PAS de découpage sémantique ni de recherche vectorielle
-- — injecter le texte intégral suffit jusqu'à quelques dizaines de pages, et le
-- RAG est un chantier à part entière. Le budget de caractères est plafonné côté
-- moteur pour que la facture ne dérape pas en silence.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Bucket privé
--
-- `public = false` : aucun fichier n'est accessible par URL devinable. n8n
-- reçoit une URL SIGNÉE à durée courte, jamais un accès permanent au stockage.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  20971520, -- 20 Mo : au-delà, l'extraction de texte n'a plus de sens en ligne
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/plain',
    'text/csv',
    'text/markdown',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update
  set file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 2. Table des documents
-- -----------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,

  name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,

  -- Chemin dans le bucket. Toujours préfixé par l'organisation : c'est ce
  -- préfixe que les policies de `storage.objects` contrôlent.
  storage_path text not null unique,

  status text not null default 'uploaded'
    check (status in ('uploaded', 'processing', 'ready', 'failed')),

  /** Texte extrait par n8n. Null tant que l'extraction n'a pas abouti. */
  extracted_text text,
  extraction_error text,

  /** Résumé court produit par l'agent, affiché dans les listes. */
  summary text,

  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_organisation_idx
  on public.documents (organisation_id, created_at desc);
create index if not exists documents_ready_idx
  on public.documents (organisation_id, status) where status = 'ready';

drop trigger if exists documents_touch on public.documents;
create trigger documents_touch
  before update on public.documents
  for each row execute function public.touch_updated_at();

alter table public.documents enable row level security;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated
  using (organisation_id in (select public.current_organisation_ids()));

-- Insertion par un membre : c'est lui qui téléverse depuis l'application.
drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (organisation_id in (select public.current_organisation_ids()));

-- Suppression réservée aux administrateurs.
drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents
  for delete to authenticated
  using (public.is_organisation_admin(organisation_id));

-- Mise à jour du statut et du texte : `service_role` uniquement (webhook n8n).

drop policy if exists documents_platform_read on public.documents;
create policy documents_platform_read on public.documents
  for select to authenticated using (public.is_platform_admin());

-- -----------------------------------------------------------------------------
-- 3. Cloisonnement du stockage
--
-- Le chemin d'un fichier commence par l'identifiant de l'organisation :
--   <organisation_id>/<uuid>-<nom>
-- `storage.foldername(name)[1]` extrait ce premier segment, comparé aux
-- organisations de l'appelant. Un membre d'une autre organisation ne peut donc
-- ni lire ni écrire, même en devinant le chemin exact.
-- -----------------------------------------------------------------------------
drop policy if exists documents_storage_read on storage.objects;
create policy documents_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] in (
      select organisation_id::text from public.memberships where user_id = auth.uid()
    )
  );

drop policy if exists documents_storage_write on storage.objects;
create policy documents_storage_write on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] in (
      select organisation_id::text from public.memberships where user_id = auth.uid()
    )
  );

drop policy if exists documents_storage_delete on storage.objects;
create policy documents_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] in (
      select organisation_id::text
      from public.memberships
      where user_id = auth.uid() and role in ('owner', 'admin')
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Clôture de l'extraction — appelée par le webhook n8n
-- -----------------------------------------------------------------------------
create or replace function public.complete_document_extraction(
  p_document_id uuid,
  p_text text default null,
  p_summary text default null,
  p_error text default null
)
returns public.documents
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document public.documents%rowtype;
begin
  select * into v_document from public.documents where id = p_document_id for update;

  if not found then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;

  if p_error is not null and btrim(p_error) <> '' then
    update public.documents
    set status = 'failed', extraction_error = left(btrim(p_error), 1000)
    where id = p_document_id
    returning * into v_document;
    return v_document;
  end if;

  if p_text is null or btrim(p_text) = '' then
    raise exception 'TEXT_REQUIRED';
  end if;

  update public.documents
  set status           = 'ready',
      -- Plafond dur : un PDF de 500 pages ne doit pas gonfler la base ni le
      -- contexte des agents. Le moteur applique en plus un budget global.
      extracted_text   = left(btrim(p_text), 200000),
      summary          = nullif(btrim(coalesce(p_summary, '')), ''),
      extraction_error = null
  where id = p_document_id
  returning * into v_document;

  insert into public.activities (organisation_id, agent_slug, message, tone)
  values (
    v_document.organisation_id, null,
    'Document analysé : ' || v_document.name,
    'blue'
  );

  return v_document;
end;
$$;

revoke all on function public.complete_document_extraction(uuid, text, text, text)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Temps réel : la liste se met à jour quand l'extraction se termine.
-- -----------------------------------------------------------------------------
do $$
begin
  execute 'alter table public.documents replica identity full';

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'documents'
  ) then
    alter publication supabase_realtime add table public.documents;
  end if;
end$$;
