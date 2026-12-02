#!/usr/bin/env bash
set -euo pipefail

run_dir=$1
sqlite_queries() {
    local db=$1
    shift
    sqlite3 -batch -bail -readonly -header -column "$run_dir/$db" "$@"
}

echo "Directory: $run_dir"
for db in "$run_dir"/*.db; do
    echo "=== ${db##*/} tables ==="
    sqlite_queries "${db##*/}" "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name;"
done

echo '=== harness.db jobs, nodes, waits, tickets, ledger ==='
sqlite_queries harness.db <<'SQL'
SELECT job_id, client_request_id, json_extract(goal_spec,'$.job_type') AS job_type,
       status, plan_version, json_extract(goal_spec,'$.unresolved_fields') AS unresolved_fields
FROM jobs ORDER BY client_request_id;
SELECT j.job_id, count(n.node_id) AS node_count
FROM jobs j LEFT JOIN dag_nodes n ON n.job_id=j.job_id GROUP BY j.job_id;
SELECT job_id,status,count(*) AS n FROM dag_nodes GROUP BY job_id,status;
SELECT job_id,node_id,node_type,status,attempt,plan_version FROM dag_nodes ORDER BY job_id,node_id;
SELECT job_id,node_id,wait_kind,status FROM waits ORDER BY job_id,node_id,wait_id;
SELECT job_id,node_id,hitl_id,trigger_type,status,title FROM hitl_requests ORDER BY job_id,created_at,hitl_id;
SELECT job_id,connector,action,mode,status,count(*) AS n
FROM idempotency_ledger GROUP BY job_id,connector,action,mode,status;
SELECT job_id,node_id,connector,action,mode,status,idem_key,external_ref
FROM idempotency_ledger ORDER BY job_id,node_id,idem_key;
SELECT count(*) AS event_dedupe_keys, count(DISTINCT dedupe_key) AS distinct_event_dedupe_keys FROM event_log WHERE dedupe_key IS NOT NULL;
SQL

echo '=== mail.db outbound messages ==='
sqlite_queries mail.db <<'SQL'
SELECT count(*) AS outbound_count, count(DISTINCT idempotency_key) AS distinct_outbound_keys,
       sum(idempotency_key IS NULL) AS null_outbound_keys
FROM mail_messages WHERE direction='OUTBOUND';
SELECT to_addrs,count(*) AS n FROM mail_messages WHERE direction='OUTBOUND' GROUP BY to_addrs;
SELECT message_id,idempotency_key,to_addrs,subject
FROM mail_messages WHERE direction='OUTBOUND' ORDER BY to_addrs,subject;
SELECT idempotency_key,count(*) AS n
FROM mail_messages WHERE direction='OUTBOUND' GROUP BY idempotency_key HAVING count(*)>1;
SQL

if [[ -f $run_dir/erp.db ]]; then
    echo '=== erp.db POs and submittal log ==='
    sqlite_queries erp.db <<'SQL'
SELECT count(*) AS po_rows, count(*) FILTER (WHERE status='DRAFT') AS po_drafts,
       count(*) FILTER (WHERE status='ISSUED' OR issued_at IS NOT NULL) AS po_issues FROM purchase_orders;
SELECT po_number,status,vendor_id,erp_item_id,budget_code,amount_usd,idempotency_key,issued_at FROM purchase_orders;
SELECT count(*) AS approval_rows FROM po_approvals;
SELECT po_number,hitl_approval_id FROM po_approvals;
SELECT count(*) AS void_rows FROM po_voids;
SELECT idempotency_key,action,result FROM erp_idempotency ORDER BY action,idempotency_key;
SELECT count(*) AS submittal_draft_rows FROM submittal_drafts;
SELECT submittal_id,idempotency_key,patch FROM submittal_drafts;
SELECT count(*) AS submittal_rows, count(last_activity_at) AS rows_with_activity FROM submittals;
SELECT submittal_id,spec_section,title,responsible_vendor_id,ball_in_court,due_date,status,last_activity_at
FROM submittals ORDER BY submittal_id;
SQL
fi
