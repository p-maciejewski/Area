// MongoDB POC, equivalent of the PostgreSQL checks of POC 1.
// Run with: docker compose exec -T db mongosh --quiet area_poc < db/check_mongo.js
const assertEq = (actual, expected, label) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
  print(`ok    ${label}`);
};

db.dropDatabase();

// 1. A whole workflow (1 trigger, 1 condition, 4 reactions) fits in a single document
db.workflows.insertOne({
  _id: "workflow-001",
  ownerId: "user-001",
  name: "Issue triage",
  enabled: true,
  nodes: [
    { id: "t", type: "trigger", service: "github", action: "issue_opened", params: { repo: "area" } },
    { id: "c", type: "condition", service: "core", action: "equals", params: { left: "{{ trigger.label }}", right: "bug" } },
    { id: "r1", type: "reaction", service: "discord", action: "send_message", params: { channel: "alerts" } },
    { id: "r2", type: "reaction", service: "gmail", action: "send_email", params: { to: "team@example.com" } },
    { id: "r3", type: "reaction", service: "notion", action: "create_page", params: { database: "bugs" } },
    { id: "r4", type: "reaction", service: "github", action: "comment_issue", params: { body: "Thanks, triaged." } },
  ],
  edges: [
    { source: "t", target: "c" },
    { source: "c", target: "r1", branch: true },
    { source: "r1", target: "r2" },
    { source: "r2", target: "r3" },
    { source: "c", target: "r4", branch: false },
  ],
});
const workflow = db.workflows.findOne({ _id: "workflow-001" });
assertEq(workflow.nodes.filter((n) => n.type === "reaction").length, 4, "one read returns the 4 reactions");

// 2. Query on a nested node parameter, served by a multikey index
db.workflows.createIndex({ "nodes.params.channel": 1 });
assertEq(db.workflows.countDocuments({ "nodes.params.channel": "alerts" }), 1, "query on a nested parameter");
const plan = db.workflows.find({ "nodes.params.channel": "alerts" }).explain().queryPlanner.winningPlan;
assertEq(JSON.stringify(plan).includes("IXSCAN"), true, "the query uses the index");

// 3. Deduplication: a unique index on (workflowId, eventId) rejects the second insert
db.processed_events.createIndex({ workflowId: 1, eventId: 1 }, { unique: true });
db.processed_events.insertOne({ workflowId: "workflow-001", eventId: "evt-42" });
let duplicateRejected = false;
try {
  db.processed_events.insertOne({ workflowId: "workflow-001", eventId: "evt-42" });
} catch (error) {
  duplicateRejected = error.code === 11000;
}
assertEq(duplicateRejected, true, "the same event is rejected the second time");
assertEq(db.processed_events.countDocuments(), 1, "one processed event stored");

// 4. No referential integrity: a workflow can point to a user that does not exist
db.workflows.insertOne({ _id: "orphan", ownerId: "no-such-user", name: "Orphan", enabled: true, nodes: [], edges: [] });
assertEq(db.workflows.countDocuments({ _id: "orphan" }), 1, "MongoDB accepts a reference to a missing user");

print("\nOK: all MongoDB checks passed");
