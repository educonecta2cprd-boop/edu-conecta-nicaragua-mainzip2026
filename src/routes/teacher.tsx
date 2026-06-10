import { createFileRoute, useNavigate, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ClipboardList, Users, Bell, Layers } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import { ActionCard } from "@/components/ActionCard";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/teacher")({
  head: () => ({ meta: [{ title: "Docente · EduConecta2" }] }),
  component: TeacherRouteComponent,
});

function TeacherRouteComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname !== "/teacher") {
    return <Outlet />;
  }
  return <TeacherDashboard />;
}

function TeacherDashboard() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [stats, setStats] = useState({ sections: 0, students: 0, alerts: 0 });

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return navigate({ to: "/login/$role", params: { role: "teacher" } });
      const schoolId = (data.user.user_metadata as { school_id?: string } | null)?.school_id;
      const [profile, sections, alerts, school] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle(),
        schoolId
          ? supabase.from("sections").select("id", { count: "exact", head: true }).eq("school_id", schoolId)
          : Promise.resolve({ count: 0 }),
        supabase.from("alerts").select("id", { count: "exact", head: true }).eq("resolved", false),
        schoolId
          ? supabase.from("schools").select("name").eq("id", schoolId).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setName(profile.data?.full_name ?? "Docente");
      setSchoolName((school as { data: { name?: string } | null }).data?.name ?? "");
      let studentsCount = 0;
      if (schoolId) {
        const { count } = await supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId);
        studentsCount = count ?? 0;
      }
      setStats({ sections: sections.count ?? 0, students: studentsCount, alerts: alerts.count ?? 0 });
    });
  }, [navigate]);

  return (
    <AppShell title={name || "Docente"} subtitle={schoolName ? `Docente · ${schoolName}` : "Panel docente"} showLogout>
      <div className="grid grid-cols-3 gap-3 mb-6">
        <StatCard icon={Layers} label="Secciones" value={stats.sections} />
        <StatCard icon={Users} label="Estudiantes" value={stats.students} tone="success" />
        <StatCard icon={Bell} label="Alertas" value={stats.alerts} tone="warning" />
      </div>

      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Acciones rápidas</h2>
      <div className="space-y-2.5">
        <ActionCard icon={ClipboardList} title="Tomar asistencia" description="Registrá la asistencia de hoy" to="/teacher/attendance" />
        <ActionCard icon={Layers} title="Secciones" description="Crear y ver secciones del centro" to="/teacher/sections" />
        <ActionCard icon={Users} title="Estudiantes" description="Agregar y ver estudiantes del centro" to="/teacher/students" />
        <ActionCard icon={Bell} title="Alertas y justificaciones" description="Revisá ausencias pendientes" to="/teacher" />
      </div>

      <p className="text-xs text-muted-foreground text-center mt-6">
        Las funciones detalladas se habilitarán en la próxima etapa del MVP.
      </p>

      <div className="mt-6 text-center">
        <Link to="/" className="text-xs text-muted-foreground hover:text-primary">Salir al inicio</Link>
      </div>
    </AppShell>
  );
}
