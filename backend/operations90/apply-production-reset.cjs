require('ts-node/register/transpile-only');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const { connection, snapshot } = require('../prisma/refresh-inventory.ts');
const { tables } = require('./build.cjs');
const local = require('./local.cjs');
const { approvedScope, applicationTables, allTables, replacementData, sqlTable, sum } = require('./rehearse-production-reset.cjs');

const project = 'floral-boat-21034039';
const production = { branch: 'br-patient-union-aon2e9xz', endpoint: 'ep-calm-block-ao4yq1h0' };
const backup = { branch: 'br-orange-sky-aoi6xaby', endpoint: 'ep-gentle-bird-aowl7dg1' };
const approvedService = 'https://resifix-sourcecode-c1se-52.onrender.com';
const credentialFile = local.file('production-rf90-access.dpapi');
const release = 'd4365582198a307b45f460839e7caa5cd488ee84';

async function identify(tx, target, readOnly) {
  const [result] = await tx.$queryRaw`
    SELECT now() at, current_database() db, current_schema() ns, current_setting('transaction_read_only') ro,
      current_setting('neon.project_id') project, current_setting('neon.branch_id') branch,
      current_setting('neon.endpoint_id') endpoint`;
  assert.deepEqual([result.db, result.ns, result.ro, result.project, result.branch, result.endpoint],
    ['resifix_db', 'public', readOnly ? 'on' : 'off', project, target.branch, target.endpoint], 'Unexpected database identity');
  return result;
}

function checkBaseline(state) {
  assert.equal(state.scope, approvedScope, 'Approved Production snapshot changed');
  assert.equal(sum(state.counts), 100);
  assert.equal(state.counts._prisma_migrations, 11);
  assert.equal(state.fk.valid, 35);
  assert.equal(state.fk.orphans, 0);
}

async function inspect(client, target) {
  return client.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const identity = await identify(tx, target, true);
    const state = await snapshot(tx);
    checkBaseline(state);
    return { identity, state };
  }, { timeout: 45000 });
}

function protectCredentials(credentials) {
  const powershell = [
    '$ErrorActionPreference="Stop"',
    '$null=Add-Type -AssemblyName System.Security',
    '$bytes=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd())',
    '$cipher=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Write([Convert]::ToBase64String($cipher))',
  ].join('\n');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', powershell], {
    input: JSON.stringify(credentials), encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 0, 'Credential encryption failed');
  const encoded = result.stdout.trim();
  assert.match(encoded, /^[A-Za-z0-9+/]+={0,2}$/);
  return encoded;
}

async function assertStopped() {
  const state = await fetch(`${approvedService}/api/health`, {
    signal: AbortSignal.timeout(15000), cache: 'no-store', redirect: 'error',
  });
  assert([404, 502, 503].includes(state.status), 'The approved service is still serving its health endpoint');
}

async function assertNoOtherClient(tx) {
  const [result] = await tx.$queryRaw`SELECT count(*)::int n FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'`;
  assert.equal(result.n, 0, 'Other client sessions are connected to Production');
}

async function gateState(admin) {
  const [state] = await admin.$queryRaw`
    SELECT current_database() db, current_setting('neon.project_id') project,
      current_setting('neon.branch_id') branch, current_setting('neon.endpoint_id') endpoint,
      d.datallowconn allows, d.datdba = (SELECT oid FROM pg_roles WHERE rolname = current_user) owner
    FROM pg_database d WHERE d.datname = 'resifix_db'`;
  assert.deepEqual([state.db, state.project, state.branch, state.endpoint, state.owner],
    ['postgres', project, production.branch, production.endpoint, true], 'Independent database owner connection unavailable');
  return state.allows;
}

