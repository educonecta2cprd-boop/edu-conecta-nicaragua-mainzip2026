import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ShieldCheck, BookOpen, ArrowLeft, GraduationCap, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { buildTeacherKey, syntheticEmail } from "@/lib/educonecta";

type Role = "admin" | "teacher" | "student" | "parent";

export const Route = createFileRoute("/login/$role")({
  head: ({ params }) => ({
    meta: [{ title: `Ingreso · ${labelFor(params.role)} · EduConecta2` }],
  }),
  component: LoginPage,
});

function labelFor(role: string) {
  return (
    { admin: "Dirección", teacher: "Docente", student: "Estudiante", parent: "Madre/Padre/Tutor" } as Record<string, string>
  )[role] ?? role;
}

const ICONS = {
  admin: ShieldCheck,
  teacher: BookOpen,
  student: GraduationCap,
  parent: Heart,
} as const;

function LoginPage() {
  const { role } = Route.useParams();
  const navigate = useNavigate();

  if (!["admin", "teacher", "student", "parent"].includes(role)) {
    return (
      <div className="p-6 text-center">
        <p>Rol no válido.</p>
        <Link to="/" className="text-primary underline text-sm">Volver</Link>
      </div>
    );
  }

  const typedRole = role as Role;
  const Icon = ICONS[typedRole];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-4 pt-5">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Volver
        </Link>
      </header>

      <main className="flex-1 mx-auto w-full max-w-md px-4 py-8 flex flex-col justify-center">
        <div className="mb-6 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-3">
            <Icon className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Ingreso · {labelFor(role)}</h1>
        </div>

        <div className="rounded-2xl bg-card border border-border p-5 shadow-[var(--shadow-card)]">
          {typedRole === "admin" && <AdminForm onDone={() => navigate({ to: "/admin" })} />}
          {typedRole === "teacher" && <TeacherForm onDone={() => navigate({ to: "/teacher" })} />}
          {typedRole === "student" && (
            <StudentForm onDone={(cup) => navigate({ to: "/student", search: { cup } })} />
          )}
          {typedRole === "parent" && (
            <ParentForm onDone={(cup) => navigate({ to: "/parent", search: { cup } })} />
          )}
        </div>
      </main>
    </div>
  );
}

/* ---------------- ADMIN (school) ---------------- */
function AdminForm({ onDone }: { onDone: () => void }) {
  const [schoolId, setSchoolId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { role: "admin", school_id: schoolId });
    setLoading(true);
    const id = schoolId.trim().toUpperCase();
    const { error } = await supabase.auth.signInWithPassword({
      email: syntheticEmail("admin", id),
      password,
    });
    setLoading(false);
    if (error) return toast.error("ID o contraseña incorrectos");
    toast.success("Bienvenido/a");
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground text-center">Ingresá con el ID de tu centro educativo.</p>
      <div className="space-y-1.5">
        <Label htmlFor="sid">ID del centro</Label>
        <Input id="sid" value={schoolId} onChange={(e) => setSchoolId(e.target.value)} placeholder="CPRD18487" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pwd">Contraseña</Label>
        <Input id="pwd" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", "Ingresar admin")}>
        {loading ? "..." : "Ingresar"}
      </Button>
      <p className="text-xs text-muted-foreground text-center">
        ¿Aún no tenés centro?{" "}
        <Link to="/register/school" className="text-primary underline">Crear centro</Link>
      </p>
    </form>
  );
}

/* ---------------- TEACHER ---------------- */
function TeacherForm({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [schoolId, setSchoolId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { role: "teacher", mode, school_id: schoolId, firstName, lastName });
    setLoading(true);
    try {
      const sid = schoolId.trim().toUpperCase();
      const fn = firstName.trim();
      if (!sid || !fn) throw new Error("Completá todos los campos");
      const key = buildTeacherKey(sid, fn);
      const email = syntheticEmail("teacher", key);

      if (mode === "signup") {
        if (password.length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres");
        if (!lastName.trim()) throw new Error("Ingresá tu apellido");
        const { data: school } = await supabase.from("schools").select("id").eq("id", sid).maybeSingle();
        if (!school) throw new Error("El ID de centro no existe");
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: `${fn} ${lastName.trim()}`,
              role: "teacher",
              school_id: sid,
            },
          },
        });
        if (error) {
          if (error.message.toLowerCase().includes("already")) {
            throw new Error(`Ya existe un docente con el nombre "${fn}" en este centro. Usá un segundo nombre para diferenciarte.`);
          }
          throw error;
        }
        toast.success("Cuenta creada");
        onDone();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error("Datos incorrectos. Revisá ID del centro, nombre y contraseña.");
        toast.success("Bienvenido/a");
        onDone();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground text-center">
        {mode === "login" ? "Ingresá con el ID del centro y tu nombre." : "Registro de docente"}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="sid">ID del centro</Label>
        <Input id="sid" value={schoolId} onChange={(e) => setSchoolId(e.target.value)} placeholder="CPRD18487" required />
      </div>
      {mode === "signup" ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="fn">Nombre</Label>
            <Input id="fn" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ln">Apellido</Label>
            <Input id="ln" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="fn">Nombre</Label>
          <Input id="fn" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="María" required />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="pwd">Contraseña</Label>
        <Input id="pwd" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
      </div>
      <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", mode === "login" ? "Ingresar docente" : "Registrar docente")}>
        {loading ? "..." : mode === "login" ? "Ingresar" : "Registrarme"}
      </Button>
      <button
        type="button"
        onClick={() => {
          console.log("button clicked", "Cambiar modo docente");
          setMode((m) => (m === "login" ? "signup" : "login"));
        }}
        className="block w-full text-center text-sm text-muted-foreground hover:text-primary"
      >
        {mode === "login" ? "¿Sos docente nuevo? Registrate" : "Ya tengo cuenta"}
      </button>
    </form>
  );
}

