# سند طراحی معماری: Koder Desktop (macOS & Windows)

> [!NOTE]
> این سند خروجی تاییدشده‌ی جلسه‌ی طراحی (Brainstorming) برای ساخت اپلیکیشن دسکتاپ **Koder Desktop** روی موتور موجود `koder` (`foldrun / CloudAgent`، نسخهٔ قفل‌شده در `vendor/koder/package-lock.json`) است.

---

## ۱. خلاصه شناخت (Understanding Summary)

- **چه چیزی ساخته می‌شود:** اپلیکیشن دسکتاپ برندشده‌ی **Koder Desktop** با نصب‌کننده مستقل و رسمی برای **macOS** (`.dmg`) و **Windows** (`.exe` / `.msi`) روی موتور موجود `koder`.
- **چرا ساخته می‌شود:** تبدیل تجربه ترمینالی `koder` به یک تجربه گرافیکی مدرن، یکپارچه و کاربرپسند شبیه **Claude Desktop** برای چت، کدنویسی محلی، اتصال ابزارها و اتوماسیون.
- **مخاطب هدف:** کاربران بیرونی و تیم‌ها (محصول تجاری/قابل انتشار با برندینگ اختصاصی، لاگین ساده و آپدیت خودکار).
- **محدوده نسخه اول (MVP هیبریدی Local + Cloud):**
  - حالت **Chat** و حالت **Code** روی فولدرهای لوکال کاربر (شبیه Claude Code Desktop با نمایش زنده Diff و تایید تغییرات)
  - پشتیبانی کامل و بومی از زبان‌های **RTL** (فارسی/عربی) و متن ترکیبی دوجهته (BiDi)
  - مدیریت **Plugins / MCP Connectors** (شامل `stdio`، `SSE`، `Streamable HTTP` و OAuth از طریق `koder connect --mcp`)
  - مدیریت **Skills** (لوکال، کتابخانه کلود و ایمپورت از `.skill`/`.zip`/`claude:`/`codex:`)
  - مدیریت **Workflows (Flows)** و صندوق تاییدها (**Inbox / Approvals**)
  - **Scheduling یکپارچه:** هم زمان‌بندی **لوکال در System Tray** (حتی برای کارهای محلی روی سیستم کاربر) و هم زمان‌بندی **ابری** (`koder flow trigger --schedule`)
- **نصب و امنیت:** نصب تک‌کلیکی بدون پیش‌نیاز (باندل شدن `koder` داخل اپ)، مدل تایید کاربر پیش از تغییر فایل یا اجرای دستور (با حالت Auto-approve اختیاری)، و ذخیره امن توکن‌ها در Keychain / Windows Credential Manager.
- **محدودیت کلیدی:** هر وابستگی یا الهام اپن‌سورس باید لایسنس تجاری آزاد (**MIT / Apache-2.0**) داشته باشد و با استک **TypeScript / React** نگهداری‌پذیر باشد.
- **غیرهدف‌های صریح (Explicit Non-Goals):**
  - نساختن یک IDE کامل مثل VS Code یا Cursor (بدون ادیتور کد چندتبه سنگین و LSP)
  - نساختن بوم گرافیکی نودمحور پیچیده برای Workflow در نسخه ۱
  - بازنویسی نکردن هسته agent که همین الان در `koder` پیاده‌سازی شده است

---

## ۲. الزامات غیرعملکردی و فرض‌ها (Assumptions & NFRs)

