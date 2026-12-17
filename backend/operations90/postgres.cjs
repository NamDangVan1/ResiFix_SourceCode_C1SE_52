const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {randomBytes} = require('node:crypto')
const root = path.resolve(__dirname,'../.cache/rf90')
const bin = path.resolve(root,'package/native/bin')
const data = path.join(root,'cluster')
const key = path.join(root,'db.key')
const pg = (name,...args)=>execFileSync(path.join(bin,name+'.exe'),args,{stdio:'inherit',windowsHide:true})
if (process.argv[2]==='stop') {
  pg('pg_ctl','-D',data,'stop','-m','fast')
} else if (process.argv[2]==='start') {
  if (!fs.existsSync(key)) fs.writeFileSync(key,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
  if (!fs.existsSync(path.join(data,'PG_VERSION'))) {
    pg('initdb','-D',data,'-U','rf90','--pwfile='+key,'-A','scram-sha-256','-E','UTF8','--locale=C','--no-sync')
  }
  pg('pg_ctl','-D',data,'-l',path.join(root,'postgres.log'),'-o','-h 127.0.0.1 -p 56190 -c timezone=UTC -c cluster_name=resifix90','start')
} else throw Error('start | stop')
