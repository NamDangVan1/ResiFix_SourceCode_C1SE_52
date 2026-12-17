module.exports=async function structure(tx) {
  const types = await tx.$queryRaw`SELECT typname::text name, array_agg(enumlabel::text ORDER BY enumsortorder) labels FROM pg_enum JOIN pg_type ON enumtypid=pg_type.oid WHERE typnamespace='public'::regnamespace GROUP BY typname ORDER BY typname`
  const columns = await tx.$queryRaw`SELECT c.relname::text AS tab,a.attname::text AS col,format_type(a.atttypid,a.atttypmod) AS typ,a.attnotnull AS required,pg_get_expr(d.adbin,d.adrelid) AS def FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`
  const constraints = await tx.$queryRaw`SELECT conrelid::regclass::text tab,conname::text name,pg_get_constraintdef(oid) def FROM pg_constraint WHERE connamespace='public'::regnamespace AND contype IN ('p','u','c','f') ORDER BY contype='f', conname`
  const indexes = await tx.$queryRaw`SELECT indexdef def FROM pg_indexes WHERE schemaname='public' AND indexname NOT IN (SELECT conname FROM pg_constraint WHERE connamespace='public'::regnamespace) ORDER BY indexname`
  return {types,columns,constraints,indexes}
}
