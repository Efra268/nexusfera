#!/bin/bash
# Backups of the database and the uploaded files. Runs inside the `backup` and `restore` services of docker-compose.yml:
#   loop            one backup a day, for as long as the service lives
#   now             one backup right away
#   list            the backups there are, oldest first
#   check [name]    loads a backup into a temporary database and counts its files; changes nothing
#   restore [name]  puts a backup back; the application must be stopped
# Without a name, the newest. Each backup is a folder with `database.dump` and `uploads/`. Files that did not change since
# the previous backup are hard links to it, so they take space only once.
set -euo pipefail
shopt -s nullglob
B=/backups U=/uploads
umask 077 # private messages and photos: only root on the server may read them

say() { echo "[backup] $*"; }
die() { say "$*" >&2; exit 1; }
list() { find "$B" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -printf '%f\n' | sort; }
files() { find "$1" -maxdepth 1 -type f -printf '%f %s\n' | sort; } # name and size; the application never rewrites a file
sql() { psql -qAtX -v ON_ERROR_STOP=1 -d "${2:-postgres}" -c "$1"; }
one_at_a_time() { exec 9>"$B/.lock"; flock -w 3600 9 || die 'Another backup is still running.'; }
has_tables() { sql "SELECT to_regclass('public.users') IS NOT NULL" "$PGDATABASE"; }
choose() {
  local name=${1:-$(list | tail -n 1)}
  [ -n "$name" ] || die 'There are no backups yet.'
  [ -f "$B/$name/database.dump" ] || die "There is no backup called $name."
  echo "$name"
}
load() { # load <backup> <database>
  sql "CREATE DATABASE \"$2\""
  pg_restore --exit-on-error --no-owner -d "$2" "$B/$1/database.dump"
}

now() {
  one_at_a_time
  # An empty database is never worth a backup, and would in time push out the good ones.
  local ready name last tmp
  ready=$(has_tables)
  [ "$ready" = t ] || die 'The database is empty: the application has not started yet.'
  name=$(date -u +%Y-%m-%dT%H%M%SZ); last=$(list | tail -n 1); tmp="$B/$name.partial"
  rm -rf "$B"/*.partial
  trap "rm -rf '$tmp'" EXIT # gone already if all went well
  mkdir -p "$tmp/uploads"
  # The database first: every file it mentions is already on disk by then.
  pg_dump -Fc -f "$tmp/database.dump"
  pg_restore -f /dev/null "$tmp/database.dump" # reads it back whole
  files "$U" > /tmp/want
  if [ -n "$last" ]; then
    files "$B/$last/uploads" | comm -12 /tmp/want - | cut -d' ' -f1 | (cd "$B/$last/uploads"; xargs -r cp -pl -t "$tmp/uploads") || say 'This disk has no hard links: every backup takes its full size.'
  fi
  # A file may be deleted while we copy, so what counts is the comparison afterwards, not the exit code of cp.
  files "$tmp/uploads" | comm -23 /tmp/want - | cut -d' ' -f1 | (cd "$U"; xargs -r cp -p -t "$tmp/uploads") || say 'Some files could not be copied; checking which.'
  files "$tmp/uploads" > /tmp/have
  local missing; missing=$(comm -23 /tmp/want /tmp/have | cut -d' ' -f1 | while read -r f; do if [ -e "$U/$f" ]; then echo "$f"; fi; done)
  [ -z "$missing" ] || die "Backup discarded, these files were not copied: $missing"
  sync
  mv "$tmp" "$B/$name"
  list | head -n "-${BACKUP_KEEP:-14}" | while read -r old; do rm -rf "${B:?}/$old"; say "Deleted $old, the oldest."; done
  say "Done: $name, database $(du -h "$B/$name/database.dump" | cut -f1), $(wc -l < /tmp/want) files."
}

loop() {
  say "One backup a day, the last ${BACKUP_KEEP:-14} are kept."
  until [ "$(has_tables)" = t ]; do sleep 5; done
  while true; do
    # 23.5 hours, so that looking every half hour does not make each backup later than the one before.
    if [ -z "$(find "$B" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mmin -1410)" ]; then
      bash "$0" now || say 'THE BACKUP FAILED. Trying again in half an hour.' >&2
    fi
    sleep 1800
  done
}

check() {
  one_at_a_time
  local name; name=$(choose "${1:-}")
  trap 'sql "DROP DATABASE IF EXISTS nexusfera_check WITH (FORCE)"' EXIT
  sql 'DROP DATABASE IF EXISTS nexusfera_check WITH (FORCE)'
  load "$name" nexusfera_check
  # A large video is stored in parts: id, id.1, id.2...
  sql "SELECT CASE WHEN n=0 THEN id::text ELSE id||'.'||n END FROM media, generate_series(0, received-1) n" nexusfera_check | sort > /tmp/want
  files "$B/$name/uploads" | cut -d' ' -f1 | sort > /tmp/have
  say "$name can be restored: $(sql 'SELECT count(*) FROM users' nexusfera_check) accounts, $(sql 'SELECT count(*) FROM posts' nexusfera_check) posts, $(comm -12 /tmp/want /tmp/have | wc -l) of $(wc -l < /tmp/want) files."
}

restore() {
  one_at_a_time
  local name old; name=$(choose "${1:-}"); old="${PGDATABASE}_before_$(date -u +%Y%m%d%H%M%S)"
  [ "$(sql "SELECT count(*) FROM pg_stat_activity WHERE datname='$PGDATABASE'")" = 0 ] || die 'Stop the application first: docker compose ... stop web'
  say "Restoring $name..."
  sql "DROP DATABASE IF EXISTS nexusfera_restore WITH (FORCE)"
  load "$name" nexusfera_restore
  # Files are added, never deleted: the replaced database still needs its own.
  files "$U" > /tmp/have
  files "$B/$name/uploads" | comm -23 - /tmp/have | cut -d' ' -f1 | (cd "$B/$name/uploads"; xargs -r cp -p -t "$U")
  chown -R 1000:1000 "$U" # the `node` user of the application image
  # Only now does the real database change, in one step.
  psql -qX -v ON_ERROR_STOP=1 -d postgres --single-transaction -c "ALTER DATABASE \"$PGDATABASE\" RENAME TO \"$old\"" -c "ALTER DATABASE nexusfera_restore RENAME TO \"$PGDATABASE\""
  say "Done. Start the application. The database there was before is kept as $old."
}

case "${1:-}" in
  loop | now | list) "$1" ;;
  check | restore) "$1" "${2:-}" ;;
  *) die 'Usage: loop | now | list | check [name] | restore [name]' ;;
esac
