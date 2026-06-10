import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, School } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { buildSchoolId } from "@/lib/educonecta";

export const Route = createFileRoute("/admin/school")({
  head: () => ({ meta: [{ title: "Datos de escuela · EduConecta2" }] }),
  component: SchoolPage,
});

function SchoolPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [principal, setPrincipal] = useState("");
  const [existingId, setExistingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const generatedId = name && code.length === 5 ? buildSchoolId(name, code) : "";

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      console.log("user", data.user);
      if (!data.user) return navigate({ to: "/login/$role", params: { role: "admin" } });
      const { data: school } = await supabase
        .from("schools")
        .select("*")
        .eq("created_by", data.user.id)
        .maybeSingle();
      if (school) {
        setExistingId(school.id);
        setName(school.name);
        setCode(school.code);
        setEmail(school.email);
        setPrincipal(school.principal_name);
      }
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { existingId, name, code, email, principal });
    if (code.length !== 5) return toast.error("El código debe tener 5 dígitos");
    setLoading(true);
    const { data: user } = await supabase.auth.getUser();
    console.log("user", user.user);
    if (!user.user) return setLoading(false);
    const id = existingId ?? buildSchoolId(name, code);

    const { error } = existingId
      ? await supabase
          .from("schools")
          .update({ name, code, email, principal_name: principal })
          .eq("id", existingId)
      : await supabase.from("schools").insert({
          id,
          name,
          code,
          email,
          principal_name: principal,
          created_by: user.user.id,
        });

    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Escuela guardada");
    navigate({ to: "/admin" });
  };

  return (
    <AppShell title="Datos de la escuela" showLogout>
      <Link to="/admin" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground mb-4 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Volver
      </Link>

      <form onSubmit={submit} noValidate className="rounded-2xl bg-card border border-border p-5 shadow-[var(--shadow-card)] space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Nombre de la escuela</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Colegio Público Rubén Darío" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="code">Código de establecimiento (5 dígitos)</Label>
          <Input id="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 5))} required placeholder="18487" inputMode="numeric" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo institucional</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="principal">Nombre del director/a</Label>
          <Input id="principal" value={principal} onChange={(e) => setPrincipal(e.target.value)} required />
        </div>

        {(generatedId || existingId) && (
          <div className="rounded-xl bg-primary-soft p-3 flex items-center gap-2">
            <School className="h-4 w-4 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">ID escolar</p>
              <p className="font-mono text-sm font-semibold text-primary">{existingId ?? generatedId}</p>
            </div>
          </div>
        )}

        <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", existingId ? "Actualizar escuela" : "Registrar escuela")}>
          {loading ? "Guardando..." : existingId ? "Actualizar" : "Registrar escuela"}
        </Button>
      </form>
    </AppShell>
  );
}
