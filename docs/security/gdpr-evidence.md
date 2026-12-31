# Security evidence: SEC-GDPR

Follows the structure given with the subject. What AREA stores and for how long: [personal-data.md](personal-data.md).

## Feature

- **Identifier**: SEC-GDPR
- **Claim**: a deleted account leaves no personal data in the database, and AREA loses its access to the services of the user.

## Attack scenario

| | |
| --- | --- |
| Attacker | someone who obtains a copy of the database, for example a stolen backup or an administrator of the machine |
| Starting point | the user already deleted their account, and believes that nothing is left |
| Target | who the user was, what their workflows processed, and the tokens that open their GitHub or Gmail account |
| Action | search the copy for the email of the user, and use the tokens found |
| Impact without the protection | the user is identified after the deletion, and a token that leaked earlier still opens their account at the service |

## Reproduction

With the stack running, and a test account that has a subscription and a workflow that ran. In `/admin`, disable this account then enable it again, so that it appears in the audit too.

Do not use the account of a real person.

```bash
# Every table that contains a text, whatever the column
search() {
  docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" --data-only --inserts "$POSTGRES_DB"' | grep -i -- "$1" | grep -oE 'INTO [a-z_.]+' | sort | uniq -c
}

search alice@example.com
```

1. The search prints several tables, `accounts_user` and `django_admin_log` among them: the data is there, and the search finds it.
2. Delete the account in the client, or with the request `auth/Delete` of Bruno.
3. Run `search alice@example.com` again.

## Observed evidence

**Before the protection** (2026-12-31, commit `9ba5a52`, checked by a test on the server):

- after `POST /api/auth/delete`, the email was still in `django_admin_log`, on the line written when an administrator disabled the account;
- no revocation was sent to the services: the tokens were deleted in AREA, but still valid.

## Protection

| Mechanism | Where |
| --- | --- |
| One single way to delete an account, for the user and for the administrators | `delete_account` in `accounts/deletion.py`, called by `accounts/views.py` and `accounts/admin.py` |
| Tokens revoked at each service before being deleted | `revoke` in `services/oauth.py` |
| Everything the user owns is deleted with them | `on_delete=CASCADE` of the models |
| Audit kept, without the name of the person | `_anonymize_audit` in `accounts/deletion.py` |
| Logs that hold ids only | `accounts/deletion.py`, `services/oauth.py` |
| Password asked again before the deletion | `DeleteView` in `accounts/views.py` |

## Verification

**After the protection**, on the running product:

- the second search prints nothing;
- the logs of the server show `Account <id> deleted`, which proves that the deletion took place: `docker compose logs server | grep deleted`;
- the access is gone at the service: GitHub, **Settings > Applications > Authorized OAuth Apps**; Google, **Security > Third-party connections**.

| Date | Commit | Tables before | Tables after | Access removed at the service |
| --- | --- | --- | --- | --- |
| _to do_ | | | | |

**Replayed on each contribution** by `accounts/test_gdpr.py`, run in the CI:

| Test | What it proves |
| --- | --- |
| `test_nothing_is_left_in_any_table` | the search finds the user before the deletion and nowhere after, in every table; the other user is intact |
| `test_the_tokens_are_revoked_at_each_service` | each service receives the token to revoke |
| `test_a_service_that_does_not_answer_does_not_prevent_the_deletion` | a failure at the service never keeps the account alive |
| `test_the_audit_keeps_the_action_but_not_the_person` | the audit keeps who did what and when, without the email |
| `test_the_admin_deletes_the_same_way` | an administrator cannot delete an account without these protections |
| `test_no_secret_and_nothing_about_someone_else` | the exported file holds neither a token nor the data of another user |
| `test_old_executions_go_with_their_steps` | the history of the runs is deleted after its period |

Run them alone: `docker compose exec server python manage.py test accounts.test_gdpr`.

## Limits

- A copy of the database made before the deletion still holds the data: this is why a backup is kept 30 days at most ([Backups](personal-data.md#backups)).
- If a service does not answer, its token is destroyed in AREA but not revoked. The failure is in the logs, and the user can remove the access in the settings of the service.
- What the workflows wrote at a service (comments, issues) stays there.
- The tests simulate the services: only the manual replay proves the real revocation at Google and GitHub.
