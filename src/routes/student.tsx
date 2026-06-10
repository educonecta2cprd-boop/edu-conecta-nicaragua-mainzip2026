import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarCheck, Bell, FileText, BookOpen } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import { ActionCard } from "@/components/ActionCard";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/student")({
  validateSearch: (s: Record<string, unknown>) => ({ cup: (s.cup as string) || "" }),
  head: () => ({ meta: [{ title: "Estudiante · EduConecta2" }] }),
  component: StudentDashboard,
});

function StudentDashboard() {
  const { cup } = Route.useSearch();
  const [student, setStudent] = useState<{ id: string; name: string } | null>(null);
  const [stats, setStats] = useState({ present: 0, absent: 0, justified: 0, pending: 0 });

  useEffect(() => {
    if (!cup) return;
    (async () => {
      const { data: s } = await supabase
        .from("students")
        .select("id, name")
        .eq("cup", cup)
        .maybeSingle();
      if (!s) return;
      setStudent(s);
      const [att, indicators] = await Promise.all([
        supabase.from("attendance").select("status").eq("student_id", s.id),
        supabase.from("indicators").select("id", { count: "exact", head: true }).eq("student_id", s.id).eq("status", "pending"),
      ]);
      const rows = att.data ?? [];
      setStats({
        present: rows.filter((r) => r.status === "present").length,
        absent: rows.filter((r) => r.status === "absent").length,
        justified: rows.filter((r) => r.status === "justified").length,
        pending: indicators.count ?? 0,
      });
    })();
  }, [cup]);

  if (!cup) {
    return (
      <AppShell title="Estudiante">
        <p className="text-sm text-muted-foreground text-center py-8">
          Sesión no válida. <Link to="/login/$role" params={{ role: "student" }} className="text-primary underline">Ingresar</Link>
        </p>
      </AppShell>
    );
  }

  return (
    <AppShell title={student?.name ?? "Estudiante"} subtitle={`CUP ${cup}`}>
      <div className="grid grid-cols-2 gap-3 mb-6">
        <StatCard icon={CalendarCheck} label="Asistencias" value={stats.present} tone="success" />
        <StatCard icon={Bell} label="Ausencias" value={stats.absent} tone="destructive" />
        <StatCard icon={FileText} label="Justificadas" value={stats.justified} />
        <StatCard icon={BookOpen} label="Indicadores pendientes" value={stats.pending} tone="warning" />
      </div>

      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Acciones</h2>
      <div className="space-y-2.5">
        <ActionCard icon={CalendarCheck} title="Mi asistencia" description="Reporte completo por fecha" to="/student" />
        <ActionCard icon={FileText} title="Justificar ausencia" description="Enviar motivo y archivo adjunto" to="/student" />
        <ActionCard icon={BookOpen} title="Indicadores pendientes" description="Evaluaciones por reasignar" to="/student" />
      </div>

      <div className="mt-6 text-center">
        <Link to="/" className="text-xs text-muted-foreground hover:text-primary">Salir al inicio</Link>
      </div>
    </AppShell>
  );
}
