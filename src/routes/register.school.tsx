import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, School, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { buildSchoolId, syntheticEmail } from "@/lib/educonecta";

export const Route = createFileRoute("/register/school")({
  head: () => ({ meta: [{ title: "Crear Centro Educativo · EduConecta2" }] }),
  component: RegisterSchoolPage,
});

function RegisterSchoolPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [principal, setPrincipal] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const schoolId = name && code.length === 5 ? buildSchoolId(name, code) : "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { name, code, principal, school_id: schoolId });
    if (code.length !== 5) return toast.error("El código debe tener 5 dígitos");
    if (password.length < 6) return toast.error("La contraseña debe tener al menos 6 caracteres");
    setLoading(true);

    // Check school ID isn't taken
    const { data: existing } = await supabase.from("schools").select("id").eq("id", schoolId).maybeSingle();
    if (existing) {
      setLoading(false);
      return toast.error("Ya existe un centro con ese ID");
    }

    const email = syntheticEmail("admin", schoolId);
    const { data: signUp, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: principal, role: "admin", school_id: schoolId } },
    });
    if (signUpErr || !signUp.user) {
      setLoading(false);
      return toast.error(signUpErr?.message ?? "No se pudo crear la cuenta");
    }

    // Ensure session (auto-confirm is on)
    if (!signUp.session) {
      await supabase.auth.signInWithPassword({ email, password });
    }

    const { error: insertErr } = await supabase.from("schools").insert({
      id: schoolId,
      name,
      code,
      email: `${schoolId.toLowerCase()}@educonecta.local`,
      principal_name: principal,
      created_by: signUp.user.id,
    });

    setLoading(false);
    if (insertErr) return toast.error(insertErr.message);
    toast.success(`Centro creado. Tu ID es ${schoolId}`);
    navigate({ to: "/admin" });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-4 pt-5">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Volver
        </Link>
      </header>

      <main className="flex-1 mx-auto w-full max-w-md px-4 py-6">
        <div className="text-center mb-6">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-3">
            <School className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Crear Centro Educativo</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Generamos un <strong>ID escolar único</strong> para tu centro.
          </p>
        </div>

        <form
          onSubmit={submit}
          noValidate
          className="rounded-2xl bg-card border border-border p-5 shadow-[var(--shadow-card)] space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="name">Nombre del centro</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Colegio Público Rubén Darío"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code">Código MINED (5 dígitos)</Label>
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
              required
              placeholder="18487"
              inputMode="numeric"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="principal">Nombre del director/a</Label>
            <Input id="principal" value={principal} onChange={(e) => setPrincipal(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="Mínimo 6 caracteres"
            />
          </div>

          {schoolId && (
            <div className="rounded-xl bg-primary-soft p-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Tu ID escolar será</p>
                <p className="font-mono text-sm font-semibold text-primary">{schoolId}</p>
              </div>
            </div>
          )}

          <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", "Crear centro educativo")}>
            {loading ? "Creando..." : "Crear centro educativo"}
          </Button>

          <p className="text-xs text-muted-foreground text-center">
            ¿Ya tenés un centro?{" "}
            <Link to="/login/$role" params={{ role: "admin" }} className="text-primary underline">
              Ingresar
            </Link>
          </p>
        </form>
      </main>
    </div>
  );
}
