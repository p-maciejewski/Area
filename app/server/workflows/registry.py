"""Registry of node types: every Action, REAction and built-in node a workflow can use.

Each app declares its node types in its own nodes.py, with @register. Every nodes.py is
loaded at startup (WorkflowsConfig.ready). Clients read the registry through about.json and
/api/node-types, so no list is hard-coded on their side.
"""

from typing import ClassVar

from django.core.exceptions import ImproperlyConfigured

from .models import Node


class NodeType:
    """Common interface of the node types. A subclass declares what the node needs and publishes."""

    service = ""
    action = ""
    kind = ""
    description = ""
    # Name -> description. Every value is a text that may contain {{ node.key }} references.
    parameters: ClassVar[dict[str, str]] = {}
    # Key -> description of the values made available to the following nodes
    publishes: ClassVar[dict[str, str]] = {}
    # True when the node acts on the user's account at the service
    needs_subscription = False

    def check(self, parameters):
        """Return the errors of parameters that are not references, as messages for the user."""
        return []

    def poll(self, parameters, state, user):
        """Trigger: return (events, new state). An event is {"id": str, "data": {key: value}}."""
        raise NotImplementedError

    def run(self, parameters, user):
        """Reaction or condition: do the work, return the published values.

        A condition returns {"result": bool}: the engine follows the matching branch.
        """
        raise NotImplementedError


NODE_TYPES = {}


def register(cls):
    """Class decorator: add a node type to the registry."""
    if cls.kind not in Node.Kind.values:
        raise ImproperlyConfigured(f"{cls.__name__}: unknown kind {cls.kind!r}")
    key = (cls.service, cls.action)
    if key in NODE_TYPES:
        raise ImproperlyConfigured(f"Node type {cls.service}.{cls.action} is registered twice")
    NODE_TYPES[key] = cls()
    return cls


def get_node_type(service, action):
    return NODE_TYPES.get((service, action))
