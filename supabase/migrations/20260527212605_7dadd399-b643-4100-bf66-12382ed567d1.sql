
-- Roles enum
CREATE TYPE public.app_role AS ENUM ('admin', 'teacher');
CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'justified');
CREATE TYPE public.justification_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.indicator_status AS ENUM ('pending', 'completed');

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles select all auth" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- User roles
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own role" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Auto-create profile and role on signup. Role read from raw_user_meta_data.role (default 'teacher').
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''));

  _role := COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'teacher');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Schools
CREATE TABLE public.schools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  email TEXT NOT NULL,
  principal_name TEXT NOT NULL,
  logo_url TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.schools TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schools TO authenticated;
GRANT ALL ON public.schools TO service_role;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
CREATE POLICY "schools public read" ON public.schools FOR SELECT USING (true);
CREATE POLICY "schools admin insert" ON public.schools FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "schools admin update" ON public.schools FOR UPDATE TO authenticated USING (auth.uid() = created_by);

-- Sections
CREATE TABLE public.sections (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sections TO authenticated;
GRANT ALL ON public.sections TO service_role;
ALTER TABLE public.sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sections public read" ON public.sections FOR SELECT USING (true);
CREATE POLICY "sections teacher insert" ON public.sections FOR INSERT TO authenticated WITH CHECK (auth.uid() = teacher_id);
CREATE POLICY "sections teacher update" ON public.sections FOR UPDATE TO authenticated USING (auth.uid() = teacher_id);
CREATE POLICY "sections teacher delete" ON public.sections FOR DELETE TO authenticated USING (auth.uid() = teacher_id);

-- Students
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cup TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  section_id TEXT REFERENCES public.sections(id) ON DELETE SET NULL,
  school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.students TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
CREATE POLICY "students public read" ON public.students FOR SELECT USING (true);
CREATE POLICY "students teacher write" ON public.students FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "students teacher update" ON public.students FOR UPDATE TO authenticated USING (true);
CREATE POLICY "students teacher delete" ON public.students FOR DELETE TO authenticated USING (true);

-- Attendance
CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES public.sections(id) ON DELETE SET NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  status public.attendance_status NOT NULL,
  recorded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, date)
);
GRANT SELECT ON public.attendance TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT ALL ON public.attendance TO service_role;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "attendance public read" ON public.attendance FOR SELECT USING (true);
CREATE POLICY "attendance teacher insert" ON public.attendance FOR INSERT TO authenticated WITH CHECK (auth.uid() = recorded_by);
CREATE POLICY "attendance teacher update" ON public.attendance FOR UPDATE TO authenticated USING (auth.uid() = recorded_by);

-- Alerts
CREATE TABLE public.alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'absence',
  message TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.alerts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alerts TO authenticated;
GRANT ALL ON public.alerts TO service_role;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "alerts public read" ON public.alerts FOR SELECT USING (true);
CREATE POLICY "alerts auth write" ON public.alerts FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "alerts auth update" ON public.alerts FOR UPDATE TO authenticated USING (true);

-- Justifications
CREATE TABLE public.justifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attendance_id UUID REFERENCES public.attendance(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  file_url TEXT,
  status public.justification_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.justifications TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.justifications TO authenticated;
GRANT ALL ON public.justifications TO service_role;
ALTER TABLE public.justifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "just public read" ON public.justifications FOR SELECT USING (true);
CREATE POLICY "just public insert" ON public.justifications FOR INSERT WITH CHECK (true);
CREATE POLICY "just teacher update" ON public.justifications FOR UPDATE TO authenticated USING (true);

-- Indicators
CREATE TABLE public.indicators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES public.sections(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status public.indicator_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.indicators TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.indicators TO authenticated;
GRANT ALL ON public.indicators TO service_role;
ALTER TABLE public.indicators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "indicators public read" ON public.indicators FOR SELECT USING (true);
CREATE POLICY "indicators auth write" ON public.indicators FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "indicators auth update" ON public.indicators FOR UPDATE TO authenticated USING (true);

-- Storage bucket for justification uploads (images/PDFs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('justifications', 'justifications', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "justifications public read" ON storage.objects FOR SELECT USING (bucket_id = 'justifications');
CREATE POLICY "justifications public upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'justifications');
