CREATE TABLE public.form_drafts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  form_key text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT form_drafts_form_key_len CHECK (char_length(form_key) BETWEEN 1 AND 80),
  CONSTRAINT form_drafts_data_size CHECK (pg_column_size(data) <= 32768),
  UNIQUE (user_id, form_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_drafts TO authenticated;
GRANT ALL ON public.form_drafts TO service_role;

ALTER TABLE public.form_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own drafts read" ON public.form_drafts
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own drafts insert" ON public.form_drafts
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own drafts update" ON public.form_drafts
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "own drafts delete" ON public.form_drafts
  FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TRIGGER form_drafts_updated
  BEFORE UPDATE ON public.form_drafts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();