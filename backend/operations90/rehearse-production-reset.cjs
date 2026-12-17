// Production is only a read-only source. Every mutation requires a local clone.
require('ts-node/register/transpile-only');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const { connection, identify: identifyNeon, snapshot } = require('../prisma/refresh-inventory.ts');
const { build, tables } = require('./build.cjs');
const { id } = require('./people.cjs');
const local = require('./local.cjs');

const approvedScope = '3bfdc82ab25408008efb6be9b554ec1522ad87f6c29f9ca1bfabf5193db5f194';
const applicationTables = ['BuildingArea', 'SystemSetting', 'Apartment', 'User', 'ResidencyRecord',
  'AttendanceLog', 'ShiftScheduleRequest', 'IncidentTicket', 'OvertimeRequest', 'TicketStatusLog',
  'SlaTracking', 'RepairMaterialCost', 'MaterialItem', 'Notification', 'MonthlyPayrollLock',
  'MaintenancePlan', 'MaintenanceInspection', 'RepairAppointment', 'RepairRework', 'ResidentFeedback',
  'OtpVerification', 'TechnicianAiGuidance', 'TicketMedia'];
const allTables = [...applicationTables, '_prisma_migrations'];
const sqlTable = name => {
  assert(allTables.includes(name));
  return `public."${name}"`;
};
const sum = counts => Object.values(counts).reduce((total, n) => total + n, 0);

async function captureProduction() {
  const source = new PrismaClient({ datasources: { db: { url: connection('production') } } });
  try {
    return await source.$transaction(async tx => {
      await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const identity = await identifyNeon(tx, 'production', true);
      const metadata = await snapshot(tx);
      assert.equal(metadata.scope, approvedScope, 'Production scope changed');
      assert.equal(sum(metadata.counts), 100);
      assert.equal(metadata.counts._prisma_migrations, 11);
      const rows = new Map();
      for (const name of allTables) {
        const [row] = await tx.$queryRawUnsafe(`SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]')::text AS data FROM ${sqlTable(name)} t`);
        rows.set(name, row.data);
      }
      return { identity, metadata, rows };
    }, { timeout: 90000 });
  } finally {
    await source.$disconnect();
  }
}

async function emptyApplicationTables(tx) {
  let deleted = 0;
  for (const name of [...applicationTables].reverse()) {
    deleted += await tx.$executeRawUnsafe(`DELETE FROM ${sqlTable(name)}`);
  }
  return deleted;
}

async function restoreLocalBaseline(db, name, capture) {
  await db.$transaction(async tx => {
    await local.identify(tx, name);
    await emptyApplicationTables(tx);
    await tx.$executeRawUnsafe(`DELETE FROM ${sqlTable('_prisma_migrations')}`);
    for (const table of allTables) {
      const inserted = await tx.$executeRawUnsafe(
        `INSERT INTO ${sqlTable(table)} SELECT * FROM jsonb_populate_recordset(NULL::${sqlTable(table)}, $1::jsonb)`,
        capture.rows.get(table),
      );
      assert.equal(inserted, capture.metadata.counts[table], table);
    }
    const restored = await snapshot(tx);
    assert.deepEqual(restored.data, capture.metadata.data, 'Restoration changed a table digest');
    assert.equal(restored.fk.orphans, 0);
  }, { timeout: 45000 });
}

function replacementData(capture) {
  const { data, team } = build();
  const selected = [team.managers[0], team.tech.N, team.owners.E402.person];
  const oldIds = new Set(JSON.parse(capture.rows.get('User')).map(user => user.id));
  const mapping = new Map(data.User.filter(user => oldIds.has(user.id))
    .map(user => [user.id, id('replaced-production-user', user.id)]));
  assert.equal(mapping.size, 3);
  for (const table of tables) {
    for (const row of data[table]) {
      for (const [field, value] of Object.entries(row)) {
        if (mapping.has(value)) row[field] = mapping.get(value);
      }
    }
  }
  const credentials = selected.map(user => ({
    id: user.id, role: user.role, identifier: user.role === 'BMB' ? user.email : user.phone,
    password: randomBytes(20).toString('base64url'),
  }));
  const passwords = new Map(credentials.map(account => [account.id, bcrypt.hashSync(account.password, 10)]));
  data.User = data.User.map(user => ({ ...user, passwordHash: passwords.get(user.id) ?? '!NO_DEMO_LOGIN' }));
  assert(data.User.every(user => !oldIds.has(user.id)));
  return { data, credentials, remapped: mapping.size };
}

