import { z } from "zod";

export const DIRECT_LEASING_LAYOUTS = [
  "Studio",
  "1 Bedroom",
  "2 Bedroom",
  "3 Bedroom",
] as const;

const DIRECT_LEASING_MIN_STAY_DAYS = 30;
export const DIRECT_LEASING_MAX_FILE_BYTES = 8 * 1024 * 1024;
const DIRECT_LEASING_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid date (YYYY-MM-DD)")
  .refine(
    (v) => !Number.isNaN(Date.parse(`${v}T00:00:00.000Z`)),
    "Please enter a valid calendar date",
  );

function validateStayWindow(
  data: { moveInDate: string; moveOutDate: string },
  ctx: z.RefinementCtx,
) {
  const start = Date.parse(`${data.moveInDate}T00:00:00.000Z`);
  const end = Date.parse(`${data.moveOutDate}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return;
  if (end <= start) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["moveOutDate"],
      message: "Move-out date must be after move-in date",
    });
    return;
  }
  const stayDays = Math.round((end - start) / 86_400_000);
  if (stayDays < DIRECT_LEASING_MIN_STAY_DAYS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["moveOutDate"],
      message: `Minimum stay is ${DIRECT_LEASING_MIN_STAY_DAYS} days`,
    });
  }
}

export const directQuoteRequestSchema = z
  .object({
    buildingSlug: z.string().trim().max(120).optional().or(z.literal("")),
    layout: z.enum(DIRECT_LEASING_LAYOUTS).default("1 Bedroom"),
    moveInDate: isoDateSchema,
    moveOutDate: isoDateSchema,
    occupants: z.number().int().min(1).max(8).default(1),
  })
  .superRefine(validateStayWindow);

export const directLeasingApplicationSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: z.string().trim().min(1, "Last name is required").max(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please enter a valid email address")
      .max(255),
    phone: z.string().trim().max(40).optional().or(z.literal("")),
    occupants: z.number().int().min(1).max(8).default(1),
    buildingSlug: z.string().trim().max(120).optional().or(z.literal("")),
    layout: z.enum(DIRECT_LEASING_LAYOUTS).default("1 Bedroom"),
    moveInDate: isoDateSchema,
    moveOutDate: isoDateSchema,
    isCorporate: z.boolean().default(false),
    companyName: z.string().trim().max(160).optional().or(z.literal("")),
    corporateContact: z.string().trim().max(160).optional().or(z.literal("")),
    message: z.string().trim().max(4000).optional().or(z.literal("")),
    captchaToken: z.string().optional().or(z.literal("")),
    website: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    validateStayWindow(data, ctx);
    if (data.isCorporate && !data.companyName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyName"],
        message: "Company name is required for corporate relocation requests",
      });
    }
  });

export type DirectLeasingApplicationInput = z.infer<
  typeof directLeasingApplicationSchema
>;

export function validateLeasingDocumentFile(
  file: Pick<File, "name" | "type" | "size">,
  label: string,
): string | null {
  if (file.size <= 0) {
    return `${label} cannot be empty.`;
  }
  if (file.size > DIRECT_LEASING_MAX_FILE_BYTES) {
    return `${label} (${file.name}) exceeds the 8 MB size limit.`;
  }
  if (
    !(DIRECT_LEASING_ALLOWED_MIME_TYPES as readonly string[]).includes(
      file.type,
    )
  ) {
    return `${label} (${file.name}) must be a PDF, JPG, PNG, or WEBP file.`;
  }
  return null;
}
