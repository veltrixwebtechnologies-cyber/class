-- Explicitly deny UPDATE/DELETE on the audit log (fail-closed, now documented)
DROP POLICY IF EXISTS "activity_log_no_update" ON public.activity_log;
CREATE POLICY "activity_log_no_update"
ON public.activity_log
AS RESTRICTIVE
FOR UPDATE
TO anon, authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "activity_log_no_delete" ON public.activity_log;
CREATE POLICY "activity_log_no_delete"
ON public.activity_log
AS RESTRICTIVE
FOR DELETE
TO anon, authenticated
USING (false);

REVOKE UPDATE, DELETE ON public.activity_log FROM anon, authenticated;

-- Contact submissions are written only by the trusted server (service role).
DROP POLICY IF EXISTS "contact_submissions_no_client_insert" ON public.contact_submissions;
CREATE POLICY "contact_submissions_no_client_insert"
ON public.contact_submissions
AS RESTRICTIVE
FOR INSERT
TO anon, authenticated
WITH CHECK (false);

REVOKE INSERT, DELETE ON public.contact_submissions FROM anon, authenticated;
GRANT ALL ON public.contact_submissions TO service_role;
GRANT ALL ON public.activity_log TO service_role;