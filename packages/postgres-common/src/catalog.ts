export const catalogSql = `
    SELECT ns.nspname AS schema, rel.relname AS table, attr.attname AS column,
           CASE rel.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view'
                WHEN 'f' THEN 'foreign table' ELSE 'table' END AS kind,
           pg_catalog.format_type(attr.atttypid, attr.atttypmod) AS "dataType",
           NOT (attr.attnotnull OR (typ.typtype = 'd' AND typ.typnotnull)) AS nullable,
           EXISTS (SELECT 1 FROM pg_catalog.pg_constraint pk
                   WHERE pk.conrelid = rel.oid AND pk.contype = 'p' AND attr.attnum = ANY(pk.conkey)) AS "primaryKey"
    FROM pg_catalog.pg_class rel
    JOIN pg_catalog.pg_namespace ns ON ns.oid = rel.relnamespace
    JOIN pg_catalog.pg_attribute attr ON attr.attrelid = rel.oid
    JOIN pg_catalog.pg_type typ ON typ.oid = attr.atttypid
    WHERE rel.relkind IN ('r', 'p', 'v', 'm', 'f') AND attr.attnum > 0 AND NOT attr.attisdropped
      AND CASE WHEN $1::boolean THEN ns.nspname IN ('pg_catalog', 'information_schema')
               ELSE ns.nspname <> 'information_schema' AND left(ns.nspname, 3) <> 'pg_' END
      AND has_schema_privilege(ns.oid, 'USAGE')
      AND has_column_privilege(rel.oid, attr.attnum, 'SELECT, INSERT, UPDATE, REFERENCES')
    ORDER BY ns.nspname, rel.relname, attr.attnum
`;

export const routinesSql = `
    SELECT n.nspname AS schema, p.proname AS name,
           CASE p.prokind WHEN 'p' THEN 'procedure' WHEN 'a' THEN 'aggregate'
                WHEN 'w' THEN 'window function' ELSE 'function' END AS kind,
           pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments,
           pg_catalog.pg_get_function_result(p.oid) AS "resultType"
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname <> 'information_schema' AND left(n.nspname, 3) <> 'pg_'
      AND pg_catalog.has_schema_privilege(n.oid, 'USAGE')
      AND pg_catalog.has_function_privilege(p.oid, 'EXECUTE')
    ORDER BY n.nspname, p.proname, arguments
`;
