import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { NotificationType, Role, TicketStatus } from '@prisma/client';
import { loadTestEnvironmentStrict, createTestPrismaClient, verifyTargetDatabaseIsTestBranch } from './test_env_guard';

test('Deleted incidents hide existing SLA alerts from BMB and technician inboxes', async (t) => {
  process.env.RESIFIX_ENV = 'test';
  const config = loadTestEnvironmentStrict();
  const prisma = createTestPrismaClient(config);
  t.after(() => prisma.$disconnect());
  const target = await verifyTargetDatabaseIsTestBranch(prisma, config);
  assert.ok(target.isVerifiedTest, target.rejectionReason ?? 'TEST database verification failed');

  const db = require('../config/database');
  const originalClient = db.prisma;
  t.after(async () => {
    db.prisma = originalClient;
    await originalClient.$disconnect();
  });
  const { default: ticketRoutes } = await import('../routes/ticket.routes');
  const { default: notificationRoutes } = await import('../routes/notification.routes');
  const { SlaWorkerService } = await import('../services/sla_worker');
  const secret = process.env.JWT_SECRET;
  assert.ok(secret, 'Missing TEST JWT secret');

  const app = express();
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/notifications', notificationRoutes);
  const server = createServer(app);
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

  const runId = randomUUID();
  const deletedBeforeScanId = `sla-inbox-before-${runId}`;
  const deletedAfterAlertId = `sla-inbox-after-${runId}`;
  const activeTicketId = `sla-inbox-active-${runId}`;
  const ticketIds = [deletedBeforeScanId, deletedAfterAlertId, activeTicketId];
  const manager = { id: `sla-inbox-bmb-${runId}`, role: Role.BMB, fullName: 'SLA test BMB' };
  const technician = { id: `sla-inbox-tech-${runId}`, role: Role.TECHNICIAN, fullName: 'SLA test technician' };
  const recipients = [manager, technician];
  const scoped = prisma.$extends({
    query: {
      incidentTicket: {
        findMany({ args, query }) {
          args.where = { AND: [args.where ?? {}, { id: { in: ticketIds } }] };
          return query(args);
        },
      },
      user: {
        findMany({ args, query }) {
          args.where = { AND: [args.where ?? {}, { id: manager.id }] };
          return query(args);
        },
      },
    },
  });

  const request = async (recipient: typeof recipients[number], path: string, method = 'GET') => {
    const token = jwt.sign({ userId: recipient.id, role: recipient.role }, secret, { expiresIn: '2m' });
    const response = await fetch(`${api}${path}`, { method, headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(body.success, true);
    return body;
  };

  const rollback = new Error('Rollback TEST fixtures');
  await assert.rejects(scoped.$transaction(async (tx) => {
    db.prisma = {
      incidentTicket: tx.incidentTicket,
      user: tx.user,
      notification: tx.notification,
      systemSetting: tx.systemSetting,
      // Keep every API and worker call in the same rollback-only TEST transaction.
      $transaction: (run: Promise<unknown>[] | ((client: typeof tx) => Promise<unknown>)) =>
        Array.isArray(run) ? Promise.all(run) : run(tx),
    };
    await tx.user.createMany({
      data: recipients.map((recipient) => ({ ...recipient, phone: recipient.id, passwordHash: 'fixture' })),
    });
    await tx.incidentTicket.createMany({
      data: ticketIds.map((id) => ({
        id,
        ticketCode: id,
        title: 'SLA inbox test',
        description: 'Temporary fixture',
        locationNote: 'QA',
        assignedTechId: technician.id,
        status: TicketStatus.ASSIGNED,
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      })),
    });
    await tx.notification.createMany({
      data: recipients.flatMap(({ id: userId, role }) => {
        const ticketId = deletedAfterAlertId;
        const type = NotificationType.STATUS_UPDATED;
        const [overdueTitle, dueSoonTitle] = role === Role.BMB
          ? [`🚨 Báo động SLA Tier 2: Sự cố ${ticketId} quá hạn`, `⚠️ Cảnh báo sắp quá hạn SLA: Sự cố ${ticketId}`]
          : [`🚨 Cảnh báo quá hạn SLA sự cố ${ticketId}`, `⚠️ Nhắc nhở sắp quá hạn SLA sự cố ${ticketId}`];
        return [
          { userId, ticketId, type, title: overdueTitle, message: 'Legacy overdue alert' },
          { userId, ticketId, type, title: dueSoonTitle, message: 'Legacy due-soon alert', isRead: true },
          { userId, ticketId, type, title: 'Incident status changed', message: 'Regular ticket notification' },
          { userId, type, title: 'System notice', message: 'Notification without a ticket' },
        ];
      }),
    });

    await request(manager, `/tickets/${deletedBeforeScanId}`, 'DELETE');
    const worker = new SlaWorkerService();
    await worker.runCheckCycle();
    for (const recipient of recipients) {
      const inbox = await request(recipient, '/notifications');
      assert.equal(inbox.total, 6);
      assert.equal(inbox.unreadCount, 5);
      assert.equal(inbox.notifications.filter((item: { eventKey: string | null }) => item.eventKey?.startsWith('sla:')).length, 2);
    }

    await request(manager, `/tickets/${deletedAfterAlertId}`, 'DELETE');
    await worker.runCheckCycle();
    for (const recipient of recipients) {
      const inbox = await request(recipient, '/notifications');
      const unread = await request(recipient, '/notifications?unreadOnly=true');
      const page = await request(recipient, '/notifications?limit=1&offset=2');
      for (const result of [inbox, unread, page]) {
        assert.equal(result.total, 3);
        assert.equal(result.unreadCount, 3);
      }
      const visible = inbox.notifications as { id: string; ticketId: string | null; title: string; eventKey: string | null }[];
      assert.equal(visible.length, 3);
      assert.deepEqual(
        new Set(unread.notifications.map((item: { id: string }) => item.id)),
        new Set(visible.map((item) => item.id)),
      );
      assert.equal(page.notifications.length, 1);
      assert.ok(visible.some((item) => item.ticketId === activeTicketId && item.eventKey?.startsWith('sla:')));
      assert.ok(visible.some((item) => item.ticketId === deletedAfterAlertId && item.title === 'Incident status changed'));
      assert.ok(visible.some((item) => item.ticketId === null && item.title === 'System notice'));
      assert.equal((await request(recipient, '/notifications/read-all', 'PATCH')).updatedCount, 3);
      const readInbox = await request(recipient, '/notifications?unreadOnly=true');
      assert.equal(readInbox.unreadCount, 0);
      assert.deepEqual(readInbox.notifications, []);
      assert.equal(await tx.notification.count({
        where: { userId: recipient.id, ticketId: deletedAfterAlertId, isRead: false },
      }), 2);
    }
    assert.equal(await tx.notification.count({ where: { ticketId: deletedBeforeScanId } }), 0);
    assert.equal(await tx.notification.count({ where: { ticketId: deletedAfterAlertId } }), 8);
    throw rollback;
  }, { timeout: 45000 }), (error) => error === rollback);

  assert.equal(await prisma.incidentTicket.count({ where: { id: { in: ticketIds } } }), 0);
});
