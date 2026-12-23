import type { AppLocale, AppModule } from '@shared/types';

export interface TranslationDict {
  appName: string;
  tagline: string;
  directionLabel: string;
  switchLanguage: string;
  modules: Record<AppModule, string>;
  moduleDescriptions: Record<AppModule, string>;
  common: {
    local: string;
    cloud: string;
    ask: string;
    autoApprove: string;
    connected: string;
    offline: string;
    signIn: string;
    signOut: string;
    openFolder: string;
    newSession: string;
    searchPlaceholder: string;
    send: string;
    cancel: string;
    save: string;
    delete: string;
    edit: string;
    close: string;
    approve: string;
    reject: string;
    runNow: string;
    enable: string;
    enabled: string;
    disabled: string;
    noWorkspace: string;
    selectWorkspace: string;
    assistantMode: string;
    inspectDiff: string;
    confirm: string;
    loading: string;
    refresh: string;
    copy: string;
    copied: string;
  };
  chat: {
    emptyTitle: string;
    emptySubtitle: string;
    inputPlaceholder: string;
    attachFile: string;
    insertSkill: string;
    crashedBanner: string;
    resumeSession: string;
    sessionsTitle: string;
    toolsSummary: string;
    toolsRunning: string;
    toolsRunningLabel: string;
    toolsFailed: string;
    showTools: string;
    hideTools: string;
  };
  code: {
    headerTitle: string;
    tabTerminal: string;
    sendToTerminal: string;
    explorer: string;
    explorerRefresh: string;
    explorerUp: string;
    explorerChoose: string;
    explorerHome: string;
    explorerNoTarget: string;
    explorerEmptyFolder: string;
    explorerBinary: string;
    explorerTruncatedFile: string;
    explorerTruncatedList: string;
    resizeTerminal: string;
    terminalEnded: string;
    terminalRestart: string;
    permissionAskDesc: string;
    permissionAutoDesc: string;
    outsideSandboxLabel: string;
    outsideSandboxDesc: string;
    autoApproveWarningTitle: string;
    autoApproveWarningBody: string;
    cloudSwitchTitle: string;
    cloudSwitchBody: string;
    resourceLimit: string;
    diffDrawerTitle: string;
    noPendingDiffs: string;
    approveAndApply: string;
    rejectAndRevert: string;
    gitMode: string;
    snapshotMode: string;
    runCheck: string;
  };
  connectors: {
    title: string;
    localMcpTitle: string;
    cloudConnectionsTitle: string;
    addConnector: string;
    oauthConnect: string;
    transport: string;
    target: string;
    argsLabel: string;
    envKeysLabel: string;
    noConnectors: string;
  };
  skills: {
    title: string;
    localSkills: string;
    cloudLibrary: string;
    importSkill: string;
    importHint: string;
    dryRunButton: string;
    installButton: string;
    editSkill: string;
    findingsTitle: string;
    noSkills: string;
  };
  flows: {
    title: string;
    flowsTab: string;
    runsTab: string;
    inboxTab: string;
    newFlow: string;
    pattern: string;
    runFlow: string;
    testRun: string;
    stepperTitle: string;
    addStep: string;
    inboxEmpty: string;
    answerPrompt: string;
  };
  schedules: {
    title: string;
    allTab: string;
    localTab: string;
    cloudTab: string;
    newSchedule: string;
    scheduleName: string;
    cronExpression: string;
    simpleMode: string;
    rawCronMode: string;
    nextRuns: string;
    missedPolicy: string;
    missedSkip: string;
    missedRunOnce: string;
    timeoutSec: string;
    triggerCloud: string;
    runHistory: string;
    viewLog: string;
    noSchedules: string;
  };
  status: {
    running: string;
    waiting: string;
    idle: string;
    chats: string;
    nothingRunning: string;
    needsApproval: string;
    budget: string;
    budgetHint: string;
    budgetNear: string;
    budgetOver: string;
  };
  runs: {
    title: string;
    details: string;
    live: string;
    trail: string;
    output: string;
    noOutput: string;
    turns: string;
  };
  files: {
    title: string;
    hint: string;
    noProject: string;
    projectRoot: string;
    empty: string;
    pick: string;
    unsaved: string;
    notEditable: string;
    newFile: string;
    newHint: string;
    create: string;
    discard: string;
    deleteTitle: string;
    deleteBody: string;
  };
  gallery: {
    title: string;
    hint: string;
    signInFirst: string;
    search: string;
    all: string;
    skills: string;
    tools: string;
    scripts: string;
    install: string;
    reinstall: string;
    inProject: string;
    accountCopy: string;
    upgrade: string;
    upgraded: string;
    installed: string;
    exists: string;
    invalid: string;
    noProject: string;
    noProjectHint: string;
    none: string;
    reinstallTitle: string;
    reinstallBody: string;
    upgradeTitle: string;
    upgradeBody: string;
  };
  agents: {
    title: string;
    hint: string;
    list: string;
    none: string;
    pick: string;
    needsFix: string;
    validate: string;
    checkOk: string;
    checkFailed: string;
    newAgent: string;
    newHint: string;
    discard: string;
  };
  evals: {
    title: string;
    hint: string;
    list: string;
    none: string;
    pick: string;
    cases: string;
    checks: string;
    edit: string;
    run: string;
    latest: string;
    passed: string;
    failed: string;
    couldNotRun: string;
    notRunnable: string;
    newEval: string;
    agentPlaceholder: string;
    confirmTitle: string;
    confirmBody: string;
  };
  deploy: {
    title: string;
    hint: string;
    target: string;
    targetHint: string;
    status: string;
    preview: string;
    deploy: string;
    history: string;
    previewFirst: string;
    ok: string;
    failed: string;
    confirmTitle: string;
    confirmBody: string;
    typeName: string;
    allowDelete: string;
    restoreFrom: string;
    restoreTitle: string;
    restoreHint: string;
    restore: string;
  };
  vault: {
    title: string;
    hint: string;
    project: string;
    account: string;
    projectHint: string;
    accountHint: string;
    add: string;
    addHint: string;
    valuePlaceholder: string;
    none: string;
    neverShown: string;
    remove: string;
    removeTitle: string;
    removeBody: string;
  };
  team: {
    title: string;
    hint: string;
    members: string;
    pending: string;
    invite: string;
    none: string;
    owner: string;
    role: string;
    roles: Record<'viewer' | 'editor' | 'admin', string>;
    roleHelp: Record<'viewer' | 'editor' | 'admin', string>;
    allProjects: string;
    anyoneWithLink: string;
    revoke: string;
    remove: string;
    removeTitle: string;
    removeBody: string;
    projectsPlaceholder: string;
    sendMail: string;
    sentMail: string;
    notSent: string;
    linkOnce: string;
    copy: string;
    done: string;
    note: string;
  };
  palette: {
    title: string;
    placeholder: string;
    none: string;
    actions: string;
    pages: string;
    chats: string;
    projects: string;
    newChat: string;
    exportChat: string;
    goChat: string;
    goCode: string;
  };
  models: {
    title: string;
    hint: string;
    signInFirst: string;
    current: string;
    sourceFoldrun: string;
    sourceOwn: string;
    notChosen: string;
    keySaved: string;
    foldrunTitle: string;
    foldrunHint: string;
    ownTitle: string;
    ownHint: string;
    byokOff: string;
    keyStorage: string;
    saveAndUse: string;
    switchToOwn: string;
    removeKey: string;
    showPrices: string;
    perChatHint: string;
    confirmTitle: string;
    confirmBody: string;
    availableTitle: string;
    availableHint: string;
    availableEmpty: string;
  };
  settings: {
    title: string;
    models: string;
    files: string;
    agents: string;
    evals: string;
    deploy: string;
    vault: string;
    team: string;
    gallery: string;
    back: string;
    general: string;
    chat: string;
    projects: string;
    connectors: string;
    skills: string;
    account: string;
    appearance: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    language: string;
    languageHint: string;
    defaultAssistant: string;
    defaultAssistantHint: string;
    permissionTitle: string;
    permissionHint: string;
    projectsHint: string;
    noProjects: string;
    newProject: string;
    accountHint: string;
    about: string;
  };
  resources: {
    title: string;
    hint: string;
    defaultProfile: string;
    useDefault: string;
    custom: string;
    memory: string;
    apply: string;
    invalid: string;
    myProfiles: string;
    noProfiles: string;
    profileName: string;
    add: string;
    specHint: string;
    light: string;
    balanced: string;
    most: string;
    off: string;
  };
  sidebar: {
    newChat: string;
    recents: string;
    noChats: string;
    automation: string;
    settings: string;
    searchChats: string;
    rename: string;
    editProject: string;
    projects: string;
    noProjects: string;
    noSessions: string;
    noProjectGroup: string;
    addProject: string;
    newProject: string;
    newSessionIn: string;
    searchSessions: string;
    openFolder: string;
    removeProject: string;
    removeProjectTitle: string;
    removeProjectBody: string;
    deleteChatTitle: string;
    deleteChatBody: string;
    keep: string;
    mainSection: string;
    settingsSection: string;
    collapse: string;
    expand: string;
    more: string;
    workspaceMenu: string;
  };
  composer: {
    plusMenu: string;
    assistantShort: string;
    modelPicker: string;
    modelLabel: string;
    effortLabel: string;
    effortDefault: string;
    modelNote: string;
    modelAfterFirst: string;
    noSkills: string;
    addSkill: string;
    plusConnectors: string;
    plusSkills: string;
    plusGallery: string;
    plusFiles: string;
    context: string;
    contextHint: string;
    chatSettings: string;
    projectSettings: string;
    project: string;
    noProject: string;
    slashHint: string;
    noCommands: string;
    skill: string;
    command: string;
    manageProject: string;
    runMode: string;
    permission: string;
    resources: string;
  };
  auth: {
    title: string;
    serverUrl: string;
    apiKeyTab: string;
    browserLoginTab: string;
    apiKeyLabel: string;
    startBrowserLogin: string;
    waitingApproval: string;
    deviceCodeLabel: string;
    openVerifyUrl: string;
  };
}

