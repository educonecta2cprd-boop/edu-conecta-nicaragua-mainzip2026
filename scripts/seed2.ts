/**
 * Full demo seed for EduConecta2
 * Run with:  bun run scripts/seed2.ts
 *
 * Creates:
 *   2 schools  ·  12 teachers  ·  12 sections
 *   120 students  ·  600 attendance records
 *   demo auth accounts for admins, teachers, and 2 sample students/parents
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing env vars"); process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Auth helpers ─────────────────────────────────────────────────────────────

/** Normalise a name part to safe ASCII letters (mirrors src/lib/educonecta.ts) */
function norm(v: string) {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z]/g, "").slice(0, 20);
}

function teacherEmail(schoolId: string, firstName: string) {
  const key = `${schoolId}-${norm(firstName)}`;
  const safe = key.toLowerCase().replace(/[^a-z0-9-]/g, "");
  return `teacher+${safe}@educonecta.local`;
}

function syntheticEmail(role: string, id: string) {
  const safe = id.toLowerCase().replace(/[^a-z0-9-]/g, "");
  return `${role}+${safe}@educonecta.local`;
}

/**
 * Sign in OR sign up and return user ID.
 * Always leaves the Supabase client authenticated as this user.
 */
async function auth(email: string, password: string, metadata?: Record<string, string>): Promise<string> {
  const { data: si } = await supabase.auth.signInWithPassword({ email, password });
  if (si?.user) {
    process.stdout.write(` (signed in) `);
    return si.user.id;
  }
  const { data: su, error } = await supabase.auth.signUp({
    email, password,
    options: metadata ? { data: metadata } : undefined,
  });
  if (error) throw new Error(`auth(${email}): ${error.message}`);
  if (!su.user) throw new Error(`No user returned for ${email}`);
  process.stdout.write(` (signed up) `);
  return su.user.id;
}

// ─── Data definitions ─────────────────────────────────────────────────────────

const SCHOOLS = [
  { id: "CRD001",  name: "Colegio Rubén Darío", code: "CRD001",  email: "crd@escuela.edu.ni",  principal_name: "Directora María García" },
  { id: "INAM001", name: "Instituto Nacional",  code: "INAM001", email: "inam@escuela.edu.ni", principal_name: "Director Carlos Pérez" },
];

const TEACHER_DEFS = [
  // CRD001
  [
    { firstName: "Ana",     lastName: "Lopez",    sectionLetter: "A", gradeNum: 7  },
    { firstName: "Carlos",  lastName: "Perez",    sectionLetter: "B", gradeNum: 8  },
    { firstName: "Maria",   lastName: "Garcia",   sectionLetter: "C", gradeNum: 9  },
    { firstName: "Jose",    lastName: "Martinez", sectionLetter: "D", gradeNum: 10 },
    { firstName: "Laura",   lastName: "Sanchez",  sectionLetter: "E", gradeNum: 11 },
    { firstName: "Roberto", lastName: "Torres",   sectionLetter: "F", gradeNum: 12 },
  ],
  // INAM001
  [
    { firstName: "Diana",   lastName: "Cruz",     sectionLetter: "A", gradeNum: 7  },
    { firstName: "Hector",  lastName: "Ruiz",     sectionLetter: "B", gradeNum: 8  },
    { firstName: "Isabel",  lastName: "Vega",     sectionLetter: "C", gradeNum: 9  },
    { firstName: "Jorge",   lastName: "Morales",  sectionLetter: "D", gradeNum: 10 },
    { firstName: "Karla",   lastName: "Jimenez",  sectionLetter: "E", gradeNum: 11 },
    { firstName: "Luis",    lastName: "Reyes",    sectionLetter: "F", gradeNum: 12 },
  ],
] as const;

// Attendance dates/blocks (5 records per student, unique student+date+block combos)
const ATT_SLOTS = [
  { date: "2026-06-02", block: 1 },
  { date: "2026-06-03", block: 2 },
  { date: "2026-06-04", block: 1 },
  { date: "2026-06-05", block: 3 },
  { date: "2026-06-09", block: 2 },
];

