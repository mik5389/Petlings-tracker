-- Run ONLY in your Petlings Supabase project after backing up the database.
-- Expands farm allowlists; does not alter existing animal/recipe records.
BEGIN;
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname, rel.relname AS table_name, pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid=con.conrelid
    JOIN pg_namespace ns ON ns.oid=rel.relnamespace
    WHERE ns.nspname='public' AND rel.relname IN ('animals','recipes')
      AND con.contype='c' AND pg_get_constraintdef(con.oid) ILIKE '%farm%'
  LOOP
    IF c.definition ILIKE '%main%' AND c.definition ILIKE '%sea%' AND
       (c.definition ILIKE '%space%' OR c.definition ILIKE '%ANY%') THEN
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', c.table_name, c.conname);
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (farm IN (''main'',''sea'',''space'',''sky''))',c.table_name,c.conname);
    ELSE
      RAISE EXCEPTION 'Review unexpected farm constraint on %: %',c.table_name,c.definition;
    END IF;
  END LOOP;
END $$;
COMMIT;
SELECT farm,count(*) AS animals FROM public.animals GROUP BY farm ORDER BY farm;
SELECT farm,count(*) AS recipes FROM public.recipes GROUP BY farm ORDER BY farm;