| حوزه | الزام / فرض صریح |
| :--- | :--- |
| **عملکرد (Performance)** | شروع اپ زیر ۳ ثانیه؛ استریم لحظه‌ای پاسخ‌ها و tool callها از طریق `stream-json`؛ روان ماندن UI در سشن‌های هم‌زمان و diffهای بزرگ. |
| **مقیاس (Scale)** | مناسب کاربر منفرد تا تیم‌های کوچک/متوسط (ده‌ها گفتگو، چند Workspace محلی هم‌زمان و ده‌ها Skill/Connector/Flow)؛ ذخیره وضعیت محلی روی SQLite. |
| **امنیت و حریم خصوصی** | ایزوله‌سازی کامل Renderer (`contextIsolation`, `sandbox`)؛ اجرای لوکال داخل سندباکس `koder` همراه با Permission Gate؛ عدم ذخیره plaintext توکن‌ها؛ ارسال اسنپ‌شات کلود فقط با تایید کاربر. |
| **پایداری و دسترس‌پذیری** | بازیابی تمیز از کرش پردازش فرزند (`--continue`)؛ دسترسی آفلاین به تاریخچه SQLite؛ اجرای Scheduleهای کلود بدون نیاز به روشن بودن سیستم و اجرای Scheduleهای لوکال از طریق System Tray. |
| **نگهداری و مالکیت** | مخزن مستقل TypeScript/React متصل به قرارداد پایدار `koder` (`stream-json` + OpenAPI 3.1)؛ پایپ‌لاین CI/CD خودکار برای بیلد و امضای دیجیتال macOS و Windows. |
| **باندلینگ و سازگاری OS** | `koder` CLI همین الان روی macOS و Windows پشتیبانی می‌شود و اجازه باندل کردن پکیج `foldrun` داخل نصب‌کننده وجود دارد. |

---

## ۳. گزارش تصمیم‌ها (Decision Log)

| # | تصمیم گرفته شده | گزینه‌های بررسی‌شده | دلیل انتخاب |
| :---: | :--- | :--- | :--- |
| **D1** | ساخت اپ اختصاصی روی **Electron + React 19 + TypeScript + Tailwind v4 + shadcn/ui** | 1. فورک `lukilabs/craft-agents-oss` (Apache-2.0)<br>2. فورک `iOfficeAI/AionUi` (Apache-2.0)<br>3. ساخت روی Tauri 2 (Rust) + Node Sidecar<br>4. فورک `opcode`/`FORGE` (رد شد: AGPL-3.0) | `koder` خود یک پکیج Node.js است و Electron بدون نیاز به باندل جداگانه Node آن را اجرا می‌کند؛ رندرینگ RTL/فونت فارسی در Chromium روی مک و ویندوز یکسان است؛ بدهی فنی فورک و اصلاح RTL کدهای LTR حذف می‌شود و نگهداری برای تیم JS/TS ساده‌تر است. |
| **D2** | رابط کاربری ۶ماژوله شبیه **Claude Desktop** (Chat، Code، Connectors، Skills، Flows/Inbox، Schedules) با نمایش Stepper برای Flowها | 1. ساخت IDE کامل شبیه Cursor<br>2. بوم گرافیکی نودمحور برای Workflow<br>3. حذف Workflow/Schedule از v1 | حفظ تمرکز و سادگی UX (YAGNI)، پوشش کامل خواسته‌های کاربر در v1 و پرهیز از پیچیدگی بی‌مورد ادیتور کد و گراف نودمحور. |
| **D3** | پشتیبانی بومی **RTL و BiDi** از روز اول با Tailwind v4 Logical Properties | افزودن RTL در فاز بعدی با overrideهای CSS | جلوگیری از بازنویسی پرهزینه Layout در آینده و تضمین خوانایی بی‌نقص جملات فارسی حاوی کد/مسیر انگلیسی. |
| **D4** | پروتکل اتصال دوگانه: **`stream-json`** برای سشن‌های لوکال/کد + **کلاینت OpenAPI 3.1** برای عملیات کلود | 1. PTY scraping روی ترمینال خام<br>2. اجرای CLI برای همه درخواست‌های کلود | `stream-json` پایدار و ساختاریافته است و کلاینت OpenAPI سرعت UI را برای لیست Flows/Runs/Inbox بدون سربار spawn بالا می‌برد. |
| **D5** | زمان‌بندی هیبریدی در v1: **Local Cron (`croner` + SQLite + System Tray)** در کنار **Cloud Schedule** | تکیه صرف بر Scheduleهای ابری پلتفرم | الزام صریح کاربر برای اجرای وظایف زمان‌بندی‌شده محلی روی سیستم کاربر در حالت پس‌زمینه (System Tray). |
| **D6** | مدل امنیتی **Ask-by-default** با **Auto-approve اختیاری** + ذخیره توکن در **`safeStorage`** | Auto-approve سراسری یا ذخیره توکن در فایل کانفیگ | حفاظت از فایل‌سیستم کاربر در برابر تغییرات ناخواسته و رعایت استاندارد امنیتی محصول تجاری روی مک و ویندوز. |
| **D7** | باندل کردن نسخه قفل‌شده `koder` در `extraResources/koder` و انتشار هم‌زمان با **`electron-updater`** | نصب/آپدیت مستقل CLI توسط کاربر | نصب تک‌کلیکی واقعی بدون پیش‌نیاز و جلوگیری از ناهماهنگی نسخه بین UI و پروتکل `koder`. |

