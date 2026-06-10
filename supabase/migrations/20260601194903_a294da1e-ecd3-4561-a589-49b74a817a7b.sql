-- Update handle_new_user to only insert user_roles for staff roles (admin/teacher)
-- and avoid casting student/parent into the app_role enum.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _role_text text;
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''));

  _role_text := COALESCE(NEW.raw_user_meta_data->>'role', 'teacher');

  IF _role_text IN ('admin', 'teacher') THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, _role_text::public.app_role)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$function$;

-- Ensure trigger exists (it may have been created in initial migration; recreate idempotently)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();