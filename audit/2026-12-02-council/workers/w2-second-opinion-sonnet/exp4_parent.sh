#!/usr/bin/env bash
set -u
W=audit/2026-12-02-council/workers/w2-second-opinion-sonnet
q() { sqlite3 -batch -readonly -header -column "$1" "$2"; }
D=$(mktemp -d /home/manya/.cache/tmp/claude-1000/w2-spec-XXXX); echo "dir=$D"
uv run --all-packages python $W/exp3_child.py "$D" specialist_slow & CHILD=$!
for i in $(seq 1 100); do [ -e $D/in_call.marker ] && break; sleep 0.2; done
echo "marker present? $([ -e $D/in_call.marker ] && echo yes || echo NO)  (child is inside the specialist call)"
# CHILD is the 'uv run' wrapper; kill the python grandchild too (both are ours: started by this script)
PIDS=$(pgrep -f "exp3_child.py $D specialist_slow"); echo "killing our pids: $PIDS"; kill -9 $PIDS; wait $CHILD 2>/dev/null; echo "child exit=$?"
echo "-- after kill: telemetry_spans / events / node"
q $D/harness.db "select count(*) as spans from telemetry_spans"
q $D/harness.db "select span_kind,name,status from telemetry_spans"
q $D/harness.db "select seq,event_type,node_id from event_log order by seq"
q $D/harness.db "select node_id,status,attempt from dag_nodes"
echo "calls.log lines (specialist invocations actually made): $(wc -l < $D/calls.log)"
echo "-- restart with a fast fake"
uv run --all-packages python $W/exp3_child.py "$D" specialist_fast
q $D/harness.db "select span_kind,name,status from telemetry_spans order by started_at"
echo "calls.log lines now: $(wc -l < $D/calls.log)"