---

## ۴. طراحی نهایی (Final Design)

### ۴.۱ معماری کلان و توپولوژی پردازش‌ها

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (Sandboxed)"]
    UI["React 19 + Tailwind v4 (RTL/BiDi) + shadcn/ui"]
  end

  subgraph Main["Electron Main Process"]
    IPC["Typed IPC Bridge (Preload)"]
    SM["Session Manager"]
    API["Foldrun OpenAPI 3.1 Client"]
    SCH["Local Scheduler (croner) + System Tray"]
    STORE["SQLite (better-sqlite3)"]
    SEC["OS Keychain (safeStorage)"]
  end

  subgraph Engine["Bundled Runtime (extraResources/koder)"]
    KODER["koder CLI (ELECTRON_RUN_AS_NODE=1)"]
  end

  CLOUD["Foldrun / CloudAgent Platform"]

  UI <-->|Typed IPC| IPC
  IPC <--> SM
  IPC <--> API
  IPC <--> SCH
  SM <-->|"stdin/stdout (stream-json)"| KODER
  SM --> STORE
  SCH --> STORE
  SCH -->|"headless -p --local"| KODER
  API <-->|HTTPS + OAuth| CLOUD
  KODER -.->|"snapshot / cloud runs"| CLOUD
  SEC --> API
  SEC --> SM
```

- **عملیات روی Workspace در macOS و Windows:** کاربر هر فولدر دلخواه را با `Open Folder` اضافه و پین می‌کند. Main Process موتور `koder` را با `cwd` همان فولدر اجرا می‌کند (در macOS خارج از محدودیت Mac App Store Sandbox و با `.dmg` امضاشده؛ در Windows با نرمال‌سازی مسیر و شل). هر Workspace می‌تواند بین حالت **Local** و **Cloud** (ارسال snapshot و اعمال یک‌کلیکی Patch) جابه‌جا شود.

---

### ۴.۲ ماژول‌های رابط کاربری و طراحی RTL/BiDi

1. **Chat:** گفتگوی استریم با مدل‌ها و `koder assistant`، ضمیمه فایل، جستجوی تاریخچه و فراخوانی `@skill` / Connector.
2. **Code:** انتخاب Workspace، سوییچ `Local / Cloud`، انتخاب سطح مجوز (`Ask` / `Auto-approve`)، نمایش ساختاریافته `tool_call`ها و **Diff & Patch Drawer** برای تایید/رد تغییرات.
3. **Connectors / Plugins:** مدیریت MCP سرورها (`stdio`، `SSE`، `Streamable HTTP`) و اتصال OAuth (`koder connect --mcp`) با نمایش وضعیت اتصال و لیست ابزارها.
4. **Skills:** لیست اسکیل‌های لوکال و کتابخانه کلود، ویرایش `SKILL.md` و ایمپورت از `.skill`/`.zip` یا `claude:` / `codex:`.
5. **Workflows (Flows) & Inbox:** نمایش مرحله‌ای (Stepper) برای ساخت/ویرایش/اجرای Flowها، لاگ اجراها و صندوق تاییدها (Approvals).
6. **Schedules:** صفحه واحد با تب/برچسب `Local` و `Cloud`، ساخت زمان‌بندی با Cron یا فرم ساده، مشاهده تاریخچه اجرا و نوتیفیکیشن سیستم‌عامل.

**قواعد بومی RTL و BiDi:**
- استفاده ۱۰۰٪ از **Tailwind v4 Logical Properties** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`).
- سوییچ جهت سراسری (`dir="rtl"` برای فارسی/عربی، `dir="ltr"` برای انگلیسی) با جفت فونت استاندارد (`Vazirmatn` + `Inter` + فونت Monospace).
- پاراگراف‌های چت با `dir="auto"`؛ بلوک‌های کد، Diffها، مسیر فایل‌ها، خروجی ترمینال و Cronها همیشه `dir="ltr"`؛ کدهای inline در جملات فارسی ایزوله‌شده با `<bdi>` و `unicode-bidi: isolate`.

