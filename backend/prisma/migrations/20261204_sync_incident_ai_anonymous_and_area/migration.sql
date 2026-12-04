-- Sync IncidentTicket AI/anonymous/location-verification columns, indexes,
-- BuildingArea.assetName/default category, and nullable user references with schema.prisma.

-- 1. BuildingArea alignment for databases created from 0_baseline + 20261118_align_building_area
ALTER TABLE "BuildingArea" ADD COLUMN IF NOT EXISTS "assetName" TEXT;
ALTER TABLE "BuildingArea" ALTER COLUMN "category" SET DEFAULT 'OTHER';

-- 2. IncidentTicket missing AI, anonymous reporting, and location verification columns
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "aiStatus" TEXT NOT NULL DEFAULT 'ANALYZING';
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "aiRetryCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "aiError" TEXT;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "aiDiscrepancyNotes" TEXT;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "isAnonymous" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "locationVerificationStatus" TEXT;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "locationVerificationLabel" TEXT;
ALTER TABLE "IncidentTicket" ADD COLUMN IF NOT EXISTS "locationVerificationReason" TEXT;

-- 3. Missing indexes on IncidentTicket
CREATE INDEX IF NOT EXISTS "IncidentTicket_isAnonymous_idx" ON "IncidentTicket"("isAnonymous");
CREATE INDEX IF NOT EXISTS "IncidentTicket_aiStatus_idx" ON "IncidentTicket"("aiStatus");

-- 4. Make user attribution columns nullable for anonymous QR / worker flows
ALTER TABLE "IncidentTicket" ALTER COLUMN "residentId" DROP NOT NULL;
ALTER TABLE "TicketMedia" ALTER COLUMN "uploadedById" DROP NOT NULL;
ALTER TABLE "TicketStatusLog" ALTER COLUMN "changedById" DROP NOT NULL;

-- 5. Align foreign key delete behavior (ON DELETE SET NULL ON UPDATE CASCADE) for nullable user relations
ALTER TABLE "IncidentTicket" DROP CONSTRAINT IF EXISTS "IncidentTicket_residentId_fkey";
ALTER TABLE "IncidentTicket"
  ADD CONSTRAINT "IncidentTicket_residentId_fkey"
  FOREIGN KEY ("residentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TicketMedia" DROP CONSTRAINT IF EXISTS "TicketMedia_uploadedById_fkey";
ALTER TABLE "TicketMedia"
  ADD CONSTRAINT "TicketMedia_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TicketStatusLog" DROP CONSTRAINT IF EXISTS "TicketStatusLog_changedById_fkey";
ALTER TABLE "TicketStatusLog"
  ADD CONSTRAINT "TicketStatusLog_changedById_fkey"
  FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
