#!/usr/bin/env bash
# Run from the repo root. Exit 1 from rg means no match.
search() {
    printf '\n$ rg -n'
    printf ' %q' "$@"
    printf '\n'
    rg -n "$@"
    printf '[rg exit %s]\n' "$?"
}

search 'order_by_date' apps packages servers config scripts
search 'project_ref|unresolved_fields|MISSING_DATA|submit_plan\(' apps/amberd/src packages/amber_harness/src packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json
search 'INSERT( OR [A-Z]+)? INTO dag_|DELETE FROM dag_|UPDATE dag_nodes.*params|"plan_version": [0-9]|UPDATE jobs SET plan_version|PLAN_COMPILED|PLAN_REVISED' apps/amberd/src packages/amber_harness/src
search -i 'timeout_at|send_reminder|reminder|vendor_pool|quorum' config/templates packages/amber_harness/src/amber_harness/{context,nodes,outbound,templates,core}.py
search 'list_inbound|update_submittal|submittals\.' apps/amberd/src packages/amber_harness/src config/templates servers/{mcp_email,mcp_erp}/src
search -i 'list_open_po|list_purchase_orders|get_purchase_order|issue_po|list_deliveries|update_delivery|list_rfis|create_rfi|list_pay_apps|list_pay_applications|verify_pay_application|list_invoices|list_change_orders' packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json apps/amberd/src packages/amber_harness/src servers
printf '\n$ nl -ba packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json | sed -n "3650,3885p"\n'
nl -ba packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json | sed -n '3650,3885p'
