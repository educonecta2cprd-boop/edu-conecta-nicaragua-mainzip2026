import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarCheck, Bell, Upload, FileText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import { ActionCard } from "@/components/ActionCard";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/parent")({
  validateSearch: (s: Record<string, unknown>) => ({ cup: (s.cup as string) || "" }),
  head: () => ({ meta: [{ title: "Padre/Madre · EduConecta2" }] }),
  component: ParentDashboard,
});

function ParentDashboard() {
  const { cup } = Route.useSearch();
  const [student, setStudent] = useState<{ id: string; name: string; grade: string } | null>(null);
  const [stats, setStats] = useState({ present: 0, absent: 0, alerts: 0 });

  useEffect(() => {
    if (!cup) return;
    (async () => {
      const { data: s } = await supabase
        .from("students")
        .select("id, name, grade")
        .eq("cup", cup)
        .maybeSingle();
      if (!s) return;
      setStudent(s);
      const [att, alerts] = await Promise.all([
        supabase.from("attendance").select("status").eq("student_id", s.id),
        supabase.from("alerts").select("id", { count: "exact", head: true }).eq("student_id", s.id).eq("resolved", false),
      ]);
      const rows = att.data ?? [];
      setStats({
        present: rows.filter((r) => r.status === "present").length,
        absent: rows.filter((r) => r.status === "absent").length,
        alerts: alerts.count ?? 0,
      });
    })();
  }, [cup]);

  if (!cup) {
    return (
      <AppShell title="Padre / Madre">
        <p className="text-sm text-muted-foreground text-center py-8">
          Sesión no válida. <Link to="/login/$role" params={{ role: "parent" }} className="text-primary underline">Ingresar</Link>
        </p>
      </AppShell>
    );
  }

  return (
    <AppShell title={student?.name ?? "Tu estudiante"} subtitle={student?.grade ?? `CUP ${cup}`}>
      <div className="grid grid-cols-3 gap-3 mb-6">
        <StatCard icon={CalendarCheck} label="Presente" value={stats.present} tone="success" />
        <StatCard icon={Bell} label="Ausente" value={stats.absent} tone="destructive" />
        <StatCard icon={FileText} label="Alertas" value={stats.alerts} tone="warning" />
      </div>

      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Acciones</h2>
      <div className="space-y-2.5">
        <ActionCard icon={CalendarCheck} title="Reporte de asistencia" description="Historial por fecha" to="/parent" />
        <ActionCard icon={Upload} title="Justificar ausencia" description="Subí imagen o PDF con motivo" to="/parent" />
        <ActionCard icon={Bell} title="Alertas" description="Notificaciones de la escuela" to="/parent" />
      </div>

      <div className="mt-6 text-center">
        <Link to="/" className="text-xs text-muted-foreground hover:text-primary">Salir al inicio</Link>
      </div>
    </AppShell>
  );
}
