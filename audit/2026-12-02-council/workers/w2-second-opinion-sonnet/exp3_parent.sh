#!/usr/bin/env bash
# usage: exp3_parent.sh   (run from repo root). Everything lives in mktemp dirs.
set -u
W=audit/2026-12-02-council/workers/w2-second-opinion-sonnet
q() { sqlite3 -batch -readonly -header -column "$1" "$2"; }
for point in after_prepare after_send; do
  D=$(mktemp -d /home/manya/.cache/tmp/claude-1000/w2-email-XXXX); echo "=== email window: $point  dir=$D"
  AMBER_CHAOS_KILL="$point@send1" uv run --all-packages python $W/exp3_child.py "$D" email; echo "child exit=$? (137/-9 = SIGKILL)"
  echo "-- after kill: ledger / mail / events"
  q $D/harness.db "select status,mode,external_ref is not null as has_ref from idempotency_ledger"
  q $D/mail.db "select count(*) as mail_rows, sum(delivered) as delivered from mail_messages"
  q $D/harness.db "select event_type,node_id from event_log where event_type like 'SIDE_EFFECT%' or event_type like 'NODE_%' order by seq"
  q $D/harness.db "select status from dag_nodes"
  echo "-- restart (no chaos)"
  uv run --all-packages python $W/exp3_child.py "$D" email
  q $D/harness.db "select status,mode,external_ref is not null as has_ref from idempotency_ledger"
  q $D/mail.db "select count(*) as mail_rows, sum(delivered) as delivered from mail_messages"
  q $D/harness.db "select event_type from event_log where event_type like 'SIDE_EFFECT%' order by seq"
done
