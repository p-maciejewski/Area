#!/usr/bin/env bash
# PostgreSQL POC A1 to A4: schema, workflow storage, JSONB query, event deduplication, backup and restore.
# Usage:
#   DATABASE_URL=postgresql://area:area@localhost:5432/area_poc \
#   RESTORE_DATABASE_URL=postgresql://area:area@localhost:5432/area_poc_restore \
#   ./run_poc.sh
set -euo pipefail

DB_URL="${DATABASE_URL:?Set DATABASE_URL, e.g. postgresql://area:area@localhost:5432/area_poc}"
RESTORE_URL="${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to an empty database}"
HERE="$(cd "$(dirname "$0")" && pwd)"
# Hide PostgreSQL notices such as "table does not exist, skipping"
export PGOPTIONS="-c client_min_messages=warning"
DUMP_FILE="$(mktemp -d)/area.dump"

run_sql() {
    psql "$1" -v ON_ERROR_STOP=1 -q -X -t -A "${@:2}"
}

echo "== Reset and create the schema"
run_sql "$DB_URL" -c "DROP TABLE IF EXISTS execution, processed_event, workflow_edge, workflow_node, workflow CASCADE;"
run_sql "$DB_URL" -f "$HERE/schema.sql"

echo "== A1: store a workflow with 1 trigger, 1 condition and 4 reactions"
run_sql "$DB_URL" <<'SQL'
DO $$
DECLARE
    wf BIGINT; t BIGINT; c BIGINT; r1 BIGINT; r2 BIGINT; r3 BIGINT; r4 BIGINT;
BEGIN
    INSERT INTO workflow (user_id, name, enabled) VALUES (1, 'Issue triage', TRUE) RETURNING id INTO wf;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'trigger', 'github', 'issue_opened', '{"repo": "area"}') RETURNING id INTO t;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'condition', 'core', 'equals', '{"left": "{{ trigger.label }}", "right": "bug"}') RETURNING id INTO c;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'reaction', 'discord', 'send_message', '{"channel": "alerts"}') RETURNING id INTO r1;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'reaction', 'gmail', 'send_email', '{"to": "team@example.com"}') RETURNING id INTO r2;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'reaction', 'notion', 'create_page', '{"database": "bugs"}') RETURNING id INTO r3;
    INSERT INTO workflow_node (workflow_id, node_type, service, action, params)
        VALUES (wf, 'reaction', 'github', 'comment_issue', '{"body": "Thanks, triaged."}') RETURNING id INTO r4;
    -- Linear chain after the condition: true branch has 3 reactions, false branch has 1
    INSERT INTO workflow_edge (workflow_id, source_id, target_id, branch) VALUES
        (wf, t, c, NULL), (wf, c, r1, TRUE), (wf, r1, r2, NULL), (wf, r2, r3, NULL), (wf, c, r4, FALSE);
END $$;
SQL
echo "workflows: $(run_sql "$DB_URL" -c 'SELECT count(*) FROM workflow;')"
echo "nodes:     $(run_sql "$DB_URL" -c 'SELECT count(*) FROM workflow_node;') (expected 6)"
echo "edges:     $(run_sql "$DB_URL" -c 'SELECT count(*) FROM workflow_edge;') (expected 5)"
echo "reactions: $(run_sql "$DB_URL" -c "SELECT count(*) FROM workflow_node WHERE node_type = 'reaction';") (expected 4)"

echo "== A2: JSONB query on node parameters, using the GIN index"
run_sql "$DB_URL" -c "SELECT id, service, action FROM workflow_node WHERE params @> '{\"channel\": \"alerts\"}'::jsonb;"
# The table is tiny, so sequential scans are disabled to show that the index can serve the query
run_sql "$DB_URL" -c "SET enable_seqscan = off; EXPLAIN SELECT id FROM workflow_node WHERE params @> '{\"channel\": \"alerts\"}'::jsonb;"

echo "== A3: two concurrent transactions insert the same event"
WF_ID="$(run_sql "$DB_URL" -c 'SELECT id FROM workflow LIMIT 1;')"
insert_event() {
    # Each transaction waits 1 second before committing, so both run at the same time
    run_sql "$DB_URL" -c "BEGIN; INSERT INTO processed_event (workflow_id, event_id) VALUES ($WF_ID, 'evt-42'); SELECT pg_sleep(1); COMMIT;" >/dev/null 2>&1
}
insert_event & PID1=$!
insert_event & PID2=$!
STATUS1=0; wait "$PID1" || STATUS1=$?
STATUS2=0; wait "$PID2" || STATUS2=$?
EVENTS="$(run_sql "$DB_URL" -c "SELECT count(*) FROM processed_event WHERE event_id = 'evt-42';")"
echo "transaction 1 exit code: $STATUS1"
echo "transaction 2 exit code: $STATUS2"
echo "persisted events: $EVENTS (expected 1)"
if [ "$EVENTS" != "1" ] || [ $((STATUS1 == 0 ? 1 : 0)) -eq $((STATUS2 == 0 ? 1 : 0)) ]; then
    echo "FAIL: exactly one transaction should succeed"; exit 1
fi

echo "== A4: backup with pg_dump, restore into an empty database"
pg_dump "$DB_URL" -Fc -f "$DUMP_FILE"
echo "dump size: $(du -h "$DUMP_FILE" | cut -f1)"
pg_restore --clean --if-exists --no-owner -d "$RESTORE_URL" "$DUMP_FILE"
for table in workflow workflow_node workflow_edge processed_event; do
    SOURCE="$(run_sql "$DB_URL" -c "SELECT count(*) FROM $table;")"
    RESTORED="$(run_sql "$RESTORE_URL" -c "SELECT count(*) FROM $table;")"
    echo "$table: source=$SOURCE restored=$RESTORED"
    [ "$SOURCE" = "$RESTORED" ] || { echo "FAIL: row counts differ for $table"; exit 1; }
done

echo "OK: all PostgreSQL POC checks passed"
