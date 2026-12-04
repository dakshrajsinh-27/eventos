import { z } from "zod";

export const ENROLLMENT_RE = /^[A-Za-z0-9]{6,20}$/;
export const PHONE_RE = /^\+?[0-9][0-9 -]{6,16}$/;

export const studentSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid email"),
  contact_number: z.string().trim().regex(PHONE_RE, "Enter a valid contact number"),
  class_name: z.string().trim().min(1, "Class is required").max(40),
  semester: z.coerce.number({ invalid_type_error: "Select semester" }).int().min(1, "Select semester").max(10),
  enrollment_number: z.string().trim().regex(ENROLLMENT_RE, "6–20 letters or digits"),
  branch: z.string().trim().min(2, "Branch is required").max(80),
  department: z.string().trim().min(2, "Department is required").max(80),
});
export type StudentForm = z.infer<typeof studentSchema>;

export const emptyStudent: StudentForm = {
  full_name: "",
  email: "",
  contact_number: "",
  class_name: "",
  semester: "" as unknown as number,
  enrollment_number: "",
  branch: "",
  department: "",
};

/** Flags duplicates (by enrollment number and email) within one list. */
export function findDuplicates(list: Pick<StudentForm, "email" | "enrollment_number">[]) {
  const issues: { index: number; field: "email" | "enrollment_number"; message: string }[] = [];
  const seenEnr = new Map<string, number>();
  const seenEmail = new Map<string, number>();
  list.forEach((m, i) => {
    const enr = m.enrollment_number?.trim().toUpperCase();
    const email = m.email?.trim().toLowerCase();
    if (enr) {
      if (seenEnr.has(enr)) issues.push({ index: i, field: "enrollment_number", message: `Duplicate of member ${seenEnr.get(enr)! + 1}` });
      else seenEnr.set(enr, i);
    }
    if (email) {
      if (seenEmail.has(email)) issues.push({ index: i, field: "email", message: `Duplicate of member ${seenEmail.get(email)! + 1}` });
      else seenEmail.set(email, i);
    }
  });
  return issues;
}

export const teamRegistrationSchema = z
  .object({
    team_name: z.string().trim().min(3, "Team name must be at least 3 characters").max(80),
    project_id: z.string().uuid("Select a project idea"),
    leader: studentSchema,
    members: z.array(studentSchema).max(4, "Maximum 5 members including the leader"),
  })
  .superRefine((v, ctx) => {
    findDuplicates([v.leader, ...v.members]).forEach((d) => {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: d.message,
        path: d.index === 0 ? ["leader", d.field] : ["members", d.index - 1, d.field],
      });
    });
  });
export type TeamRegistrationForm = z.infer<typeof teamRegistrationSchema>;

export const ideaSchema = z.object({
  title: z.string().trim().min(5, "At least 5 characters").max(160),
  category_id: z.coerce.number().int().min(1, "Select a category").max(4),
  abstract: z.string().trim().min(30, "At least 30 characters").max(5000),
  uniqueness: z.string().trim().min(10, "At least 10 characters").max(3000),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  is_featured: z.boolean(),
});
export type IdeaForm = z.infer<typeof ideaSchema>;

export const mentorSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  official_email: z.string().trim().email("Enter a valid official email"),
  employee_id: z.string().trim().regex(/^[A-Za-z0-9/-]{3,30}$/, "3–30 letters, digits, / or -"),
  department: z.string().trim().min(2, "Department is required"),
  designation: z.string().trim().min(2, "Designation is required"),
  contact_number: z.string().trim().regex(PHONE_RE, "Enter a valid contact number"),
  specialization: z.string().trim().min(2, "Specialization is required"),
});
export type MentorForm = z.infer<typeof mentorSchema>;

export const passwordSchema = z
  .object({
    password: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[A-Z]/, "Include an uppercase letter")
      .regex(/[a-z]/, "Include a lowercase letter")
      .regex(/[0-9]/, "Include a number"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const judgeCreateSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().regex(PHONE_RE, "Enter a valid mobile number").optional().or(z.literal("")),
  organization: z.string().trim().max(120).optional().or(z.literal("")),
  designation: z.string().trim().max(120).optional().or(z.literal("")),
  category_id: z.coerce.number().int().min(1).max(4),
});
export type JudgeCreateForm = z.infer<typeof judgeCreateSchema>;

export const scoreSchema = z.object({
  looks_score: z.coerce.number().min(0, "0 to 10").max(10, "0 to 10"),
  technical_score: z.coerce.number().min(0, "0 to 10").max(10, "0 to 10"),
  communication_score: z.coerce.number().min(0, "0 to 10").max(10, "0 to 10"),
  innovation_score: z.coerce.number().min(0, "0 to 10").max(10, "0 to 10"),
  impact_score: z.coerce.number().min(0, "0 to 10").max(10, "0 to 10"),
  remarks: z.string().trim().max(1500).optional().or(z.literal("")),
});
export type ScoreForm = z.infer<typeof scoreSchema>;

export const visitorSchema = z
  .object({
    edition_year: z.coerce.number().int().refine((v) => [2026, 2027, 2028].includes(v), "Invalid edition"),
    visitor_type: z.enum(["EXPERT", "GENERAL"]),
    expert_subtype: z.enum(["TECHNICAL", "SCHOOL"]).nullable().optional(),
    full_name: z.string().trim().min(2, "Full name is required").max(120),
    organization: z.string().trim().max(160).optional().or(z.literal("")),
    student_count: z.coerce.number().int().min(1, "At least 1 student").max(500).optional().nullable(),
    email: z.string().trim().optional().or(z.literal("")),
    mobile: z.string().trim().regex(PHONE_RE, "Enter a valid mobile number"),
  })
  .superRefine((v, ctx) => {
    if (v.visitor_type === "EXPERT") {
      if (!v.expert_subtype) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Select expert sub-type", path: ["expert_subtype"] });
      }
      if (!v.organization || v.organization.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: v.expert_subtype === "SCHOOL" ? "School name is required" : "Office or company name is required",
          path: ["organization"],
        });
      }
      if (!v.email || !/^\S+@\S+\.\S+$/.test(v.email.trim())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Valid email is required for expert visitors", path: ["email"] });
      }
      if (v.expert_subtype === "SCHOOL" && (!v.student_count || v.student_count < 1)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter number of students coming", path: ["student_count"] });
      }
    }
  });
export type VisitorForm = z.infer<typeof visitorSchema>;
