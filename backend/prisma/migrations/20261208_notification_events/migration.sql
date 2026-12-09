BEGIN;

ALTER TABLE "Notification" ADD COLUMN "eventKey" TEXT;

CREATE UNIQUE INDEX "Notification_userId_eventKey_key"
ON "Notification"("userId", "eventKey");

-- The old worker saved lastAlertSentAt just before inserting the notification.
-- Link an existing row only when it matches the current milestone and the last send.
WITH breach AS (
    SELECT s."ticketId", t."ticketCode", s.status, s."escalationTier",
           s."lastAlertSentAt",
           CASE s.status
               WHEN 'PENDING' THEN s."responseDeadline"
               WHEN 'ASSIGNED' THEN s."assignmentDeadline"
               ELSE s."resolutionDeadline"
           END AS deadline
    FROM "SlaTracking" s
    JOIN "IncidentTicket" t ON t.id = s."ticketId" AND t.status::text = s.status
    WHERE s."slaStatus" = 'BREACHED'
        AND s.status IN ('PENDING', 'ASSIGNED', 'IN_PROGRESS')
        AND s."escalationTier" >= 2
        AND s."lastAlertSentAt" IS NOT NULL
        AND s."updatedAt" <= s."lastAlertSentAt" + INTERVAL '1 second'
), matched AS (
    SELECT DISTINCT ON (n."userId", n."ticketId")
           n.id,
           concat('sla:', b."ticketId", ':', b.status, ':',
                  (extract(epoch FROM b.deadline) * 1000)::bigint, ':', b."escalationTier") AS event_key
    FROM breach b
    JOIN "Notification" n ON n."ticketId" = b."ticketId"
    WHERE n.type = 'STATUS_UPDATED'
        AND b.deadline <= b."lastAlertSentAt"
        AND n."createdAt" BETWEEN b."lastAlertSentAt" - INTERVAL '1 second'
                              AND b."lastAlertSentAt" + INTERVAL '1 minute'
        AND (
            (n.title = format('🚨 Báo động SLA Tier %s: Sự cố %s quá hạn', b."escalationTier", b."ticketCode")
             AND n.message = format('Sự cố %s đã vượt quá hạn cam kết dịch vụ SLA. Cấp độ leo thang: Cấp %s.', b."ticketCode", b."escalationTier"))
            OR
            (n.title = format('🚨 Cảnh báo quá hạn SLA sự cố %s', b."ticketCode")
             AND n.message = format('Công việc được giao cho bạn đã quá hạn cam kết SLA. Đang kích hoạt leo thang cấp %s.', b."escalationTier"))
        )
    ORDER BY n."userId", n."ticketId", n."isRead" DESC, n."createdAt", n.id
)
UPDATE "Notification" n
SET "eventKey" = matched.event_key
FROM matched
WHERE n.id = matched.id;

COMMIT;