const MALE_NAMES   = ["Juan","Carlos","Pedro","Miguel","Luis","Antonio","Fernando","Andres","Roberto","Diego"];
const FEMALE_NAMES = ["Maria","Ana","Laura","Carmen","Isabel","Sofia","Patricia","Lucia","Gabriela","Elena"];
const LAST_NAMES   = ["Garcia","Martinez","Lopez","Perez","Gonzalez","Rodriguez","Sanchez","Ramirez","Torres","Flores"];

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  // ── 0. Seed user (needed for school inserts with anon key) ────────────────
  const SEED_EMAIL = "seedadmin@educonecta.local";
  const SEED_PWD   = "Seed@EduConecta2026!";
  process.stdout.write("Seed user…");
  const seedId = await auth(SEED_EMAIL, SEED_PWD, { full_name: "Seed Admin", role: "admin" });
  console.log("ID:", seedId.slice(0,8) + "…");

  for (let si = 0; si < SCHOOLS.length; si++) {
    const school = SCHOOLS[si];
    const teachers = TEACHER_DEFS[si];

    console.log(`\n${"─".repeat(60)}`);
    console.log(`SCHOOL ${si + 1}: ${school.name} (${school.id})`);
    console.log(`${"─".repeat(60)}`);

    // ── 1. Admin auth account ────────────────────────────────────────────────
    const adminEmail = syntheticEmail("admin", school.id);
    process.stdout.write(`  Admin auth  ${adminEmail}…`);
    const adminId = await auth(adminEmail, "admin123", {
      full_name: school.principal_name,
      role: "admin",
      school_id: school.id,
    });
    console.log("✓", adminId.slice(0,8) + "…");

    // ── 2. Insert school (signed in as admin so created_by = admin.id) ───────
    const { error: schErr } = await supabase
      .from("schools")
      .upsert({ ...school, created_by: adminId }, { onConflict: "id" });
    if (schErr) throw new Error(`school upsert: ${schErr.message}`);
    console.log(`  School inserted ✓`);

    // ── 3. Teachers + sections (must be signed in as teacher for RLS) ────────
    const teacherIds: string[] = [];

    for (const t of teachers) {
      const tEmail = teacherEmail(school.id, t.firstName);
      const sectionShort = `${t.gradeNum}${t.sectionLetter}`;
      const sectionId    = `${school.id}-${sectionShort}`;
      const grade        = `${t.gradeNum}mo grado`;

      process.stdout.write(`  Teacher ${t.firstName}…`);
      const tId = await auth(tEmail, "123456", {
        full_name: `${t.firstName} ${t.lastName}`,
        role: "teacher",
        school_id: school.id,
      });
      teacherIds.push(tId);
      console.log("✓", tId.slice(0,8) + "…");

      // Signed in as this teacher → teacher_id = auth.uid() ✓
      const { error: secErr } = await supabase
        .from("sections")
        .upsert(
          { id: sectionId, school_id: school.id, name: t.sectionLetter, grade, teacher_id: tId },
          { onConflict: "id" }
        );
      if (secErr) throw new Error(`section upsert (${sectionId}): ${secErr.message}`);
      console.log(`    Section ${sectionId} ✓`);
    }

    // ── 4. Students ──────────────────────────────────────────────────────────
    // Sign back in as seed user so we can bulk-insert
    process.stdout.write(`  Re-auth as seed user…`);
    await auth(SEED_EMAIL, SEED_PWD);
    console.log("✓");

    const studentDefs: {
      name: string; cup: string; grade: string;
      section_id: string; school_id: string;
    }[] = [];

    for (let ti = 0; ti < teachers.length; ti++) {
      const t = teachers[ti];
      const sectionShort = `${t.gradeNum}${t.sectionLetter}`;
      const sectionId    = `${school.id}-${sectionShort}`;
      const grade        = `${t.gradeNum}mo grado`;

      for (let i = 0; i < 10; i++) {
        const firstName = i % 2 === 0 ? MALE_NAMES[i % MALE_NAMES.length] : FEMALE_NAMES[i % FEMALE_NAMES.length];
        const lastName  = LAST_NAMES[(i + ti) % LAST_NAMES.length];
        const num       = String(i + 1).padStart(2, "0");
        studentDefs.push({
          name:       `${firstName} ${lastName}`,
          cup:        `${school.id}-${sectionShort}-${num}`,
          grade,
          section_id: sectionId,
          school_id:  school.id,
        });
      }
    }

    const { error: stuErr } = await supabase
      .from("students")
      .upsert(studentDefs, { onConflict: "cup" });
    if (stuErr) throw new Error(`students upsert (${school.id}): ${stuErr.message}`);

    const { data: inserted } = await supabase
      .from("students")
      .select("id, cup, section_id")
      .in("cup", studentDefs.map((s) => s.cup));
    if (!inserted?.length) throw new Error("No students fetched back");
    console.log(`  Students ${inserted.length} ✓`);

    // ── 5. Attendance ────────────────────────────────────────────────────────
    const seedUser = (await supabase.auth.getUser()).data.user!;
    const attDefs: {
      student_id: string; section_id: string | null;
      date: string; block: number; status: string; recorded_by: string;
    }[] = [];

    for (let i = 0; i < inserted.length; i++) {
      const stu = inserted[i];
      for (let di = 0; di < ATT_SLOTS.length; di++) {
        const { date, block } = ATT_SLOTS[di];
        // ~30 % absent: slot 2 most students, slot 4 every 4th student
        let status = "present";
        if (di === 2 && i % 3 !== 0) status = "absent";
        else if (di === 4 && i % 4 === 0) status = "absent";

        attDefs.push({
          student_id:  stu.id,
          section_id:  stu.section_id,
          date, block,
          status,
          recorded_by: seedUser.id,
        });
      }
    }

    for (let i = 0; i < attDefs.length; i += 60) {
      const batch = attDefs.slice(i, i + 60);
      const { error: bErr } = await supabase
        .from("attendance")
        .upsert(batch, { onConflict: "student_id,date,block" });
      if (bErr) throw new Error(`attendance batch (${school.id}): ${bErr.message}`);
    }
    console.log(`  Attendance ${attDefs.length} ✓`);

    // ── 6. Demo auth accounts for students + parents (2 from section 7A) ────
    // Supabase requires minimum 6-character passwords, so demo password is "123456"
    const demoCups = [`${school.id}-7A-01`, `${school.id}-7A-02`];
    for (const cup of demoCups) {
      const sEmail = syntheticEmail("student", cup);
      const pEmail = syntheticEmail("parent", cup);
      process.stdout.write(`  Student auth ${cup}…`);
      await auth(sEmail, "123456", { full_name: cup, role: "student", cup });
      console.log("✓");
      process.stdout.write(`  Parent  auth ${cup}…`);
      await auth(pEmail, "123456", { full_name: `Tutor de ${cup}`, role: "parent", cup });
      console.log("✓");
    }
  }

  // ── 7. Justifications ───────────────────────────────────────────────────────
  console.log("\n─── Justifications ───");
  await auth(
    syntheticEmail("seed", "admin"),  // fallback: sign in as seed user
    "Seed@EduConecta2026!",
  ).catch(async () => {
    const { data } = await supabase.auth.signInWithPassword({
      email: "seedadmin@educonecta.local", password: "Seed@EduConecta2026!",
    });
    return data.user!.id;
  });

  // Fetch all seeded student IDs
  const allCups: string[] = [];
  for (let si = 0; si < SCHOOLS.length; si++) {
    const school = SCHOOLS[si];
    const teachers = TEACHER_DEFS[si];
    for (const t of teachers) {
      const ss = `${t.gradeNum}${t.sectionLetter}`;
      for (let i = 1; i <= 10; i++) {
        allCups.push(`${school.id}-${ss}-${String(i).padStart(2, "0")}`);
      }
    }
  }

  const { data: allStudents } = await supabase
    .from("students").select("id, cup").in("cup", allCups);

  if (allStudents?.length) {
    const { data: absentRecs } = await supabase
      .from("attendance").select("id, student_id")
      .eq("status", "absent")
      .in("student_id", allStudents.map((s) => s.id));

    const { data: existing } = await supabase
      .from("justifications").select("attendance_id")
      .in("student_id", allStudents.map((s) => s.id));
    const existSet = new Set((existing ?? []).map((j) => j.attendance_id));

    const toInsert = (absentRecs ?? [])
      .filter((r, idx) => idx % 2 === 0 && !existSet.has(r.id))
      .map((att) => ({
        student_id:    att.student_id,
        attendance_id: att.id,
        reason:        "Motivo de salud presentado por el padre/madre de familia.",
        status:        "pending",
      }));

    if (toInsert.length > 0) {
      const { error: jErr } = await supabase.from("justifications").insert(toInsert);
      if (jErr) console.warn("⚠ Justifications:", jErr.message);
      else      console.log("Justifications inserted:", toInsert.length, "✓");
    } else {
      console.log("Justifications: none needed (already exist)");
    }
  }

  // ── 8. Final counts + credentials ─────────────────────────────────────────
  const [{ count: sCount }, { count: aCount }, { count: jCount }] = await Promise.all([
    supabase.from("students").select("*", { count: "exact", head: true }),
    supabase.from("attendance").select("*", { count: "exact", head: true }),
    supabase.from("justifications").select("*", { count: "exact", head: true }),
  ]);

  console.log("\n" + "═".repeat(60));
  console.log("SEED COMPLETE");
  console.log("═".repeat(60));
  console.log(`students:       ${sCount}`);
  console.log(`attendance:     ${aCount}`);
  console.log(`justifications: ${jCount}`);

  console.log(`
╔══════════════════════════════════════════════════════════╗
║              CREDENCIALES DE PRUEBA                      ║
╠══════════════════════════════════════════════════════════╣
║  ADMIN (Dirección)                                       ║
║    Centro:     CRD001    Contraseña: admin123            ║
║    Centro:     INAM001   Contraseña: admin123            ║
╠══════════════════════════════════════════════════════════╣
║  DOCENTES (login: Nombre del centro + Nombre + password) ║
║    CRD001  ·  Ana      ·  123456                         ║
║    CRD001  ·  Carlos   ·  123456                         ║
║    CRD001  ·  Maria    ·  123456                         ║
║    CRD001  ·  Jose     ·  123456                         ║
║    CRD001  ·  Laura    ·  123456                         ║
║    CRD001  ·  Roberto  ·  123456                         ║
║    INAM001 ·  Diana    ·  123456                         ║
║    INAM001 ·  Hector   ·  123456                         ║
║    INAM001 ·  Isabel   ·  123456                         ║
║    INAM001 ·  Jorge    ·  123456                         ║
║    INAM001 ·  Karla    ·  123456                         ║
║    INAM001 ·  Luis     ·  123456                         ║
╠══════════════════════════════════════════════════════════╣
║  ESTUDIANTES (con cuenta de demo creada)                 ║
║    CUP: CRD001-7A-01   Contraseña: 123456                ║
║    CUP: CRD001-7A-02   Contraseña: 123456                ║
║    CUP: INAM001-7A-01  Contraseña: 123456                ║
║    CUP: INAM001-7A-02  Contraseña: 123456                ║
╠══════════════════════════════════════════════════════════╣
║  PADRES (mismo CUP que el estudiante)                    ║
║    CUP: CRD001-7A-01   Contraseña: 123456                ║
║    CUP: CRD001-7A-02   Contraseña: 123456                ║
║    CUP: INAM001-7A-01  Contraseña: 123456                ║
║    CUP: INAM001-7A-02  Contraseña: 123456                ║
╠══════════════════════════════════════════════════════════╣
║  DASHBOARDS DIRECTOS (sin login)                         ║
║    /student?cup=CRD001-7A-01                             ║
║    /student?cup=CRD001-7A-03  (sin cuenta, solo vista)   ║
║    /parent?cup=CRD001-7A-01                              ║
║    /admin                                                ║
║    /teacher                                              ║
╚══════════════════════════════════════════════════════════╝`);
}

main().catch((err) => {
  console.error("\nSEED FAILED:", err.message ?? err);
  process.exit(1);
});
