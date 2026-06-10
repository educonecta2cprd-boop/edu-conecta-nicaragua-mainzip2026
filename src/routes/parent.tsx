import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Heart, AlertCircle, Upload, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/parent")({
  validateSearch: (s: Record<string, unknown>) => ({ cup: (s.cup as string) || "" }),
  head: () => ({ meta: [{ title: "Padre/Madre · EduConecta2" }] }),
  component: ParentDashboard,
});

type AttendanceRow = {
  id: string;
  date: string;
  block: number;
  status: "present" | "absent" | "justified";
};

type StudentData = {
  id: string;
  name: string;
  school_id: string | null;
  section_id: string | null;
  sections: { name: string; grade: string } | null;
};

const STATUS = {
  present:   { label: "Presente",    cls: "bg-green-100 text-green-700 border border-green-200" },
  absent:    { label: "Ausente",     cls: "bg-red-100 text-red-700 border border-red-200" },
  justified: { label: "Justificado", cls: "bg-amber-100 text-amber-700 border border-amber-200" },
};

function ParentDashboard() {
  const { cup } = Route.useSearch();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [student, setStudent]     = useState<StudentData | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [justifiedIds, setJustifiedIds] = useState<Set<string>>(new Set());
  const [uploadingId, setUploadingId]   = useState<string | null>(null);
  const [pendingAttId, setPendingAttId] = useState<string | null>(null);

  useEffect(() => {
    if (!cup) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        console.log("[parent] fetching student for cup:", cup);

        const { data: s, error: sErr } = await supabase
          .from("students")
          .select("id, name, school_id, section_id, sections(name, grade)")
          .eq("cup", cup)
          .maybeSingle();

        if (sErr) throw new Error(`students query failed: ${sErr.message}`);

        console.log("[parent] student result:", s);

        if (cancelled) return;

        if (!s) {
          setStudent(null);
          setLoading(false);
          return;
        }

        setStudent(s as StudentData);
        console.log("[parent] student_id:", s.id, "school_id:", s.school_id);

        const [attRes, justRes] = await Promise.all([
          supabase
            .from("attendance")
            .select("id, date, block, status")
            .eq("student_id", s.id)
            .order("date", { ascending: false })
            .order("block", { ascending: true }),
          supabase
            .from("justifications")
            .select("attendance_id")
            .eq("student_id", s.id),
        ]);

        if (attRes.error)  console.warn("[parent] attendance error:", attRes.error.message);
        if (justRes.error) console.warn("[parent] justifications error:", justRes.error.message);

        console.log("[parent] attendance rows:", attRes.data?.length ?? 0, attRes.data);
        console.log("[parent] justifications:", justRes.data);

        if (cancelled) return;

        setAttendance((attRes.data ?? []) as AttendanceRow[]);
        setJustifiedIds(
          new Set(
            (justRes.data ?? [])
              .map((j) => j.attendance_id)
              .filter(Boolean) as string[]
          )
        );
      } catch (err) {
        console.error("[parent] load error:", err);
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [cup]);

  const handleUploadClick = (attendanceId: string) => {
    setPendingAttId(attendanceId);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingAttId || !student) return;

    const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!ALLOWED.includes(file.type)) {
      toast.error("Solo se permiten imágenes (JPG, PNG, WEBP) o archivos PDF.");
      e.target.value = "";
      return;
    }

    setUploadingId(pendingAttId);
    const currentAttId = pendingAttId;

    try {
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `${student.school_id ?? "sin-escuela"}/${student.id}/${currentAttId}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("justifications")
        .upload(path, file, { upsert: true });

      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

      const { data: urlData } = supabase.storage.from("justifications").getPublicUrl(path);

      const { error: insertError } = await supabase.from("justifications").insert({
        student_id: student.id,
        attendance_id: currentAttId,
        file_url: urlData.publicUrl,
        reason: "Comprobante adjunto por padre/madre/tutor",
        status: "pending",
      });

      if (insertError) {
        if (insertError.code === "23505") {
          toast.info("Ya existe una justificación para esta ausencia.");
          setJustifiedIds((prev) => new Set([...prev, currentAttId]));
        } else {
          throw new Error(`Insert failed: ${insertError.message}`);
        }
      } else {
        toast.success("Comprobante enviado. Queda pendiente de revisión.");
        setJustifiedIds((prev) => new Set([...prev, currentAttId]));
      }
    } catch (err) {
      console.error("[parent] upload error:", err);
      toast.error(err instanceof Error ? err.message : "Error al subir el archivo.");
    } finally {
      setUploadingId(null);
      setPendingAttId(null);
      e.target.value = "";
    }
  };

  /* — No CUP — */
  if (!cup) {
    return (
      <AppShell title="Padre / Madre">
        <div className="text-center py-16">
          <p className="text-muted-foreground mb-4">Sesión no válida.</p>
          <Link to="/login/$role" params={{ role: "parent" }} className="text-primary underline text-sm">
            Ingresar al sistema
          </Link>
        </div>
      </AppShell>
    );
  }

  /* — Loading — */
  if (loading) {
    return (
      <AppShell title="Cargando…">
        <div className="flex flex-col gap-3 mt-4">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 bg-muted animate-pulse rounded-xl" />)}
        </div>
      </AppShell>
    );
  }

  /* — Error — */
  if (error) {
    return (
      <AppShell title="Error">
        <div className="text-center py-16">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto mb-3" />
          <p className="text-sm text-destructive font-medium mb-2">Error al cargar datos</p>
          <p className="text-xs text-muted-foreground break-all px-4">{error}</p>
          <Link to="/" className="text-primary underline text-sm mt-6 inline-block">Volver</Link>
        </div>
      </AppShell>
    );
  }

  /* — Student not found — */
  if (!student) {
    return (
      <AppShell title="Padre / Madre">
        <div className="text-center py-16">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto mb-3" />
          <p className="text-muted-foreground">
            No se encontró ningún estudiante con CUP <strong>{cup}</strong>.
          </p>
          <Link to="/login/$role" params={{ role: "parent" }} className="text-primary underline text-sm mt-4 inline-block">
            Volver al inicio
          </Link>
        </div>
      </AppShell>
    );
  }

  /* — Main view — */
  const section = student.sections;

  const grouped = attendance.reduce<Record<string, AttendanceRow[]>>((acc, row) => {
    if (!acc[row.date]) acc[row.date] = [];
    acc[row.date].push(row);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  return (
    <AppShell
      title={student.name}
      subtitle={section ? `${section.grade} · ${section.name}` : `CUP ${cup}`}
      showLogout
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Debug panel */}
      <div className="mb-4 rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 px-4 py-3 text-xs text-muted-foreground space-y-0.5">
        <p><span className="font-semibold">Student loaded:</span> {student ? "YES" : "NO"}</p>
        <p><span className="font-semibold">student_id:</span> {student.id}</p>
        <p><span className="font-semibold">school_id:</span> {student.school_id ?? "—"}</p>
        <p><span className="font-semibold">Attendance records:</span> {attendance.length}</p>
      </div>

      {/* Student Info Card */}
      <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 mb-5 flex items-center gap-3">
        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <Heart className="h-6 w-6 text-primary" />
        </div>
        <div>
          <p className="font-semibold text-base leading-tight">{student.name}</p>
          {section && <p className="text-sm text-muted-foreground">{section.grade} · Sección {section.name}</p>}
          <p className="text-xs text-muted-foreground mt-0.5">CUP: {cup}</p>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-2 mb-5">
        {[
          { label: "Presentes",    val: attendance.filter((a) => a.status === "present").length,   cls: "text-green-600" },
          { label: "Ausentes",     val: attendance.filter((a) => a.status === "absent").length,    cls: "text-red-600" },
          { label: "Justificados", val: attendance.filter((a) => a.status === "justified").length, cls: "text-amber-600" },
        ].map(({ label, val, cls }) => (
          <div key={label} className="bg-card border rounded-xl p-3 text-center">
            <p className={`text-2xl font-bold ${cls}`}>{val}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Attendance list */}
      <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
        Registro de asistencia
      </h2>

      {attendance.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl text-muted-foreground text-sm">
          No hay registros de asistencia para este estudiante.
        </div>
      ) : (
        <div className="space-y-4">
          {sortedDates.map((date) => (
            <div key={date}>
              <p className="text-xs font-semibold text-muted-foreground capitalize mb-2">
                {format(parseISO(date), "EEEE d 'de' MMMM yyyy", { locale: es })}
              </p>
              <div className="space-y-2">
                {grouped[date].map((row) => {
                  const s = STATUS[row.status];
                  const alreadyJustified = justifiedIds.has(row.id);
                  const isUploading = uploadingId === row.id;

                  return (
                    <div key={row.id} className="bg-card border rounded-xl px-4 py-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground font-medium w-16">Bloque {row.block}</span>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${s.cls}`}>{s.label}</span>
                        </div>

                        {row.status === "absent" && (
                          alreadyJustified ? (
                            <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Enviado
                            </span>
                          ) : isUploading ? (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Subiendo…
                            </span>
                          ) : (
                            <button
                              onClick={() => handleUploadClick(row.id)}
                              className="flex items-center gap-1.5 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-lg px-3 py-1.5 transition-colors"
                            >
                              <Upload className="h-3 w-3" /> Subir comprobante
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 text-center">
        <Link to="/" className="text-xs text-muted-foreground hover:text-primary">Salir al inicio</Link>
      </div>
    </AppShell>
  );
}
