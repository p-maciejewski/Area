"""Small client of the GitHub REST API, used by the GitHub node types."""

import re

from . import http

API = "https://api.github.com"
REPOSITORY = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


class GitHubError(http.ServiceError):
    pass


def check_repository(value):
    return [] if REPOSITORY.match(value) else ["repository must look like owner/name."]


def request(user, method, path, **kwargs):
    """Call the API as the user and return the decoded JSON answer."""
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    return http.call(user, "github", "GitHub", method, f"{API}{path}", error=GitHubError, headers=headers, **kwargs)
