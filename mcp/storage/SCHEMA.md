# Persistent Storage MCP Server Schema

Server name: `storage`

Default endpoint: `http://localhost:8001/mcp`

Runtime files:

- Database: `/memory/storage.db`
- Audit log: `/memory/storage-audit.log`

The server exposes five named operations. It does **not** expose raw SQL.

## Role enforcement

`write_entry`, `update_entry`, and `delete_entry` each require a non-empty
`calling_role` argument (no default) and check it against that operation's
entry in `mcp/storage/roles.allowlist.json` (override: `STORAGE_ROLE_ALLOWLIST`):

```json
{
  "write_entry": ["implementer"],
  "update_entry": ["implementer"],
  "delete_entry": []
}
```

A call whose `calling_role` is missing, empty, or not on that operation's
list is rejected with a `PermissionError` before any database access —
`delete_entry`'s list is empty, so no role currently passes. This mirrors
`mcp/coursetools_server.py`'s `authorize()`/`mcp/roles.allowlist.json` pattern
and `mcp/retrieval/server.py`'s `resolve_ceiling()` (decision-013), applied
here as a per-operation allow/deny instead of a ceiling clamp.

As with `retrieve`'s `calling_role`, this is still a caller-supplied string,
not an authenticated identity — it stops a missing or unlisted role from
silently succeeding (e.g. the pre-fix default of `"unknown"`), not a
deliberate spoof of a listed role's name by whatever is making the call.

`read_entry` and `list_entries` take no `calling_role` and are not
authorized at the server; whether a caller can reach them at all is gated
only by Claude Code's `tools`/`disallowedTools` frontmatter, same as before.

## Classification rules

Allowed classification vocabulary:

- `public`
- `internal`
- `confidential`
- `secret`

This storage server accepts writes only at `public` or `internal`. Attempts to write `confidential` or `secret` entries are rejected by the server.

## Project scoping

Every operation takes `project_id`. The project identifier must match:

```text
^[A-Za-z0-9-]+$
```

Every read, list, update, and delete operation applies the project filter in the server query.

## Audit rules

Every write-class operation appends one JSON line to `/memory/storage-audit.log`:

- `timestamp`
- `operation`
- `project_id`
- `entry_id`
- `classification`
- `calling_role`

The server exposes no tool for editing or erasing the audit log.

## `write_entry`

Writes a new entry to the store.

Parameters:

- `project_id` (`str`, required): letters, numbers, and hyphens only.
- `entry_type` (`str`, required): caller-defined category, such as `decision`, `plan`, `review`, or `test-result`.
- `title` (`str`, required): short human-readable title.
- `content` (`str`, required): full entry text.
- `classification` (`str`, required): one of `public`, `internal`, `confidential`, `secret`; this server rejects `confidential` and `secret` writes.
- `calling_role` (`str`, required): role name supplied by the caller; must be on `write_entry`'s allow-list in `mcp/storage/roles.allowlist.json`.

Validation:

- `calling_role` must be non-empty and on `write_entry`'s allow-list, checked first — an unauthorized call never reaches the validation below.
- `project_id` must match `^[A-Za-z0-9-]+$`.
- `entry_type`, `title`, and `content` must be non-empty strings.
- `classification` must be one of the four allowed values.
- `classification` must be `public` or `internal` to be stored.

Returns:

```json
{ "entry_id": "<uuid>" }
```

Audit:

- Appends a `write_entry` line to `storage-audit.log`.

Example:

```text
write_entry(
  "proj-csv",
  "decision",
  "Use streaming CSV writer",
  "Chosen to keep memory low on large exports.",
  "internal",
  "implementer"
)
```

## `read_entry`

Reads a single live entry by `project_id` and `entry_id`.

Parameters:

- `project_id` (`str`, required)
- `entry_id` (`str`, required)

Validation:

- `project_id` must match `^[A-Za-z0-9-]+$`.
- The entry must exist, belong to the project, and not be soft-deleted.

Returns:

```json
{
  "entry_id": "<uuid>",
  "project_id": "proj-csv",
  "entry_type": "decision",
  "title": "Use streaming CSV writer",
  "content": "Chosen to keep memory low on large exports.",
  "classification": "internal",
  "deleted": 0,
  "last_updated": "<iso-8601 timestamp>"
}
```

Audit:

- No audit line is appended for reads.

## `list_entries`

Lists live entries for one project. Returns metadata only; never returns full `content`.

Parameters:

- `project_id` (`str`, required)
- `entry_type` (`str`, optional): narrows the list to one category.

Validation:

- `project_id` must match `^[A-Za-z0-9-]+$`.
- If provided, `entry_type` must be non-empty.

Returns:

```json
[
  {
    "entry_id": "<uuid>",
    "title": "Use streaming CSV writer",
    "entry_type": "decision",
    "classification": "internal",
    "last_updated": "<iso-8601 timestamp>"
  }
]
```

Audit:

- No audit line is appended for list operations.

## `update_entry`

Updates the `content` of an existing live entry. The classification is preserved.

Parameters:

- `project_id` (`str`, required)
- `entry_id` (`str`, required)
- `content` (`str`, required)
- `calling_role` (`str`, required): must be on `update_entry`'s allow-list in `mcp/storage/roles.allowlist.json`.

Validation:

- `calling_role` must be non-empty and on `update_entry`'s allow-list, checked first.
- `project_id` must match `^[A-Za-z0-9-]+$`.
- The entry must exist, belong to the project, and not be soft-deleted.
- `content` must be non-empty.

Returns:

```json
{ "success": true }
```

Audit:

- Appends an `update_entry` line with the entry's existing classification.

## `delete_entry`

Soft-deletes an existing live entry by marking `deleted = 1`. It does not remove the row.

Parameters:

- `project_id` (`str`, required)
- `entry_id` (`str`, required)
- `calling_role` (`str`, required): must be on `delete_entry`'s allow-list in `mcp/storage/roles.allowlist.json` — empty by default, so no role currently passes.

Validation:

- `calling_role` must be non-empty and on `delete_entry`'s allow-list, checked first.
- `project_id` must match `^[A-Za-z0-9-]+$`.
- The entry must exist, belong to the project, and not already be soft-deleted.

Returns:

```json
{ "success": true }
```

Audit:

- Appends a `delete_entry` line with the entry's existing classification.

## Design notes

- Raw query access is intentionally absent.
- `list_entries` is intentionally metadata-only.
- Deletes are soft deletes so record history and audit evidence survive.
- The server requires and checks `calling_role` for every write-class
  operation against `mcp/storage/roles.allowlist.json` (see "Role
  enforcement" above) — it no longer only records whatever the caller
  supplied. The orchestrator or harness should still ensure every subagent
  passes its real role name; the allow-list rejects unlisted/missing roles,
  but it cannot detect a caller that passes a listed role's name that isn't
  actually its own.
