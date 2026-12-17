// Materialize the reviewed schema and non-sensitive reference labels. No remote queries.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.join(__dirname,'../.cache/rf90')
const audit = require(path.join(root,'audit.json'))
const {types,columns,constraints,indexes} = require(path.join(root,'structure.json'))
assert.equal(audit.keep.schema, '2af6e57ee0f3fc6ac82fa0b070a42733c6f039496f629ad3a5eb9e6bf3bb3a72')
const ddl = types.map(({name,labels}) => `CREATE TYPE "${name}" AS ENUM ('${labels.join("', '")}')`)
for (const [tab,fields] of Object.entries(Object.groupBy(columns, c=>c.tab))) {
  const defs = fields.map(c=>`  "${c.col}" ${c.typ}${c.def?' DEFAULT '+c.def:''}${c.required?' NOT NULL':''}`)
  ddl.push(`CREATE TABLE "${tab}" (\n${defs.join(',\n')}\n)`)
}
for (const c of constraints) ddl.push(`ALTER TABLE ${c.tab} ADD CONSTRAINT "${c.name}" ${c.def}`)
for (const i of indexes) ddl.push(i.def)
assert(ddl.every(s=>!s.includes(';') && /^(CREATE (TYPE|TABLE|UNIQUE INDEX|INDEX)|ALTER TABLE )/.test(s)))
fs.writeFileSync(path.join(__dirname,'local.sql'),'-- Reviewed schema only. Empty local PostgreSQL cluster. No Production data.\n'+ddl.join(';\n')+';\n')
fs.writeFileSync(path.join(__dirname,'catalog.json'),JSON.stringify({areas:audit.areas,excluded:audit.apartments.map(a=>a.apartmentCode).filter(c=>/^[EFG]/.test(c)),payroll:audit.numericConfig.find(x=>x.key==='payroll_config').vals},null,2)+'\n')
