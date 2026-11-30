#!/usr/bin/env bash
# A3 with a real Celery worker and Redis:
#   1. events are queued while no worker is running (work must not be lost),
#   2. the same event is queued twice (it must be processed once),
#   3. a worker starts, drains the queue, and stops.
# Requires a Redis server on CELERY_BROKER_URL (default redis://localhost:6379/0).
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python}"

$PYTHON manage.py migrate -v 0
WORKFLOW_ID="$($PYTHON manage.py poc_seed)"
EVENT_ID="evt-$(date +%s)"
echo "workflow: $WORKFLOW_ID"

echo "== No worker running: queue the same event twice"
$PYTHON manage.py poc_enqueue "$WORKFLOW_ID" "$EVENT_ID" --times 2

echo "== Start a worker, let it drain the queue, then stop it"
$PYTHON -m celery -A config worker --loglevel=warning --concurrency=2 &
WORKER_PID=$!
sleep 8
kill "$WORKER_PID"
wait "$WORKER_PID" 2>/dev/null || true

REPORT="$($PYTHON manage.py poc_report "$WORKFLOW_ID")"
echo "$REPORT"
if [ "$REPORT" = "processed_events=1 executions=1" ]; then
    echo "OK: queued work survived without a worker, and the duplicate event was processed once"
else
    echo "FAIL: expected exactly one processed event and one execution"; exit 1
fi
