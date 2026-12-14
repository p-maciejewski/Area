"""Built-in nodes: they need no account at any service."""

from datetime import datetime, timedelta

from django.utils import timezone

from .registry import NodeType, register


@register
class Every(NodeType):
    service = "timer"
    action = "every"
    kind = "trigger"
    description = "Starts the workflow every N minutes."
    parameters = {"minutes": "Minutes between two runs, a whole number from 1"}
    publishes = {
        "date": "Date of the run, YYYY-MM-DD (UTC)",
        "time": "Time of the run, HH:MM (UTC)",
    }

    def check(self, parameters):
        minutes = str(parameters.get("minutes", ""))
        return [] if minutes.isdigit() and int(minutes) >= 1 else ["minutes must be a whole number from 1."]

    def poll(self, parameters, state, user):
        now = timezone.now()
        last = state.get("last")
        if last and now - datetime.fromisoformat(last) < timedelta(minutes=int(parameters["minutes"])):
            return [], state
        event = {
            "id": now.isoformat(),
            "data": {"date": now.date().isoformat(), "time": now.strftime("%H:%M")},
        }
        return [event], {"last": now.isoformat()}


def _number(text):
    try:
        return float(text)
    except ValueError:
        raise ValueError(f"{text!r} is not a number.") from None


# Text comparisons ignore case
OPERATORS = {
    "equals": lambda value, expected: value.casefold() == expected.casefold(),
    "not_equals": lambda value, expected: value.casefold() != expected.casefold(),
    "contains": lambda value, expected: expected.casefold() in value.casefold(),
    "not_contains": lambda value, expected: expected.casefold() not in value.casefold(),
    "greater_than": lambda value, expected: _number(value) > _number(expected),
    "less_than": lambda value, expected: _number(value) < _number(expected),
}


@register
class Compare(NodeType):
    service = "condition"
    action = "compare"
    kind = "condition"
    description = "Compares two values and follows the true or the false branch."
    parameters = {
        "value": "Value to test, usually a reference like {{ trigger.title }}",
        "operator": ", ".join(OPERATORS),
        "expected": "Value to compare with",
    }
    publishes = {"result": "true or false"}

    def check(self, parameters):
        if parameters.get("operator") not in OPERATORS:
            return [f"operator must be one of: {', '.join(OPERATORS)}."]
        return []

    def run(self, parameters, user):
        operator = OPERATORS[parameters["operator"]]
        return {"result": operator(str(parameters["value"]), str(parameters["expected"]))}
