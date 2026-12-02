#!/usr/bin/env bash
set -uo pipefail
export PYTHONDONTWRITEBYTECODE=1
worker="$(cd -- "$(dirname -- "$0")" && pwd)"
pinned=82185471c92ea1f53f9057bdf0f4b59c9d9041bd
scratch="$(mktemp -d "${TMPDIR:-/tmp}/amber-w25-judge-XXXXXX")"
port_filter='( sport = :18700 or sport = :18710 or sport = :15173 )'
source_repo="$(git rev-parse --show-toplevel)"
timeout_cmd="$(command -v timeout)"
uv_cmd="$(command -v uv)"
node_cmd="$(command -v node)"
python_cmd="$(command -v python3)"
set -x

# E0: an anonymous GitHub client with system/global credentials disabled.
GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=/usr/bin/false \
    "$timeout_cmd" 180 git -c credential.helper= clone --quiet \
    https://github.com/manyakaistha/amber-computer.git "$scratch/origin"
echo "E0 exit=$?"

# E1: select the pinned commit directly at clone time.
git clone --no-local --revision="$pinned" "$source_repo" "$scratch/fresh" || exit 1
cd "$scratch/fresh" || exit 1
git rev-parse HEAD
git status --porcelain
git ls-files | wc -l

# E2: fresh project environment, default shared uv cache.
uptime
nproc
uv --version
test ! -e .venv || exit 1
TIMEFORMAT='uv sync wall seconds=%3R user=%3U sys=%3S'
time "$timeout_cmd" 1100 uv sync --all-packages
sync_exit=$?
echo "E2 uv sync exit=$sync_exit"
[ "$sync_exit" = 0 ] || exit "$sync_exit"
uv run --all-packages amberd --help || exit 1
git status --porcelain

# E3: make serve's stock configuration with all output in the fresh clone scratch tree.
AUDIT_W25_ROOT="$PWD" uv run --all-packages python "$worker/probe.py" x6e3 "$scratch/stock" \
    > "$worker/logs/x6-e3.log" 2>&1
echo "E3 exit=$?"

# E4/E5: demo.py runs as __main__, with an HTTP MCP call trace.
args=(--no-hold --ui none --amberd-port 18700 --demo-port 18710 --ui-port 15173)
mkdir "$scratch/bin"
ln -s "$uv_cmd" "$scratch/bin/uv"
ln -s "$node_cmd" "$scratch/bin/node"
ln -s "$python_cmd" "$scratch/bin/python3"
for variant in e4 e5; do
    listeners="$(ss -ltnp "$port_filter")"
    printf '%s\n' "$listeners"
    [ "$(printf '%s\n' "$listeners" | wc -l)" = 1 ] || exit 1
    audit_path="$PATH"
    if [ "$variant" = e5 ]; then
        audit_path="$scratch/bin"
    fi
    PATH="$audit_path" command -v tesseract
    command_status=$?
    echo "$variant tesseract lookup exit=$command_status"
    if [ "$variant" = e5 ] && [ "$command_status" = 0 ]; then
        exit 1
    fi
    data="$scratch/demo-$variant"
    env -u AMBER_TOKEN "PATH=$audit_path" "$timeout_cmd" --kill-after=30s 1100 uv run --all-packages \
        python "$worker/trace_demo.py" "${args[@]}" --dir "$data" 2>&1 \
        | sed -E 's/([Tt]oken: +)[A-Za-z0-9_-]+\.\.\.[A-Za-z0-9_-]+/\1<redacted>/g' \
        > "$worker/logs/x6-$variant-demo.log"
    echo "$variant demo exit=${PIPESTATUS[0]}"
    if [ -f "$data/harness.db" ]; then
        sqlite3 -readonly -header -column "$data/harness.db" \
            "SELECT job_id,client_request_id,status,plan_version FROM jobs ORDER BY created_at;"
        sqlite3 -readonly -header -column "$data/harness.db" \
            "SELECT job_id,node_id,status,output_ref,last_error FROM dag_nodes WHERE node_id IN ('quote:V-C','hitl_award') ORDER BY job_id,node_id;"
        sqlite3 -readonly -header -column "$data/harness.db" \
            "SELECT job_id,node_id,status,title FROM hitl_requests ORDER BY created_at;"
        sqlite3 -readonly -header -column "$data/harness.db" \
            "SELECT job_id,logical_name,revision FROM artifacts WHERE logical_name='quote:V-C';"
    fi
    if [ -f "$data/mail.db" ]; then
        sqlite3 -readonly -header -column "$data/mail.db" \
            "SELECT direction,delivered,COUNT(*) AS n FROM mail_messages WHERE direction='OUTBOUND' GROUP BY 1,2;"
        sqlite3 -readonly -header -column "$data/mail.db" \
            "SELECT COUNT(*) AS duplicate_keys FROM (SELECT idempotency_key FROM mail_messages WHERE direction='OUTBOUND' GROUP BY idempotency_key HAVING COUNT(*)>1);"
    fi
    .venv/bin/python "$worker/inspect_vc.py" "$data"
    ss -ltnp "$port_filter"
done
