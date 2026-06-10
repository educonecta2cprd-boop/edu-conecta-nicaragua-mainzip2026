import { createClient } from "@supabase/supabase-js";

// Bun auto-loads .env
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Helpers ─────────────────────────────────────────────────────────────────

const SEED_EMAIL = "seedadmin@educonecta.local";
const SEED_PWD   = "Seed@EduConecta2026!";

async function getOrCreateSeedUser(): Promise<string> {
  // Try sign-in first (idempotent)
  const { data: si } = await supabase.auth.signInWithPassword({
    email: SEED_EMAIL,
    password: SEED_PWD,
  });
  if (si.user) {
    console.log("✓ Seed user signed in:", si.user.id);
    return si.user.id;
  }

  const { data: su, error } = await supabase.auth.signUp({
    email: SEED_EMAIL,
    password: SEED_PWD,
    options: { data: { full_name: "Seed Admin", role: "admin" } },
  });
  if (error) throw new Error(`signUp failed: ${error.message}`);
  console.log("✓ Seed user created:", su.user!.id);
  return su.user!.id;
}

// ─── Data ────────────────────────────────────────────────────────────────────

const MALE   = ["Juan","Carlos","Pedro","José","Miguel","Luis","Antonio","Fernando","Andrés","Roberto"];
const FEMALE = ["María","Ana","Laura","Carmen","Isabel","Sofía","Patricia","Lucía","Gabriela","Elena"];
const LAST   = ["García","Martínez","López","Pérez","González","Rodríguez","Sánchez","Ramírez","Torres","Flores"];

const DATES_BLOCKS = [
  { date: "2026-06-02", block: 1 },
  { date: "2026-06-03", block: 2 },
  { date: "2026-06-04", block: 1 },
  { date: "2026-06-05", block: 3 },
  { date: "2026-06-09", block: 2 },
];

// ─── Main ────────────────────────────────────────────────────────────────────