---

### ۴.۳ جریان داده و طرح ذخیره‌سازی محلی (SQLite)

```mermaid
sequenceDiagram
  participant U as User (React UI)
  participant M as Main Process
  participant K as Bundled koder (stream-json)
  participant DB as Local SQLite

  U->>M: sendMessage(sessionId, text)
  M->>DB: persist user turn
  M->>K: stdin: {"type":"user","text":"..."}
  loop Streaming Events
    K-->>M: stdout NDJSON (message / tool_call / tool_result)
    M-->>U: IPC stream event
  end
  K-->>M: stdout NDJSON (result / patch)
  M->>DB: persist assistant turn & metadata
  M-->>U: show Diff / Approval Drawer (if Ask mode)
```

**جداول کلیدی SQLite محلی (`better-sqlite3`):**
- `projects` (`id`, `name`, `local_path`, `cloud_project`, `default_mode`, `permission_policy`, `last_opened_at`)
- `sessions` (`id`, `project_id`, `mode` [`chat`|`code`], `title`, `koder_context_id`, `created_at`, `updated_at`)
- `messages` (`id`, `session_id`, `role`, `content_json`, `tool_events_json`, `created_at`)
- `local_schedules` (`id`, `name`, `project_id`, `prompt`, `cron_expr`, `timezone`, `permission_policy`, `missed_policy` [`skip`|`run_once`], `timeout_sec`, `enabled`, `next_run_at`)
- `schedule_runs` (`id`, `schedule_id`, `status`, `started_at`, `finished_at`, `summary`, `log_path`, `error_text`)

---

### ۴.۴ امنیت، مدیریت خطا و حالت‌های مرزی

- **سخت‌سازی Electron:** `contextIsolation: true`، `sandbox: true`، `nodeIntegration: false`، CSP سخت‌گیرانه و اعتبارسنجی پروتکل پیش از `shell.openExternal`.
- **Permission Gate:** پیش‌فرض `Ask` (بدون `--yes`) با تایید در Diff/Approval Drawer؛ حالت `Auto-approve` فقط با انتخاب صریح کاربر روی همان Workspace/Schedule درون سندباکس `koder` و سقف `--resources`.
- **رازها و اسکیل‌ها:** توکن‌ها فقط در `safeStorage` (تزریق صرفاً از طریق `env` به پردازش فرزند)؛ عبور اسکیل‌های ایمپورت‌شده از بررسی امنیتی بومی `koder import`.
- **مدیریت خطا:** مانیتورینگ خروج غیرعادی `koder` با حفظ تاریخچه و بازیابی `--continue`؛ مدیریت خودکار خطای `401` با بازکردن فلو لاگین و تکرار درخواست؛ حالت Offline خواندنی برای تاریخچه SQLite.
- **حالت‌های مرزی:**
  - **Sleep/Wake:** رویداد `powerMonitor.on('resume')` برای اعمال سیاست `skip` یا `run_once` روی Scheduleهای ازدست‌رفته (جلوگیری از اجرای انباشته).
  - **قفل هم‌زمانی Schedule:** جلوگیری از اجرای هم‌زمان دو نمونه از یک زمان‌بندی + سقف `timeout`.
  - **سازگاری Windows/macOS:** پشتیبانی از مسیرهای فارسی/فاصله‌دار (UTF-8 stdio)، نرمال‌سازی `CRLF/LF` در Diff و بستن کامل درخت پردازش‌ها (`taskkill /T /F` در ویندوز و process-group kill در مک) برای جلوگیری از پردازش‌های یتیم.

