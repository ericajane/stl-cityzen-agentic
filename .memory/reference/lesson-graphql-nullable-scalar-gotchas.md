---
classification: internal
project: proj-lessons
doc_type: api-limitation
---

# Code-first GraphQL can't infer nullable unions or custom-scalar field types

## What happened

Two separate type-system surprises showed up while adding the `csbRequests`
GraphQL query alongside the existing REST API with `@nestjs/graphql`
(code-first, decorator-based). First, nullable date fields on
`CsbRequestType` were initially declared with the bare
`@Field({ nullable: true })`, which worked for some fields but threw a
runtime `UndefinedTypeError` at schema-build time for the string-typed date
fields. Second, after introducing a custom lenient `DateTime` scalar for
those same fields, referencing it as `@Field(() => DateTimeScalar, ...)`
caused a `CannotDetermineOutputTypeError` at startup.

## What was learned

Code-first `@nestjs/graphql` infers a field's GraphQL type from TypeScript's
`design:type` reflection metadata. That metadata can represent `string`, but
it cannot represent a union like `string | null` — TypeScript emits `Object`
for it, which the schema builder can't resolve, so every nullable field with
a non-trivial type needs an explicit type function:
`@Field(() => String, { nullable: true })`, not the bare shorthand. Separately,
registering a custom scalar with `@Scalar(name, () => Date)` keys the scalar
by the TypeScript type its type function returns (`Date` in this case) — so
the field referencing that scalar must also write `@Field(() => Date, ...)`,
not `@Field(() => DateTimeScalar, ...)`. The underlying values stay plain
`string | null` at runtime; `Date` is only the registry lookup key the
framework's custom-scalar pattern expects, not a real runtime type claim.

## How to apply it

When adding a nullable or custom-typed field in code-first NestJS GraphQL,
always supply an explicit type function — don't rely on the bare
`@Field({ nullable: true })` shorthand for anything beyond a plain
non-union primitive. When wiring a custom scalar, reference it by the
TypeScript type passed to `@Scalar`'s own type function, not by the scalar
class name, and verify end-to-end against a running server (not just unit
tests) since this class of error surfaces at schema-build/startup time, not
at the call site.

## Source

`docs/api-design-log.md` ("csb-requests search — implementation notes",
"DateTime scalar" entries).
