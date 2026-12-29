-- À exécuter dans Supabase AVANT de mettre en ligne la nouvelle version de index.html.
-- Sans ces colonnes, l'enregistrement des réponses est refusé.
alter table public.diagnostics
  add column if not exists entreprise text,
  add column if not exists fonction text;
