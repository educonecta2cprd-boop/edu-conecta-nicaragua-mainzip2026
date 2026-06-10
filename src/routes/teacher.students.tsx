import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Pencil, Plus, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Section {
  id: string;
  name: string;
  grade: string;
  teacher_id: string | null;
}

interface Student {
  id: string;
  name: string;
  cup: string;
  section_id: string | null;
  grade: string;
}

export const Route = createFileRoute("/teacher/students")({
  ssr: false,
  head: () => ({ meta: [{ title: "Estudiantes · EduConecta2" }] }),
  component: StudentsPage,
});

function StudentsPage() {
  const navigate = useNavigate();
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [schoolId, setSchoolId] = useState("");
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [cup, setCup] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [editName, setEditName] = useState("");
  const [editSectionId, setEditSectionId] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const sectionsById = useMemo(() => {
    const m: Record<string, Section> = {};
    sections.forEach((s) => (m[s.id] = s));
    return m;
  }, [sections]);

  const load = async (sid: string, tid: string) => {
    const { data: secs } = await supabase
      .from("sections")
      .select("id, name, grade, teacher_id")
      .eq("school_id", sid)
      .order("name");
    setSections(secs ?? []);
    const ownIds = (secs ?? []).filter((s) => s.teacher_id === tid).map((s) => s.id);
    if (ownIds.length) {
      const { data: studs } = await supabase
        .from("students")
        .select("id, name, cup, section_id, grade")
        .in("section_id", ownIds)
        .order("name");
      setStudents(studs ?? []);
    } else {
      setStudents([]);
    }
  };

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      console.log("user", data.user);
      if (!data.user) return navigate({ to: "/login/$role", params: { role: "teacher" } });
      const sid = (data.user.user_metadata as { school_id?: string } | null)?.school_id ?? "";
      console.log("school_id", sid);
      setTeacherId(data.user.id);
      setSchoolId(sid);
      if (sid) await load(sid, data.user.id);
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { school_id: schoolId, sectionId, cup, firstName, lastName });
    if (!schoolId) {
      toast.error("Tu cuenta no tiene un centro asignado.");
      return;
    }
    if (!sectionId) {
      toast.error("Seleccioná una sección");
      return;
    }
    const sec = sectionsById[sectionId];
    if (!sec || sec.teacher_id !== teacherId) {
      toast.error("Solo podés agregar estudiantes a tus propias secciones");
      return;
    }
    if (!cup.trim() || !firstName.trim() || !lastName.trim()) {
      toast.error("Completá CUP, nombre y apellido");
      return;
    }
    setSaving(true);
    try {
      console.log("creating student");
      const section = sectionsById[sectionId];
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      const { error } = await supabase.from("students").insert({
        cup: cup.trim(),
        name: fullName,
        section_id: sectionId,
        school_id: schoolId,
        grade: section?.grade ?? section?.name ?? "",
      });
      if (error) {
        console.error("[students] insert error", error);
        if (error.code === "23505") throw new Error("Ya existe un estudiante con ese CUP");
        throw new Error(error.message);
      }
      toast.success("Estudiante agregado");
      setCup("");
      setFirstName("");
      setLastName("");
      setShowForm(false);
      if (!teacherId) { console.error("Missing teacherId"); toast.error("Sesión no válida"); return; } console.log("teacherId", teacherId); await load(schoolId, teacherId);
    } catch (err) {
      console.error("[students] submit failed", err);
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editName.trim()) {
      toast.error("Ingresá el nombre");
      return;
    }
    if (!editSectionId) {
      toast.error("Seleccioná una sección");
      return;
    }
    setEditSaving(true);
    try {
      const sec = sectionsById[editSectionId];
      const { error } = await supabase
        .from("students")
        .update({
          name: editName.trim(),
          section_id: editSectionId,
          grade: sec?.grade ?? sec?.name ?? "",
        })
        .eq("id", editing.id);
      if (error) throw new Error(error.message);
      toast.success("Estudiante actualizado");
      setEditing(null);
      if (!teacherId) { console.error("Missing teacherId"); toast.error("Sesión no válida"); return; } console.log("teacherId", teacherId); await load(schoolId, teacherId);
    } catch (err) {
      console.error("[students] update failed", err);
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <AppShell title="Estudiantes" subtitle={schoolId || "Centro educativo"} showLogout>
      <Link to="/teacher" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="h-4 w-4" /> Volver
      </Link>

      {!showForm ? (
        <Button
          onClick={() => {
            const own = sections.filter((s) => s.teacher_id === teacherId);
            if (own.length === 0) {
              toast.error("Primero creá una sección propia en el módulo Secciones.");
              return;
            }
            setSectionId(own.length === 1 ? own[0].id : "");
            setShowForm(true);
          }}
          className="w-full h-11 mb-4"
        >
          <Plus className="h-4 w-4 mr-1.5" /> Agregar estudiante
        </Button>
      ) : (
        <form onSubmit={submit} noValidate className="rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-card)] mb-4 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cup">CUP</Label>
            <Input id="cup" value={cup} onChange={(e) => setCup(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor="fn">Nombre</Label>
              <Input id="fn" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ln">Apellido</Label>
              <Input id="ln" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            </div>
          </div>
          {(() => {
            const own = sections.filter((s) => s.teacher_id === teacherId);
            if (own.length === 1) {
              return (
                <div className="space-y-1.5">
                  <Label>Sección</Label>
                  <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">{own[0].name}</div>
                </div>
              );
            }
            return (
              <div className="space-y-1.5">
                <Label>Sección</Label>
                <Select value={sectionId} onValueChange={setSectionId} required>
                  <SelectTrigger><SelectValue placeholder="Seleccioná una sección" /></SelectTrigger>
                  <SelectContent>
                    {own.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })()}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => {
              console.log("button clicked", "Cancelar estudiante");
              setShowForm(false);
            }}>Cancelar</Button>
            <Button type="submit" className="flex-1" disabled={saving}>{saving ? "..." : "Guardar"}</Button>
          </div>
        </form>
      )}

      {sections.length === 0 && (
        <p className="text-xs text-center text-muted-foreground mb-4">
          Primero creá una <Link to="/teacher/sections" className="text-primary underline">sección</Link>.
        </p>
      )}

      {students.length === 0 ? (
        <div className="rounded-2xl bg-card border border-border p-8 text-center text-sm text-muted-foreground">
          <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
          No hay estudiantes registrados aún.
        </div>
      ) : (
        <div className="space-y-2">
          {students.map((s) => (
            <div key={s.id} className="rounded-2xl bg-card border border-border p-3 shadow-[var(--shadow-card)] flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0 text-xs font-semibold">
                {s.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm leading-tight truncate">{s.name}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">CUP {s.cup}</p>
              </div>
              <span className="text-[11px] font-medium text-primary bg-primary-soft px-2 py-1 rounded-lg shrink-0">
                {s.section_id ? sectionsById[s.section_id]?.name ?? s.section_id : "—"}
              </span>
              {s.section_id && teacherId === sectionsById[s.section_id]?.teacher_id && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => {
                    setEditing(s);
                    setEditName(s.name);
                    setEditSectionId(s.section_id ?? "");
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground text-center pt-2">
            {students.length} estudiante{students.length === 1 ? "" : "s"} en el centro
          </p>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar estudiante</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitEdit} noValidate className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ename">Nombre completo</Label>
              <Input id="ename" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Sección</Label>
              <Select value={editSectionId} onValueChange={setEditSectionId} required>
                <SelectTrigger><SelectValue placeholder="Seleccioná una sección" /></SelectTrigger>
                <SelectContent>
                  {sections.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={editSaving}>{editSaving ? "..." : "Guardar"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
