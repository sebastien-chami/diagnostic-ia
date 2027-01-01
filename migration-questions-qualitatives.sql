-- À exécuter dans Supabase AVANT de mettre en ligne la version à 15 questions.
-- Sans ces colonnes, l'enregistrement des réponses est refusé.
-- Redéployer ensuite la fonction alerte-diagnostic : les piliers sont notés sur 6, et non plus sur 9.
alter table public.diagnostics
  add column if not exists usages jsonb,
  add column if not exists preoccupation text,
  add column if not exists situation text check (char_length(situation) <= 800);
