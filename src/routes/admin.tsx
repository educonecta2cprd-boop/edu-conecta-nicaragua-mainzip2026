import { createFileRoute, Link, useNavigate, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Users, BookOpen, Bell, School, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import { ActionCard } from "@/components/ActionCard";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administración · EduConecta2" }] }),
  component: AdminRouteComponent,
});

function AdminRouteComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname !== "/admin") {
    return <Outlet />;
  }
  return <AdminDashboard />;
}

function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ teachers: 0, students: 0, attendance: 0, alerts: 0 });
  const [schoolName, setSchoolName] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        navigate({ to: "/login/$role", params: { role: "admin" } });
        return;
      }
      const [school, students, attendance, alerts] = await Promise.all([
        supabase.from("schools").select("name").eq("created_by", data.user.id).maybeSingle(),
        supabase.from("students").select("id", { count: "exact", head: true }),
        supabase.from("attendance").select("id", { count: "exact", head: true }).eq("status", "present"),
        supabase.from("alerts").select("id", { count: "exact", head: true }).eq("resolved", false),
      ]);
      setSchoolName(school.data?.name ?? null);
      setStats({
        teachers: 0,
        students: students.count ?? 0,
        attendance: attendance.count ?? 0,
        alerts: alerts.count ?? 0,
      });
    });
  }, [navigate]);

  return (
    <AppShell title="Panel de administración" subtitle={schoolName ?? "Sin escuela registrada"} showLogout>
      {!schoolName && (
        <Link
          to="/admin/school"
          className="block rounded-2xl border-2 border-dashed border-primary/40 bg-primary-soft p-5 mb-5 text-center"
        >
          <Plus className="h-6 w-6 text-primary mx-auto mb-2" />
          <p className="font-medium text-sm">Registrá tu escuela</p>
          <p className="text-xs text-muted-foreground mt-1">Necesario para generar el ID escolar</p>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 mb-6">
        <StatCard icon={Users} label="Estudiantes" value={stats.students} />
        <StatCard icon={BookOpen} label="Docentes" value={stats.teachers} tone="success" />
        <StatCard icon={School} label="Asistencias" value={stats.attendance} />
        <StatCard icon={Bell} label="Alertas activas" value={stats.alerts} tone="warning" />
      </div>

      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Acciones</h2>
      <div className="space-y-2.5">
        <ActionCard icon={School} title="Datos de la escuela" description="Ver y editar información institucional" to="/admin/school" />
        <ActionCard icon={Users} title="Resumen general" description="Estudiantes, asistencia y alertas" to="/admin" />
      </div>
    </AppShell>
  );
}
