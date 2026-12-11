from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from .models import Edge, Execution, ExecutionStep, Node, ProcessedEvent, Workflow

User = get_user_model()


class WorkflowModelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.workflow = Workflow.objects.create(owner=self.user, name="Issues to mail")

    def node(self, name, kind=Node.Kind.REACTION):
        return Node.objects.create(
            workflow=self.workflow, name=name, kind=kind, service="github", action="comment"
        )

    def test_no_maximum_of_reactions(self):
        previous = self.node("trigger", Node.Kind.TRIGGER)
        for index in range(50):
            node = self.node(f"reaction{index}")
            Edge.objects.create(source=previous, target=node)
            previous = node
        self.assertEqual(self.workflow.nodes.filter(kind=Node.Kind.REACTION).count(), 50)

    def test_node_names_are_unique_in_a_workflow(self):
        self.node("send")
        other = Workflow.objects.create(owner=self.user, name="Other")
        Node.objects.create(workflow=other, name="send", kind="reaction", service="s", action="a")
        with self.assertRaises(IntegrityError):
            self.node("send")

    def test_branches_never_merge(self):
        condition = self.node("check", Node.Kind.CONDITION)
        yes, no = self.node("yes"), self.node("no")
        Edge.objects.create(source=condition, target=yes, branch=Edge.Branch.TRUE)
        Edge.objects.create(source=condition, target=no, branch=Edge.Branch.FALSE)
        with self.assertRaises(IntegrityError):
            Edge.objects.create(source=yes, target=no)

    def test_one_link_per_branch(self):
        condition = self.node("check", Node.Kind.CONDITION)
        Edge.objects.create(source=condition, target=self.node("a"), branch=Edge.Branch.TRUE)
        with self.assertRaises(IntegrityError):
            Edge.objects.create(source=condition, target=self.node("b"), branch=Edge.Branch.TRUE)

    def test_deleting_the_owner_deletes_the_workflow(self):
        trigger, reaction = self.node("trigger", Node.Kind.TRIGGER), self.node("send")
        Edge.objects.create(source=trigger, target=reaction)
        self.user.delete()
        self.assertFalse(Workflow.objects.exists())
        self.assertFalse(Node.objects.exists())
        self.assertFalse(Edge.objects.exists())

    def test_admin_pages(self):
        self.node("send")
        admin = User.objects.create_superuser(email="root@x.com", username="root", password="x")
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/admin/workflows/workflow/").status_code, 200)
        page = self.client.get(f"/admin/workflows/workflow/{self.workflow.pk}/change/")
        self.assertContains(page, "send")


class HistoryModelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.workflow = Workflow.objects.create(owner=self.user, name="Issues to mail")

    def test_an_event_is_processed_once_per_workflow(self):
        ProcessedEvent.objects.create(workflow=self.workflow, event_id="issue-1")
        with self.assertRaises(IntegrityError), transaction.atomic():
            ProcessedEvent.objects.create(workflow=self.workflow, event_id="issue-1")
        # The same event can start another workflow
        other = Workflow.objects.create(owner=self.user, name="Other")
        ProcessedEvent.objects.create(workflow=other, event_id="issue-1")
        self.assertEqual(ProcessedEvent.objects.count(), 2)

    def test_steps_survive_the_deletion_of_their_node(self):
        node = Node.objects.create(
            workflow=self.workflow, name="send", kind="reaction", service="google", action="send_email"
        )
        execution = Execution.objects.create(workflow=self.workflow)
        now = timezone.now()
        for position, name in ((1, "send"), (0, "trigger")):
            ExecutionStep.objects.create(
                execution=execution, node=node if name == "send" else None, node_name=name,
                position=position, status="succeeded", started_at=now, finished_at=now,
            )
        node.delete()
        steps = list(execution.steps.all())
        self.assertEqual([step.node_name for step in steps], ["trigger", "send"])
        self.assertIsNone(steps[1].node)

    def test_admin_shows_the_history_read_only(self):
        execution = Execution.objects.create(workflow=self.workflow)
        admin = User.objects.create_superuser(email="root@x.com", username="root", password="x")
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/admin/workflows/execution/").status_code, 200)
        page = self.client.get(f"/admin/workflows/execution/{execution.pk}/change/")
        self.assertEqual(page.status_code, 200)
        self.assertEqual(self.client.get("/admin/workflows/execution/add/").status_code, 403)
