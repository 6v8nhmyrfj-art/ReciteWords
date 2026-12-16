#!/bin/sh
set -eu
umask 077
cd /opt/recitewords-weekly
pool_psql() {
 /usr/bin/docker exec -i rw-db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}
new_words=$(pool_psql -Atc "select rw_private.publish_pool((now() at time zone 'Asia/Shanghai')::date)+rw_private.publish_ielts((now() at time zone 'Asia/Shanghai')::date)")
if [ "$new_words" -gt 0 ] || [ "${1:-}" = '--audit' ] || [ -f .needs-audit ]; then
 touch .needs-audit
 date -Iseconds
 echo "Pool entries added: $new_words"
 pool_psql < task-publication-audit.sql
 pool_psql < weekly-pool-audit.sql
 rm -f .needs-audit
fi
