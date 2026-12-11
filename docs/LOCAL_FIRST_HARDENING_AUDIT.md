# Local-first hardening audit

**Repository:** LocalGrowth OS  
**Audit branch:** `local-first-hardening`  
**Baseline:** existing `main` snapshot at branch creation  
**Scope:** static source inspection only. No application runtime, database, Windows machine, Ollama service, or test suite was executed during this audit.

## Executive summary

The repository already contains a broad application surface and should be improved incrementally. The current code does not yet meet the stated requirement of a reliable, free, locally running agency management system. The highest-risk work is not adding more screens; it is protecting customer data, making the database/startup model coherent, and ensuring AI really runs locally.

## Confirmed findings

### P0 — Data-loss risk in database recovery

File: `src/db/index.ts`

If the persistent PGlite data directory fails to initialize on the retry path, the current recovery logic recursively deletes the entire `localgrowth_pgdata` directory and creates a fresh database. This can destroy recoverable customer and agency data after a transient lock, filesystem, or corruption error. It then has a memory-only fallback, which is not durable. Startup must never automatically delete the user's database. Recovery should stop safely, preserve the original directory, make a timestamped copy where possible, and provide explicit repair/restore steps.

### P0 — Predictable seeded administrator

File: `src/db/index.ts`

Database initialization inserts a fixed administrator account with a password embedded in source code and creates a demo agency when that email is absent. Remove this production seed. Use a first-run owner setup flow with a one-time setup token or an interactive local bootstrap command; never ship a known password.

### P0 — AI provider does not match its Ollama identity

File: `src/lib/ollama.ts`

The default Ollama model and endpoint are Gemini values. The status check treats Gemini/Groq API keys as installed models, and chat requests are routed to Gemini or Groq rather than the local Ollama HTTP API. This makes cloud credentials/network access necessary for the advertised AI path. Implement the actual local Ollama endpoints (`/api/tags`, `/api/chat`) and report local model availability honestly. Keep any cloud provider only as a separately labelled, opt-in integration, disabled by default.

### P1 — Database configuration contradiction

Files: `src/db/index.ts`, `src/db/drizzle.config.ts`, `docker-compose.yml`, `README.md`

Runtime DB access currently instantiates embedded PGlite in a local data directory, while setup documentation and Drizzle Kit configuration expect a Docker PostgreSQL server. The compose file also starts PostgreSQL and Mailpit even though the runtime DB client shown here is PGlite. Choose one supported default architecture and align migrations, scripts, backup/restore, environment variables, and docs. Do not switch engines or migrate user data without a tested migration path.

### P1 — Unsafe frame embedding policy

File: `server.ts`

The Content Security Policy currently uses `frame-ancestors *`. This allows arbitrary origins to embed the authenticated app. Default to `frame-ancestors 'self'` and document a narrow, explicit allowlist only if a real product requirement needs cross-origin embedding. Validate public website/chat embed use cases separately before changing policy.

### P1 — Example environment contains preset database credentials

File: `.env.example`

The example file supplies non-empty database passwords. Replace these with blank placeholders or generated local-only values and ensure setup never silently treats example credentials as production secrets.

### P2 — Test coverage exists but is not verified

The repository contains tests for AI agents, automation, CSV, email providers, GBP/reputation, Google integrations, multi-account isolation, Ollama/payments, portal/reports, security, validation, and website studio. Their presence is not evidence that they pass. Run the full suite and build in a reproducible environment before and after each relevant change; add focused regression tests for the P0 findings.

## Existing strengths to preserve

- Existing React/TypeScript application and Express API.
- Broad existing module set: CRM, contacts, pipeline, tasks, calendar, campaigns, social, Google integrations, reputation, websites, client portal, payments, reports, AI agent and automation.
- Drizzle schema and existing multi-organization/RBAC work.
- Existing test files and PowerShell setup/backup/restore scripts.

Do not replace these modules wholesale. Audit their real API persistence, authorization, validation, and UI wiring before expanding them.

## Recommended implementation order

1. **Protect data first:** remove destructive automatic DB recovery; make backups/restores verifiable; add tests that prove a failed DB open never deletes the data directory.
2. **Secure first-run ownership:** remove hardcoded admin/demo seed from normal startup and implement safe owner bootstrap with a migration path for existing installations.
3. **Choose and document one local database default:** reconcile PGlite vs PostgreSQL without losing existing installations; test backup/restore against the chosen engine.
4. **Implement real local Ollama:** local-only default endpoint, model discovery, chat, cancellation/timeouts, accurate status, and no silent cloud fallback. Preserve tool execution only where the selected local model supports it and keep approval gates.
5. **Harden HTTP security:** CSP/frame policy, session/cookie review, CSRF/origin protections, secrets handling, and multi-tenant authorization regression tests.
6. **Functional module audit:** verify each module against actual server routes and persisted data; mark third-party integrations as optional and never simulate a successful external action.
7. **Verification:** run typecheck, build, full test suite, targeted security tests, backup/restore drill, and Windows 10 setup smoke test.

## Acceptance criteria for this hardening phase

- A failed startup cannot delete or overwrite existing customer data.
- No known administrator password is present in source or created automatically.
- The default AI provider makes requests only to the local Ollama service; no Gemini/Groq fallback occurs unless a user explicitly enables a separately labelled cloud integration.
- Database runtime, migrations, backup, restore, and setup scripts agree on the supported database architecture.
- Authenticated pages cannot be framed by arbitrary external origins.
- Automated tests and a documented Windows smoke test pass; unexecuted checks are clearly labelled as unverified.

## Limitations

This is a static audit of selected source files and repository structure. It is not a penetration test, full code review, runtime test, or confirmation that every existing feature works. Findings should be validated with reproducible tests before release.
