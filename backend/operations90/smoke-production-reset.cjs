const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const local = require('./local.cjs');

const origin = 'https://resifix-sourcecode-c1se-52.onrender.com';
const file = 'production-rf90-access.dpapi';
const counts = { BMB: 123, TECHNICIAN: 24, RESIDENT: 4 };
const calls = [];

function credentials() {
  const command = [
    '$ErrorActionPreference="Stop"',
    '$null=Add-Type -AssemblyName System.Security',
    '$cipher=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())',
    '$bytes=[Security.Cryptography.ProtectedData]::Unprotect($cipher,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
    '[Console]::Write([Text.Encoding]::UTF8.GetString($bytes))',
  ].join('\n');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    input: fs.readFileSync(local.file(file), 'utf8'), encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 0, 'Cannot decrypt local demo credentials');
  return JSON.parse(result.stdout);
}

async function call(role, route, expected, options = {}) {
  const response = await fetch(`${origin}/api${route}`, {
    ...options, signal: AbortSignal.timeout(25000), redirect: 'error',
  });
  calls.push({ role, route, status: response.status });
  assert.equal(response.status, expected, `${role} ${route}`);
  return response.json();
}

async function main() {
  const commit = local.read('production-rf90-committed.json');
  assert.equal(commit.persisted, true);
  assert.equal(commit.inserted, 2779);
  assert.equal((await call('PUBLIC', '/health', 200)).status, 'OK');
  await call('PUBLIC', '/auth/me', 401);
  const actors = {};
  for (const { id, role, identifier, password } of credentials()) {
    const login = await call(role, '/auth/login', 200, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(login.user.id, id, role);
    assert.equal(login.user.role, role, role);
    const request = { headers: { Authorization: `Bearer ${login.token}` } };
    const profile = await call(role, '/auth/me', 200, request);
    assert.equal(profile.user.id, id, role);
    const { tickets } = await call(role, '/tickets', 200, request);
    assert.equal(tickets.length, counts[role], role);
    const inbox = await call(role, '/notifications', 200, request);
    assert(inbox.total >= 0 && inbox.unreadCount >= 0, role);
    actors[role] = { request, tickets, inbox: { total: inbox.total, unread: inbox.unreadCount } };
  }
  const bmb = actors.BMB;
  const crossTicket = bmb.tickets.find(ticket => !actors.TECHNICIAN.tickets.some(own => own.id === ticket.id) &&
    !actors.RESIDENT.tickets.some(own => own.id === ticket.id));
  assert(crossTicket, 'No ticket for cross-role verification');
  await call('TECHNICIAN', `/tickets/${crossTicket.id}/timeline`, 404, actors.TECHNICIAN.request);
  await call('RESIDENT', `/sla/status/${crossTicket.id}`, 404, actors.RESIDENT.request);
  const cost = await call('BMB', '/costs/admin/report', 200, bmb.request);
  assert.equal(cost.totalApprovedCost, 4301000);
  assert.equal(cost.pendingCount, 1);
  const recorded = { origin, at: new Date().toISOString(), release: commit.release, calls,
    roles: Object.fromEntries(Object.entries(actors).map(([role, actor]) => [role, {
      tickets: actor.tickets.length, ...actor.inbox,
    }])), approvedCost: cost.totalApprovedCost, pendingCostCount: cost.pendingCount };
  local.save('production-rf90-smoke.json', recorded);
  console.log(JSON.stringify(recorded));
}

main().catch(error => {
  console.error(JSON.stringify({ error: error.code || error.name,
    detail: error instanceof assert.AssertionError ? error.message.split('\n')[0] : undefined,
    calls }));
  process.exitCode = 1;
});