async function drainIdlePoolSessions(tx) {
  const [sessions] = await tx.$queryRaw`
    SELECT count(*)::int total, count(*) FILTER (WHERE application_name = 'pgbouncer'
      AND usename = current_user AND state = 'idle' AND xact_start IS NULL)::int safe
    FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'`;
  assert.equal(sessions.total, sessions.safe, 'Active or unidentified PostgreSQL sessions remain');
  const results = await tx.$queryRaw`
    SELECT pg_terminate_backend(pid, 3000) stopped FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'
      AND application_name = 'pgbouncer' AND usename = current_user AND state = 'idle' AND xact_start IS NULL`;
  assert(results.every(row => row.stopped), 'Failed to drain idle pool connections');
  // Use a new statistics snapshot after terminating sessions in the same transaction.
  await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`;
  return results.length;
}

async function apply(db, admin) {
  await assertStopped();
  assert(!fs.existsSync(credentialFile), 'Production credential file already exists');
  assert.equal(await gateState(admin), true, 'Unexpected initial connection gate');
  let result;
  let gateAttempted = false;
  try {
    result = await db.$transaction(async tx => {
    const identity = await identify(tx, production, false);
    gateAttempted = true;
    await admin.$executeRawUnsafe('ALTER DATABASE resifix_db WITH ALLOW_CONNECTIONS false');
    assert.equal(await gateState(admin), false, 'Connection gate did not close');
    const drained = await drainIdlePoolSessions(tx);
    await assertNoOtherClient(tx);
    await tx.$executeRawUnsafe(`LOCK TABLE ${allTables.map(sqlTable).join(', ')} IN ACCESS EXCLUSIVE MODE NOWAIT`);
    await assertNoOtherClient(tx);
    const before = await snapshot(tx);
    checkBaseline(before);
    const [users] = await tx.$queryRaw`SELECT coalesce(jsonb_agg(id),'[]')::text AS ids FROM public."User"`;
    const oldUsers = JSON.stringify(JSON.parse(users.ids).map(id => ({ id })));
    const { data, credentials, remapped } = replacementData({ rows: new Map([['User', oldUsers]]) });
    const encrypted = protectCredentials(credentials);
    let deleted = 0;
    for (const table of [...applicationTables].reverse()) deleted += await tx.$executeRawUnsafe(`DELETE FROM ${sqlTable(table)}`);
    assert.equal(deleted, 89);
    let inserted = 0;
    for (const table of tables) {
      const model = table[0].toLowerCase() + table.slice(1);
      const { count } = await tx[model].createMany({ data: data[table] });
      assert.equal(count, data[table].length, table);
      inserted += count;
    }
    const after = await snapshot(tx);
    assert.equal(inserted, 2779);
    assert.equal(sum(after.counts), 2790);
    assert.equal(after.data._prisma_migrations, before.data._prisma_migrations);
    assert.equal(after.keep.schema, before.keep.schema);
    assert.equal(after.fk.valid, 35);
    assert.equal(after.fk.orphans, 0);
    await assertNoOtherClient(tx);
    // Persist an encrypted copy before committing, so newly created accounts can be recovered.
    fs.writeFileSync(credentialFile, encrypted, { flag: 'wx', mode: 0o600 });
    return { identity, before: before.scope, after: after.scope, counts: after.counts, deleted, inserted, remapped, drained };
    }, { timeout: 90000, isolationLevel: 'ReadCommitted' });
    // Record commit before reopening connections, including on an interrupted verification.
    local.save('production-rf90-committed.json', { ...result, release, backupBranch: backup.branch,
      persisted: false, connectionsRestored: false });
  } finally {
    if (gateAttempted) {
      let restored = false;
      for (let attempt = 0; attempt < 3 && !restored; attempt++) {
        try {
          await admin.$executeRawUnsafe('ALTER DATABASE resifix_db WITH ALLOW_CONNECTIONS true');
          restored = await gateState(admin) === true;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
      assert(restored, 'Production connection gate could not be reopened');
    }
  }
  const live = await db.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await identify(tx, production, true);
    return snapshot(tx);
  }, { timeout: 45000 });
  assert.equal(live.scope, result.after, 'Production changed immediately after commit');
  const report = { ...result, release, backupBranch: backup.branch, persisted: true, connectionsRestored: true };
  local.save('production-rf90-committed.json', report);
  return report;
}

async function main() {
  const mode = process.argv[2];
  assert(['--check', '--apply'].includes(mode), 'Expected --check or --apply');
  const src = new URL(connection('production'));
  // Direct connections make the maintenance transaction and session checks explicit.
  src.hostname = src.hostname.replace('-pooler.', '.');
  const saved = new URL(src);
  saved.hostname = saved.hostname.replace(production.endpoint, backup.endpoint);
  const adminUrl = new URL(src);
  adminUrl.pathname = '/postgres';
  const current = new PrismaClient({ datasources: { db: { url: src.href } } });
  const restore = new PrismaClient({ datasources: { db: { url: saved.href } } });
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl.href } } });
  try {
    const [live, copy] = await Promise.all([inspect(current, production), inspect(restore, backup)]);
    assert.deepEqual(copy.state.data, live.state.data, 'Backup differs from Production');
    if (mode === '--check') {
      console.log(JSON.stringify({ live: live.identity, backup: copy.identity, scope: live.state.scope, total: 100, release }));
    } else {
      console.log(JSON.stringify(await apply(current, admin)));
    }
  } finally {
    await Promise.allSettled([current.$disconnect(), restore.$disconnect(), admin.$disconnect()]);
  }
}

main().catch(error => {
  console.error(JSON.stringify({ code: error.errorCode || error.code || error.name,
    detail: error instanceof assert.AssertionError ? String(error.message).split('\n')[0] : undefined }));
  process.exitCode = 1;
});
