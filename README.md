# LocalGrowth OS

A self-hosted agency management system for local service businesses and the teams that serve them. The application includes CRM, sales pipeline, tasks, calendar, campaigns, social planning, reputation, websites, client portal, reporting, payments, integrations, automation and an AI employee workspace.

The goal of this branch is to make the existing application safer and genuinely local-first while preserving its existing modules.

## Current architecture

- **Frontend:** React, TypeScript, Tailwind CSS.
- **Backend:** Node.js + Express.
- **Database:** embedded PGlite (PostgreSQL-compatible) stored in `./localgrowth_pgdata`. The current runtime does not connect to the PostgreSQL container in `docker-compose.yml`.
- **ORM/schema:** Drizzle ORM and the checked-in SQL migration.
- **Local AI:** Ollama at `http://127.0.0.1:11434`, using the locally installed model configured by `OLLAMA_MODEL`. Default: `qwen3:1.7b`.
- **Authentication:** local email/password registration and login, hashed passwords and hashed bearer sessions; Google sign-in remains an optional integration.

**Important:** Google Ads, Google Business Profile, email delivery, social publishing, payment processing and other third-party services require their own supported credentials and internet access. They are not offline features. LocalGrowth OS should not report an external action as successful unless the provider confirms it.

## Windows 10/11 setup (PowerShell)

### Requirements

- Node.js 20 or newer.
- PowerShell.
- Ollama is optional for the core agency application and required only for local AI features.

Docker Desktop and a separate PostgreSQL server are not required by the current PGlite runtime.

### 1. Install the application

Open PowerShell in the repository folder:

```powershell
.\setup.ps1
```

The setup script checks Node.js, creates `.env` from `.env.example` without overwriting an existing file, and installs dependencies.

### 2. Start LocalGrowth OS

```powershell
.\start.ps1
```

Open [http://localhost:3000](http://localhost:3000). Create your own account through the registration screen. Startup no longer creates a predictable administrator account.

The local database is stored in `localgrowth_pgdata`. Do not delete this folder: it contains your workspace data.

### 3. Enable local AI (optional)

Install Ollama for Windows from [ollama.com](https://ollama.com), then open PowerShell:

```powershell
ollama pull qwen3:1.7b
ollama list
```

Ollama normally runs in the background at `http://127.0.0.1:11434`. If it is not running, start it with:

```powershell
ollama serve
```

The AI status screen should report the models actually installed in the local Ollama runtime. The default AI path does not silently fall back to Gemini or Groq.

### 4. Stop and back up your data

Stop LocalGrowth OS with Ctrl+C in the PowerShell window running it. Confirm it has fully stopped, then run:

```powershell
.\backup.ps1
```

This creates a timestamped ZIP backup of the local PGlite data directory in `backups\`. Keep a second copy on a separate drive. Do not back up a live database directory.

### 5. Restore a backup

Stop LocalGrowth OS completely, then run:

```powershell
.\restore.ps1 -BackupFile .\backups\localgrowth-pglite-YYYYMMDD-HHMMSS.zip
```

The restore script asks for confirmation and saves a pre-restore copy of the current database before replacing it. Start the app afterward and verify your records. Never delete the backup until the restored data has been checked.

## Database architecture note

The runtime currently uses PGlite, while historical setup files and Docker Compose configuration also describe PostgreSQL. This branch aligns the Windows setup and backup workflow with the runtime PGlite implementation. The old Docker Compose file and PostgreSQL-oriented Drizzle Kit configuration are retained for investigation until a complete, tested database migration decision is made. Do not run PostgreSQL migration commands against an existing PGlite data directory.

## Development commands

```powershell
npm run dev
npm run build
npm run lint
npm test
```

Run these commands in the repository root. A successful static audit or a test file existing does not mean the tests have passed; record actual command output when validating a release.

## Local-first hardening status

See [docs/LOCAL_FIRST_HARDENING_AUDIT.md](docs/LOCAL_FIRST_HARDENING_AUDIT.md) for confirmed findings, risk levels, implementation order and acceptance criteria. This branch is under development and is not yet a release-ready build.
