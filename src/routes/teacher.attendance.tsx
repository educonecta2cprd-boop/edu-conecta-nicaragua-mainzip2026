import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Check, X, FileText, ArrowLeft, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Status = "present" | "absent" | "justified";

interface Section {
  id: string;
  name: string;
  grade: string;
}

interface Student {
  id: string;
  name: string;
  cup: string;
}

export const Route = createFileRoute("/teacher/attendance")({
  ssr: false,
  head: () => ({ meta: [{ title: "Asistencia · EduConecta2" }] }),
  component: AttendancePage,
});

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function AttendancePage() {
  const navigate = useNavigate();
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionId, setSectionId] = useState<string>("");
  const [block, setBlock] = useState<number>(1);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, { id: string; status: Status }>>({});
  const [loading, setLoading] = useState(true);
  const date = todayISO();

  // Auth + load sections
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return navigate({ to: "/login/$role", params: { role: "teacher" } });
      setTeacherId(data.user.id);
      const sid = (data.user.user_metadata as { school_id?: string } | null)?.school_id;
      const query = supabase.from("sections").select("id, name, grade").order("name");
      const { data: secs } = sid ? await query.eq("school_id", sid) : await query.eq("teacher_id", data.user.id);
      setSections(secs ?? []);
      if (secs && secs.length === 1) setSectionId(secs[0].id);
      setLoading(false);
    });
  }, [navigate]);

  // Load students + today's attendance when section changes
  useEffect(() => {
    if (!sectionId) {
      setStudents([]);
      setMarks({});
      return;
    }
    (async () => {
      const [{ data: studs }, { data: att }] = await Promise.all([
        supabase.from("students").select("id, name, cup").eq("section_id", sectionId).order("name"),
        supabase.from("attendance").select("id, student_id, status").eq("section_id", sectionId).eq("date", date).eq("block", block),
      ]);
      setStudents(studs ?? []);
      const map: Record<string, { id: string; status: Status }> = {};
      (att ?? []).forEach((r) => {
        map[r.student_id] = { id: r.id, status: r.status as Status };
      });
      setMarks(map);
    })();
  }, [sectionId, date, block]);

  const summary = useMemo(() => {
    let p = 0, a = 0, j = 0;
    Object.values(marks).forEach((m) => {
      if (m.status === "present") p++;
      else if (m.status === "absent") a++;
      else if (m.status === "justified") j++;
    });
    return { present: p, absent: a, justified: j, total: students.length };
  }, [marks, students.length]);

  const mark = async (student: Student, status: Status) => {
    console.log("button clicked", status);
    console.log("form data", { teacherId, sectionId, studentId: student.id, status });
    if (!teacherId || !sectionId) return;
    const prev = marks[student.id];
    // optimistic
    setMarks((m) => ({ ...m, [student.id]: { id: prev?.id ?? "tmp", status } }));

    try {
      let recordId = prev?.id;
      if (prev && prev.id !== "tmp") {
        const { error } = await supabase
          .from("attendance")
          .update({ status, recorded_by: teacherId })
          .eq("id", prev.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("attendance")
          .insert({
            student_id: student.id,
            section_id: sectionId,
            status,
            date,
            block,
            recorded_by: teacherId,
          })
          .select("id")
          .single();
        if (error) {
          if (error.code === "23505") throw new Error("Asistencia ya registrada para este bloque");
          throw error;
        }
        recordId = data.id;
        setMarks((m) => ({ ...m, [student.id]: { id: data.id, status } }));
      }

      // Alert logic
      if (status === "absent") {
        await supabase.from("alerts").insert({
          student_id: student.id,
          type: "absence",
          message: `Ausencia de ${student.name} el ${date}`,
          resolved: false,
        });
      } else if (prev?.status === "absent") {
        // Resolve open absence alerts for this student
        await supabase
          .from("alerts")
          .update({ resolved: true })
          .eq("student_id", student.id)
          .eq("type", "absence")
          .eq("resolved", false);
      }
    } catch (err) {
      // revert
      setMarks((m) => {
        const copy = { ...m };
        if (prev) copy[student.id] = prev;
        else delete copy[student.id];
        return copy;
      });
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    }
  };

  return (
    <AppShell title="Asistencia" subtitle={new Date().toLocaleDateString("es-NI", { weekday: "long", day: "numeric", month: "long" })} showLogout>
      <Link to="/teacher" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="h-4 w-4" /> Volver
      </Link>

      {/* Section selector */}
      <div className="sticky top-2 z-10 mb-4">
        <Select value={sectionId} onValueChange={setSectionId}>
          <SelectTrigger className="w-full h-12 bg-card border-border shadow-[var(--shadow-card)]">
            <SelectValue placeholder={loading ? "Cargando…" : sections.length ? "Seleccioná una sección" : "No tenés secciones aún"} />
          </SelectTrigger>
          <SelectContent>
            {sections.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.grade} · {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sectionId && (
          <div className="mt-2">
            <Select value={String(block)} onValueChange={(v) => setBlock(Number(v))}>
              <SelectTrigger className="w-full h-12 bg-card border-border shadow-[var(--shadow-card)]">
                <SelectValue placeholder="Bloque de clase" />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6].map((b) => (
                  <SelectItem key={b} value={String(b)}>Bloque {b}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {sectionId && (
        <div className="rounded-2xl bg-card border border-border p-3 shadow-[var(--shadow-card)] mb-3 text-xs text-muted-foreground flex justify-between">
          <span>Sección: <strong className="text-foreground">{sections.find((s) => s.id === sectionId)?.name}</strong></span>
          <span>Bloque: <strong className="text-foreground">{block}</strong></span>
        </div>
      )}

      {sectionId && (
        <div className="rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-card)] mb-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Resumen de asistencia</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            <SummaryStat label="Total" value={summary.total} tone="neutral" />
            <SummaryStat label="Presentes" value={summary.present} tone="success" />
            <SummaryStat label="Ausentes" value={summary.absent} tone="danger" />
            <SummaryStat label="Justif." value={summary.justified} tone="warning" />
          </div>
        </div>
      )}

      {sectionId && students.length === 0 && (
        <div className="rounded-2xl bg-card border border-border p-8 text-center text-sm text-muted-foreground">
          <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
          No hay estudiantes en esta sección todavía.
        </div>
      )}

      <div className="space-y-2.5">
        {students.map((s) => {
          const current = marks[s.id]?.status;
          return (
            <div key={s.id} className="rounded-2xl bg-card border border-border p-3 shadow-[var(--shadow-card)]">
              <div className="mb-2.5">
                <p className="font-medium text-sm leading-tight">{s.name}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">CUP {s.cup}</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <StatusButton icon={Check} label="Presente" active={current === "present"} tone="success" onClick={() => mark(s, "present")} />
                <StatusButton icon={X} label="Ausente" active={current === "absent"} tone="danger" onClick={() => mark(s, "absent")} />
                <StatusButton icon={FileText} label="Justif." active={current === "justified"} tone="warning" onClick={() => mark(s, "justified")} />
              </div>
            </div>
          );
        })}
      </div>

      {sectionId && students.length > 0 && (
        <p className="text-xs text-muted-foreground text-center mt-6">
          Los cambios se guardan automáticamente.
        </p>
      )}
    </AppShell>
  );
}

function SummaryStat({ label, value, tone }: { label: string; value: number; tone: "neutral" | "success" | "danger" | "warning" }) {
  const toneClass = {
    neutral: "text-foreground",
    success: "text-[color:var(--color-success,oklch(0.6_0.15_150))]",
    danger: "text-destructive",
    warning: "text-[color:var(--color-warning,oklch(0.7_0.15_70))]",
  }[tone];
  return (
    <div>
      <p className={cn("text-xl font-semibold tabular-nums", toneClass)}>{value}</p>
      <p className="text-[11px] text-muted-foreground mt-0.5">{label}</p>
    </div>
  );
}

function StatusButton({
  icon: Icon,
  label,
  active,
  tone,
  onClick,
}: {
  icon: typeof Check;
  label: string;
  active: boolean;
  tone: "success" | "danger" | "warning";
  onClick: () => void;
}) {
  const base = "h-12 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.97]";
  const inactive = "bg-background border-border text-muted-foreground hover:border-primary/40";
  const activeStyles = {
    success: "bg-emerald-500 border-emerald-500 text-white shadow-sm",
    danger: "bg-rose-500 border-rose-500 text-white shadow-sm",
    warning: "bg-amber-500 border-amber-500 text-white shadow-sm",
  }[tone];
  return (
    <button type="button" onClick={onClick} className={cn(base, active ? activeStyles : inactive)}>
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </button>
  );
}
