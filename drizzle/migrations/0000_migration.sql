CREATE TABLE public.app_documents (
  collection text NOT NULL,
  id text NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, id)
);
CREATE INDEX app_documents_user_collection_idx ON public.app_documents (user_id, collection);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_documents TO authenticated;
GRANT ALL ON public.app_documents TO service_role;
ALTER TABLE public.app_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own docs select" ON public.app_documents FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own docs insert" ON public.app_documents FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own docs update" ON public.app_documents FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "own docs delete" ON public.app_documents FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Applies a batch of document writes atomically as the calling user (RLS applies).
CREATE OR REPLACE FUNCTION public.apply_doc_ops(ops jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  op jsonb;
  kind text;
  cur jsonb;
  k text;
  v jsonb;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  FOR op IN SELECT * FROM jsonb_array_elements(ops) LOOP
    kind := op->>'op';
    IF kind = 'set' THEN
      INSERT INTO app_documents (collection, id, user_id, data, updated_at)
      VALUES (op->>'col', op->>'id', uid, (op->'data') || jsonb_build_object('userId', uid::text), now())
      ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
      WHERE app_documents.user_id = uid;
    ELSIF kind = 'update' THEN
      SELECT data INTO cur FROM app_documents WHERE collection = op->>'col' AND id = op->>'id' FOR UPDATE;
      IF cur IS NULL THEN RAISE EXCEPTION 'No document to update: %/%', op->>'col', op->>'id'; END IF;
      FOR k, v IN SELECT * FROM jsonb_each(op->'data') LOOP
        IF jsonb_typeof(v) = 'object' AND v ? '__inc' THEN
          cur := jsonb_set(cur, ARRAY[k], to_jsonb(COALESCE(NULLIF(cur->>k,'')::numeric, 0) + (v->>'__inc')::numeric));
        ELSE
          cur := jsonb_set(cur, ARRAY[k], v);
        END IF;
      END LOOP;
      UPDATE app_documents SET data = cur, updated_at = now() WHERE collection = op->>'col' AND id = op->>'id';
    ELSIF kind = 'delete' THEN
      DELETE FROM app_documents WHERE collection = op->>'col' AND id = op->>'id';
    END IF;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.apply_doc_ops(jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_doc_ops(jsonb) FROM anon, public;

ALTER PUBLICATION supabase_realtime ADD TABLE public.app_documents;