/* ---------------- STUDENT ---------------- */
function StudentForm({ onDone }: { onDone: (cup: string) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [cup, setCup] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [found, setFound] = useState<{ name: string; section_id: string | null } | null>(null);

  const lookupCup = async (value: string) => {
    const v = value.trim();
    if (v.length < 4) return setFound(null);
    const { data } = await supabase
      .from("students")
      .select("name, section_id")
      .eq("cup", v)
      .maybeSingle();
    setFound(data ?? null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { role: "student", mode, cup });
    setLoading(true);
    try {
      const c = cup.trim();
      if (mode === "signup") {
        const { data: stu } = await supabase.from("students").select("id").eq("cup", c).maybeSingle();
        if (!stu) throw new Error("CUP no encontrado. Pedí a tu escuela que te registre primero.");
        if (password.length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres");
        const { error } = await supabase.auth.signUp({
          email: syntheticEmail("student", c),
          password,
          options: { data: { full_name: found?.name ?? "", role: "student", cup: c } },
        });
        if (error) {
          if (error.message.toLowerCase().includes("already")) throw new Error("Ya existe una cuenta con ese CUP. Iniciá sesión.");
          throw error;
        }
        toast.success("Cuenta creada");
        onDone(c);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: syntheticEmail("student", c),
          password,
        });
        if (error) throw new Error("CUP o contraseña incorrectos");
        onDone(c);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground text-center">
        {mode === "login" ? "Ingresá con tu CUP." : "Registrá tu cuenta con tu CUP."}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="cup">CUP</Label>
        <Input
          id="cup"
          value={cup}
          onChange={(e) => {
            setCup(e.target.value);
            if (mode === "signup") lookupCup(e.target.value);
          }}
          required
        />
        {mode === "signup" && found && (
          <p className="text-xs text-primary">✓ {found.name}{found.section_id ? ` · ${found.section_id}` : ""}</p>
        )}
        {mode === "signup" && cup.trim().length >= 4 && !found && (
          <p className="text-xs text-destructive">CUP no encontrado en el sistema.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pwd">Contraseña</Label>
        <Input id="pwd" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
      </div>
      <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", mode === "login" ? "Ingresar estudiante" : "Crear cuenta estudiante")}>
        {loading ? "..." : mode === "login" ? "Ingresar" : "Crear cuenta"}
      </Button>
      <button
        type="button"
        onClick={() => {
          console.log("button clicked", "Cambiar modo estudiante");
          setMode((m) => (m === "login" ? "signup" : "login"));
        }}
        className="block w-full text-center text-sm text-muted-foreground hover:text-primary"
      >
        {mode === "login" ? "¿Primera vez? Crear cuenta" : "Ya tengo cuenta"}
      </button>
    </form>
  );
}

/* ---------------- PARENT ---------------- */
function ParentForm({ onDone }: { onDone: (cup: string) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [cup, setCup] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [found, setFound] = useState<{ name: string } | null>(null);

  const lookupCup = async (value: string) => {
    const v = value.trim();
    if (v.length < 4) return setFound(null);
    const { data } = await supabase.from("students").select("name").eq("cup", v).maybeSingle();
    setFound(data ?? null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    console.log("form submitted");
    console.log("form data", { role: "parent", mode, cup });
    setLoading(true);
    try {
      const c = cup.trim();
      if (mode === "signup") {
        const { data: stu } = await supabase.from("students").select("id, name").eq("cup", c).maybeSingle();
        if (!stu) throw new Error("CUP del estudiante no encontrado.");
        if (password.length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres");
        const { error } = await supabase.auth.signUp({
          email: syntheticEmail("parent", c),
          password,
          options: { data: { full_name: `Tutor de ${stu.name}`, role: "parent", cup: c } },
        });
        if (error) {
          if (error.message.toLowerCase().includes("already")) throw new Error("Ya existe una cuenta de tutor para ese CUP.");
          throw error;
        }
        toast.success("Cuenta creada");
        onDone(c);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: syntheticEmail("parent", c),
          password,
        });
        if (error) throw new Error("CUP o contraseña incorrectos");
        onDone(c);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground text-center">
        Usá el <strong>CUP del estudiante</strong>.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="cup">CUP del estudiante</Label>
        <Input
          id="cup"
          value={cup}
          onChange={(e) => {
            setCup(e.target.value);
            if (mode === "signup") lookupCup(e.target.value);
          }}
          required
        />
        {mode === "signup" && found && <p className="text-xs text-primary">✓ Estudiante: {found.name}</p>}
        {mode === "signup" && cup.trim().length >= 4 && !found && (
          <p className="text-xs text-destructive">CUP no encontrado.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pwd">Contraseña</Label>
        <Input id="pwd" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
      </div>
      <Button type="submit" className="w-full h-11" disabled={loading} onClick={() => console.log("button clicked", mode === "login" ? "Ingresar tutor" : "Crear cuenta tutor")}>
        {loading ? "..." : mode === "login" ? "Ingresar" : "Crear cuenta"}
      </Button>
      <button
        type="button"
        onClick={() => {
          console.log("button clicked", "Cambiar modo tutor");
          setMode((m) => (m === "login" ? "signup" : "login"));
        }}
        className="block w-full text-center text-sm text-muted-foreground hover:text-primary"
      >
        {mode === "login" ? "¿Primera vez? Crear cuenta" : "Ya tengo cuenta"}
      </button>
    </form>
  );
}
