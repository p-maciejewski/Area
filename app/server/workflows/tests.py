from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase

from .models import Edge, Node, Workflow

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
