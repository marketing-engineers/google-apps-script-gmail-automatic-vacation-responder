# 📧 Scheduled 'Out of Office' messages for Gmail

This Google Apps Script can be used to automatically set your Gmail vacation responder. This is for example useful if you have a fixed day off, and would like schedule an automatic 'out of office' message.

## 📖 Table of Contents
- [About the Project](#about-the-project)
- [Features](#-features)
- [Prerequisites](#-prerequisites)
- [Setup & Installation](#-setup--installation)
- [Usage](#-usage)
- [Configuration](#️-configuration)
- [Architecture](#️-architecture)
- [For Developers](#-for-developers)
- [Contributing](#-contributing)
- [License](#-license)

---

## About the Project
This script was created to automate the process of enabling and disabling the Gmail vacation responder, which is particularly useful for recurring events like a fixed day off.

***

## ✨ Features
* Automates the configuration of the Gmail Vacation responder.
* Configured through Script Properties, so updating the code never overwrites your settings.
* Two HTML email templates: a branded one and an Outlook-friendly table layout.

***

## 📋 Prerequisites
Before you begin, ensure you have the following:
* A **Google Account** with **Gmail** access (personal Google account or licensed Google Workspace account)

***

## 🛠️ Setup & Installation
Below you'll find two installation procedures: one for [non-technical users](#for-non-technical-users-web-ui) and one for [developers](#for-developers-clasp).

### For Non-Technical Users (Web UI)
Follow these steps to set up the script in your Google Account using the web interface:

1.  **Create the Script File:**
    *   Go to [script.google.com](https://script.google.com/home) to create a standalone script.
    *   Click on **New project**.

2.  **Add the Code:**
    *   Delete any placeholder code in the `Code.gs` file.
    *   Copy the entire content of the `Code.gs` file from this repository and paste it into the script editor.
    *   Create a new script file by clicking the **+** icon next to **Files** and selecting **Script**. Name it `Domain` (the editor adds `.gs`) and paste the content of `Domain.gs` from this repository.
    *   Create a new HTML file by clicking the **+** icon next to **Files** and selecting **HTML**. Name the file `gmail-response` (the editor adds `.html`).
    *   Copy the content of the `gmail-response.html` file from this repository and paste it into the new file.
    *   Optional: repeat for `gmail-response-compatible.html` if you want the Outlook-friendly template.
    *   Click the **Save project** icon (💾).
    
3.  **Configure the Manifest File:**
    *   In the Apps Script editor, click the **Project Settings** icon (⚙️) on the left sidebar.
    *   Check the box for **Show "appsscript.json" manifest file in editor**.
    *   Return to the editor and click on the `appsscript.json` file.
    *   Copy the entire content of the `appsscript.json` file from this repository and paste it into the manifest file.
    *   Click the **Save project** icon (💾).

4.  **Add Your Settings:**
    *   Click the **Project Settings** icon (⚙️), scroll to **Script Properties** and click **Add script property**.
    *   Add the keys from the [Configuration](#️-configuration) section that you want to change. Keys you leave out use their defaults.

5.  **Authorize the Script:**
    *   The first time you run a function, Google will prompt you to authorize the script.
*   Select a function to run from the toolbar (e.g., `turnOnVacationResponder`).
*   Click **Run**.
*   Follow the on-screen prompts. You will see a "Google hasn't verified this app" warning. Click **Advanced**, then **Go to [Your Script Name] (unsafe)**.
*   Review the permissions and click **Allow**. This is necessary for the script to access your Google services.

### For Developers (clasp)
This project can be developed locally using `clasp`, the command-line tool for Google Apps Script.

#### Prerequisites
* [Node.js](https://nodejs.org/) (which includes `npm`)

#### Setup
1.  Clone this repository:
    ```bash
    git clone https://github.com/marketing-engineers/google-apps-script-gmail-automatic-vacation-responder.git
    ```
2.  Navigate to the project directory:
    ```bash
    cd google-apps-script-gmail-automatic-vacation-responder
    ```
3.  Initialize a `package.json` file:
    ```bash
    npm init -y
    ```
4.  Install `clasp` locally:
    ```bash
    npm install @google/clasp
    ```
5.  Log in to your Google account:
    ```bash
    npx clasp login
    ```
6.  Create a new Apps Script project:
    ```bash
    npx clasp create --title "Gmail Vacation Responder"
    ```
    This will create a `.clasp.json` file with the script ID.
7.  **Configure the Manifest File:**
    *   The previous step created a default `appsscript.json` file. Overwrite its contents with the contents of `appsscript.json.template`. This ensures the Gmail API is enabled.
    *   You can do this manually, or by running the following command:
        *   **Windows (Command Prompt):** `copy appsscript.json.template appsscript.json`
        *   **Windows (PowerShell):** `Copy-Item appsscript.json.template appsscript.json`
        *   **macOS/Linux:** `cp appsscript.json.template appsscript.json`
8.  **Push the Manifest to Google Apps Script:**
    *   Run the following command to push all the files to your Google Apps Script project:
        ```bash
        npx clasp push
        ```
    *   When prompted with `✔ Manifest file has been updated. Do you want to push and overwrite?`, confirm by typing `y` and pressing Enter.

9.  **Add Your Settings:** set your Script Properties in the Apps Script editor as described in the [Configuration](#️-configuration) section. `clasp push` does not touch them.

#### Running the Tests
The pure logic in `Domain.gs` and the templates are covered by Node's built-in test runner. No Google account is needed:
```bash
npm test
```

#### Pushing and Pulling Code
*   Push code to your Apps Script project:
    ```bash
    npx clasp push
    ```
*   Pull code from your Apps Script project:
    ```bash
    npx clasp pull
    ```

***

## 🚀 Usage
* **Manual Execution:**
    *   Select the function you want to run (`turnOnVacationResponder` or `turnOffVacationResponder`) from the dropdown menu in the toolbar.
    *   Click **Run**.
* **Automatic Execution:** If you want the script to run automatically, you can set up a trigger.
    * In the Apps Script editor, click the **Triggers** icon (⏰) on the left sidebar.
    * Click **+ Add Trigger** and configure it as needed (e.g., to run `turnOnVacationResponder` on a time-based schedule).
        * **Note:** When the script is run on a schedule, it will check the end date of the current vacation responder. If the responder is off, or its end time is more than one hour away from the newly calculated end time, the script updates it. A run within that hour leaves the responder untouched, so to apply changed settings right away, run `turnOffVacationResponder` and then `turnOnVacationResponder`.

The script will configure and activate your [Gmail Vacation responder](https://support.google.com/mail/answer/25922?hl=en&co=GENIE.Platform%3DDesktop).

***

## ⚙️ Configuration
The script reads its settings from **Script Properties** (Apps Script editor → **Project Settings** (⚙️) → **Script Properties**). Every key is optional: a missing or empty key uses its default. An invalid value, such as `DAYS_ACTIVE` = `3,5` or a logo URL starting with `http://`, stops the run with an error that names the key, so a typo never changes the email people receive.

| Key | Default | Accepted values |
|-----|---------|-----------------|
| `DAYS_ACTIVE` | `3.5` | Number of days from the run time until the responder ends, above 0 and at most 366. Use a dot for decimals. |
| `RESPONSE_SUBJECT` | `I'm currently out of office` | Any text. |
| `RESTRICT_TO_CONTACTS` | `true` | `true` or `false`. Only reply to people in your contacts. |
| `RESTRICT_TO_DOMAIN` | `false` | `true` or `false`. Only reply to people in your Workspace domain. |
| `TEMPLATE_NAME` | `gmail-response` | `gmail-response` or `gmail-response-compatible`. See [Template Files](#template-files). |
| `COMPANY_LOGO_URL` | empty | An `https://` URL of a PNG or JPG. Empty hides the logo. |
| `COMPANY_NAME` | `Your Company Name` | Any text. |
| `YOUR_NAME` | `Your Name` | Any text. |
| `PHONE_NUMBER` | empty | Any text. Empty hides the "for urgent matters" box. |
| `WEBSITE_URL` | empty | An `https://` URL the logo links to. Empty shows the logo without a link. |
| `CUSTOM_MESSAGE` | `I'm currently out of office with limited access to email.` | Any text. |
| `LOGO_MAX_WIDTH` | `200px` | A pixel width from 1 to 600, with or without `px`. |
| `LOGO_ALT_TEXT` | `Company Logo` | Any text, shown when the logo is blocked. |

**Upgrading from an older version?** Earlier versions kept these settings in a `CONFIG` object inside `Code.gs`. Copy your values into Script Properties *before* you replace the code, otherwise the next run sends the generic defaults (such as `Your Name`).

All text is HTML-escaped before it goes into the email, so characters like `&`, `<` or `$` show up exactly as typed. The same list, with examples, is in `.env.example` section 2.

### 📅 Timing Examples

The script calculates dates from **when it runs**, not when your vacation starts. Here are common scenarios:

| Scenario | Script Runs | DAYS_ACTIVE | Responder Ends | Return Date Shown |
|----------|-------------|-------------|----------------|-------------------|
| Friday only | Thu 6pm | 3 | Sun 6pm | Monday |
| Long weekend (Fri-Mon) | Thu 6pm | 3.5 | Mon 6am | Tuesday |
| Full week (Mon-Fri) | Fri 6pm | 5 | Wed 6pm | Thursday |

**Key Principle:** Set `DAYS_ACTIVE` to show your **first working day** as the return date. The return date is always the calendar day after the responder ends, in the script's time zone, also when the clocks change for daylight saving time.

### 🧮 How to Calculate DAYS_ACTIVE

**Step-by-step:**
1. **Identify when your script runs** (e.g., Thursday 6:30 PM)
2. **Identify when you return to work** (e.g., Monday)  
3. **Count days from script runtime to day before return** (Thu 6:30 PM → Sun 6:30 PM = 3 days)
4. **Set DAYS_ACTIVE to this value** (3)

**Visual Timeline Example:**
```
Thursday 6pm ←─── Script Runs
   ↓ (DAYS_ACTIVE: 3)
Sunday 6pm   ←─── Responder Ends  
Monday       ←─── Return Date Shown in Email
```

### 🔧 Common Configuration Issues

**Problem:** "My return date is wrong"
- **Solution:** Remember `DAYS_ACTIVE` starts counting from when the script runs, not when your vacation starts

**Problem:** "I'm getting auto-replies on my return day"  
- **Solution:** Reduce `DAYS_ACTIVE` by 0.5-1 day to ensure responder ends before work hours

**Problem:** "The timing seems off"
- **Solution:** Check your script's timezone in Google Apps Script settings

### 🎨 Logo Configuration Guide

#### Adding Your Company Logo

1. **Prepare Your Logo**
   - **Recommended formats**: PNG (preferred) or JPG (avoid SVG: Gmail and Outlook do not render it)
   - **Recommended size**: 200-400px wide, maintain aspect ratio
   - **File size**: Keep under 100KB for faster loading

2. **Host Your Logo Publicly**
   - Upload your logo to your company website (e.g., `https://example.com/assets/logo.png`)
   - Or use a CDN service like Cloudinary, Imgur, or AWS S3
   - Ensure the URL is publicly accessible (no authentication required)

3. **Configure the Logo URL**
   ```
   COMPANY_LOGO_URL = https://example.com/assets/logo.png
   ```

4. **Customize Logo Display**
   ```
   LOGO_MAX_WIDTH = 200px
   LOGO_ALT_TEXT  = Example Corp logo
   ```

#### Logo Best Practices

| Logo Type | Recommended Settings | Notes |
|-----------|---------------------|-------|
| **Wide Logo** | `LOGO_MAX_WIDTH` = `300px` | Good for horizontal company names |
| **Square Logo** | `LOGO_MAX_WIDTH` = `150px` | Perfect for icons or square designs |
| **Tall Logo** | `LOGO_MAX_WIDTH` = `120px` | For vertical or stacked designs |

#### Example Configurations
Each line is one Script Property (key = value). Keys that are not listed keep their defaults.

**Corporate Setup:**
```
COMPANY_LOGO_URL = https://example.com/logo.png
COMPANY_NAME     = Example Corp
YOUR_NAME        = Jane Doe
PHONE_NUMBER     = +1 555 010 0199
WEBSITE_URL      = https://example.com
```

**Minimal Setup (No Contact Info):**
```
COMPANY_LOGO_URL = https://example.com/logo.png
COMPANY_NAME     = Example Corp
YOUR_NAME        = Jane Doe
```

**No Logo Setup:**
```
COMPANY_NAME = Example Corp
YOUR_NAME    = Jane Doe
```

### 🔧 Troubleshooting Logo Issues

| Problem | Solution |
|---------|----------|
| **Logo not displaying** | Verify the URL is publicly accessible. Test by opening the URL in an incognito browser window. |
| **Logo too large** | Reduce `LOGO_MAX_WIDTH` (e.g., from `200px` to `150px`) |
| **Logo quality poor** | Use a higher resolution image or switch to PNG format |
| **Slow loading** | Optimize image file size or use a CDN |
| **Logo blocked by firewall** | Avoid IP addresses in the URL (only `https://` URLs are accepted) |

### 🎯 Template Customization Options

#### Custom Out-of-Office Messages
Example values for `CUSTOM_MESSAGE`:
- Professional: `I'm attending a business conference with limited email access.`
- Vacation: `I'm currently on vacation and will have limited access to email.`
- Personal: `I'm temporarily away from the office and will respond when I return.`

#### Contact Information Display
- Leave `PHONE_NUMBER` unset or empty to remove the "for urgent matters" box from the email
- Leave `WEBSITE_URL` unset or empty to show the logo without a link
- Use international phone number format for `PHONE_NUMBER`

### 🚀 Advanced Features

#### Dynamic Template System
The new template system supports:
- **Conditional display**: Sections for the logo, logo link and phone number are left out of the email when not configured (also in Outlook, which ignores CSS hiding)
- **Responsive design**: Looks professional on desktop and mobile email clients
- **Accessibility**: Proper alt text and semantic HTML structure
- **Email compatibility**: Inline CSS for maximum email client support

#### Template Files
Pick a template with the `TEMPLATE_NAME` Script Property:
- `gmail-response.html` (default): the branded template. It loads the Poppins web font from Google Fonts and falls back to system fonts where the font is blocked.
- `gmail-response-compatible.html`: a table-based variant with Arial/Helvetica fonts and no external resources, aimed at clients with limited CSS support such as Outlook desktop. It sets the logo width from `LOGO_MAX_WIDTH` as an HTML attribute, which Outlook needs.

Placeholders look like `{{companyName}}`. A block between `{{#phoneNumber}}` and `{{/phoneNumber}}` is only included when that value is set. Both templates must use the same placeholders; `npm test` checks this.

#### Email Client Testing
The template has been optimized for:
- Gmail (web, iOS, Android)
- Outlook (web, desktop, mobile)
- Apple Mail
- Thunderbird
- Yahoo Mail

### 📱 Mobile Optimization
The template automatically adapts to mobile devices with:
- Responsive table layout
- Readable font sizes
- Touch-friendly spacing
- Optimized logo sizing

### 🔐 Security Considerations
- Logo and website URLs must use HTTPS; other values are rejected
- All configured text is HTML-escaped before it is placed in the email
- No JavaScript or external scripts (email clients block these)
- All styling is inline for maximum compatibility
- No tracking pixels; the only external resources are your logo URL and, in `gmail-response.html`, the Google Fonts stylesheet

***

## 🏗️ Architecture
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
| `addCalendarDays(isoDate, days)` | Calendar-day math on `yyyy-MM-dd`, immune to daylight saving changes. |
| `needsUpdate(current, schedule, toleranceMs)` | Decides whether Gmail's responder must be rewritten. |
| `buildTemplateVariables(config, backToWorkDate)` | Maps config to template placeholders. |
| `renderTemplate(html, variables)` | Keeps or drops `{{#key}}` blocks, HTML-escapes values, rejects unknown placeholders. |

### What happens on `turnOnVacationResponder`
```mermaid
flowchart TD
    A[Trigger or manual run] --> B["Read Script Properties<br/>(Code.gs)"]
    B --> C["parseConfig<br/>(Domain.gs)"]
    C --> D["computeSchedule with Date.now()"]
    D --> E["Read current responder from Gmail<br/>(Code.gs)"]
    E --> F{"needsUpdate?"}
    F -- no --> G[Log and stop]
    F -- yes --> H["Format end date in script time zone<br/>(Code.gs)"]
    H --> I["addCalendarDays: return day"]
    I --> J["Load selected HTML template<br/>(Code.gs)"]
    J --> K["buildTemplateVariables + renderTemplate"]
    K --> L["Write responder to Gmail<br/>(Code.gs)"]
```

Errors (such as an invalid setting) are logged and rethrown, so a failing trigger shows up in Google's failure notifications.

### Tests
| Suite | Covers |
|-------|--------|
| `test/schedule.test.js` | `computeSchedule`, `addCalendarDays`, `needsUpdate`, including both DST changes |
| `test/config.test.js` | `parseConfig`, `selectTemplate`: defaults and rejected values |
| `test/render.test.js` | `escapeHtml`, `renderTemplate`: escaping, `$` handling, blocks |
| `test/templates.test.js` | Both real templates render fully and use the same placeholders |
| `test/adapter.test.js` | `Code.gs` + `Domain.gs` together against fake Apps Script services |

Run them with `npm test`. Apps Script loads all `.gs` files into one shared scope, so `Code.gs` calls the `Domain.gs` functions directly; the guarded `module.exports` at the end of `Domain.gs` only exists for Node.

***

## 💡 Tips for Success

1. **Test Your Configuration**: Use the manual execution feature to test your setup before enabling triggers
2. **Logo Optimization**: Compress your logo images for faster loading
3. **Professional Tone**: Keep messages concise and professional
4. **Regular Updates**: Update contact information when it changes
5. **Backup Configuration**: Keep a copy of your Script Properties in a separate document

***

## 🤝 Contributing & Credits
Contributions are welcome! Please feel free to submit a pull request.

### 🙏 Credits
- [Jan van Unnik](https://jan.marketing/) for making this happen
- Our friends at [Kilo Code](https://github.com/Kilo-Org/kilocode) for their awesome coding assistant

## 📜 License
This project is licensed by [Marketing Engineers B.V.](https://marketingengineers.nl) under the CC BY-SA 4.0 License - see the [LICENSE](LICENSE) file for details.