---

### ۴.۵ بسته‌بندی، آپدیت خودکار و استراتژی تست

- **باندلینگ:** قرارگیری نسخه پین‌شده `foldrun` در `extraResources/koder` (خارج از `.asar`) و اجرا با `ELECTRON_RUN_AS_NODE=1`.
- **نصب‌کننده‌ها (GitHub Actions):**
  - **macOS:** `.dmg` + `.zip` (`arm64` و `x64`) با **Apple Developer ID Code Signing + Notarization**.
  - **Windows:** نصب‌کننده **NSIS (`.exe`)** (نصب per-user) + `.msi` اختیاری با **Authenticode Code Signing**.
- **آپدیت خودکار:** `electron-updater` با دانلود پس‌زمینه و اعمال آپدیت فقط در زمان نبود اجرای فعال؛ نسخه `koder` همیشه همگام با نسخه اپ منتشر می‌شود.
- **تست ۴لایه:**
  1. **Unit (`Vitest`):** پارسر `stream-json`، منطق Cron/missed-run، ماشین وضعیت مجوزها و نرمال‌سازی مسیرها.
  2. **Integration:** Mock CLI `koder` برای تست استریم، کرش/بازیابی، SQLite و کلاینت OpenAPI.
  3. **E2E (`Playwright` برای Electron):** اجرای اپ واقعی روی macOS و Windows CI (فولدر، چت/کد، Diff، Local Schedule، خروج بدون orphan).
  4. **رگرسیون بصری RTL/BiDi:** تست اسنپ‌شات در هر دو جهت `dir="rtl"` و `dir="ltr"`.

---

## ۵. ریسک‌های کلیدی و راهکار کاهش (Key Risks)

| ریسک | اثر | راهکار کاهش |
| :--- | :--- | :--- |
| تغییرات ناسازگار در پروتکل `stream-json` یا OpenAPI در نسخه‌های آینده `koder` | اختلال در نمایش استریم یا پنل کلود | پین کردن نسخه `koder` در هر ریلیز + تست قرارداد (Contract Test) روی `stream-json` و OpenAPI schema در CI. |
| نیاز به گواهی امضای دیجیتال (Apple Developer ID و Windows EV/Authenticode) برای نصب بدون هشدار | نمایش هشدار Gatekeeper / SmartScreen برای کاربران بیرونی | آماده‌سازی گواهی‌های Signing پیش از انتشار عمومی (در نسخه داخلی/بتا می‌توان بدون آن تست کرد). |
| پردازش‌های یتیم MCP یا `koder` پس از Cancel یا بستن اپ روی Windows | مصرف رم و قفل شدن فایل‌های Workspace | ردیابی PID تمام پردازش‌های فرزند در Main Process و استفاده از `taskkill /T /F` روی Windows و `-pid` روی macOS در رویدادهای `before-quit` و Cancel. |
| پیچیدگی رفتار Diff/Patch در پروژه‌های بدون Git | ناتوانی در نمایش Diff استاندارد | در فولدرهای Git از `git diff` و در فولدرهای غیرGit از اسنپ‌شات موقت قبل/بعد ویرایش یا خروجی Patch خود `koder` استفاده می‌شود. |
