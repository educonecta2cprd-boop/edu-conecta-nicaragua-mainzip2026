// Helpers for EduConecta2 — institutional auth (no real emails)

/** Build school ID from school name + 5-digit code. */
export function buildSchoolId(name: string, code: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("")
    .replace(/[^A-Z]/g, "")
    .slice(0, 6);
  return `${initials}${code}`;
}

/** Build section ID: SCHOOLID-<gradeDigits><sectionLetter>. e.g. "7mo A" -> "7A" */
export function buildSectionId(schoolId: string, sectionName: string): string {
  const cleaned = sectionName.replace(/\s+/g, "").toUpperCase();
  const digits = cleaned.match(/\d+/)?.[0] ?? "";
  const letter = cleaned.match(/[A-Z]$/)?.[0] ?? "";
  const suffix = `${digits}${letter}` || cleaned.slice(0, 4);
  return `${schoolId}-${suffix}`;
}

/** Normalize a name part: remove accents, uppercase, letters only. */
export function normalizeNamePart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 20);
}

/** Build teacher key (used for synthetic email) from school + first name. */
export function buildTeacherKey(schoolId: string, firstName: string): string {
  return `${schoolId}-${normalizeNamePart(firstName)}`;
}

/** Synthetic email used internally to satisfy Supabase Auth. Users never see this. */
const DOMAIN = "educonecta.local";

export function syntheticEmail(role: "admin" | "teacher" | "student" | "parent", id: string): string {
  const safe = id.toLowerCase().replace(/[^a-z0-9-]/g, "");
  return `${role}+${safe}@${DOMAIN}`;
}

export const ROLE_LABEL: Record<string, string> = {
  admin: "Dirección",
  teacher: "Docente",
  student: "Estudiante",
  parent: "Madre / Padre / Tutor",
};
