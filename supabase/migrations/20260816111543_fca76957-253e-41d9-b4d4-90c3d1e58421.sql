-- COURSES: limit anonymous visitors to catalog columns only (no syllabus link)
REVOKE SELECT ON public.courses FROM anon;
GRANT SELECT (id, code, title, description, department, level, credits, duration_weeks, seats, prerequisites, is_published, created_at, updated_at) ON public.courses TO anon;

-- ANNOUNCEMENTS: limit anonymous visitors to the public notice fields only
REVOKE SELECT ON public.announcements FROM anon;
GRANT SELECT (id, title, body, category, pinned, is_published, published_at) ON public.announcements TO anon;

-- CONTACT SUBMISSIONS: submissions are recorded server-side with the service role only.
REVOKE INSERT, SELECT, UPDATE, DELETE ON public.contact_submissions FROM anon;
REVOKE INSERT, DELETE ON public.contact_submissions FROM authenticated;
GRANT SELECT, UPDATE ON public.contact_submissions TO authenticated; -- gated by admin-only RLS policies
GRANT ALL ON public.contact_submissions TO service_role;
COMMENT ON TABLE public.contact_submissions IS 'Public contact form. Inserts are performed server-side with the service role; clients cannot insert. Only admins can read/update via RLS.';