export const TRANSLATIONS: Record<AppLocale, TranslationDict> = {
  fa: {
    appName: 'Koder Desktop',
    tagline: 'دستیار کدنویسی بومی روی موتور koder',
    directionLabel: 'RTL (فارسی)',
    switchLanguage: 'EN / فارسی',
    modules: {
      chat: 'گفتگو (Chat)',
      code: 'کدنویسی (Code)',
      connectors: 'اتصال‌ها و MCP',
      skills: 'مهارت‌ها (Skills)',
      flows: 'فلوها و صندوق تایید',
      schedules: 'زمان‌بندی‌ها',
    },
    moduleDescriptions: {
      chat: 'گفتگوی جریانی با تاریخچه آفلاین، ضمیمه فایل و دستورهای /skill',
      code: 'کار روی فولدر محلی یا ابری همراه با نمایش زنده Diff و دروازه مجوز Ask',
      connectors: 'مدیریت سرورهای MCP (stdio / SSE / Streamable HTTP) و اتصال OAuth',
      skills: 'مدیریت و ویرایش SKILL.md، کتابخانه ابری و ایمپورت امن بسته‌های مهارت',
      flows: 'ساخت و اجرای مرحله‌ای Flowها (Stepper) و مدیریت صندوق تاییدها',
      schedules: 'زمان‌بندی هیبریدی لوکال (System Tray با croner) و ابری (Foldrun Cloud)',
    },
    common: {
      local: 'لوکال',
      cloud: 'ابری (Cloud)',
      ask: 'تایید دستی (Ask)',
      autoApprove: 'تایید خودکار',
      connected: 'متصل',
      offline: 'آفلاین',
      signIn: 'اتصال حساب Foldrun',
      signOut: 'خروج از حساب',
      openFolder: 'باز کردن فولدر',
      newSession: 'سشن جدید',
      searchPlaceholder: 'جستجو در سشن‌ها...',
      send: 'ارسال',
      cancel: 'توقف / لغو',
      save: 'ذخیره',
      delete: 'حذف',
      edit: 'ویرایش',
      close: 'بستن',
      approve: 'تایید',
      reject: 'رد',
      runNow: 'اجرای فوری',
      enable: 'فعال‌سازی',
      enabled: 'فعال',
      disabled: 'غیرفعال',
      noWorkspace: 'فولدری انتخاب نشده',
      selectWorkspace: 'انتخاب Workspace',
      assistantMode: 'حالت koder assistant',
      inspectDiff: 'بررسی تغییرات (Diff)',
      confirm: 'تایید و ادامه',
      loading: 'در حال بارگذاری...',
      refresh: 'بروزرسانی',
      copy: 'کپی',
      copied: 'کپی شد',
    },
    chat: {
      emptyTitle: 'گفتگوی جدید را آغاز کنید',
      emptySubtitle: 'پیام خود را به فارسی یا انگلیسی بنویسید؛ بلوک‌های کد و مسیرها به‌صورت خودکار LTR نمایش داده می‌شوند.',
      inputPlaceholder: 'پیام خود را بنویسید... (برای مهارت‌ها و دستورها \u2066/\u2069 بزنید)',
      attachFile: 'ضمیمه فایل',
      insertSkill: 'افزودن \u2066/skill\u2069',
      crashedBanner: 'پردازش قبلی koder به‌طور غیرمنتظره متوقف شد. تاریخچه محفوظ است.',
      resumeSession: 'ادامه سشن (--continue)',
      sessionsTitle: 'تاریخچه گفتگوها',
      toolsSummary: '{n} ابزار اجرا شد',
      toolsRunning: '{n} ابزار در حال اجرا',
      toolsRunningLabel: 'در حال اجرا: {tool}',
      toolsFailed: '{n} خطا',
      showTools: 'نمایش ابزارها',
      hideTools: 'پنهان کردن ابزارها',
    },
    code: {
      headerTitle: 'محیط کدنویسی محلی / ابری',
      tabTerminal: 'ترمینال',
      sendToTerminal: 'ارسال به ترمینال',
      explorer: 'فایل‌ها',
      explorerRefresh: 'بازخوانی',
      explorerUp: 'یک پوشه بالاتر',
      explorerChoose: 'انتخاب پوشه‌ی دیگر…',
      explorerHome: 'بازگشت به پوشه‌ی پروژه',
      explorerNoTarget: 'یک پروژه یا گفتگو را باز کنید تا فایل‌هایش اینجا دیده شود.',
      explorerEmptyFolder: 'پوشه خالی است',
      explorerBinary: 'فایل غیرمتنی ({size}) — پیش‌نمایش ندارد.',
      explorerTruncatedFile: 'فقط ابتدای فایل نشان داده شد.',
      explorerTruncatedList: 'فقط بخشی از فایل‌های این پوشه نشان داده شد.',
      resizeTerminal: 'تغییر اندازه ترمینال (دوبار کلیک: اندازه پیش‌فرض)',
      terminalEnded: 'نشست ترمینال پایان یافت.',
      terminalRestart: 'شروع دوباره',
      permissionAskDesc: 'پیش از اعمال تغییرات یا اجرای دستور، تایید شما گرفته می‌شود.',
      permissionAutoDesc: 'هشدار: تغییرات بدون پرسش اعمال می‌شوند (--yes).',
      outsideSandboxLabel: 'اجرای دستور بیرون از سندباکس در چت',
      outsideSandboxDesc:
        'دستورهایی که سندباکس koder نمی‌پذیرد، مثل ssh یا دسترسی به شبکهٔ محلی، در چت به‌جای شما بیرون از سندباکس اجرا می‌شوند. هر دستور در فهرست ابزارهای همان نوبت دیده می‌شود.',
      autoApproveWarningTitle: 'فعال‌سازی حالت Auto-approve؟',
      autoApproveWarningBody: 'در این حالت koder با پرچم --yes اجرا می‌شود و فایل‌های داخل این Workspace را بدون پرسش تغییر می‌دهد. آیا مطمئن هستید؟',
      cloudSwitchTitle: 'ارسال Workspace به Cloud Sandbox؟',
      cloudSwitchBody: 'با جابه‌جایی به حالت Cloud، اسنپ‌شات کد این فولدر با تایید شما به پلتفرم Foldrun ارسال می‌شود.',
      resourceLimit: 'سقف منابع',
      diffDrawerTitle: 'بررسی و تایید تغییرات (Diff & Patch)',
      noPendingDiffs: 'تغییری در انتظار تایید نیست.',
      approveAndApply: 'تایید و اعمال تغییرات',
      rejectAndRevert: 'رد و بازگردانی',
      gitMode: 'Git Diff',
      snapshotMode: 'اسنپ‌شات بدون Git',
      runCheck: 'بررسی امنیتی (koder check)',
    },
    connectors: {
      title: 'مدیریت اتصال‌ها و سرورهای MCP',
      localMcpTitle: 'سرورهای MCP محلی',
      cloudConnectionsTitle: 'اتصال‌های ثبت‌شده در فضای ابری',
      addConnector: 'افزودن سرور MCP',
      oauthConnect: 'اتصال OAuth با koder connect',
      transport: 'پروتکل انتقال',
      target: 'مسیر دستور یا آدرس URL',
      argsLabel: 'آرگومان‌ها (با فاصله)',
      envKeysLabel: 'نام متغیرهای محیطی (بدون مقدار محرمانه)',
      noConnectors: 'هنوز سرور MCP محلی ثبت نشده است.',
    },
    skills: {
      title: 'مهارت‌ها (Skills)',
      localSkills: 'مهارت‌های Workspace محلی',
      cloudLibrary: 'کتابخانه و گالری ابری',
      importSkill: 'ایمپورت مهارت (.skill / .zip / claude: / codex:)',
      importHint: 'پیش از نصب، بررسی امنیتی koder import --dry-run اجرا می‌شود.',
      dryRunButton: 'پیش‌نمایش و بررسی امنیتی',
      installButton: 'نصب نهایی مهارت',
      editSkill: 'ویرایش SKILL.md',
      findingsTitle: 'نتایج بررسی امنیتی ایمپورت',
      noSkills: 'مهارتی یافت نشد.',
    },
    flows: {
      title: 'Workflows (Stepper) و صندوق تاییدها',
      flowsTab: 'فلوها (Stepper)',
      runsTab: 'تاریخچه اجراها',
      inboxTab: 'صندوق تاییدها (Inbox)',
      newFlow: 'ایجاد Flow جدید',
      pattern: 'الگو (Pattern)',
      runFlow: 'اجرای Flow',
      testRun: 'اجرای آزمایشی',
      stepperTitle: 'گام‌های ترتیبی Flow',
      addStep: 'افزودن گام',
      inboxEmpty: 'موردی در انتظار تایید یا پاسخ شما نیست.',
      answerPrompt: 'پاسخ خود را وارد کنید...',
    },
    schedules: {
      title: 'زمان‌بندی یکپارچه (Local Tray + Cloud)',
      allTab: 'همه',
      localTab: 'لوکال (System Tray)',
      cloudTab: 'ابری (Foldrun Cloud)',
      newSchedule: 'ایجاد زمان‌بندی محلی',
      scheduleName: 'نام زمان‌بندی',
      cronExpression: 'عبارت Cron (همیشه LTR)',
      simpleMode: 'سازنده ساده',
      rawCronMode: 'عبارت Cron',
      nextRuns: '۳ زمان اجرای بعدی',
      missedPolicy: 'سیاست اجراهای ازدست‌رفته (Sleep/Wake)',
      missedSkip: 'رد کردن (Skip - پیش‌فرض)',
      missedRunOnce: 'اجرای یک‌بار پس از بیداری (Run Once)',
      timeoutSec: 'سقف زمان اجرا (ثانیه)',
      triggerCloud: 'اجرای نوبت زمان‌بندی ابری اکنون',
      runHistory: 'تاریخچه اجراها',
      viewLog: 'مشاهده لاگ',
      noSchedules: 'زمان‌بندی محلی ثبت نشده است.',
    },
    status: {
      running: '{n} در حال اجرا',
      waiting: '{n} منتظر تایید',
      idle: 'آماده',
      chats: 'گفتگوهای فعال',
      nothingRunning: 'اکنون چیزی در حال اجرا نیست.',
      needsApproval: 'منتظر تایید شما',
      budget: 'سقف هزینه (دلار)',
      budgetHint: 'برای همین نشست برنامه؛ با ۰ برداشته می‌شود. نزدیک ۸۰٪ هشدار می‌دهد.',
      budgetNear: 'هزینه {cost} از سقف {budget} نزدیک است.',
      budgetOver: 'هزینه {cost} از سقف {budget} گذشت.',
    },
    runs: {
      title: 'جزئیات اجرا',
      details: 'جزئیات',
      live: 'زنده',
      trail: 'ردپای ابزارها',
      output: 'خروجی',
      noOutput: 'هنوز خروجی‌ای نیست.',
      turns: 'نوبت',
    },
    files: {
      title: 'فایل‌های پروژه',
      hint: 'دانش، حافظه، وضعیت و فضای ذخیره‌ی پروژه و فایل AGENTS.md؛ بخوانید و ویرایش کنید.',
      noProject: 'ابتدا یک پروژه را انتخاب کنید.',
      projectRoot: 'ریشه‌ی پروژه',
      empty: 'خالی',
      pick: 'یک فایل را انتخاب کنید.',
      unsaved: 'ذخیره‌نشده',
      notEditable: 'این فایل متنی نیست یا بزرگ است؛ اینجا قابل ویرایش نیست.',
      newFile: 'فایل جدید',
      newHint: 'مسیر نسبی، مثلاً knowledge/notes.md (فقط knowledge، memory، state یا storage).',
      create: 'ایجاد',
      discard: 'تغییرات ذخیره‌نشده از بین می‌رود. ادامه می‌دهید؟',
      deleteTitle: 'حذف فایل؟',
      deleteBody: 'این فایل برای همیشه حذف می‌شود:',
    },
    gallery: {
      title: 'گالری کتابخانه',
      hint: 'مهارت‌ها و ابزارهای آماده‌ی پلتفرم. نصب یک مهارت آن را در پوشه‌ی skills پروژه می‌گذارد و با / در گفتگو در دسترس می‌شود.',
      signInFirst: 'برای دیدن گالری، ابتدا وارد حساب Foldrun شوید.',
      search: 'جستجو در گالری',
      all: 'همه',
      skills: 'مهارت‌ها',
      tools: 'ابزارها',
      scripts: 'اسکریپت‌ها',
      install: 'نصب در پروژه',
      reinstall: 'نصب دوباره',
      inProject: 'در پروژه نصب است',
      accountCopy: 'نسخه‌ی حساب',
      upgrade: 'ارتقای نسخه‌ی حساب',
      upgraded: 'نسخه‌ی حساب ارتقا یافت.',
      installed: 'مهارت {name} نصب شد؛ با /{name} در گفتگو استفاده کنید.',
      exists: 'این مهارت از قبل در پروژه هست؛ برای جایگزینی «نصب دوباره» را بزنید.',
      invalid: 'فایل‌های این مهارت معتبر نیستند و نصب نشد.',
      noProject: 'پوشه‌ی پروژه پیدا نشد.',
      noProjectHint: 'برای نصب، ابتدا یک پروژه را انتخاب کنید.',
      none: 'موردی پیدا نشد.',
      reinstallTitle: 'جایگزینی مهارت نصب‌شده؟',
      reinstallBody: 'فایل‌های این مهارت در پوشه‌ی skills پروژه بازنویسی می‌شوند:',
      upgradeTitle: 'ارتقای نسخه‌ی حساب؟',
      upgradeBody: 'نسخه‌ی حساب شما در پلتفرم با نسخه‌ی فعلی گالری جایگزین می‌شود (نسخه‌ی قبلی یک بازنگری عقب می‌ماند):',
    },
    agents: {
      title: 'عامل‌ها',
      hint: 'فایل agent.md هر عامل را ببینید و ویرایش کنید؛ پس از هر ذخیره، koder check اجرا می‌شود.',
      list: 'عامل‌های پروژه',
      none: 'هنوز عاملی نیست. با + یکی بسازید.',
      pick: 'یک عامل را انتخاب کنید.',
      needsFix: 'نیاز به اصلاح: فرانت‌مَتر یا نام',
      validate: 'اعتبارسنجی',
      checkOk: 'koder check: بدون خطا',
      checkFailed: 'koder check: مشکل پیدا شد',
      newAgent: 'عامل جدید',
      newHint: 'نام با حروف کوچک انگلیسی، عدد و خط تیره؛ پوشه‌ی agents/<نام> ساخته می‌شود.',
      discard: 'تغییرات ذخیره‌نشده از بین می‌رود. ادامه می‌دهید؟',
    },
    evals: {
      title: 'ارزیابی‌ها (Evals)',
      hint: 'موردهای آزمون هر عامل را ببینید، اجرا کنید و قبول یا رد شدن هر مورد را ببینید.',
      list: 'ارزیابی‌های پروژه',
      none: 'هنوز ارزیابی‌ای نیست. با + یکی بسازید.',
      pick: 'یک ارزیابی را انتخاب کنید.',
      cases: 'مورد',
      checks: 'بررسی',
      edit: 'ویرایش فایل',
      run: 'اجرا',
      latest: 'آخرین نتیجه',
      passed: 'همه قبول شدند',
      failed: 'مورد ردشده دارد',
      couldNotRun: 'اجرا نشد',
      notRunnable: 'این فایل موردی برای اجرا ندارد (ارزیاب اجراهای زنده یا ورودی‌های ذخیره‌شده).',
      newEval: 'ارزیابی جدید',
      agentPlaceholder: 'نام عامل',
      confirmTitle: 'اجرای ارزیابی؟',
      confirmBody: 'اجرا مدل را صدا می‌زند و از اعتبار یا کلید شما هزینه می‌کند. ادامه می‌دهید؟',
    },
    deploy: {
      title: 'استقرار و نسخه‌ها',
      hint: 'پروژه را روی پلتفرم بگذارید و نسخه‌های قبلی هر فایل را برگردانید. هر تغییر روی پلتفرم اول پرسیده می‌شود.',
      target: 'نام پروژه روی پلتفرم',
      targetHint: 'همان نامی که در --to می‌دهید؛ حروف، عدد، نقطه، خط تیره.',
      status: 'وضعیت',
      preview: 'پیش‌نمایش',
      deploy: 'استقرار',
      history: 'تاریخچه',
      previewFirst: 'برای فعال شدن «استقرار»، اول «پیش‌نمایش» را بزنید؛ چیزی تغییر نمی‌کند.',
      ok: 'موفق',
      failed: 'ناموفق',
      confirmTitle: 'استقرار روی پلتفرم؟',
      confirmBody: 'پروژه روی پلتفرم جایگزین می‌شود و اجراهای بعدی از این نسخه استفاده می‌کنند.',
      typeName: 'برای تأیید، نام پروژه را تایپ کنید:',
      allowDelete: 'اجازه‌ی حذف فایل‌هایی که در این پوشه نیستند (در پیش‌نمایش فهرست شده‌اند).',
      restoreFrom: 'بازگردانی از نسخه:',
      restoreTitle: 'بازگردانی یک فایل',
      restoreHint: 'مسیر فایل را بنویسید، پیش‌نمایش را ببینید و بعد تأیید کنید. نسخه:',
      restore: 'بازگردانی',
    },
    vault: {
      title: 'گاوصندوق رمزها',
      hint: 'مقدارهایی مثل کلید API را در گاوصندوق پلتفرم نگه دارید تا عامل‌ها با نام از آن‌ها استفاده کنند.',
      project: 'پروژه',
      account: 'حساب',
      projectHint: 'فقط برای همین پروژه',
      accountHint: 'مشترک بین همه‌ی پروژه‌ها',
      add: 'افزودن رمز',
      addHint: 'نام به‌صورت حروف بزرگ و زیرخط. مقدار مستقیم به پلتفرم می‌رود و در این برنامه نگه داشته نمی‌شود.',
      valuePlaceholder: 'مقدار',
      none: 'رمزی ثبت نشده است.',
      neverShown: 'پلتفرم هیچ‌وقت مقدار رمز را پس نمی‌دهد؛ فقط نام‌ها دیده می‌شوند.',
      remove: 'حذف',
      removeTitle: 'حذف این رمز؟',
      removeBody: 'عامل‌هایی که از آن استفاده می‌کنند دیگر به آن دسترسی ندارند.',
    },
    team: {
      title: 'تیم و دسترسی',
      hint: 'اعضای حساب را ببینید، نقش‌ها را عوض کنید و کسی را دعوت کنید.',
      members: 'اعضا',
      pending: 'دعوت‌های در انتظار',
      invite: 'دعوت',
      none: 'عضوی پیدا نشد.',
      owner: 'مالک',
      role: 'نقش',
      roles: { viewer: 'بیننده', editor: 'ویرایشگر', admin: 'مدیر' },
      roleHelp: { viewer: 'فقط می‌بیند', editor: 'ویرایش و استقرار', admin: 'رمزها، اعضا و پروژه‌ها' },
      allProjects: 'همه‌ی پروژه‌ها',
      anyoneWithLink: 'هر کسی با پیوند',
      revoke: 'لغو',
      remove: 'حذف',
      removeTitle: 'حذف این عضو؟',
      removeBody: 'کلیدها و دعوت‌هایی که ساخته هم متوقف می‌شوند.',
      projectsPlaceholder: 'پروژه‌ها (با ویرگول؛ خالی یعنی همه)',
      sendMail: 'ایمیل دعوت فرستاده شود',
      sentMail: 'دعوت ایمیل شد.',
      notSent: 'ایمیلی فرستاده نشد؛ پیوند را خودتان بدهید.',
      linkOnce: 'پیوند یک‌بار و تا هفت روز کار می‌کند؛ فقط همین‌جا نشان داده می‌شود.',
      copy: 'کپی',
      done: 'تمام',
      note: 'نقش مالک منتقل می‌شود، نه تنظیم؛ انتقال و ساخت مدیر در داشبورد انجام می‌شود. بعضی کارهای تیم فقط با ورود شخصی خودتان کار می‌کنند.',
    },
    palette: {
      title: 'پالت فرمان',
      placeholder: 'یک فرمان، صفحه یا گفتگو را جست‌وجو کنید…',
      none: 'چیزی پیدا نشد.',
      actions: 'کارها',
      pages: 'صفحه‌های تنظیمات',
      chats: 'گفتگوها',
      projects: 'پروژه‌ها',
      newChat: 'گفتگوی جدید',
      exportChat: 'خروجی گرفتن از این گفتگو (Markdown)',
      goChat: 'رفتن به گفتگو',
      goCode: 'رفتن به کد',
    },
    models: {
      title: 'مدل‌ها (حالت API)',
      hint: 'koder با کلید Anthropic یا OpenAI کار می‌کند. انتخاب شما برای کل حساب اعمال می‌شود.',
      signInFirst: 'برای تنظیم مدل، ابتدا وارد حساب Foldrun شوید.',
      current: 'مدل فعلی',
      sourceFoldrun: 'مدل‌های Foldrun (اعتباری)',
      sourceOwn: 'کلید شخصی',
      notChosen: 'هنوز انتخاب نشده',
      keySaved: 'کلید ذخیره‌شده:',
      foldrunTitle: 'مدل‌های Foldrun (پرداخت با اعتبار)',
      foldrunHint: 'بدون نیاز به حساب ارائه‌دهنده؛ هزینه توکن‌ها از اعتبار حساب کسر می‌شود.',
      ownTitle: 'کلید API شخصی',
      ownHint: 'کلید خودتان؛ هزینه را ارائه‌دهنده از شما می‌گیرد.',
      byokOff: 'در این پلتفرم، استفاده از کلید شخصی توسط مدیر غیرفعال است؛ فقط مدل‌های Foldrun در دسترس‌اند.',
      keyStorage: 'کلید از طریق ورودی استاندارد به گاو‌صندوق رمزگذاری‌شده حساب Foldrun ارسال می‌شود؛ در این برنامه، فایل یا لاگی ذخیره نمی‌شود.',
      saveAndUse: 'ذخیره و استفاده',
      switchToOwn: 'استفاده از کلید ذخیره‌شده',
      removeKey: 'حذف کلید',
      showPrices: 'نمایش قیمت مدل‌ها',
      perChatHint: 'مدل هر عامل با /model در خود koder یا خط model: در agent.md تعیین می‌شود.',
      confirmTitle: 'تغییر مدل حساب؟',
      confirmBody: 'همه عامل‌های این حساب از این پس با مدل انتخابی اجرا می‌شوند و هزینه از اعتبار حساب کسر می‌شود.',
      availableTitle: 'مدل‌های در دسترس',
      availableHint: 'از GET /v1/models در پلتفرم خوانده می‌شود؛ مدل‌های بازنشسته نمایش داده نمی‌شوند.',
      availableEmpty: 'پلتفرم فهرست مدلی برنگرداند.',
    },
    settings: {
      title: 'تنظیمات',
      models: 'مدل‌ها (API)',
      files: 'فایل‌های پروژه',
      agents: 'عامل‌ها',
      evals: 'ارزیابی‌ها',
      deploy: 'استقرار',
      vault: 'رمزها',
      team: 'تیم',
      gallery: 'گالری',
      back: 'بازگشت به برنامه',
      general: 'عمومی',
      chat: 'گفتگو',
      projects: 'پروژه‌ها',
      connectors: 'اتصال‌ها و MCP',
      skills: 'مهارت‌ها',
      account: 'حساب',
      appearance: 'ظاهر',
      theme: 'پوسته',
      themeLight: 'روشن',
      themeDark: 'شب',
      language: 'زبان',
      languageHint: 'فارسی با چیدمان RTL و انگلیسی با چیدمان LTR.',
      defaultAssistant: 'حالت koder assistant برای گفتگوهای جدید',
      defaultAssistantHint: 'گفتگوهای تازه با حالت دستیار آغاز می‌شوند.',
      permissionTitle: 'مجوزها',
      permissionHint: 'پیش‌فرض هر پروژه «تایید دستی» است؛ تایید خودکار را در تنظیمات همان پروژه فعال کنید.',
      projectsHint: 'پوشه‌های محلی و پروژه‌های ابری، مجوزها و منابع هر پروژه.',
      noProjects: 'هنوز پروژه‌ای ندارید.',
      newProject: 'پروژه جدید',
      accountHint: 'ورود به حساب Foldrun برای فلوها، زمان‌بندی ابری و کتابخانه.',
      about: 'درباره',
    },
    resources: {
      title: 'پروفایل‌های منابع',
      hint: 'سقف CPU و حافظه‌ای که koder روی این کامپیوتر می‌تواند بگیرد. هر پروژه پروفایل پیش‌فرض را دنبال می‌کند یا پروفایل خودش را دارد.',
      defaultProfile: 'پروفایل پیش‌فرض',
      useDefault: 'پیش‌فرض',
      custom: 'سفارشی…',
      memory: 'حافظه',
      apply: 'اعمال',
      invalid: 'مقدار نامعتبر است. مثال: CPU برابر 2 و حافظه 4Gi.',
      myProfiles: 'پروفایل‌های من',
      noProfiles: 'هنوز پروفایل شخصی نساخته‌اید.',
      profileName: 'نام پروفایل',
      add: 'افزودن',
      specHint: 'حافظه با Mi یا Gi، مثل 512Mi یا 4Gi. هر دو یا یکی از CPU و حافظه را می‌توانید بنویسید.',
      light: 'سبک',
      balanced: 'متعادل',
      most: 'حداکثر',
      off: 'بدون سقف',
    },
    sidebar: {
      newChat: 'گفتگوی جدید',
      recents: 'اخیر',
      noChats: 'هنوز گفتگویی نیست',
      automation: 'اتوماسیون',
      settings: 'تنظیمات',
      searchChats: 'جستجو در گفتگوها...',
      rename: 'تغییر نام',
      editProject: 'ویرایش پروژه',
      projects: 'پروژه‌ها',
      noProjects: 'هنوز پروژه‌ای نیست',
      noSessions: 'هنوز گفتگویی نیست',
      noProjectGroup: 'بدون پروژه',
      addProject: 'افزودن پروژه',
      newProject: 'پروژه‌ی جدید',
      newSessionIn: 'گفتگوی جدید در {project}',
      openFolder: 'نمایش پوشه در Finder / مدیریت فایل',
      removeProject: 'حذف پروژه',
      removeProjectTitle: 'پروژه «{name}» حذف شود؟',
      removeProjectBody: 'پروژه فقط از این برنامه برداشته می‌شود. پوشه و فایل‌های آن روی کامپیوتر شما حذف نمی‌شوند. گفتگوهای آن در گروه «بدون پروژه» می‌مانند.',
      deleteChatTitle: 'این گفتگو حذف شود؟',
      deleteChatBody: 'گفتگو و پیام‌هایش از این برنامه حذف می‌شود. فایل‌هایی که ساخته در پوشه می‌مانند.',
      keep: 'نگه‌دار',
      searchSessions: 'جستجو در گفتگوهای کد...',
      mainSection: 'اصلی',
      settingsSection: 'تنظیمات',
      collapse: 'جمع کردن سایدبار',
      expand: 'باز کردن سایدبار',
      more: 'بیشتر',
      workspaceMenu: 'پروژه‌ها و گفتگوها',
    },
    composer: {
      plusMenu: 'افزودن',
      assistantShort: 'دستیار',
      modelPicker: 'مدل و میزان تفکر',
      modelLabel: 'مدل',
      effortLabel: 'میزان تفکر',
      effortDefault: 'پیش‌فرض مدل',
      modelNote: 'برای همین پروژه است و از پیام بعدی اعمال می‌شود.',
      modelAfterFirst: 'پس از اولین پیام در این پروژه، koder عامل را می‌سازد و بعد می‌توانید مدل را انتخاب کنید.',
      noSkills: 'مهارتی در این پروژه نیست.',
      addSkill: 'افزودن مهارت…',
      plusConnectors: 'اتصال‌ها و MCP',
      plusSkills: 'مهارت‌ها',
      plusGallery: 'گالری (نصب مهارت)',
      plusFiles: 'فایل‌های پروژه',
      context: 'زمینه',
      contextHint: 'تخمین تقریبی اندازه‌ی گفتگو نسبت به پنجره‌ی زمینه (حدود هر چهار نویسه یک توکن). koder شمار دقیق نمی‌دهد.',
      chatSettings: 'تنظیمات گفتگو',
      projectSettings: 'تنظیمات پروژه',
      project: 'پروژه',
      noProject: 'بدون پروژه',
      slashHint: 'برای مهارت‌ها و دستورها / بزنید',
      noCommands: 'مهارت یا دستوری یافت نشد.',
      skill: 'مهارت',
      command: 'دستور',
      manageProject: 'مدیریت پروژه',
      runMode: 'حالت اجرا',
      permission: 'مجوز',
      resources: 'سقف منابع',
    },
    auth: {
      title: 'احراز هویت Foldrun / CloudAgent',
      serverUrl: 'آدرس سرور پلتفرم',
      apiKeyTab: 'کلید API (ذخیره در Keychain)',
      browserLoginTab: 'ورود از طریق مرورگر (OAuth / Device)',
      apiKeyLabel: 'کلید API (هرگز در فایل یا SQLite ذخیره نمی‌شود)',
      startBrowserLogin: 'شروع ورود با مرورگر',
      waitingApproval: 'در انتظار تایید در مرورگر...',
      deviceCodeLabel: 'کد تایید دستگاه',
      openVerifyUrl: 'باز کردن لینک تایید',
    },
  },
  en: {
    appName: 'Koder Desktop',
    tagline: 'Native Desktop Workspace for the koder Engine',
    directionLabel: 'LTR (English)',
    switchLanguage: 'فارسی / EN',
    modules: {
      chat: 'Chat',
      code: 'Code',
      connectors: 'Connectors & MCP',
      skills: 'Skills',
      flows: 'Flows & Inbox',
      schedules: 'Schedules',
    },
    moduleDescriptions: {
      chat: 'Streaming conversations with offline SQLite history, attachments, and /skill commands',
      code: 'Local & Cloud folder coding with live Diff & Approval Drawer',
      connectors: 'Manage MCP servers (stdio, SSE, Streamable HTTP) and OAuth connections',
      skills: 'Browse, edit SKILL.md, and securely import .skill / .zip / claude: / codex: packages',
      flows: 'Sequential Stepper workflows, run traces, and Inbox approvals',
      schedules: 'Hybrid Local System Tray (croner) and Cloud scheduling',
    },
    common: {
      local: 'Local',
      cloud: 'Cloud',
      ask: 'Ask (Default)',
      autoApprove: 'Auto-approve',
      connected: 'Connected',
      offline: 'Offline',
      signIn: 'Connect Foldrun Account',
      signOut: 'Sign Out',
      openFolder: 'Open Folder',
      newSession: 'New Session',
      searchPlaceholder: 'Search sessions...',
      send: 'Send',
      cancel: 'Cancel',
      save: 'Save',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      approve: 'Approve',
      reject: 'Reject',
      runNow: 'Run Now',
      enable: 'Enable',
      enabled: 'Enabled',
      disabled: 'Disabled',
      noWorkspace: 'No workspace selected',
      selectWorkspace: 'Select Workspace',
      assistantMode: 'koder assistant mode',
      inspectDiff: 'Inspect Diff',
      confirm: 'Confirm',
      loading: 'Loading...',
      refresh: 'Refresh',
      copy: 'Copy',
      copied: 'Copied',
    },
    chat: {
      emptyTitle: 'Start a new conversation',
      emptySubtitle: 'Write in English or Persian/Arabic; code blocks and file paths stay strictly LTR.',
      inputPlaceholder: 'Message koder... (type / for skills and commands)',
      attachFile: 'Attach file',
      insertSkill: 'Insert /skill',
      crashedBanner: 'The previous koder process exited unexpectedly. History is preserved.',
      resumeSession: 'Resume (--continue)',
      sessionsTitle: 'Session History',
      toolsSummary: '{n} tools ran',
      toolsRunning: '{n} tools running',
      toolsRunningLabel: 'Running: {tool}',
      toolsFailed: '{n} failed',
      showTools: 'Show tools',
      hideTools: 'Hide tools',
    },
    code: {
      headerTitle: 'Code Workspace',
      tabTerminal: 'Terminal',
      sendToTerminal: 'Send to terminal',
      explorer: 'Files',
      explorerRefresh: 'Refresh',
      explorerUp: 'Up one folder',
      explorerChoose: 'Choose another folder…',
      explorerHome: 'Back to the project folder',
      explorerNoTarget: 'Open a project or a conversation to see its files here.',
      explorerEmptyFolder: 'This folder is empty',
      explorerBinary: 'Not a text file ({size}): no preview.',
      explorerTruncatedFile: 'Only the start of the file is shown.',
      explorerTruncatedList: 'Only part of this folder is shown.',
      resizeTerminal: 'Drag to resize the terminal (double-click: default size)',
      terminalEnded: 'The terminal session ended.',
      terminalRestart: 'Start again',
      permissionAskDesc: 'Explicit approval required before applying file changes or commands.',
      permissionAutoDesc: 'Warning: edits and commands auto-apply inside sandbox (--yes).',
      outsideSandboxLabel: 'Run commands outside the sandbox in chat',
      outsideSandboxDesc:
        'Commands koder’s sandbox refuses, such as ssh or the local network, run outside the sandbox as you in chat. Each one shows in the turn’s tool list.',
      autoApproveWarningTitle: 'Enable Auto-approve?',
      autoApproveWarningBody: 'This runs koder with --yes and modifies files in this workspace without prompting. Proceed?',
      cloudSwitchTitle: 'Switch Workspace to Cloud Sandbox?',
      cloudSwitchBody: 'Switching to Cloud sends a snapshot of this folder to Foldrun with your confirmation.',
      resourceLimit: 'Resource limit',
      diffDrawerTitle: 'Diff & Approval Drawer',
      noPendingDiffs: 'No pending changes to review.',
      approveAndApply: 'Approve & Apply',
      rejectAndRevert: 'Reject & Revert',
      gitMode: 'Git Diff',
      snapshotMode: 'Non-Git Snapshot Diff',
      runCheck: 'Security Check (koder check)',
    },
    connectors: {
      title: 'Connectors & MCP Servers',
      localMcpTitle: 'Local MCP Servers',
      cloudConnectionsTitle: 'Cloud Workspace Connections',
      addConnector: 'Add MCP Server',
      oauthConnect: 'OAuth Connect (koder connect)',
      transport: 'Transport',
      target: 'Command or URL',
      argsLabel: 'Arguments (space-separated)',
      envKeysLabel: 'Environment variable names (never secret values)',
      noConnectors: 'No local MCP connectors configured yet.',
    },
    skills: {
      title: 'Skills Manager',
      localSkills: 'Local Workspace Skills',
      cloudLibrary: 'Cloud Library & Gallery',
      importSkill: 'Import Skill (.skill / .zip / claude: / codex:)',
      importHint: 'Runs koder import --dry-run security inspection before installing.',
      dryRunButton: 'Run Security Dry-Run',
      installButton: 'Install Skill',
      editSkill: 'Edit SKILL.md',
      findingsTitle: 'Import Security Findings',
      noSkills: 'No skills found.',
    },
    flows: {
      title: 'Flows (Stepper) & Inbox',
      flowsTab: 'Flows (Stepper)',
      runsTab: 'Run History',
      inboxTab: 'Inbox / Approvals',
      newFlow: 'New Flow',
      pattern: 'Pattern',
      runFlow: 'Run Flow',
      testRun: 'Test Run',
      stepperTitle: 'Sequential Flow Steps',
      addStep: 'Add Step',
      inboxEmpty: 'No pending approvals or questions in your inbox.',
      answerPrompt: 'Enter your answer...',
    },
    schedules: {
      title: 'Hybrid Schedules (Local Tray + Cloud)',
      allTab: 'All',
      localTab: 'Local (System Tray)',
      cloudTab: 'Cloud (Foldrun)',
      newSchedule: 'New Local Schedule',
      scheduleName: 'Schedule Name',
      cronExpression: 'Cron Expression (LTR)',
      simpleMode: 'Simple Builder',
      rawCronMode: 'Raw Cron',
      nextRuns: 'Next 3 Scheduled Runs',
      missedPolicy: 'Missed Run Policy (Sleep/Wake)',
      missedSkip: 'Skip missed runs (default)',
      missedRunOnce: 'Run once on wake',
      timeoutSec: 'Timeout (seconds)',
      triggerCloud: 'Tick Cloud Scheduler Now',
      runHistory: 'Run History',
      viewLog: 'View Log',
      noSchedules: 'No local schedules configured.',
    },
    status: {
      running: '{n} running',
      waiting: '{n} waiting',
      idle: 'Ready',
      chats: 'Active chats',
      nothingRunning: 'Nothing is running at the moment.',
      needsApproval: 'Waiting for your approval',
      budget: 'Cost cap (USD)',
      budgetHint: 'Counts this app session; enter 0 to remove. Warns at 80%.',
      budgetNear: 'Cost {cost} is close to your {budget} cap.',
      budgetOver: 'Cost {cost} is over your {budget} cap.',
    },
    runs: {
      title: 'Run details',
      details: 'Details',
      live: 'Live',
      trail: 'Tool trail',
      output: 'Output',
      noOutput: 'No output yet.',
      turns: 'turns',
    },
    files: {
      title: 'Project files',
      hint: 'The project\'s knowledge, memory, state and storage, and AGENTS.md: read and edit them.',
      noProject: 'Choose a project first.',
      projectRoot: 'Project root',
      empty: 'Empty',
      pick: 'Pick a file to view it.',
      unsaved: 'Unsaved',
      notEditable: 'This is not a text file, or it is too large to edit here.',
      newFile: 'New file',
      newHint: 'A relative path, e.g. knowledge/notes.md (only knowledge, memory, state or storage).',
      create: 'Create',
      discard: 'Unsaved changes will be lost. Continue?',
      deleteTitle: 'Delete this file?',
      deleteBody: 'This file will be deleted for good:',
    },
    gallery: {
      title: 'Library gallery',
      hint: 'The platform\'s ready-made skills and tools. Installing a skill puts it in the project\'s skills folder, so / finds it in chat.',
      signInFirst: 'Sign in to Foldrun to see the gallery.',
      search: 'Search the gallery',
      all: 'All',
      skills: 'Skills',
      tools: 'Tools',
      scripts: 'Scripts',
      install: 'Install in project',
      reinstall: 'Reinstall',
      inProject: 'Installed in project',
      accountCopy: 'Account copy',
      upgrade: 'Upgrade account copy',
      upgraded: 'The account copy is upgraded.',
      installed: 'Installed {name}; use it in chat with /{name}.',
      exists: 'This skill is already in the project; use Reinstall to replace it.',
      invalid: 'This skill\'s files are not valid, so nothing was installed.',
      noProject: 'The project folder was not found.',
      noProjectHint: 'Choose a project first to install into it.',
      none: 'Nothing found.',
      reinstallTitle: 'Replace the installed skill?',
      reinstallBody: 'The skill\'s files in the project\'s skills folder will be overwritten:',
      upgradeTitle: 'Upgrade the account copy?',
      upgradeBody: 'Your account\'s copy on the platform is replaced with the current gallery version (the old one stays a revision back):',
    },
    agents: {
      title: 'Agents',
      hint: 'See and edit each agent\'s agent.md; koder check runs after every save.',
      list: 'Project agents',
      none: 'No agents yet. Create one with +.',
      pick: 'Pick an agent to edit it.',
      needsFix: 'Needs a fix: frontmatter or name',
      validate: 'Validate',
      checkOk: 'koder check: no problems',
      checkFailed: 'koder check: problems found',
      newAgent: 'New agent',
      newHint: 'Lowercase letters, digits and dashes; creates agents/<name>/agent.md from a template.',
      discard: 'Unsaved changes will be lost. Continue?',
    },
    evals: {
      title: 'Evals',
      hint: 'See an agent\'s test cases, run them, and see which cases pass or fail.',
      list: 'Project evals',
      none: 'No evals yet. Create one with +.',
      pick: 'Pick an eval to see its cases.',
      cases: 'cases',
      checks: 'checks',
      edit: 'Edit file',
      run: 'Run',
      latest: 'Latest result',
      passed: 'All passed',
      failed: 'Some cases failed',
      couldNotRun: 'Could not run',
      notRunnable: 'This file has no cases to run (a live-run grader or saved inputs).',
      newEval: 'New eval',
      agentPlaceholder: 'agent name',
      confirmTitle: 'Run this eval?',
      confirmBody: 'Running calls the model and spends your credits or key. Continue?',
    },
    deploy: {
      title: 'Deploy & versions',
      hint: 'Put the project on the platform and bring back an earlier version of a file. Anything that changes the platform asks first.',
      target: 'Project name on the platform',
      targetHint: 'The name passed as --to: letters, digits, dots and dashes.',
      status: 'Status',
      preview: 'Preview',
      deploy: 'Deploy',
      history: 'History',
      previewFirst: 'Run Preview first to enable Deploy; it changes nothing.',
      ok: 'ok',
      failed: 'failed',
      confirmTitle: 'Deploy to the platform?',
      confirmBody: 'The project on the platform is replaced, and later runs use this version.',
      typeName: 'To confirm, type the project name:',
      allowDelete: 'Allow deleting files this folder no longer has (listed in the preview).',
      restoreFrom: 'Restore from revision:',
      restoreTitle: 'Restore one file',
      restoreHint: 'Enter the file path, read the preview, then confirm. Revision:',
      restore: 'Restore',
    },
    vault: {
      title: 'Secrets vault',
      hint: 'Keep values such as API keys in the platform vault; agents use them by name.',
      project: 'Project',
      account: 'Account',
      projectHint: 'Only this project',
      accountHint: 'Shared by every project',
      add: 'Add secret',
      addHint: 'Name in capitals and underscores. The value goes straight to the platform and is not kept in this app.',
      valuePlaceholder: 'Value',
      none: 'No secrets set.',
      neverShown: 'The platform never returns a secret\'s value; only names are shown.',
      remove: 'Delete',
      removeTitle: 'Delete this secret?',
      removeBody: 'Agents that use it will no longer have it.',
    },
    team: {
      title: 'Team & access',
      hint: 'See the account\'s members, change roles and invite people.',
      members: 'Members',
      pending: 'Pending invites',
      invite: 'Invite',
      none: 'No members found.',
      owner: 'Owner',
      role: 'Role',
      roles: { viewer: 'Viewer', editor: 'Editor', admin: 'Admin' },
      roleHelp: { viewer: 'read only', editor: 'edit and deploy', admin: 'secrets, members, projects' },
      allProjects: 'All projects',
      anyoneWithLink: 'Anyone with the link',
      revoke: 'Revoke',
      remove: 'Remove',
      removeTitle: 'Remove this member?',
      removeBody: 'Keys and invites they made stop too.',
      projectsPlaceholder: 'Projects, comma separated (empty: all)',
      sendMail: 'Send the invite by email',
      sentMail: 'The invite was emailed.',
      notSent: 'No email was sent; hand over the link yourself.',
      linkOnce: 'The link works once, for seven days, and is shown only here.',
      copy: 'Copy',
      done: 'Done',
      note: 'The owner role is transferred, not set; transfers and making admins are done in the dashboard. Some team actions work only from your own sign-in.',
    },
    palette: {
      title: 'Command palette',
      placeholder: 'Search a command, page or chat…',
      none: 'Nothing found.',
      actions: 'Actions',
      pages: 'Settings pages',
      chats: 'Chats',
      projects: 'Projects',
      newChat: 'New chat',
      exportChat: 'Export this chat (Markdown)',
      goChat: 'Go to Chat',
      goCode: 'Go to Code',
    },
    models: {
      title: 'Models (API mode)',
      hint: 'koder runs on Anthropic or OpenAI models. Your choice applies to the whole account.',
      signInFirst: 'Sign in to Foldrun to set the model.',
      current: 'Current model',
      sourceFoldrun: 'Foldrun models (credits)',
      sourceOwn: 'Own API key',
      notChosen: 'Not chosen yet',
      keySaved: 'Key saved:',
      foldrunTitle: 'Foldrun\'s models (billed in credits)',
      foldrunHint: 'No provider account needed; tokens are paid from your account credits.',
      ownTitle: 'Your own API key',
      ownHint: 'Your key; the provider bills you directly.',
      byokOff: 'Your own key is switched off on this platform by its admin, so only Foldrun\'s models can be used.',
      keyStorage: 'The key is sent over stdin to your Foldrun account\'s encrypted vault. This app never writes it to a file, the database or a log.',
      saveAndUse: 'Save & use',
      switchToOwn: 'Use the saved key',
      removeKey: 'Remove key',
      showPrices: 'Show model prices',
      perChatHint: 'Each agent\'s model is set with /model in koder, or the model: line in agent.md.',
      confirmTitle: 'Change the account model?',
      confirmBody: 'Every agent in this account will run on this model from now on, billed from your credits.',
      availableTitle: 'Available models',
      availableHint: 'Read from the platform\'s GET /v1/models; retired models are not shown.',
      availableEmpty: 'The platform did not list any models.',
    },
    settings: {
      title: 'Settings',
      models: 'Models (API)',
      files: 'Project files',
      agents: 'Agents',
      evals: 'Evals',
      deploy: 'Deploy',
      vault: 'Secrets',
      team: 'Team',
      gallery: 'Gallery',
      back: 'Back to app',
      general: 'General',
      chat: 'Chat',
      projects: 'Projects',
      connectors: 'Connectors & MCP',
      skills: 'Skills',
      account: 'Account',
      appearance: 'Appearance',
      theme: 'Theme',
      themeLight: 'Light',
      themeDark: 'Night',
      language: 'Language',
      languageHint: 'Persian uses an RTL layout, English uses LTR.',
      defaultAssistant: 'koder assistant mode for new chats',
      defaultAssistantHint: 'New chats start in assistant mode.',
      permissionTitle: 'Permissions',
      permissionHint: 'Every project defaults to Ask. Turn on Auto-approve in that project\'s own settings.',
      projectsHint: 'Local folders and cloud projects, with their permissions and resources.',
      noProjects: 'No projects yet.',
      newProject: 'New project',
      accountHint: 'Sign in to Foldrun for flows, cloud schedules and the library.',
      about: 'About',
    },
    resources: {
      title: 'Resource profiles',
      hint: 'The CPU and memory koder may use on this computer. A project follows the default profile, or has its own.',
      defaultProfile: 'Default profile',
      useDefault: 'Default',
      custom: 'Custom…',
      memory: 'Memory',
      apply: 'Apply',
      invalid: 'Not a valid limit. For example CPU 2 and memory 4Gi.',
      myProfiles: 'My profiles',
      noProfiles: 'You have not made a profile yet.',
      profileName: 'Profile name',
      add: 'Add',
      specHint: 'Memory ends in Mi or Gi, like 512Mi or 4Gi. You may give CPU, memory, or both.',
      light: 'Light',
      balanced: 'Balanced',
      most: 'Most',
      off: 'No limit',
    },
    sidebar: {
      newChat: 'New chat',
      recents: 'Recents',
      noChats: 'No chats yet',
      automation: 'Automation',
      settings: 'Settings',
      searchChats: 'Search chats...',
      rename: 'Rename',
      editProject: 'Edit project',
      projects: 'Projects',
      noProjects: 'No projects yet',
      noSessions: 'No conversations yet',
      noProjectGroup: 'No project',
      addProject: 'Add project',
      newProject: 'New project',
      newSessionIn: 'New conversation in {project}',
      openFolder: 'Show folder in Finder / File Explorer',
      removeProject: 'Remove project',
      removeProjectTitle: 'Remove project “{name}”?',
      removeProjectBody: 'The project is only taken out of this app. Its folder and files on your computer are not deleted. Its conversations stay under “No project”.',
      deleteChatTitle: 'Delete this conversation?',
      deleteChatBody: 'The conversation and its messages are deleted from this app. Files it made in the folder stay.',
      keep: 'Keep',
      searchSessions: 'Search code conversations...',
      mainSection: 'Main',
      settingsSection: 'Settings',
      collapse: 'Collapse sidebar',
      expand: 'Expand sidebar',
      more: 'More',
      workspaceMenu: 'Projects and chats',
    },
    composer: {
      plusMenu: 'Add',
      assistantShort: 'Assist',
      modelPicker: 'Model and effort',
      modelLabel: 'Model',
      effortLabel: 'Effort',
      effortDefault: 'Model default',
      modelNote: 'Applies to this project, from the next message.',
      modelAfterFirst: 'Send a first message in this project: koder creates its agent, then you can pick a model here.',
      noSkills: 'No skills in this project yet.',
      addSkill: 'Add a skill…',
      plusConnectors: 'Connectors & MCP',
      plusSkills: 'Skills',
      plusGallery: 'Gallery (install a skill)',
      plusFiles: 'Project files',
      context: 'Context',
      contextHint: 'A rough estimate of the chat\'s size against the context window (about four characters a token). koder does not report exact counts.',
      chatSettings: 'Chat settings',
      projectSettings: 'Project settings',
      project: 'Project',
      noProject: 'No project',
      slashHint: 'Type / for skills and commands',
      noCommands: 'No matching skill or command.',
      skill: 'Skill',
      command: 'Command',
      manageProject: 'Manage project',
      runMode: 'Run mode',
      permission: 'Permission',
      resources: 'Resource limit',
    },
    auth: {
      title: 'Foldrun / CloudAgent Authentication',
      serverUrl: 'Platform URL',
      apiKeyTab: 'API Key (OS Keychain)',
      browserLoginTab: 'Browser Login (Device Flow)',
      apiKeyLabel: 'API Key (stored only in OS Keychain via safeStorage)',
      startBrowserLogin: 'Start Browser Login',
      waitingApproval: 'Waiting for browser approval...',
      deviceCodeLabel: 'Verification Code',
      openVerifyUrl: 'Open Verification URL',
    },
  },
};
