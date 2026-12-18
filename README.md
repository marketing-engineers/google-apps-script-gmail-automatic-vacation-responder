# Scheduled 'Out of Office' messages for Gmail

Google Apps Script that sets Gmail's vacation responder with a custom HTML template, for recurring absences such as a fixed day off. The Gmail UI cannot create these HTML replies.

- Settings live in Script Properties, so redeploying the code never overwrites them.
- Two templates in the Marketing Engineers company design: a branded layout and an Outlook-friendly table layout.
- Pure, unit-tested core (`Domain.gs`); see [Architecture](#architecture).

**Requires:** a Google account with Gmail (personal or Workspace). For clasp deployment: Node.js 20+.

## Contents
- [Setup](#setup)
- [Usage](#usage)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [Contributing & Credits](#contributing--credits)
- [License](#license)

## Setup

### Web editor
1. [script.google.com](https://script.google.com/home) → **New project**.
2. Add the files from this repository (**Files** → **+**):
   - `Code.gs` (replace the placeholder) and `Domain.gs` (**Script**, name it `Domain`).
   - `gmail-response.html` (**HTML**, name it `gmail-response`); optionally `gmail-response-compatible.html`.
3. **Project Settings** → enable **Show "appsscript.json" manifest file in editor**, then replace `appsscript.json` with `appsscript.json.template`.
4. **Project Settings** → **Script Properties**: add the keys you want to change (see [Configuration](#configuration)).
5. Authorize the project; see [First-run authorization](#first-run-authorization).

### clasp
```bash
git clone https://github.com/marketing-engineers/google-apps-script-gmail-automatic-vacation-responder.git
cd google-apps-script-gmail-automatic-vacation-responder
npm install
npx clasp login
npx clasp create --title "Gmail Vacation Responder"   # writes .clasp.json
cp appsscript.json.template appsscript.json           # Windows: copy / Copy-Item
npx clasp push                                        # confirm the manifest overwrite with y
```
Then set Script Properties in the web editor; `clasp push` does not touch them. Use `npx clasp pull` to fetch editor changes.

`.clasp.json` is gitignored and holds the `scriptId` that `clasp push` targets. On another computer or in a fresh clone, `clasp create` makes a second project with the same title; it does not reuse the existing one. To push to an existing project instead, skip `clasp create` and write `.clasp.json` yourself:
```json
{ "scriptId": "<Project Settings → IDs → Script ID>" }
```
`npx clasp clone <scriptId>` also writes `.clasp.json`, but overwrites the local files with the deployed versions.

If you did end up with a new project, it starts empty: Script Properties, triggers and authorization are per project. Set the Script Properties, [authorize](#first-run-authorization), add the trigger (see [Usage](#usage)), then delete the trigger in the old project or delete the old project. Otherwise both keep running and the old one overwrites the responder with its own code and settings.

### clasp login scopes
`npx clasp login` requests clasp's full default scope set, whatever the project uses (clasp 3.4): `script.projects`, `script.deployments`, `script.webapp.deploy`, `drive.file`, `drive.metadata.readonly`, `service.management`, `logging.read`, `cloud-platform`, `userinfo.email`, `userinfo.profile`.

`clasp create`, `push` and `pull` call only the Apps Script API (`projects.create`, `getContent`, `updateContent`), which needs `https://www.googleapis.com/auth/script.projects`. clasp has no option for an arbitrary scope list; `--use-project-scopes` replaces the defaults with the `oauthScopes` of the project's `appsscript.json`. Do not add `oauthScopes` to this repository's manifest: Apps Script then uses that list at runtime instead of detecting scopes. Point clasp at a throwaway project file instead (POSIX shell):
```bash
mkdir /tmp/clasp-scopes
echo '{"scriptId":"unused"}' > /tmp/clasp-scopes/.clasp.json
echo '{"oauthScopes":["https://www.googleapis.com/auth/script.projects"]}' > /tmp/clasp-scopes/appsscript.json
npx clasp logout
npx clasp login --project /tmp/clasp-scopes/.clasp.json --use-project-scopes
```
- `clasp login` then reports an unknown user; add `https://www.googleapis.com/auth/userinfo.email` to the list to show the address.
- Other clasp commands (`deploy`, `logs`, `run`, `list`, `create --type`) fail with insufficient scopes. Run a plain `npx clasp login` when you need them.
- `clasp logout` removes the local token only. An earlier broad grant stays on the Google account until you remove it under [Third-party apps & services](https://myaccount.google.com/connections).

### First-run authorization
A new project, created in the editor or by `clasp create`, has no access to Gmail until you authorize it once in the web editor. `clasp push` does not authorize.
1. Select `turnOffVacationResponder` in the toolbar → **Run** → **Review permissions** → pick the Gmail account. `turnOffVacationResponder` only disables the auto-reply; `turnOnVacationResponder` would enable it immediately.
2. On "Google hasn't verified this app": **Advanced** → **Go to <project title> (unsafe)** → **Allow**. The app is your own project, so Google has not reviewed it.

The code calls Gmail API `users.settings.getVacation` and `updateVacation`, which need the `https://www.googleapis.com/auth/gmail.settings.basic` scope. **Overview** → **Project OAuth Scopes** lists what the project actually requests. Triggers run with this authorization; the consent screen returns when a code change needs a new scope, and trigger runs fail until you run once manually again.

### Tests
```bash
npm test
```
Runs the `node --test` suites in `test/`; no Google account needed.

## Usage
- **Manual:** run `turnOnVacationResponder` or `turnOffVacationResponder` from the editor toolbar.
- **Scheduled:** **Triggers** → **Add Trigger** → `turnOnVacationResponder`, event source **Time-driven**, e.g. **Week timer** → the day and hour your absence starts. Triggers belong to one Apps Script project and are not part of the code, so `clasp push` neither creates nor moves them; a new project needs its own trigger, and the old project's trigger keeps firing until you delete it.
- A run rewrites the [Gmail vacation responder](https://support.google.com/mail/answer/25922) only if it is off or its end time differs by more than 1 hour from the newly computed one. To apply changed settings immediately, run `turnOffVacationResponder`, then `turnOnVacationResponder`.
- Errors are logged and rethrown, so failed trigger runs produce Google's failure notification.

## Configuration
Apps Script editor → **Project Settings** → **Script Properties**. `COMPANY_NAME` is required; all other keys are optional and use the default when missing or empty. A missing `COMPANY_NAME` or an invalid value (e.g. `DAYS_ACTIVE=3,5`, an `http://` URL) aborts the run with an error naming the key. All values are HTML-escaped. `.env.example` section 2 lists the same keys.

| Key | Default | Accepted values |
|-----|---------|-----------------|
| `DAYS_ACTIVE` | `3.5` | Days from run time to responder end; `0 < n ≤ 366`, dot as decimal separator. |
| `RESPONSE_SUBJECT` | `I'm currently out of office` | Any text. |
| `RESTRICT_TO_CONTACTS` | `true` | `true`/`false`: reply only to contacts. |
| `RESTRICT_TO_DOMAIN` | `false` | `true`/`false`: reply only within the Workspace domain. |
| `TEMPLATE_NAME` | `gmail-response` | `gmail-response` or `gmail-response-compatible`. See [Templates](#templates). |
| `COMPANY_LOGO_URL` | empty | `https://` URL (PNG/JPG). Empty: no logo. |
| `COMPANY_NAME` | required | Any text. Logo alt text unless `LOGO_ALT_TEXT` is set; not shown in the signature. |
| `YOUR_NAME` | `Your Name` | Any text. |
| `PHONE_NUMBER` | empty | Digits, spaces and `+ ( ) . -`, 3 to 15 digits. Shown under your name in the signature as a `tel:` link without call to action. Empty: no phone line. |
| `URGENT_EMAIL` | empty | Plain email address (e.g. a colleague or shared inbox) shown as "For urgent matters, please email ...". Empty: no urgent-contact line. |
| `WEBSITE_URL` | empty | `https://` URL the logo links to. No effect without `COMPANY_LOGO_URL`. Empty: logo without link. |
| `CUSTOM_MESSAGE` | `I'm currently out of office with limited access to email.` | Any text. |
| `LOGO_MAX_WIDTH` | `200px` | `1`–`600`, optional `px` suffix. |
| `LOGO_ALT_TEXT` | `COMPANY_NAME` | Any text; shown when images are blocked. |
| `FONT_STYLESHEET_URL` | empty | `https://` URL of a stylesheet with `@font-face` rules for Poppins 300/400/700, e.g. self-hosted on your website. Font files need an `Access-Control-Allow-Origin` header. Branded template only. Empty: Arial, no web-font request. |

**Upgrading from a version with a `CONFIG` object in `Code.gs`:** copy those values into Script Properties before replacing the code, or the next run sends the defaults (e.g. `Your Name`).

### Timing
`DAYS_ACTIVE` picks the return day: `runTime + DAYS_ACTIVE × 24h` gives a computed end, and the return day is that day if the computed end is before 12:00 in the script time zone, otherwise the next calendar day. Gmail's `endTime` is then set to 23:59 on the day before the return day (script time zone, DST-safe; a full minute before midnight so second or minute rounding cannot move it into the return day), so auto-replies stop the evening before the date the email names and Gmail's settings page shows your last day away as **Last day**. A responder that returns on the day it starts keeps the computed end.

The return day is written as `Monday, December 21` when it is at most 7 calendar days after the run date, otherwise as `December 21`, so a weekday is never read as an earlier one and no regional numeric format is used. Dates count from the run, not from the start of your absence.

| Run | `DAYS_ACTIVE` | Computed end | Return date shown | Replies until (Gmail Last day) |
|-----|---------------|--------------|-------------------|--------------------------------|
| Thu 18:00 | `3` | Sun 18:00 | Mon | Sun 23:59 |
| Thu 18:00 | `3.5` | Mon 06:00 | Mon | Sun 23:59 |
| Fri 21:00 | `2.2` | Mon 01:48 | Mon | Sun 23:59 |
| Fri 21:00 | `3.5` | Tue 09:00 | Tue | Mon 23:59 |
| Fri 18:00 | `5` | Wed 18:00 | Thu | Wed 23:59 |

| Symptom | Cause / fix |
|---------|-------------|
| Wrong return date | `DAYS_ACTIVE` counts from the run time; recount from the trigger time. |
| Gmail shows the return day as Last day | Responder was set by an older version; rerun `turnOffVacationResponder`, then `turnOnVacationResponder`. |
| Times off by hours | Check the time zone in Project Settings (`timeZone` in `appsscript.json`). |

### Logo
- `COMPANY_LOGO_URL`: public `https://` URL, PNG or JPG (Gmail and Outlook do not render SVG), ideally under 100 KB.
- `LOGO_MAX_WIDTH`: display width in px; the compatible template also sets it as the `width` attribute for Outlook.
- `WEBSITE_URL` set: the logo links to it. Unset: plain image. The signature never shows the website.
- Logo not shown: open the URL in a private browser window; it must load without authentication.

### Example
```
COMPANY_LOGO_URL = https://example.com/logo.png
COMPANY_NAME     = Example Corp
YOUR_NAME        = Jane Doe
PHONE_NUMBER     = +1 555 010 0199
URGENT_EMAIL     = urgent@example.com
WEBSITE_URL      = https://example.com
```
Unset optional keys keep their defaults; unset `COMPANY_LOGO_URL` and `URGENT_EMAIL` remove the logo and the urgent-contact line from the email.

### Templates
Selected with `TEMPLATE_NAME`:
- `gmail-response.html` (default): branded layout; Poppins from `FONT_STYLESHEET_URL`, Arial/Helvetica when unset or blocked. Gmail and Outlook do not load web fonts; Apple Mail and iOS Mail do.
- `gmail-response-compatible.html`: same design as a table layout with Arial/Helvetica, `bgcolor` attributes and no external resources; for clients with limited CSS support such as Outlook desktop.

Placeholders are `{{name}}`; `{{#name}}...{{/name}}` is rendered only when `name` is non-empty, so unset sections are absent from the HTML rather than hidden with CSS (which Outlook ignores). Both templates must use the same placeholders, except `fontStylesheetUrl` (branded only); `npm test` enforces this.

Design: the Marketing Engineers company design system, adapted to what email clients render.
- Square blocks on `#f8f8ff` with a 3px `#303030` border and an 8px hard offset shadow, joined by a 20px × 3px connector that starts at the title block's border and runs over its shadow: title block and message block (message, return date, optional urgent-contact line, signature). The signature is body size: closing line, then name (bold) and optional phone number as one block, no divider. The website is reachable through the logo link only.
- Shadow drawn as solid `#c2c2c6` (the 45% gray on the page) in table cells; Gmail and Outlook drop `box-shadow` and alpha.
- Body 14px Poppins Light (Arial in the compatible template), small bold headings, sentence case, left-aligned.
- `#e9b44c` only as the underline of the urgent-contact link.
- Dark mode (branded template, clients that honour `prefers-color-scheme` such as Apple Mail): `#1e1e1e` page, `#a0a0a0` borders, `#f2f2f2` text. Gmail applies its own inversion instead.
- `npm test` rejects colours and fonts outside this palette.

### Security
- URLs must be `https://`; anything else is rejected.
- All values are HTML-escaped before insertion.
- Inline CSS, plus one `<style>` block in `gmail-response.html` for dark mode and narrow screens; clients that drop it show the light layout. No JavaScript, no tracking pixels. External resources: the logo URL and, in `gmail-response.html`, `FONT_STYLESHEET_URL`. No Google Fonts request.

## Architecture
The script is split into a thin **adapter** that talks to Google and a **pure core** that holds all decisions. The core never calls Google services or reads the clock: every input arrives as an argument, so Node can test it without a Google account.

### Files
| File | Role | Talks to Google? |
|------|------|------------------|
| `Code.gs` | Adapter and entry points (`turnOnVacationResponder`, `turnOffVacationResponder`). Reads Script Properties, the current time and the script time zone, calls the core, writes the result to Gmail. | Yes |
| `Domain.gs` | Pure core: settings validation, schedule math, template selection and HTML rendering. | No |
| `gmail-response.html`, `gmail-response-compatible.html` | Email templates with `{{placeholders}}` and `{{#key}}...{{/key}}` blocks. | No |
| `appsscript.json.template` | Manifest: V8 runtime, time zone, Gmail advanced service. | n/a |
| `test/*.test.js` | `node --test` suites; not pushed to Apps Script (`.claspignore`). | No |

### Core functions (`Domain.gs`)
| Function | Responsibility |
|----------|----------------|
| `parseConfig(props)` | Turns raw Script Properties into a checked, frozen config. Missing keys get defaults, invalid values throw. |
| `selectTemplate(name)` | Allows only the shipped template names. |
| `computeSchedule(nowMs, daysActive)` | Start and end time in epoch milliseconds. |
| `alignScheduleToReturnDay(schedule, returnDayStartMs)` | Ends the responder at 23:59 on the last day away. |
| `localMidnightMs(isoDate, offsetMinutesAt)` | Epoch ms of local midnight, with the offset looked up at that instant (DST-safe). |
| `parseUtcOffset(text)` | Reads `+01:00`/`Z` offsets from `Utilities.formatDate(..., 'XXX')`. |
| `computeBackToWorkDate(endDateTime)` | Return day from the local end time: same day before 12:00, else the next day. |
| `addCalendarDays(isoDate, days)` | Calendar-day math on `yyyy-MM-dd`, immune to daylight saving changes. |
| `formatBackToWorkDate(startDate, backToWorkDate)` | Writes the return date in words; names the weekday only up to 7 days after the start date. |
| `needsUpdate(current, schedule, toleranceMs)` | Decides whether Gmail's responder must be rewritten. |
| `phoneHref(phoneNumber)` | `tel:` link target: leading `+` and digits only. |
| `buildTemplateVariables(config, backToWorkDate)` | Maps config to template placeholders. |
| `renderTemplate(html, variables)` | Keeps or drops `{{#key}}` blocks, HTML-escapes values, rejects unknown placeholders. |

### What happens on `turnOnVacationResponder`
```mermaid
flowchart TD
    A[Trigger or manual run] --> B["Read Script Properties<br/>(Code.gs)"]
    B --> C["parseConfig<br/>(Domain.gs)"]
    C --> D["computeSchedule with Date.now(), computeBackToWorkDate,<br/>alignScheduleToReturnDay: end at 23:59 before the return day"]
    D --> E["Read current responder from Gmail<br/>(Code.gs)"]
    E --> F{"needsUpdate?"}
    F -- no --> G[Log and stop]
    F -- yes --> H["Format start date in script time zone<br/>(Code.gs)"]
    H --> I["formatBackToWorkDate: return day text"]
    I --> J["Load selected HTML template<br/>(Code.gs)"]
    J --> K["buildTemplateVariables + renderTemplate"]
    K --> L["Write responder to Gmail<br/>(Code.gs)"]
```

### Tests
| Suite | Covers |
|-------|--------|
| `test/schedule.test.js` | `computeSchedule`, `addCalendarDays`, `needsUpdate`, including both DST changes |
| `test/config.test.js` | `parseConfig`, `selectTemplate`: defaults and rejected values |
| `test/render.test.js` | `escapeHtml`, `renderTemplate`: escaping, `$` handling, blocks |
| `test/templates.test.js` | Both real templates render fully, use the same placeholders and stay within the design palette |
| `test/adapter.test.js` | `Code.gs` + `Domain.gs` together against fake Apps Script services |

Apps Script loads all `.gs` files into one shared scope, so `Code.gs` calls the `Domain.gs` functions directly; the guarded `module.exports` at the end of `Domain.gs` only exists for Node.

## Contributing & Credits
Pull requests welcome; conventions are in `AGENTS.md`.

### Credits
- [Jan van Unnik](https://jan.marketing/) for making this happen
- Our friends at [Kilo Code](https://github.com/Kilo-Org/kilocode) for their awesome coding assistant

## License
This project is licensed by [Marketing Engineers B.V.](https://marketingengineers.nl) under the CC BY-SA 4.0 License - see the [LICENSE](LICENSE) file for details.
