# AREA services

## Chosen catalogue

| Service | Type | Name | Use |
| --- | --- | --- | --- |
| GitHub (OAuth2) | Action | `issue_opened` | starting point of bug triage and the Kanban board |
| GitHub (OAuth2) | Action | `pull_request_opened` | tell the team a review is waiting |
| GitHub (OAuth2) | REAction | `comment_issue` | answer the author with no human involved |
| GitHub (OAuth2) | REAction | `add_label` | classify the issue, for example `bug` |
| GitHub (OAuth2) | REAction | `create_issue` | a Notion card or an email becomes an issue |
| Google (OAuth2) | Action | `email_received` | email received with a filter, for example a subject containing "[bug]" |
| Google (OAuth2) | REAction | `send_email` | notify a customer or testers |
| Google Calendar (OAuth2) | Action | `event_starting` | 10 minutes before a meeting, the link is posted on Discord or Teams |
| Google Calendar (OAuth2) | REAction | `create_event` | an opened pull request schedules a review slot |
| Discord (bot and webhook) | Action | `message_with_keyword` | "!bug title" creates an issue |
| Discord (bot and webhook) | REAction | `send_message` | alert the team channel |
| Teams (OAuth2 through Graph) | REAction | `send_channel_message` | the same alert on the company side, private channels included |
| Notion (OAuth2) | Action | `card_added` | a Kanban card becomes an issue |
| Notion (OAuth2) | REAction | `create_card` | an issue lands in the "To do" column |