-- Reviewed schema only. Empty local PostgreSQL cluster. No Production data.
CREATE TYPE "AppointmentStatus" AS ENUM ('PROPOSED', 'COUNTERPROPOSED', 'CONFIRMED');
CREATE TYPE "FeedbackCategory" AS ENUM ('NOISE', 'CLEANING', 'SECURITY', 'SERVICE', 'SUGGESTION', 'OTHER');
CREATE TYPE "FeedbackStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'RESOLVED', 'REJECTED');
CREATE TYPE "IncidentCategory" AS ENUM ('PLUMBING', 'ELECTRICAL', 'ELEVATOR', 'HVAC', 'ACCESS_SECURITY', 'OTHER');
CREATE TYPE "MediaType" AS ENUM ('SCENE_BEFORE', 'REPAIR_PROOF');
CREATE TYPE "NotificationType" AS ENUM ('NEW_INCIDENT_AI', 'AI_TIMEOUT_ALERT', 'TASK_ASSIGNED', 'STATUS_UPDATED', 'TICKET_CLOSED', 'FEEDBACK_NEW', 'FEEDBACK_REPLIED');
CREATE TYPE "PriorityLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "Role" AS ENUM ('RESIDENT', 'TECHNICIAN', 'BMB');
CREATE TYPE "TicketStatus" AS ENUM ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'DUPLICATE');
CREATE TABLE "Apartment" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "apartmentCode" text NOT NULL,
  "buildingBlock" text NOT NULL,
  "floorNumber" integer NOT NULL,
  "roomQrCode" text NOT NULL,
  "status" text DEFAULT 'OCCUPIED'::text NOT NULL,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "AttendanceLog" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "technicianId" text NOT NULL,
  "technicianName" text NOT NULL,
  "date" text NOT NULL,
  "sessionIndex" integer DEFAULT 1 NOT NULL,
  "checkIn" timestamp(3) without time zone NOT NULL,
  "checkOut" timestamp(3) without time zone,
  "workMinutes" integer,
  "workHours" numeric(5,2),
  "shiftScheduled" text,
  "anomalyNotes" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "BuildingArea" (
  "id" text NOT NULL,
  "qrCode" text NOT NULL,
  "assetName" text,
  "category" "IncidentCategory" DEFAULT 'OTHER'::"IncidentCategory" NOT NULL,
  "locationLabel" text NOT NULL,
  "buildingBlock" text NOT NULL,
  "floor" text NOT NULL,
  "isActive" boolean DEFAULT true NOT NULL,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "areaName" text NOT NULL
);
CREATE TABLE "IncidentTicket" (
  "id" text NOT NULL,
  "ticketCode" text NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "isVoiceInput" boolean DEFAULT false NOT NULL,
  "locationNote" text NOT NULL,
  "isQrScannedByRes" boolean DEFAULT false NOT NULL,
  "aiSummary" text,
  "aiSuggestedCategory" "IncidentCategory",
  "aiSuggestedPriority" "PriorityLevel",
  "aiLatencyMs" integer,
  "isAiValidJson" boolean DEFAULT true NOT NULL,
  "isAiFallbackManual" boolean DEFAULT false NOT NULL,
  "aiRawResponse" jsonb,
  "finalCategory" "IncidentCategory",
  "finalPriority" "PriorityLevel",
  "bmbAdminNote" text,
  "bmbApprovedById" text,
  "assignedAt" timestamp(3) without time zone,
  "assignedTechId" text,
  "acknowledgedAt" timestamp(3) without time zone,
  "isQrVerifiedByTech" boolean DEFAULT false NOT NULL,
  "techRepairNote" text,
  "completedAt" timestamp(3) without time zone,
  "status" "TicketStatus" DEFAULT 'PENDING'::"TicketStatus" NOT NULL,
  "resolvedConfirmedAt" timestamp(3) without time zone,
  "ratingStars" integer,
  "ratingComment" text,
  "residentId" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone NOT NULL,
  "areaId" text,
  "apartmentId" text,
  "isAnonymous" boolean DEFAULT false NOT NULL,
  "locationVerificationLabel" text,
  "locationVerificationReason" text,
  "locationVerificationStatus" text,
  "aiDiscrepancyNotes" text,
  "aiError" text,
  "aiRetryCount" integer DEFAULT 0 NOT NULL,
  "aiStatus" text DEFAULT 'ANALYZING'::text NOT NULL,
  "reopenedAt" timestamp(3) without time zone,
  "duplicateOfId" text,
  "deletedAt" timestamp(3) without time zone,
  "deletedById" text
);
CREATE TABLE "MaintenanceInspection" (
  "id" text NOT NULL,
  "planId" text NOT NULL,
  "dueAt" timestamp(3) without time zone NOT NULL,
  "result" text NOT NULL,
  "checkedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "MaintenancePlan" (
  "id" text NOT NULL,
  "equipment" text NOT NULL,
  "location" text NOT NULL,
  "technicianId" text NOT NULL,
  "intervalDays" integer NOT NULL,
  "nextDueAt" timestamp(3) without time zone NOT NULL,
  "remindedAt" timestamp(3) without time zone
);
CREATE TABLE "MaterialItem" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "costId" text NOT NULL,
  "materialCode" text NOT NULL,
  "materialName" text NOT NULL,
  "unit" text NOT NULL,
  "quantity" integer NOT NULL,
  "unitPrice" bigint NOT NULL,
  "totalPrice" bigint NOT NULL,
  "notes" text
);
CREATE TABLE "MonthlyPayrollLock" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "month" text NOT NULL,
  "totalPayout" bigint NOT NULL,
  "lockedById" text,
  "lockedByName" text NOT NULL,
  "lockedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "auditNote" text
);
CREATE TABLE "Notification" (
  "id" text NOT NULL,
  "userId" text NOT NULL,
  "ticketId" text,
  "type" "NotificationType" NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "isRead" boolean DEFAULT false NOT NULL,
  "fcmSent" boolean DEFAULT false NOT NULL,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "eventKey" text
);
CREATE TABLE "OtpVerification" (
  "id" text NOT NULL,
  "email" text NOT NULL,
  "otpHash" text NOT NULL,
  "purpose" text NOT NULL,
  "expiresAt" timestamp(3) without time zone NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "isUsed" boolean DEFAULT false NOT NULL,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "OvertimeRequest" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "technicianId" text NOT NULL,
  "technicianName" text NOT NULL,
  "ticketId" text,
  "ticketCode" text,
  "date" text NOT NULL,
  "fromTime" text NOT NULL,
  "toTime" text NOT NULL,
  "durationMinutes" integer NOT NULL,
  "requestedHours" numeric(4,2) NOT NULL,
  "approvedHours" numeric(4,2),
  "reason" text NOT NULL,
  "status" text DEFAULT 'PENDING'::text NOT NULL,
  "reviewNote" text,
  "reviewedById" text,
  "reviewedByName" text,
  "reviewedAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "RepairAppointment" (
  "ticketId" text NOT NULL,
  "startsAt" timestamp(3) without time zone NOT NULL,
  "status" "AppointmentStatus" NOT NULL,
  "revision" integer DEFAULT 0 NOT NULL,
  "updatedAt" timestamp(3) without time zone NOT NULL
);
CREATE TABLE "RepairMaterialCost" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "ticketId" text NOT NULL,
  "ticketCode" text NOT NULL,
  "proposedById" text NOT NULL,
  "proposedByName" text NOT NULL,
  "status" text DEFAULT 'DRAFT'::text NOT NULL,
  "otherCost" bigint DEFAULT 0 NOT NULL,
  "totalCost" bigint NOT NULL,
  "receiptProofUrl" text,
  "reviewNote" text,
  "reviewedById" text,
  "reviewedByName" text,
  "reviewedAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "RepairRework" (
  "id" text NOT NULL,
  "ticketId" text NOT NULL,
  "reason" text NOT NULL,
  "photoUrl" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "reviewedAt" timestamp(3) without time zone
);
CREATE TABLE "ResidencyRecord" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "residentId" text,
  "residentName" text NOT NULL,
  "residentPhone" text NOT NULL,
  "apartmentId" text NOT NULL,
  "apartmentCode" text NOT NULL,
  "buildingBlock" text NOT NULL,
  "floorNumber" integer NOT NULL,
  "moveInDate" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "moveOutDate" timestamp(3) without time zone,
  "isRepresentative" boolean DEFAULT false NOT NULL,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "residencyRole" text DEFAULT 'TENANT'::text NOT NULL
);
CREATE TABLE "ResidentFeedback" (
  "id" text NOT NULL,
  "feedbackCode" text NOT NULL,
  "title" text NOT NULL,
  "content" text NOT NULL,
  "category" "FeedbackCategory" DEFAULT 'OTHER'::"FeedbackCategory" NOT NULL,
  "imageUrls" text[] DEFAULT ARRAY[]::text[],
  "residentId" text NOT NULL,
  "apartmentId" text,
  "apartmentCode" text,
  "isAnonymous" boolean DEFAULT false NOT NULL,
  "status" "FeedbackStatus" DEFAULT 'PENDING'::"FeedbackStatus" NOT NULL,
  "bmbReply" text,
  "repliedById" text,
  "repliedAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone NOT NULL
);
CREATE TABLE "ShiftScheduleRequest" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "type" text NOT NULL,
  "techId" text NOT NULL,
  "techName" text NOT NULL,
  "date" text NOT NULL,
  "endDate" text,
  "leaveType" text,
  "shiftName" text,
  "targetTechId" text,
  "targetTechName" text,
  "reason" text NOT NULL,
  "status" text DEFAULT 'PENDING'::text NOT NULL,
  "reviewNote" text,
  "reviewedById" text,
  "reviewedByName" text,
  "reviewedAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "SlaTracking" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "ticketId" text NOT NULL,
  "ticketCode" text NOT NULL,
  "priority" text NOT NULL,
  "status" text NOT NULL,
  "responseDeadline" timestamp(3) without time zone NOT NULL,
  "assignmentDeadline" timestamp(3) without time zone NOT NULL,
  "resolutionDeadline" timestamp(3) without time zone NOT NULL,
  "slaStatus" text DEFAULT 'ON_TRACK'::text NOT NULL,
  "isPaused" boolean DEFAULT false NOT NULL,
  "pauseReason" text,
  "pausedAt" timestamp(3) without time zone,
  "escalationTier" integer DEFAULT 0 NOT NULL,
  "lastAlertSentAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "SystemSetting" (
  "id" text DEFAULT gen_random_uuid() NOT NULL,
  "key" text NOT NULL,
  "value" jsonb NOT NULL,
  "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "TechnicianAiGuidance" (
  "id" text NOT NULL,
  "ticketId" text NOT NULL,
  "status" text DEFAULT 'GENERATING'::text NOT NULL,
  "possibleCauses" jsonb,
  "inspectionChecklist" jsonb,
  "estimatedMaterials" jsonb,
  "safeHandlingSteps" jsonb,
  "stopAndEscalateWhen" jsonb,
  "uncertaintyNote" text,
  "isSafetyHazard" boolean DEFAULT false NOT NULL,
  "hazardType" text,
  "hazardWarning" text,
  "retryCount" integer DEFAULT 0 NOT NULL,
  "lastErrorCode" text,
  "lockedAt" timestamp(3) without time zone,
  "lockedBy" text,
  "lockExpiresAt" timestamp(3) without time zone,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "TicketMedia" (
  "id" text NOT NULL,
  "ticketId" text NOT NULL,
  "imageUrl" text NOT NULL,
  "publicId" text,
  "mediaType" "MediaType" NOT NULL,
  "caption" text,
  "uploadedById" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "TicketStatusLog" (
  "id" text NOT NULL,
  "ticketId" text NOT NULL,
  "fromStatus" "TicketStatus",
  "toStatus" "TicketStatus" NOT NULL,
  "title" text NOT NULL,
  "note" text,
  "changedById" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE "User" (
  "id" text NOT NULL,
  "phone" text NOT NULL,
  "email" text,
  "passwordHash" text NOT NULL,
  "fullName" text NOT NULL,
  "avatarUrl" text,
  "role" "Role" DEFAULT 'RESIDENT'::"Role" NOT NULL,
  "isActive" boolean DEFAULT true NOT NULL,
  "apartmentCode" text,
  "buildingBlock" text,
  "floorNumber" integer,
  "specialty" "IncidentCategory",
  "specialtyLabel" text,
  "shiftName" text,
  "isOnDuty" boolean DEFAULT false NOT NULL,
  "fcmToken" text,
  "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamp(3) without time zone NOT NULL,
  "isActivated" boolean DEFAULT true NOT NULL,
  "tokenVersion" integer DEFAULT 0 NOT NULL,
  "mustChangePassword" boolean DEFAULT false NOT NULL
);
CREATE TABLE "_prisma_migrations" (
  "id" character varying(36) NOT NULL,
  "checksum" character varying(64) NOT NULL,
  "finished_at" timestamp with time zone,
  "migration_name" character varying(255) NOT NULL,
  "logs" text,
  "rolled_back_at" timestamp with time zone,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "applied_steps_count" integer DEFAULT 0 NOT NULL
);
ALTER TABLE "Apartment" ADD CONSTRAINT "Apartment_apartmentCode_key" UNIQUE ("apartmentCode");
ALTER TABLE "Apartment" ADD CONSTRAINT "Apartment_pkey" PRIMARY KEY (id);
ALTER TABLE "Apartment" ADD CONSTRAINT "Apartment_roomQrCode_key" UNIQUE ("roomQrCode");
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "AttendanceLog_pkey" PRIMARY KEY (id);
ALTER TABLE "BuildingArea" ADD CONSTRAINT "BuildingArea_pkey" PRIMARY KEY (id);
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_pkey" PRIMARY KEY (id);
ALTER TABLE "MaintenanceInspection" ADD CONSTRAINT "MaintenanceInspection_pkey" PRIMARY KEY (id);
ALTER TABLE "MaintenancePlan" ADD CONSTRAINT "MaintenancePlan_pkey" PRIMARY KEY (id);
ALTER TABLE "MaterialItem" ADD CONSTRAINT "MaterialItem_pkey" PRIMARY KEY (id);
ALTER TABLE "MonthlyPayrollLock" ADD CONSTRAINT "MonthlyPayrollLock_month_key" UNIQUE (month);
ALTER TABLE "MonthlyPayrollLock" ADD CONSTRAINT "MonthlyPayrollLock_pkey" PRIMARY KEY (id);
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_pkey" PRIMARY KEY (id);
ALTER TABLE "OtpVerification" ADD CONSTRAINT "OtpVerification_pkey" PRIMARY KEY (id);
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "OvertimeRequest_pkey" PRIMARY KEY (id);
ALTER TABLE "RepairAppointment" ADD CONSTRAINT "RepairAppointment_pkey" PRIMARY KEY ("ticketId");
ALTER TABLE "RepairMaterialCost" ADD CONSTRAINT "RepairMaterialCost_pkey" PRIMARY KEY (id);
ALTER TABLE "RepairMaterialCost" ADD CONSTRAINT "RepairMaterialCost_ticketId_key" UNIQUE ("ticketId");
ALTER TABLE "RepairRework" ADD CONSTRAINT "RepairRework_pkey" PRIMARY KEY (id);
ALTER TABLE "ResidencyRecord" ADD CONSTRAINT "ResidencyRecord_pkey" PRIMARY KEY (id);
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_pkey" PRIMARY KEY (id);
ALTER TABLE "ShiftScheduleRequest" ADD CONSTRAINT "ShiftScheduleRequest_pkey" PRIMARY KEY (id);
ALTER TABLE "SlaTracking" ADD CONSTRAINT "SlaTracking_pkey" PRIMARY KEY (id);
ALTER TABLE "SlaTracking" ADD CONSTRAINT "SlaTracking_ticketId_key" UNIQUE ("ticketId");
ALTER TABLE "SystemSetting" ADD CONSTRAINT "SystemSetting_key_key" UNIQUE (key);
ALTER TABLE "SystemSetting" ADD CONSTRAINT "SystemSetting_pkey" PRIMARY KEY (id);
ALTER TABLE "TechnicianAiGuidance" ADD CONSTRAINT "TechnicianAiGuidance_pkey" PRIMARY KEY (id);
ALTER TABLE "TicketMedia" ADD CONSTRAINT "TicketMedia_pkey" PRIMARY KEY (id);
ALTER TABLE "TicketStatusLog" ADD CONSTRAINT "TicketStatusLog_pkey" PRIMARY KEY (id);
ALTER TABLE "User" ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);
ALTER TABLE _prisma_migrations ADD CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY (id);
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "uq_attendance_tech_date_session" UNIQUE ("technicianId", date, "sessionIndex");
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "BuildingArea"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_assignedTechId_fkey" FOREIGN KEY ("assignedTechId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_bmbApprovedById_fkey" FOREIGN KEY ("bmbApprovedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "IncidentTicket_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "MaintenanceInspection" ADD CONSTRAINT "MaintenanceInspection_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MaintenancePlan"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "MaintenancePlan" ADD CONSTRAINT "MaintenancePlan_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "RepairAppointment" ADD CONSTRAINT "RepairAppointment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "RepairRework" ADD CONSTRAINT "RepairRework_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_apartmentId_fkey" FOREIGN KEY ("apartmentId") REFERENCES "Apartment"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_repliedById_fkey" FOREIGN KEY ("repliedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "TechnicianAiGuidance" ADD CONSTRAINT "TechnicianAiGuidance_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "TicketMedia" ADD CONSTRAINT "TicketMedia_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "TicketMedia" ADD CONSTRAINT "TicketMedia_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "TicketStatusLog" ADD CONSTRAINT "TicketStatusLog_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "TicketStatusLog" ADD CONSTRAINT "TicketStatusLog_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "AttendanceLog" ADD CONSTRAINT "fk_attendance_tech" FOREIGN KEY ("technicianId") REFERENCES "User"(id) ON DELETE RESTRICT;
ALTER TABLE "RepairMaterialCost" ADD CONSTRAINT "fk_cost_proposer" FOREIGN KEY ("proposedById") REFERENCES "User"(id) ON DELETE RESTRICT;
ALTER TABLE "RepairMaterialCost" ADD CONSTRAINT "fk_cost_reviewer" FOREIGN KEY ("reviewedById") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "RepairMaterialCost" ADD CONSTRAINT "fk_cost_ticket" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON DELETE RESTRICT;
ALTER TABLE "MaterialItem" ADD CONSTRAINT "fk_item_cost" FOREIGN KEY ("costId") REFERENCES "RepairMaterialCost"(id) ON DELETE CASCADE;
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "fk_ot_reviewer" FOREIGN KEY ("reviewedById") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "fk_ot_tech" FOREIGN KEY ("technicianId") REFERENCES "User"(id) ON DELETE RESTRICT;
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "fk_ot_ticket" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON DELETE SET NULL;
ALTER TABLE "MonthlyPayrollLock" ADD CONSTRAINT "fk_payroll_lock_user" FOREIGN KEY ("lockedById") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "ResidencyRecord" ADD CONSTRAINT "fk_residency_apartment" FOREIGN KEY ("apartmentId") REFERENCES "Apartment"(id) ON DELETE RESTRICT;
ALTER TABLE "ResidencyRecord" ADD CONSTRAINT "fk_residency_user" FOREIGN KEY ("residentId") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "ShiftScheduleRequest" ADD CONSTRAINT "fk_sched_reviewer" FOREIGN KEY ("reviewedById") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "ShiftScheduleRequest" ADD CONSTRAINT "fk_sched_target_tech" FOREIGN KEY ("targetTechId") REFERENCES "User"(id) ON DELETE SET NULL;
ALTER TABLE "ShiftScheduleRequest" ADD CONSTRAINT "fk_sched_tech" FOREIGN KEY ("techId") REFERENCES "User"(id) ON DELETE RESTRICT;
ALTER TABLE "SlaTracking" ADD CONSTRAINT "fk_sla_ticket" FOREIGN KEY ("ticketId") REFERENCES "IncidentTicket"(id) ON DELETE RESTRICT;
ALTER TABLE "IncidentTicket" ADD CONSTRAINT "fk_ticket_apartment" FOREIGN KEY ("apartmentId") REFERENCES "Apartment"(id) ON DELETE SET NULL;
CREATE INDEX "BuildingArea_qrCode_idx" ON public."BuildingArea" USING btree ("qrCode");
CREATE UNIQUE INDEX "BuildingArea_qrCode_key" ON public."BuildingArea" USING btree ("qrCode");
CREATE INDEX "IncidentTicket_aiStatus_idx" ON public."IncidentTicket" USING btree ("aiStatus");
CREATE INDEX "IncidentTicket_assignedTechId_status_idx" ON public."IncidentTicket" USING btree ("assignedTechId", status);
CREATE INDEX "IncidentTicket_duplicateOfId_idx" ON public."IncidentTicket" USING btree ("duplicateOfId");
CREATE INDEX "IncidentTicket_isAnonymous_idx" ON public."IncidentTicket" USING btree ("isAnonymous");
CREATE INDEX "IncidentTicket_residentId_status_idx" ON public."IncidentTicket" USING btree ("residentId", status);
CREATE INDEX "IncidentTicket_status_idx" ON public."IncidentTicket" USING btree (status);
CREATE INDEX "IncidentTicket_ticketCode_idx" ON public."IncidentTicket" USING btree ("ticketCode");
CREATE UNIQUE INDEX "IncidentTicket_ticketCode_key" ON public."IncidentTicket" USING btree ("ticketCode");
CREATE UNIQUE INDEX "MaintenanceInspection_planId_dueAt_key" ON public."MaintenanceInspection" USING btree ("planId", "dueAt");
CREATE INDEX "MaintenancePlan_nextDueAt_remindedAt_idx" ON public."MaintenancePlan" USING btree ("nextDueAt", "remindedAt");
CREATE INDEX "MaintenancePlan_technicianId_idx" ON public."MaintenancePlan" USING btree ("technicianId");
CREATE UNIQUE INDEX "Notification_userId_eventKey_key" ON public."Notification" USING btree ("userId", "eventKey");
CREATE INDEX "Notification_userId_isRead_idx" ON public."Notification" USING btree ("userId", "isRead");
CREATE INDEX "OtpVerification_email_purpose_idx" ON public."OtpVerification" USING btree (email, purpose);
CREATE INDEX "OtpVerification_expiresAt_idx" ON public."OtpVerification" USING btree ("expiresAt");
CREATE INDEX "RepairRework_ticketId_createdAt_idx" ON public."RepairRework" USING btree ("ticketId", "createdAt");
CREATE INDEX "ResidentFeedback_apartmentCode_idx" ON public."ResidentFeedback" USING btree ("apartmentCode");
CREATE INDEX "ResidentFeedback_category_idx" ON public."ResidentFeedback" USING btree (category);
CREATE UNIQUE INDEX "ResidentFeedback_feedbackCode_key" ON public."ResidentFeedback" USING btree ("feedbackCode");
CREATE INDEX "ResidentFeedback_residentId_createdAt_idx" ON public."ResidentFeedback" USING btree ("residentId", "createdAt");
CREATE INDEX "ResidentFeedback_status_createdAt_idx" ON public."ResidentFeedback" USING btree (status, "createdAt");
CREATE INDEX "TechnicianAiGuidance_status_retryCount_idx" ON public."TechnicianAiGuidance" USING btree (status, "retryCount");
CREATE UNIQUE INDEX "TechnicianAiGuidance_ticketId_key" ON public."TechnicianAiGuidance" USING btree ("ticketId");
CREATE INDEX "TicketMedia_ticketId_mediaType_idx" ON public."TicketMedia" USING btree ("ticketId", "mediaType");
CREATE INDEX "TicketStatusLog_ticketId_createdAt_idx" ON public."TicketStatusLog" USING btree ("ticketId", "createdAt");
CREATE INDEX "User_apartmentCode_idx" ON public."User" USING btree ("apartmentCode");
CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);
CREATE UNIQUE INDEX "User_phone_key" ON public."User" USING btree (phone);
CREATE INDEX "User_role_isOnDuty_idx" ON public."User" USING btree (role, "isOnDuty");
CREATE INDEX idx_apartment_block_floor ON public."Apartment" USING btree ("buildingBlock", "floorNumber");
CREATE INDEX idx_attendance_tech_date ON public."AttendanceLog" USING btree ("technicianId", date);
CREATE INDEX idx_material_cost ON public."MaterialItem" USING btree ("costId");
CREATE INDEX idx_ot_tech_date ON public."OvertimeRequest" USING btree ("technicianId", date);
CREATE INDEX idx_residency_apartment ON public."ResidencyRecord" USING btree ("apartmentId");
CREATE INDEX idx_residency_resident ON public."ResidencyRecord" USING btree ("residentId");
CREATE INDEX idx_sched_tech_date ON public."ShiftScheduleRequest" USING btree ("techId", date);
CREATE INDEX idx_sla_status_tier ON public."SlaTracking" USING btree ("slaStatus", "escalationTier");
CREATE INDEX idx_ticket_apartment ON public."IncidentTicket" USING btree ("apartmentId");
