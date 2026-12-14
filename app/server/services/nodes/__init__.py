"""Actions and REActions of the services, one module per service, so each owner edits their own file.

The workflows registry imports this package at startup: importing a module registers its node types.
"""

from . import github  # noqa: F401 - registers the GitHub node types
