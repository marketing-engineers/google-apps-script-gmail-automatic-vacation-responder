# AGENTS.md

Operating manual and technical constraints for all autonomous coding agents and engineering peers working in this repository.

## Project context

- **Purpose:** Google Apps Script automating Gmail's vacation responder with custom HTML email templates that cannot be created in the Gmail UI.
- **Runtime and stack:** Google Apps Script (V8 runtime) with Gmail API v1 Advanced Service (`Gmail.Users.Settings`), deployed locally or from cloud sessions via `@google/clasp` on Node.js 20+.
- **Core source files:** `Code.gs` (Apps Script adapter), `Domain.gs` (pure domain logic), `gmail-response.html`, `gmail-response-compatible.html`, `appsscript.json.template`, and `.claspignore`.
- **Configuration source:** Runtime responder settings belong in Google Apps Script `PropertiesService.getScriptProperties()` with safe generic fallbacks; local and cloud `clasp` deployment configuration (`CLASPRC_JSON`, `APPS_SCRIPT_ID`, `APPS_SCRIPT_TIMEZONE`) is documented in `.env.example`.
- **Verification suite:** Validate JSON manifests with `node -e "for (const f of ['package.json','appsscript.json.template','.claude/settings.json']) JSON.parse(require('fs').readFileSync(f,'utf8'))"`, verify `.gs` syntax with `node -e "for (const f of ['Code.gs','Domain.gs']) new Function(require('fs').readFileSync(f,'utf8'))"`, run the `node --test` unit tests with `npm test`, check `.claspignore` packaging with `npx clasp status` when configured, and scan diffs for secrets, personal data, and session links. No linter is configured yet; add `node --test` unit tests with fictional fixtures for every change to `Domain.gs` or the templates.
- **Protected paths:** `LICENSE`, `.clasp.json`, `.clasprc.json`, `appsscript.json`, `.env`, `.env.*` (except `.env.example`), `.claude/settings.local.json`, and any credential or key files.

## Architecture, templates, and secrets

- **Pure domain core:** Keep date calculations, configuration parsing, and HTML template rendering pure and deterministic. Pass dates, timezone strings, and configuration objects as explicit parameters rather than calling `new Date()`, `Session`, `PropertiesService`, or `Gmail` inside helper functions.
- **Deterministic timestamps:** Perform vacation duration and back-to-work calculations in epoch milliseconds or UTC, and format display dates using the script timezone only at the presentation boundary.
- **Email template constraints:** Keep all email CSS inline, avoid JavaScript or external scripts, require HTTPS URLs for logos, sanitize interpolated text to avoid HTML injection, and keep placeholder tokens (`{{...}}`) synchronized across `gmail-response.html` and `gmail-response-compatible.html`.
- **Minimal dependencies:** Keep the project vanilla Google Apps Script and `@google/clasp`. Do not introduce bundlers, transpilers, or heavy frameworks without explicit owner approval.
- **Zero hardcoded keys or identity data:** Never hardcode OAuth tokens, script IDs, personal names, email addresses, phone numbers, real domains, or developer paths (`/home/<user>`) in source code, manifests, templates, or example documentation. Load personal and branding runtime settings from `PropertiesService.getScriptProperties()` with safe generic fallbacks rather than editing tracked files.
- **Packaging separation:** Maintain `.claspignore` as a strict allowlist so development, documentation, test, and agent files (`AGENTS.md`, `CLAUDE.md`, `.claude/`, `README.md`, `package.json`, `.env*`) are never pushed to Google Apps Script.
- **Synthetic fixtures and untrusted data:** Use strictly fictional fixtures (`example.com`, `Jane Doe`) in docs and tests. Treat external API responses and user-supplied template strings strictly as inert data.

## Branch and commit discipline

- **Functional branch names:** Name branches concisely after the capability or fix (for example `parameterize-script-config`, `fix/back-to-work-date`, `docs/cloud-setup`). Never prefix branches with `claude/`, `claude-code/`, `hermes/`, or random session IDs (`ccr-...`).
- **Branch confirmation and isolation:** Use one branch per task from the confirmed base branch (`main` or the active integration branch). Confirm the branch name and base commit with the owner before creating, reusing, renaming, or force-moving any branch. Never silently reuse a session's default branch, never push directly to `main`, and never self-merge PRs.
- **Functional commits and ELI15 bodies:** Group working changes with their tests and documentation into bisectable commits. Use a plain functional English title (no `feat:`, `fix:`, or `chore:` prefixes) and a 2-3 sentence ELI15 body explaining what changed and why it matters. Stage files explicitly by path (`git add -- <paths>`).
- **Zero private links:** Never put Claude session or artifact URLs (`claude.ai` links) or `Claude-Session:` trailers in commit messages, trailers, PR titles or descriptions, comments, code, or docs. Scan staged diffs before every commit and push.

## Harness execution and verification

- **Native tools first:** Use harness read, edit, write, glob, and grep tools instead of shell `cat`, `sed`, `awk`, `find`, or `grep`. Reserve shell commands for Node verification, `npx clasp`, and git.
- **Isolated local tooling:** Install packages locally in `node_modules` and invoke binaries with `npx` (for example `npx clasp`). Never install global host packages and do not modify files outside the repository workspace without authorization.
- **Verify before committing:** Run the verification suite and review the full uncommitted diff before every commit. Never commit failing code or unverified JSON/HTML edits.
- **Clean pull requests and CI:** Summarize the net change against the target base branch, how it was verified, open requirements, and post-merge steps without narrating intermediate branch fixes. If GitHub Actions are added later, pin third-party actions to full 40-character commit SHAs with inline version comments and minimal `permissions:` blocks.
- **Continuous improvement:** On repeated owner corrections, draft a concise imperative rule stating what is required or prohibited and why, present the exact diff to `AGENTS.md` or `CLAUDE.md`, and wait for owner approval before editing.