async function replaceLocal(db, name, capture, replacement, failAfterWriting) {
  return db.$transaction(async tx => {
    await local.identify(tx, name);
    const before = await snapshot(tx);
    assert.deepEqual(before.data, capture.metadata.data);
    assert.equal(await emptyApplicationTables(tx), 89);
    let inserted = 0;
    for (const table of tables) {
      const model = table[0].toLowerCase() + table.slice(1);
      const { count } = await tx[model].createMany({ data: replacement.data[table] });
      assert.equal(count, replacement.data[table].length, table);
      inserted += count;
    }
    assert.equal(inserted, 2779);
    if (failAfterWriting) throw new Error('RF90_EXPECTED_REHEARSAL_ROLLBACK');
    const after = await snapshot(tx);
    assert.equal(sum(after.counts), 2790);
    assert.equal(after.data._prisma_migrations, capture.metadata.data._prisma_migrations);
    assert.equal(after.fk.orphans, 0);
    assert.equal(after.fk.valid, 35);
    return { inserted, rows: sum(after.counts), databaseDigest: after.scope, counts: after.counts };
  }, { timeout: 45000 });
}

async function smokeLocal(name, credentials) {
  const express = require('express');
  const db = local.isolate(name);
  const api = require('../src/routes').default;
  const app = express();
  app.use(express.json());
  app.use('/api', api);
  const server = await new Promise((ok, fail) => {
    const value = app.listen(0, '127.0.0.1', () => ok(value));
    value.once('error', fail);
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const results = [];
  try {
    for (const { identifier, password, role, id: userId } of credentials) {
      const login = await fetch(`${base}/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      assert.equal(login.status, 200, role);
      const body = await login.json();
      assert.equal(body.user.id, userId, role);
      const headers = { Authorization: `Bearer ${body.token}` };
      const tickets = await fetch(`${base}/tickets`, { headers });
      assert.equal(tickets.status, 200, role);
      const ticketCount = (await tickets.json()).tickets.length;
      assert.equal(ticketCount, { BMB: 123, TECHNICIAN: 24, RESIDENT: 4 }[role], role);
      results.push({ role, login: login.status, tickets: tickets.status, ticketCount });
    }
    return results;
  } finally {
    server.close();
    await db.$disconnect();
  }
}

async function main() {
  const capture = await captureProduction();
  const replacement = replacementData(capture);
  const backupName = await local.clone('restore');
  const testName = await local.clone('qa');
  const backup = local.client(backupName);
  const test = local.client(testName);
  let after;
  try {
    await restoreLocalBaseline(backup, backupName, capture);
    await restoreLocalBaseline(test, testName, capture);
    await assert.rejects(replaceLocal(test, testName, capture, replacement, true),
      /RF90_EXPECTED_REHEARSAL_ROLLBACK/);
    assert.deepEqual((await snapshot(test)).data, capture.metadata.data, 'Rollback did not restore old rows');
    after = await replaceLocal(test, testName, capture, replacement, false);
    assert.equal((await snapshot(test)).scope, after.databaseDigest, 'Post-commit state differs');
  } finally {
    await Promise.allSettled([backup.$disconnect(), test.$disconnect()]);
  }
  const report = {
    productionReadOnly: { at: capture.identity.ts, branch: capture.identity.branch,
      endpoint: capture.identity.endpoint, scope: capture.metadata.scope, rows: 100 },
    backupName, testName, restoredAllTableDigests: true, rollback: 'PASS', oldUserIdsRemapped: replacement.remapped,
    deleted: 89, migrationsRetained: 11, ...after, smoke: await smokeLocal(testName, replacement.credentials),
  };
  local.save('production-reset-rehearsal-report.json', report);
  console.log(JSON.stringify(report));
}

module.exports = { approvedScope, applicationTables, allTables, replacementData, sqlTable, sum };

if (require.main === module) main().catch(error => {
  console.error(JSON.stringify({ code: error.errorCode || error.code || error.name,
    detail: error instanceof assert.AssertionError || /^RF90_EXPECTED/.test(error.message || '')
      ? String(error.message).split('\n')[0] : undefined }));
  process.exitCode = 1;
});
