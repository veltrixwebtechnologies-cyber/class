import bu120 from "@/assets/courses/bu120.jpg";
import cs101 from "@/assets/courses/cs101.jpg";
import cs241 from "@/assets/courses/cs241.jpg";
import cs330 from "@/assets/courses/cs330.jpg";
import cs520 from "@/assets/courses/cs520.jpg";
import en150 from "@/assets/courses/en150.jpg";
import ma210 from "@/assets/courses/ma210.jpg";
import ph205 from "@/assets/courses/ph205.jpg";

const byCode: Record<string, string> = {
  BU120: bu120,
  CS101: cs101,
  CS241: cs241,
  CS330: cs330,
  CS520: cs520,
  EN150: en150,
  MA210: ma210,
  PH205: ph205,
};

const byDepartment: Record<string, string> = {
  "Business Studies": bu120,
  "Computer Science": cs101,
  Humanities: en150,
  Mathematics: ma210,
  Physics: ph205,
};

/** Relevant cover image for a course, falling back to its department. */
export function courseImage(code?: string | null, department?: string | null): string {
  const fromCode = code ? byCode[code.toUpperCase()] : undefined;
  if (fromCode) return fromCode;
  const fromDept = department ? byDepartment[department] : undefined;
  return fromDept ?? cs101;
}
