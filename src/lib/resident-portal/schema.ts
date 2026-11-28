import { z } from "zod";

export const portalRequestLinkSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(254),
});

export const portalVerifySchema = z.object({
  token: z.string().trim().min(16, "Invalid verification token").max(2048),
});

export const portalMaintenanceReplySchema = z.object({
  body: z.string().trim().min(1, "Reply cannot be empty").max(4000, "Reply is too long"),
});

export const portalRenewalRequestSchema = z.object({
  reservationId: z.number().int().positive("Invalid stay ID"),
  preferredEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Preferred end date must be YYYY-MM-DD")
    .optional(),
  notes: z.string().trim().max(1000, "Notes are too long").optional(),
});

const residentAccessCodeSchema = z.object({
  label: z.string(),
  target: z.string(),
  value: z.string(),
  notes: z.string().nullable(),
});

const residentStaySchema = z.object({
  reservationId: z.number(),
  propertyName: z.string(),
  buildingName: z.string().nullable(),
  unitName: z.string().nullable(),
  arrivalDate: z.string().nullable(),
  departureDate: z.string().nullable(),
  checkedIn: z.boolean(),
  checkedOut: z.boolean(),
  wifiNetwork: z.string().nullable(),
  wifiPassword: z.string().nullable(),
  accessInstructions: z.string().nullable(),
  parkingInfo: z.string().nullable(),
  accessCodes: z.array(residentAccessCodeSchema),
});

const residentInvoiceSchema = z.object({
  id: z.string(),
  invoiceNumber: z.string(),
  reservationId: z.number().nullable(),
  issueDate: z.string(),
  dueDate: z.string(),
  status: z.string(),
  totalAmount: z.number(),
  balanceAmount: z.number(),
  itemSummaries: z.array(z.string()),
  payUrl: z.string().nullable().optional(),
});

const residentMaintenanceMessageSchema = z.object({
  id: z.number(),
  direction: z.string(),
  channel: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

const residentMaintenanceThreadSchema = z.object({
  id: z.number(),
  title: z.string(),
  category: z.string(),
  priority: z.string(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(residentMaintenanceMessageSchema),
});

const residentCapabilitiesSchema = z.object({
  proEnabled: z.boolean(),
  dfwscBranding: z.boolean(),
  onlinePaymentsEnabled: z.boolean(),
});

export const residentVaultDocumentKindSchema = z.enum(["lease", "invoice", "welcome_packet"]);

const residentVaultDocumentSchema = z.object({
  id: z.string(),
  kind: residentVaultDocumentKindSchema,
  title: z.string(),
  subtitle: z.string().nullable(),
  reservationId: z.number().nullable(),
  createdAt: z.string().nullable(),
});

const residentConditionInspectionItemSchema = z.object({
  room: z.string().trim().min(1, "Room name is required").max(80),
  condition: z.enum(["good", "fair", "damaged"]),
  notes: z.string().trim().max(500).optional(),
});

const residentConditionInspectionPhotoSchema = z.object({
  attachmentId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  fileSize: z.number(),
  room: z.string().nullable(),
});

const residentConditionInspectionSchema = z.object({
  id: z.string(),
  reservationId: z.number(),
  propertyName: z.string(),
  inspectionType: z.enum(["move_in", "move_out"]),
  submittedAt: z.string(),
  overallNotes: z.string().nullable(),
  checklist: z.array(residentConditionInspectionItemSchema),
  photos: z.array(residentConditionInspectionPhotoSchema),
});

const submitConditionInspectionPhotoSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(100),
  dataBase64: z.string().min(1).max(8_000_000),
  room: z.string().trim().max(80).optional(),
});

export const submitConditionInspectionSchema = z.object({
  reservationId: z.number().int().positive("Invalid stay ID"),
  inspectionType: z.enum(["move_in", "move_out"]),
  overallNotes: z.string().trim().max(2000).optional(),
  checklist: z.array(residentConditionInspectionItemSchema).min(1, "At least one room item is required").max(40),
  photos: z.array(submitConditionInspectionPhotoSchema).max(6).optional().default([]),
});

export const residentPortalOverviewSchema = z.object({
  residentEmail: z.string(),
  residentName: z.string(),
  capabilities: residentCapabilitiesSchema.optional(),
  stays: z.array(residentStaySchema),
  invoices: z.array(residentInvoiceSchema),
  maintenanceRequests: z.array(residentMaintenanceThreadSchema),
  documents: z.array(residentVaultDocumentSchema).optional(),
  inspections: z.array(residentConditionInspectionSchema).optional(),
});

export type ResidentPortalOverview = z.infer<typeof residentPortalOverviewSchema>;
export type PortalRenewalRequestInput = z.infer<typeof portalRenewalRequestSchema>;
export type SubmitConditionInspectionInput = z.infer<typeof submitConditionInspectionSchema>;
