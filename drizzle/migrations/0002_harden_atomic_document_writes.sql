CREATE OR REPLACE FUNCTION public.apply_doc_ops(ops jsonb)
RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE op jsonb; kind text; cur jsonb; k text; v jsonb; uid uuid := auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 -- Serialize every referenced key in stable order, including keys that do not exist yet.
 -- This closes the concurrent absent-check/upsert race without changing the JSON data model.
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || ':' || keys.col || ':' || keys.id, 0))
 FROM (
  SELECT DISTINCT o->>'col' AS col, o->>'id' AS id
  FROM jsonb_array_elements(ops) o
 ) keys
 ORDER BY keys.col, keys.id;
 -- Lock referenced existing rows in a stable order before validating or mutating.
 PERFORM 1 FROM app_documents d WHERE d.user_id = uid AND EXISTS (SELECT 1 FROM jsonb_array_elements(ops) o WHERE o->>'col' = d.collection AND o->>'id' = d.id) ORDER BY d.collection, d.id FOR UPDATE;
 FOR op IN SELECT * FROM jsonb_array_elements(ops) LOOP
  IF COALESCE(op->>'col', '') = '' OR COALESCE(op->>'id', '') = '' THEN RAISE EXCEPTION 'Document collection and ID are required'; END IF;
  IF op->'data' ? 'id' AND op->'data'->>'id' IS DISTINCT FROM op->>'id' THEN RAISE EXCEPTION 'Embedded document ID does not match the database document ID'; END IF;
  kind := op->>'op';
  IF kind = 'check' THEN
   SELECT data INTO cur FROM app_documents WHERE collection = op->>'col' AND id = op->>'id' AND user_id = uid FOR UPDATE;
   IF COALESCE((op->'data'->>'absent')::boolean, false) THEN
    IF cur IS NOT NULL THEN RAISE EXCEPTION 'Batch already saved. Refresh before retrying.'; END IF;
   ELSE
    IF cur IS NULL THEN RAISE EXCEPTION 'Record unavailable. Refresh before retrying.'; END IF;
    FOR k,v IN SELECT * FROM jsonb_each(op->'data'->'equals') LOOP
     IF COALESCE(cur->k, 'null'::jsonb) IS DISTINCT FROM v THEN RAISE EXCEPTION 'Stock or batch changed in another session. Refresh before retrying.'; END IF;
    END LOOP;
   END IF;
  ELSIF kind = 'set' THEN
   INSERT INTO app_documents(collection,id,user_id,data,updated_at) VALUES(op->>'col',op->>'id',uid,(op->'data') || jsonb_build_object('userId',uid::text,'id',op->>'id'),now())
   ON CONFLICT(collection,id) DO UPDATE SET data=EXCLUDED.data, updated_at=now() WHERE app_documents.user_id=uid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Document belongs to another owner'; END IF;
  ELSIF kind = 'update' THEN
   SELECT data INTO cur FROM app_documents WHERE collection=op->>'col' AND id=op->>'id' AND user_id=uid FOR UPDATE;
   IF cur IS NULL THEN RAISE EXCEPTION 'No document to update: %/%',op->>'col',op->>'id'; END IF;
   FOR k,v IN SELECT * FROM jsonb_each(op->'data') LOOP
    IF jsonb_typeof(v)='object' AND v ? '__inc' THEN cur:=jsonb_set(cur,ARRAY[k],to_jsonb(COALESCE(NULLIF(cur->>k,'')::numeric,0)+(v->>'__inc')::numeric));
    ELSE cur:=jsonb_set(cur,ARRAY[k],v); END IF;
   END LOOP;
   cur:=cur || jsonb_build_object('userId',uid::text,'id',op->>'id');
   UPDATE app_documents SET data=cur,updated_at=now() WHERE collection=op->>'col' AND id=op->>'id' AND user_id=uid;
  ELSIF kind='delete' THEN
   DELETE FROM app_documents WHERE collection=op->>'col' AND id=op->>'id' AND user_id=uid;
  ELSE RAISE EXCEPTION 'Unsupported document operation';
  END IF;
 END LOOP;
END;
$function$;