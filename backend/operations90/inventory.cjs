// Optional read-only audit. Requires the local Phase 1 inspection helper, never the old seed.
const { connection, identify, snapshot } = require('../prisma/refresh-inventory.ts')
const { PrismaClient } = require('@prisma/client')
const fs = require('node:fs')
const path = require('node:path')
const db = new PrismaClient({datasourceUrl: connection('production')})
const dir = path.join(__dirname, '../.cache/rf90')
const prefix = '1e9c0769-4e70-4db5-8102-'
async function read(tx) {
  await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
  const identity = await identify(tx, 'production', true)
  const {counts, scope, keep, fk, detail} = await snapshot(tx)
  const areas = await tx.buildingArea.findMany({select:{areaName:true,buildingBlock:true,floor:true,locationLabel:true,category:true,isActive:true},orderBy:{areaName:'asc'}})
  const apartments = await tx.apartment.findMany({select:{apartmentCode:true,buildingBlock:true,floorNumber:true,status:true}})
  const templates = await tx.$queryRaw`SELECT right(id,2) num, role::text,
    (phone='00000001'||right(id,2)) phone_ok,
    email=CASE role WHEN 'BMB' THEN 'bmb' WHEN 'TECHNICIAN' THEN 'ktv' ELSE 'cudan' END || '@resifix-demo.invalid' email_ok,
    "isActive", "isActivated", "mustChangePassword",
    "isActive" AND "isActivated" AND NOT "mustChangePassword" available FROM "User"
    WHERE id IN ('1e9c0769-4e70-4db5-8102-000000000001','1e9c0769-4e70-4db5-8102-000000000002','1e9c0769-4e70-4db5-8102-000000000003')`
  const numericConfig = await tx.$queryRaw`SELECT k.key, jsonb_object_agg(pair.key,pair.value) vals FROM (SELECT key setting, value FROM "SystemSetting" WHERE key IN ('payroll_config','cost_config','sla_config')) s
    CROSS JOIN LATERAL jsonb_each(s.value) pair CROSS JOIN LATERAL (SELECT s.setting AS key) k
    WHERE jsonb_typeof(pair.value)='number' AND pair.key IN ('baseSalaryDefault','hourlyRateDefault','otMultiplier','standardMonthlyHours','standardAllowance') GROUP BY k.key`
  const seed = {}
  for (const name of Object.keys(counts)) {
    if (!counts[name] || ['_prisma_migrations','BuildingArea','SystemSetting'].includes(name)) continue
    if (!/^[a-zA-Z_]+$/.test(name)) throw Error('Unknown table')
    const rows = await tx.$queryRawUnsafe(`SELECT right(id,3) n FROM public."${name}" WHERE id ~ '^${prefix}000000000[0-9]{3}$' ORDER BY id`)
    if(rows.length) seed[name]=rows.map(x=>Number(x.n))
  }
  const extra = await tx.$queryRaw`SELECT t.status::text, t."createdAt", t."residentId"='1e9c0769-4e70-4db5-8102-000000000003' own,
    t.title='Diễn tập quy trình sự cố' rehearsal, t.title ILIKE '%nghiệm thu%' acceptance,
    (SELECT count(*)::int FROM "TicketMedia" m WHERE m."ticketId"=t.id AND "imageUrl" LIKE '%resifix-demo.invalid%') old_media,
    (SELECT count(*)::int FROM "Notification" n WHERE n."ticketId"=t.id) alerts,
    (SELECT count(*)::int FROM "TicketStatusLog" l WHERE l."ticketId"=t.id) logs,
    (SELECT count(*)::int FROM "TechnicianAiGuidance" g WHERE g."ticketId"=t.id) guidance,
    (SELECT count(*)::int FROM "SlaTracking" s WHERE s."ticketId"=t.id) sla
    FROM "IncidentTicket" t WHERE id NOT LIKE '1e9c0769-4e70-4db5-8102-%'`
  const other = await tx.$queryRaw`SELECT
    (SELECT jsonb_agg(jsonb_build_array(month,"lockedById" IS NULL,"totalPayout")) FROM "MonthlyPayrollLock") locks,
    (SELECT jsonb_agg(jsonb_build_array(date,"sessionIndex","checkOut" IS NULL,"shiftScheduled"='00:00 - 23:59')) FROM "AttendanceLog" WHERE id NOT LIKE '1e9c0769-4e70-4db5-8102-%') attendance,
    (SELECT jsonb_agg(jsonb_build_array(date,status,"createdAt",reason ILIKE '%demo%',reason ILIKE '%nghiệm thu%')) FROM "OvertimeRequest" WHERE id NOT LIKE '1e9c0769-4e70-4db5-8102-%') ot,
    (SELECT count(*)::int FROM "Notification" WHERE "userId" NOT LIKE '1e9c0769-4e70-4db5-8102-%') originalInbox`
  const ddl = await require('./structure.cjs')(tx)
  return {identity,counts,scope,keep,fk,settings:detail.settings,areas,apartments,templates,numericConfig,seed,extra,other,ddl}
}
db.$transaction(read,{timeout:90000}).then(({ddl,...audit})=>{
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'audit.json'), JSON.stringify(audit,null,2))
  fs.writeFileSync(path.join(dir,'structure.json'), JSON.stringify(ddl,null,2))
  console.log({...audit,keep:undefined,areas:undefined,apartments:undefined})
}).catch(e=>{console.error(e.code,e.meta?.message?.slice(0,140));process.exitCode=1}).finally(()=>db.$disconnect())
