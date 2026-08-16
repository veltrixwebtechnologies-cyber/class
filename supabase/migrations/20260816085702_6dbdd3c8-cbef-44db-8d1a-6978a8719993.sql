INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'veltrixwebtechnologies@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.teachers (profile_id, department, designation)
SELECT id, 'General', 'Administrator' FROM auth.users WHERE email = 'veltrixwebtechnologies@gmail.com'
ON CONFLICT DO NOTHING;