import { createFileRoute, Link } from "@tanstack/react-router";
import { GraduationCap, ShieldCheck, Users, Heart, BookOpen, ArrowRight, School, Sparkles } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EduConecta2 · Asistencia escolar para Nicaragua" },
      {
        name: "description",
        content:
          "Plataforma educativa que conecta administración, docentes, estudiantes y padres. Asistencia, justificaciones e indicadores en un solo lugar.",
      },
      { property: "og:title", content: "EduConecta2" },
      {
        property: "og:description",
        content: "Asistencia escolar simple y moderna para escuelas de Nicaragua.",
      },
    ],
  }),
  component: Landing,
});

const roles = [
  {
    to: "/login/admin",
    icon: ShieldCheck,
    title: "Dirección",
    desc: "Registra tu escuela y supervisa el sistema",
  },
  {
    to: "/login/teacher",
    icon: BookOpen,
    title: "Docente",
    desc: "Toma asistencia y gestiona secciones",
  },
  {
    to: "/login/student",
    icon: Users,
    title: "Estudiante",
    desc: "Revisa tu asistencia e indicadores",
  },
  {
    to: "/login/parent",
    icon: Heart,
    title: "Madre / Padre / Tutor",
    desc: "Justifica ausencias y consulta reportes",
  },
];

function Landing() {
  return (
    <div className="min-h-screen flex flex-col">
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-10 pb-12">
        <div className="flex items-center gap-2 mb-8">
          <div className="h-10 w-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-semibold tracking-tight">EduConecta2</span>
        </div>

        <section className="mb-10">
          <span className="inline-flex items-center text-xs font-medium px-3 py-1 rounded-full bg-primary-soft text-primary mb-4">
            Educación · Nicaragua
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
            Asistencia escolar moderna,
            <span className="block text-primary">simple y conectada.</span>
          </h1>
          <p className="mt-4 text-muted-foreground text-base leading-relaxed max-w-xl">
            Conecta administración, docentes, estudiantes y familias. Registra
            asistencia, gestiona justificaciones y dale seguimiento a los
            indicadores académicos.
          </p>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Crear Centro Educativo — featured */}
          <div className="flex flex-col">
            <Link
              to="/register/school"
              onClick={() => console.log("button clicked", "Crear Centro Educativo")}
              className="group flex flex-col rounded-2xl bg-card border border-border p-6 shadow-[var(--shadow-card)] transition-all hover:border-primary/40 hover:shadow-[var(--shadow-soft)] active:scale-[0.99] h-full"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="h-14 w-14 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <School className="h-7 w-7" />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-primary-soft text-primary">
                  <Sparkles className="h-3 w-3" />
                  Primer paso
                </span>
              </div>
              <h2 className="text-xl font-semibold tracking-tight mb-1">
                Crear Centro Educativo
              </h2>
              <p className="text-sm text-muted-foreground mb-5">
                Registrá tu centro y generá el ID institucional.
              </p>
              <div className="mt-auto">
                <span className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 w-full sm:w-auto">
                  Registrar centro educativo
                  <ArrowRight className="ml-2 h-4 w-4" />
                </span>
              </div>
            </Link>
          </div>

          {/* Ingresar al sistema */}
          <div className="flex flex-col">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Ingresar al sistema
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roles.map((r) => (
                <Link
                  key={r.to}
                  to={r.to}
                  onClick={() => console.log("button clicked", r.title)}
                  className="group flex items-center gap-3 rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-card)] transition-all hover:border-primary/40 hover:shadow-[var(--shadow-soft)] active:scale-[0.99]"
                >
                  <div className="h-11 w-11 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
                    <r.icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-sm">{r.title}</p>
                    <p className="text-xs text-muted-foreground">{r.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-center text-xs text-muted-foreground">
        EduConecta2 · MVP educativo
      </footer>
    </div>
  );
}