async function seed() {
  const userId = await getOrCreateSeedUser();

  // 1. SCHOOLS ─────────────────────────────────────────────────────────────────
  const schoolDefs = [
    { id: "CPRN12345", code: "12345", name: "Centro de Primaria República de Nicaragua",
      email: "cprn@escuela.edu.ni", principal_name: "María García López", created_by: userId },
    { id: "INAM67890", code: "67890", name: "Instituto Nacional Autónomo de Managua",
      email: "inam@escuela.edu.ni", principal_name: "Carlos Martínez Pérez", created_by: userId },
  ];

  const { error: schErr } = await supabase.from("schools").upsert(schoolDefs, { onConflict: "id" });
  if (schErr) throw new Error(`schools: ${schErr.message}`);
  console.log("✓ Schools:", schoolDefs.length);

  // 2. SECTIONS ─────────────────────────────────────────────────────────────────
  const gradeNames = ["7mo grado", "8vo grado", "9no grado"];
  const gradeNums  = ["7", "8", "9"];
  const letters    = ["A", "B", "C"];

  const sectionDefs: { id: string; school_id: string; name: string; grade: string; teacher_id: string }[] = [];
  for (const sch of schoolDefs) {
    for (let i = 0; i < 3; i++) {
      sectionDefs.push({
        id:         `${sch.id}-${gradeNums[i]}${letters[i]}`,
        school_id:  sch.id,
        name:       letters[i],
        grade:      gradeNames[i],
        teacher_id: userId,
      });
    }
  }

  const { error: secErr } = await supabase.from("sections").upsert(sectionDefs, { onConflict: "id" });
  if (secErr) throw new Error(`sections: ${secErr.message}`);
  console.log("✓ Sections:", sectionDefs.length);

  // 3. STUDENTS ─────────────────────────────────────────────────────────────────
  const studentDefs: {
    name: string; cup: string; grade: string; section_id: string; school_id: string;
  }[] = [];

  for (let si = 0; si < sectionDefs.length; si++) {
    const sec = sectionDefs[si];
    const sectionShort = sec.id.slice(sec.school_id.length + 1); // e.g. "7A"

    for (let i = 0; i < 10; i++) {
      const firstName = i % 2 === 0 ? MALE[i % MALE.length] : FEMALE[i % FEMALE.length];
      const lastName  = LAST[(i + si) % LAST.length];
      const num       = String(i + 1).padStart(2, "0");

      studentDefs.push({
        name:       `${firstName} ${lastName}`,
        cup:        `${sec.school_id}-${sectionShort}-${num}`,
        grade:      sec.grade,
        section_id: sec.id,
        school_id:  sec.school_id,
      });
    }
  }

  const { error: stuErr } = await supabase
    .from("students")
    .upsert(studentDefs, { onConflict: "cup" });
  if (stuErr) throw new Error(`students: ${stuErr.message}`);
  console.log("✓ Students inserted:", studentDefs.length);

  // Fetch back with their auto-generated UUIDs
  const { data: allStudents, error: fetchErr } = await supabase
    .from("students")
    .select("id, cup, school_id, section_id")
    .in("cup", studentDefs.map((s) => s.cup));
  if (fetchErr) throw new Error(`students fetch: ${fetchErr.message}`);
  if (!allStudents?.length) throw new Error("No students found after upsert");
  console.log("✓ Students fetched:", allStudents.length);

  // 4. ATTENDANCE ───────────────────────────────────────────────────────────────
  const attDefs: {
    student_id: string; section_id: string | null; date: string; block: number;
    status: string; recorded_by: string;
  }[] = [];

  for (let si = 0; si < allStudents.length; si++) {
    const stu = allStudents[si];
    for (let di = 0; di < DATES_BLOCKS.length; di++) {
      const { date, block } = DATES_BLOCKS[di];
      // ~30% absent: day-index 2 for most, plus day-index 4 for every 4th student
      let status = "present";
      if (di === 2 && si % 3 !== 0) status = "absent";
      else if (di === 4 && si % 4 === 0) status = "absent";

      attDefs.push({
        student_id:  stu.id,
        section_id:  stu.section_id,
        date,
        block,
        status,
        recorded_by: userId,
      });
    }
  }

  // Insert in batches of 50
  for (let i = 0; i < attDefs.length; i += 50) {
    const batch = attDefs.slice(i, i + 50);
    const { error: batchErr } = await supabase
      .from("attendance")
      .upsert(batch, { onConflict: "student_id,date,block" });
    if (batchErr) throw new Error(`attendance batch ${i}: ${batchErr.message}`);
  }
  console.log("✓ Attendance records:", attDefs.length);

  // 5. JUSTIFICATIONS ───────────────────────────────────────────────────────────
  const { data: absentRecs } = await supabase
    .from("attendance")
    .select("id, student_id")
    .eq("status", "absent")
    .in("student_id", allStudents.map((s) => s.id));

  if (absentRecs && absentRecs.length > 0) {
    const justDefs = absentRecs
      .filter((_, idx) => idx % 2 === 0)  // half of absent records
      .map((att) => ({
        student_id:    att.student_id,
        attendance_id: att.id,
        reason:        "Motivo de salud presentado por el padre/madre de familia.",
        file_url:      null as string | null,
        status:        "pending",
      }));

    const { error: justErr } = await supabase
      .from("justifications")
      .upsert(justDefs, { onConflict: "attendance_id" });

    if (justErr) console.warn("⚠ Justifications:", justErr.message);
    else         console.log("✓ Justifications inserted:", justDefs.length);
  }

  // 6. FINAL COUNTS ─────────────────────────────────────────────────────────────
  const [{ count: sCount }, { count: aCount }] = await Promise.all([
    supabase.from("students").select("*", { count: "exact", head: true }),
    supabase.from("attendance").select("*", { count: "exact", head: true }),
  ]);

  console.log("\n=== COUNTS ===");
  console.log(`students:   ${sCount}`);
  console.log(`attendance: ${aCount}`);

  console.log("\n=== TEST CUPs ===");
  for (const stu of allStudents.slice(0, 5)) {
    console.log(`  cup=${stu.cup}  →  /student?cup=${stu.cup}`);
  }
}

seed().catch((err) => {
  console.error("Seed FAILED:", err.message ?? err);
  process.exit(1);
});
