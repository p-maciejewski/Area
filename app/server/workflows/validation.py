"""Checks run when a workflow is saved, so that a stored workflow can always run.

Structure: one trigger first, a linear chain of reactions, at most one condition, branches that
never merge. A condition needs a node on at least one of its branches: an empty branch is valid
and ends the workflow there ("if the issue is a bug, send a mail; otherwise do nothing").
References: every {{ node.key }} names a node that runs before, and a key that node publishes.
Anything else between {{ }} is plain text: the engine never evaluates it.
"""

import re
from collections import defaultdict

from .models import NAME_PATTERN
from .registry import get_node_type

REFERENCE = re.compile(rf"\{{\{{\s*({NAME_PATTERN})\.({NAME_PATTERN})\s*\}}\}}")


def references(text):
    """(node, key) pairs referenced in a parameter value."""
    return REFERENCE.findall(text)


def validate_workflow(nodes, edges):
    """Return the errors of a workflow, as messages for the user. Empty when it is valid.

    nodes: dicts with name, kind, service, action and parameters.
    edges: (source name, target name, branch) tuples.
    """
    errors = _check_kinds(nodes) + [error for node in nodes for error in _check_parameters(node)]
    links, link_errors = _check_links(nodes, edges)
    errors += link_errors
    if errors:
        # Walking a broken graph would only add confusing messages
        return errors
    return _check_order_and_references(nodes, links)


def _check_kinds(nodes):
    count = defaultdict(int)
    for node in nodes:
        count[node["kind"]] += 1
    errors = []
    if count["trigger"] != 1:
        errors.append(f"A workflow needs exactly one trigger, this one has {count['trigger']}.")
    if count["reaction"] < 1:
        errors.append("A workflow needs at least one reaction.")
    if count["condition"] > 1:
        errors.append(f"A workflow has at most one condition, this one has {count['condition']}.")
    return errors


def _check_parameters(node):
    node_type = get_node_type(node["service"], node["action"])
    parameters = node["parameters"]
    errors = [f"{node['name']}: missing parameter {name!r}." for name in node_type.parameters if name not in parameters]
    errors += [f"{node['name']}: unknown parameter {name!r}." for name in parameters if name not in node_type.parameters]
    # The node type checks the values it can know now: references only get a value at run time
    literals = {name: value for name, value in parameters.items() if not references(value)}
    errors += [f"{node['name']}: {error}" for error in node_type.check(literals)]
    return errors


def _check_links(nodes, edges):
    kinds = {node["name"]: node["kind"] for node in nodes}
    links = defaultdict(dict)
    incoming = defaultdict(list)
    errors = []
    for source, target, branch in edges:
        if source == target:
            errors.append(f"{source} cannot link to itself.")
        elif kinds[source] == "condition" and not branch:
            errors.append(f"The links leaving the condition {source} must be on the true or false branch.")
        elif kinds[source] != "condition" and branch:
            errors.append(f"Only the links leaving a condition have a branch, not the one leaving {source}.")
        elif branch in links[source]:
            errors.append(f"{source} has two next nodes: a workflow is a chain, only a condition splits it.")
        else:
            links[source][branch] = target
            incoming[target].append(source)
            if kinds[target] == "trigger":
                errors.append(f"The trigger {target} must be first: no node can lead to it.")
    for target, sources in incoming.items():
        if len(sources) > 1:
            errors.append(f"{target} follows {' and '.join(sorted(sources))}: branches never merge.")
    for name, kind in kinds.items():
        if kind == "condition" and not links[name]:
            errors.append(f"The condition {name} needs a node on its true branch, its false branch, or both.")
    return links, errors


def _check_order_and_references(nodes, links):
    by_name = {node["name"]: node for node in nodes}
    trigger = next(node["name"] for node in nodes if node["kind"] == "trigger")
    errors = []
    reached = set()
    # Each path from the trigger, with the nodes that ran before
    pending = [(trigger, [])]
    while pending:
        name, before = pending.pop()
        reached.add(name)
        errors += _check_references(by_name[name], [by_name[earlier] for earlier in before])
        pending += [(target, [*before, name]) for target in links[name].values()]
    unreached = sorted(set(by_name) - reached)
    if unreached:
        errors.append(f"Not linked to the trigger: {', '.join(unreached)}.")
    return errors


def _check_references(node, before):
    published = {
        earlier["name"]: get_node_type(earlier["service"], earlier["action"]).publishes for earlier in before
    }
    errors = []
    for parameter, value in node["parameters"].items():
        for source, key in references(value):
            where = f"{node['name']}.{parameter}: {{{{ {source}.{key} }}}}"
            if source not in published:
                errors.append(f"{where} names a node that does not run before {node['name']}.")
            elif key not in published[source]:
                keys = ", ".join(published[source]) or "nothing"
                errors.append(f"{where}: {source} does not publish {key!r}. It publishes: {keys}.")
    return errors
