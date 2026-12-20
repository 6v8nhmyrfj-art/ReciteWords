#!/bin/sh
set -eu
umask 077
cd /opt/recitewords-weekly
pool_psql() {
 /usr/bin/docker exec -i rw-db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}
# Freeze the personal pool before deriving oral tasks. A failed publication
# rolls back all three generators, and the next scheduled run retries.
added=0
if [ "${1:-}" != '--audit-only' ]; then
 added=$(pool_psql -qAt <<'SQL'
begin;
select rw_private.publish_scheduled(now() at time zone 'Asia/Shanghai');
commit;
SQL
 )
fi
if [ "$added" -gt 0 ] || [ "${1:-}" = '--audit' ] || [ "${1:-}" = '--audit-only' ] || [ -f .needs-audit ]; then
 touch .needs-audit
 date -Iseconds
 echo "New pool entries and oral tasks: $added"
 pool_psql < task-publication-audit.sql
 pool_psql < weekly-pool-audit.sql
 pool_psql < weekly-recall-audit.sql
 pool_psql < sunday-release-audit.sql
 rm -f .needs-audit
fi
