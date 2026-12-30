---
classification: internal
project: proj-lessons
doc_type: dependency-management
---

# Check for pre-existing peer-dependency conflicts before blaming the new package

## What happened

Adding GraphQL support (`@nestjs/graphql`, `@nestjs/apollo`, `@apollo/server`,
`graphql`) required two extra fixes that weren't part of the original plan:
installing `@as-integrations/express5` as a direct dependency (Apollo's
Express integration throws a runtime "package is missing" error without it,
since this app uses `@nestjs/platform-express`), and pinning `graphql` to
`^16.11.0` rather than the latest `^17`, because `@apollo/server@5.5.1`'s
peer dependency requires `graphql@^16.11.0` specifically even though
`@nestjs/graphql`/`@nestjs/apollo` themselves accept either major version.
The new packages were also installed with `--legacy-peer-deps`.

## What was learned

Before assuming a new dependency caused a peer-conflict, a dry-run `npm
install` on a clean checkout (with none of the GraphQL packages added)
confirmed the repo already had a pre-existing, unrelated peer conflict
between `jest@30` and `@angular-devkit/build-angular@17.3.17` (which
peer-wants `jest@^29`). `node_modules` was already installed under a relaxed
peer-dependency mode before this work started. `--legacy-peer-deps` was used
for the new install for consistency with that existing state, not because
the new packages introduced the need for it.

## How to apply it

When a new dependency triggers a peer-dependency error, check whether the
conflict already existed before your change (a clean dry-run install on the
unmodified tree is enough to tell) before changing install flags or
downgrading the new package to "fix" something that isn't actually new. And
when a third-party package has its own internal peer requirement (like
`@apollo/server` requiring a specific `graphql` major), that requirement can
be stricter than what the umbrella framework package (`@nestjs/graphql`)
advertises — check the most specific dependency's own peer range, not just
the top-level framework's.

## Source

`docs/api-design-log.md` ("csb-requests search — implementation notes").
