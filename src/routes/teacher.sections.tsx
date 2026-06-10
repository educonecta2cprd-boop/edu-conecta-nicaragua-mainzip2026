import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Layers, Pencil, Plus, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { buildSectionId } from "@/lib/educonecta";

interface Section {
  id: string;
  name: string;
  grade: string;
  teacher_id: string | null;
  school_id: string;
}

export const Route = createFileRoute("/teacher/sections")({
  ssr: false,
  head: () => ({ meta: [{ title: "Secciones · EduConecta2" }] }),
  component: SectionsPage,
});

function SectionsPage() {
  const navigate = useNavigate();
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [schoolId, setSchoolId] = useState<string>("");
  const [sections, setSections] = useState<Section[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Section | null>(null);
  const [editName, setEditName] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const load = async (sid: string) => {
    const { data } = await supabase
      .from("sections")
      .select("id, name, grade, teacher_id, school_id")
      .eq("school_id", sid)
      .order("name");
    setSections(data ?? []);
    if (data && data.length) {
      const ids = data.map((s) => s.id);
      const { data: studs } = await supabase
        .from("students")
        .select("section_id")
        .in("section_id", ids);
      const map: Record<string, number> = {};
      (studs ?? []).forEach((r) => {
        if (r.section_id) map[r.section_id] = (map[r.section_id] ?? 0) + 1;
      });
      setCounts(map);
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
      if (sid) await load(sid);
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { teacherId, school_id: schoolId, name, grade });
    if (!teacherId) {
      toast.error("Sesión no válida. Iniciá sesión de nuevo.");
      return;
    }
    if (!schoolId) {
      toast.error("Tu cuenta no tiene un centro asignado.");
      return;
    }
    if (!name.trim()) {
      toast.error("Ingresá el nombre de la sección");
      return;
    }
    setSaving(true);
    try {
      console.log("creating section");
      const id = buildSectionId(schoolId, name);
      const { error } = await supabase.from("sections").insert({
        id,
        name: name.trim(),
        grade: grade.trim() || name.trim(),
        school_id: schoolId,
        teacher_id: teacherId,
      });
      if (error) {
        console.error("[sections] insert error", error);
        if (error.code === "23505") throw new Error("Ya existe una sección con ese nombre");
        throw new Error(error.message);
      }
      toast.success(`Sección creada: ${id}`);
      setName("");
      setGrade("");
      setShowForm(false);
      await load(schoolId);
    } catch (err) {
      console.error("[sections] submit failed", err);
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
    setEditSaving(true);
    try {
      const { error } = await supabase
        .from("sections")
        .update({ name: editName.trim() })
        .eq("id", editing.id);
      if (error) throw new Error(error.message);
      toast.success("Sección actualizada");
      setEditing(null);
      await load(schoolId);
    } catch (err) {
      console.error("[sections] update failed", err);
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <AppShell title="Secciones" subtitle={schoolId || "Centro educativo"} showLogout>
      <Link to="/teacher" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="h-4 w-4" /> Volver
      </Link>

      {!showForm ? (
        <Button
          type="button"
          onClick={() => {
            console.log("button clicked", "Crear sección");
            setShowForm(true);
          }}
          className="w-full h-11 mb-4"
        >
          <Plus className="h-4 w-4 mr-1.5" /> Crear sección
        </Button>
      ) : (
        <form onSubmit={submit} noValidate className="rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-card)] mb-4 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="sname">Nombre de la sección</Label>
            <Input id="sname" value={name} onChange={(e) => setName(e.target.value)} placeholder="7mo A" required />
            {name && schoolId && (
              <p className="text-xs text-muted-foreground">ID: {buildSectionId(schoolId, name)}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="grade">Grado (opcional)</Label>
            <Input id="grade" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="7mo" />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => {
              console.log("button clicked", "Cancelar sección");
              setShowForm(false);
            }}>Cancelar</Button>
            <Button type="submit" className="flex-1" disabled={saving}>{saving ? "..." : "Guardar"}</Button>
          </div>
        </form>
      )}

      {sections.length === 0 ? (
        <div className="rounded-2xl bg-card border border-border p-8 text-center text-sm text-muted-foreground">
          <Layers className="h-8 w-8 mx-auto mb-2 opacity-50" />
          Todavía no hay secciones en este centro.
        </div>
      ) : (
        <div className="space-y-2.5">
          {sections.map((s) => (
            <div key={s.id} className="rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-card)] flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
                <Layers className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm leading-tight">{s.name}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{s.id}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums flex items-center gap-1 justify-end">
                  <Users className="h-3.5 w-3.5 text-muted-foreground" />
                  {counts[s.id] ?? 0}
                </p>
                <p className="text-[10px] text-muted-foreground">estudiantes</p>
              </div>
              {teacherId === s.teacher_id && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => {
                    setEditing(s);
                    setEditName(s.name);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar sección</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitEdit} noValidate className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ename">Nombre de la sección</Label>
              <Input id="ename" value={editName} onChange={(e) => setEditName(e.target.value)} required />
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
