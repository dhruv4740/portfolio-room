// ============================================================================
// Single source of truth for every surface: the room and /work.
//
// Facts here come from Dhruv's resume and repos. Do not embellish them.
// `decision` and `broke` are deliberately blank where the real answer is not
// yet known — an empty field renders as nothing, an invented one gets caught
// in an interview.
// ============================================================================

export const identity = {
  name: 'Dhruv Kothari',
  role: 'Software engineer',
  location: 'Mumbai, India',
  pitch: "He is a software engineer who builds growth tools. He also ships Android and web apps.",
  now: 'Growth intern at Blink.new (YC), January to October 2026. Open now to remote software engineering and growth engineering internships.',
  tagline: "I'm a software engineer who builds growth tools. I also ship Android and web apps.",
  // Home page headline and availability lines. `pitch`, `now` and `tagline` stay: the Ask knowledge base and dhruvOS read them.
  headline: "I'm a software engineer who builds growth tools. I also ship Android and web apps.",
  availability: ['Growth intern at Blink.new (YC), January to October 2026.', 'Open now to remote software and growth engineering internships.'],
  // One sentence, first person, no buzzwords. This is his own phrasing.
  statement:
    'I like building things end to end. That means mobile apps, backend automation and hackathon projects under time pressure.',
};

export const proofPoints = [
  { value: '18%', text: 'of contacted creators replied, across 489 outreach emails from an AI-assisted outreach tool I built at Blink' },
  { value: '4', text: 'internal growth tools shipped at Blink. They cover outreach, link building, SEO tracking and a Reddit copilot.' },
  { value: 'Top 5', text: "finalist at the Secure AI Software & Systems Hackathon (IIT Madras with BITS Pilani Goa), for DarkSentinel's AI review step" },
  { value: '2×', text: 'hackathon wins at Innovathon 2025 and REALMS 2025' },
];

export const contact = {
  email: 'hello@dhruvkothari.com',
  github: 'https://github.com/dhruv4740',
  githubLabel: 'github.com/dhruv4740',
  linkedin: 'https://linkedin.com/in/dhruv4740',
  twitter: '',  // TODO(dhruv): empty hides the link
  // Drop the PDF at public/resume.pdf, then set this to '/resume.pdf'.
  // Empty hides the download button, so a missing file can never 404.
  resume: '/resume.pdf',
};

export const education = {
  school: 'KJ Somaiya College of Engineering',
  degree: 'B.Tech, Information Technology',
  year: 'Third year',
};

export const experience = [
  {
    id: 'blink',
    role: 'Growth Intern',
    org: 'Blink.new',
    note: 'YC-backed AI app builder, remote',
    from: 'Jan 2026',
    to: 'Oct 2026',
    detail:
      'Built 4 internal growth tools. They cover creator outreach, link building, SEO mention monitoring and a Reddit growth copilot.',
    caseStudy: {
      // Panel text on the work page: bullets. Every other consumer joins them into prose; `pdf` keeps the one-page case file's original prose.
      summary: [
        'I built an outreach pipeline that drafts emails with an AI model and needs human approval.',
        'I built a link-building engine that scored 676 prospect sites and extracted contacts.',
        'I tracked AI-search (AEO) citations for Blink across 18 prompts.',
      ],
      problem: [
        'Blink.new needed repeatable growth channels.',
        'The team had no tooling for creator outreach, link building, AI-search visibility or Reddit.',
      ],
      decisions: [
        'I built four internal tools as the sole developer.',
        'I made a human approve every outreach email the AI drafts.',
        'The link-building engine is a Flask dashboard.',
      ],
      result: [
        'I sourced 650 leads and sent 489 emails.',
        '41 of 228 contacted creators replied (18%) and 14 were positive.',
        'Reddit was 29.85% of Blink social traffic in Jun 2026.',
      ],
      pdf: {
        problem: 'Blink.new needed repeatable growth channels, and the team had no tooling for creator outreach, link building, AI-search visibility or Reddit.',
        decisions: 'I built four internal tools as the sole developer. The outreach tool works with YouTube and Gmail and uses an AI model to draft messages, but a human approves every send. The link-building engine is a web dashboard that finds and scores prospect sites and extracts contacts.',
        result: '650 leads sourced, 489 emails sent, 41 of 228 contacted creators replied (18%), 14 positive. The link engine scored 676 prospect sites, AI-search tracking covered 18 prompts, and Reddit was 29.85% of Blink social traffic in Jun 2026.',
      },
    },
    bullets: [
      'Built a creator outreach tool that works with YouTube and Gmail. An AI model drafts each message and a human approves it.',
      'Built a link-building engine (Flask dashboard) that found and scored prospect sites and extracted contacts.',
      'Tracked AI-search (AEO) citations for Blink across 18 prompts.',
    ],
    metrics: [
      { value: '4', label: 'internal growth tools' },
      { value: '650', label: 'leads sourced' },
      { value: '489', label: 'emails sent' },
      { value: '18%', label: 'of contacted creators replied (41 of 228)' },
      { value: '14', label: 'positive responses' },
      { value: '676', label: 'prospect sites found and scored' },
      { value: '29.85%', label: 'of Blink social traffic from Reddit (Jun 2026)' },
    ],
  },
  {
    id: 'arh',
    role: 'Web Developer Intern',
    org: 'ARH Tubes Pvt. Ltd.',
    from: 'Dec 2025',
    to: 'Jan 2026',
    detail:
      'Built and launched the company e-commerce storefront, tanttu.in, on Shopify.',
  },
];

export const achievements = [
  { id: 'innovathon', label: 'Innovathon 2025, Data Science track', result: 'Winner', year: 2025 },
  { id: 'realms',     label: 'REALMS 2025, AR Tourism track',       result: 'Winner', year: 2025 },
  {
    id: 'saiss',
    label: 'Secure AI Software & Systems Hackathon (IIT Madras with BITS Pilani Goa)',
    result: 'Top 5 finalist in problem statement',
    year: 2026,
  },
];

// `proof` lists project ids that actually demonstrate the skill. No percentages,
// no star ratings — evidence or nothing.
export const skills = [
  { id: 'react',    label: 'React / Next.js',      proof: ['crisiswatch'],                      note: '' },
  { id: 'ts',       label: 'TypeScript',           proof: ['expense', 'crisiswatch'],           note: '' },
  { id: 'node',     label: 'Node.js / Express',    proof: ['crisiswatch'],                      note: '' },
  { id: 'python',   label: 'Python',               proof: ['darksentinel', 'fraud', 'basket'],  note: 'FastAPI, Flask, pandas' },
  { id: 'kotlin',   label: 'Kotlin / Android',     proof: ['focuslock', 'expense'],             note: 'native modules, accessibility services' },
  { id: 'firebase', label: 'Firebase / Firestore', proof: ['focuslock'],                        note: 'cross-device sync and security rules' },
  { id: 'ml',       label: 'ML / data',            proof: ['darksentinel'],                     note: 'scikit-learn, pandas' },
  { id: 'three',    label: 'Three.js / WebGL',     proof: [],                                   note: 'Three.js sketches on the desk computer, including DarkSentinel, Expense Tracker' },
];

export const projects = [
  {
    id: 'focuslock',
    name: 'FocusLock',
    year: 2026,
    kind: 'product',
    tagline: 'Screen-time limits that follow you across Android and Windows.',
    description:
      'One Firestore backend enforces the same limits on two very different operating systems. An Android accessibility service detects target apps, a Windows agent enforces on the desktop, and short sync codes pair the devices.',
    decision:
      'It began as a self-hosted TypeScript backend with a way to register devices, a way to reach them through home networks, and a browser extension for the desktop side. I deleted all of it and moved to Google’s Firestore database as the shared store, with a small native Windows program. That removed a server, its deployment and its firewall problem. It also bought a real tradeoff. Firestore’s access keys are public, so separate sync codes were kept apart by the app but not locked by the database until I wrote proper access rules.',
    broke:
      'The Windows agent logged that it had closed a tab, and the tab stayed open. PostMessage of WM_KEYDOWN for Ctrl never updates global key state, so Chromium read the synthetic W as a plain keypress with Ctrl not held. Fixed by re-asserting the foreground window and switching to SendInput, which injects input the OS actually accounts for.',
    summary: 'A screen-time limiter that shares one daily allowance across an Android phone and a Windows PC.',
    detail: 'Enforces at the OS level. Switching browsers doesn\'t reset your limit, because the allowance is shared across browsers and devices. Over 250 automated tests. Every change builds a signed Android install file and a Windows installer automatically.',
    tech: ['Kotlin', 'Android', 'Electron', 'Firebase', 'Firestore'],
    caseStudy: {
      problem: [
        'Screen-time limits are easy to dodge.',
        'Switching browsers or devices resets the allowance.',
      ],
      decisions: [
        'The limit is enforced by the operating system, with one daily allowance shared across devices.',
        "I replaced a server I ran myself with Google's Firestore database and a small Windows program.",
        'Access rules keep each shared group private, with up to 10 members.',
      ],
      result: [
        'One allowance now covers an Android phone and a Windows PC.',
        'The app once marked a browser tab as closed while it stayed open. I fixed how it closes tabs.',
        'Over 250 automated tests check it. Every update is built into an Android app and a Windows installer automatically.',
      ],
      pdf: {
        problem: 'Screen-time limits are easy to dodge: switch browsers or use another device and the allowance resets.',
        decisions: 'Enforce at the OS level, with one shared daily allowance. The first design was a self-hosted TypeScript backend plus a browser extension; I deleted it for Google’s Firestore database as the shared store and a small native Windows program, which removed a server and its firewall problem. Firestore’s access keys are public, so I wrote access rules that restrict each sync code to its members, capped at 10.',
        result: 'One allowance across an Android phone (using Android’s accessibility feature) and a Windows PC. A bug, where the agent logged a browser tab as closed while it stayed open, was fixed by changing how the agent sends the close keypress. Over 250 automated tests. Every change builds a signed Android install file and a Windows installer automatically.',
      },
    },
    links: { live: '', github: 'https://github.com/dhruv4740/focuslock' },
  },
  {
    id: 'expense',
    name: 'Expense Tracker',
    year: 2025,
    kind: 'product',
    tagline: 'Logs your spending by reading the receipts your phone already gets.',
    description:
      'A phone app that reads your payment texts and notifications and logs each expense for you. Everything is saved on the phone. It has no account, no cloud and no sync.',
    decision:
      'Incoming messages wait in a queue, and each one is marked done only after it has been fully handled. Emptying the queue first would lose messages if the app crashed halfway. The old empty-first method stayed behind as a fallback.',
    broke:
      'The parser was inverting refund direction and filing bank boilerplate as real transactions. Separately, the buffered and live copies of one message now share a single timestamp read. Dedup keys bucket by minute, and two clock reads can straddle a boundary.',
    tech: ['React Native', 'Kotlin', 'TypeScript', 'SQLite'],
    caseStudy: {
      problem: [
        'Logging expenses by hand never lasts.',
        'Your phone already gets a text for most payments.',
      ],
      decisions: [
        'It reads those texts and notifications on the phone.',
        'Nothing leaves the device. No account and no cloud.',
      ],
      broke: [
        'Refunds were first counted as spending.',
        'Bank promo texts were logged as payments.',
      ],
    },
    links: { live: '', github: 'https://github.com/dhruv4740/expense-tracker' },
  },
  {
    id: 'basket',
    name: 'BasketProof',
    year: 2026,
    kind: 'tool',
    tagline: 'Families in India compare grocery prices across Zepto, Instamart and Blinkit. This app works out the final cart total on each one, after fees.',
    description:
      "Families in India compare grocery prices across Zepto, Instamart and Blinkit. This app works out the final cart total on each one, after fees. If it can't fetch a price, it says so. It never shows a guess.",
    decision: '',
    broke: '',
    badge: "In progress. I'm rebuilding the interface.",
    tech: ['Python', 'FastAPI', 'PostgreSQL', 'Kotlin'],
    summary: 'Families in India compare grocery prices across Zepto, Instamart and Blinkit. This app works out the final cart total on each one, after fees.',
    caseStudy: {
      problem: [
        'The price on the shelf is not what you pay. Fees change the total on each app.',
        "If it can't fetch a price, it says so. It never shows a guess.",
      ],
      decisions: [
        "It compares what you would actually pay on each app, after that app's fees, not the shelf price.",
        'The backend is Python with FastAPI and PostgreSQL. The Android app is written in Kotlin.',
      ],
    },
    links: { live: '', github: '' },
  },
  {
    id: 'darksentinel',
    name: 'DarkSentinel',
    year: 2026,
    kind: 'research',
    tagline: 'Watches network traffic for signs of an attack. When something looks wrong, it searches dark-web sites for leaked data.',
    description:
      'Team build for the Secure AI Software & Systems Hackathon (hosted by IIT Madras with BITS Pilani Goa), where it was a top 5 finalist in its problem statement. A machine-learning model scores network traffic for signs of Tor. Flagged activity triggers collecting page text over Tor, an AI text classifier and a language model read it, and a combined risk score sends it to alerts or an analyst queue. A Python backend serves two dashboards.',
    decision:
      'I wired the Claude call to fire only when the Random Forest is unsure. That means Tor scores between 0.55 and 0.75. It sits behind a 60-second cooldown. Clear cases never reach the paid model, so its cost is bounded by time rather than by traffic volume.',
    broke:
      'A hardcoded fallback T-score could put an anomaly score on the dashboard that the model never produced, which made a missing prediction look like a working one. I removed the fallback from the analysis path.',
    summary: 'A team dark-web traffic monitor that classifies network traffic and shows alerts on a live dashboard.',
    detail: 'I built the AI review step. Only predictions the first model is unsure about go to the language model, which keeps the cost bounded.',
    badge: 'Top 5 finalist in its problem statement, IIT Madras and BITS Pilani Goa hackathon, 2026',
    tech: ['Python', 'FastAPI', 'Next.js', 'Random Forest', 'RoBERTa', 'Claude API', 'Tor', 'Streamlit'],
    caseStudy: {
      problem: [
        'Spotting attacks in network traffic needs an automatic check.',
        'Sending every connection to a paid AI model would be slow and costly.',
      ],
      decisions: [
        'A trained model scores each connection for signs of hidden dark-web traffic.',
        'Only the unclear cases go to an AI model, at most once a minute.',
        'I removed a fallback score that could show a result the model never produced.',
      ],
      result: [
        'It was a team build. A teammate trained the model and captured live traffic.',
        'I built the dashboards and the server features.',
      ],
      pdf: {
        problem: 'Monitoring darknet traffic needs a classifier, but sending every flow to a paid AI model would be costly and slow.',
        decisions: 'A Random Forest scores network flows for Tor traffic. Only predictions in the uncertain zone (Tor score 0.55 to 0.75) go to the Claude call, behind a 60-second cooldown, so cost is bounded by time rather than traffic. I removed a hardcoded fallback score that could show a result the model never produced.',
        result: 'A team build (a teammate did the model training and live Tor capture) with dashboards and server features; top 5 finalist in its problem statement at the Secure AI Software & Systems Hackathon 2026 (IIT Madras with BITS Pilani Goa).',
      },
    },
    links: { live: '', github: '' },
    note: 'Team project in a private repository. A teammate owned model training, the language-model work and live Tor capture. I built the dashboards, the server features and the step that asks Claude only about unclear cases.',
  },
  {
    id: 'hexfence',
    name: 'HexFence',
    year: 2026,
    kind: 'product',
    tagline: 'A wallet guard that refuses to pay a lookalike of an address you trust, a common crypto scam. On one day of real Ethereum transfers it flagged about 47,000 suspected lookalikes.',
    description:
      'Built at ETHGlobal Mumbai 2026. Detects address poisoning, publishes the evidence openly on Arkiv, warns you locally before you sign, and makes a protected Safe refuse to pay a lookalike of an approved supplier while new suppliers still work.',
    decision: '',
    broke: '',
    badge: 'ETHGlobal Mumbai 2026 (5 to 7 Nov)',
    tech: ['Solidity', 'Safe', 'Arkiv', 'viem', 'Hardhat', 'Vite'],
    links: { live: 'https://deven1305.github.io/hexfence/', github: 'https://github.com/Deven1305/hexfence', demo: 'https://ethglobal.com/showcase/hexfence-yc1go' },
  },
  {
    id: 'crisiswatch',
    name: 'Fact or Cap',
    year: 2025,
    kind: 'product',
    tagline: 'Paste a claim and get a verdict with sources, in English or Hindi.',
    description:
      'Built at MumbaiHacks. AI-assisted claim checking with structured verdicts and a modular backend. Frontend on Vercel, backend on Render.',
    decision:
      'Built on LangGraph so the verification flow has explicit steps and state rather than one opaque prompt. Every verdict comes from a path you can trace and debug. The model was fixed by what a hackathon budget allows, which made the real problem getting reliable structured output from one constrained model rather than shopping for a better one.',
    broke:
      'The WhatsApp bridge took a day of passes. Twilio sends messages in a different format than I expected, a code import was missing, and the check that tells images from audio had to be reworked. Sixteen commits, one sitting.',
    tech: ['Next.js', 'TypeScript', 'Node.js', 'Python'],
    caseStudy: {
      problem: ['Viral claims spread on WhatsApp and social media long before anyone checks them.'],
      decisions: [
        'It runs on LangGraph, so the check has explicit steps and state instead of one opaque prompt. Every verdict comes from a path you can trace.',
        'It searches more than 10 sources, including Wikipedia, news and fact-check sites, and explains the verdict in English or Hindi.',
      ],
      broke: ['The WhatsApp bridge took a day. Twilio sent messages in a format I did not expect, and the check that tells images from audio had to be reworked.'],
      result: ['It returns true, false, mostly true, mixed or unverifiable, with sources and a confidence score.'],
    },
    links: { live: '', github: 'https://github.com/dhruv4740/crisiswatch' },
  },
  {
    id: 'fraud',
    name: 'F-Shield',
    year: 2025,
    kind: 'research',
    tagline: 'Upload a sales file and it flags the transactions that look like fraud.',
    badge: 'Winner, Innovathon 2025',
    description:
      'Machine-learning fraud detection for small businesses. It has CSV upload, transaction analysis and a Flask dashboard. Built with a team and won Innovathon 2025.',
    decision: '',
    broke: '',
    tech: ['Python', 'XGBoost', 'Flask', 'pandas'],
    caseStudy: {
      problem: ['Small businesses rarely have a way to spot fraud in their own sales data.'],
      decisions: ['A trained XGBoost model scores each transaction. A Flask dashboard takes a CSV upload and shows the flagged ones.'],
      result: ['Built with a team. It won Innovathon 2025.'],
    },
    links: { live: '', github: '' },
  },
  {
    id: 'portfolio3d',
    name: '3D Portfolio',
    year: 2026,
    kind: 'product',
    tagline: 'This site is a 3D studio room whose monitor runs live demos of other projects.',
    description: '',
    decision: '',
    broke: '',
    summary: 'An interactive 3D studio room whose monitor runs live demos of my other projects.',
    detail:
      'Detects each visitor\'s graphics hardware and serves a 3D, mobile or plain version, holding 30 to 60 frames per second on integrated graphics.',
    tech: ['Three.js', 'React 19', 'GSAP', 'GLSL', 'Playwright'],
    caseStudy: {
      problem: [
        'A 3D portfolio is slow or unusable on weak graphics hardware, on phones and in browsers without 3D support.',
      ],
      decisions: [
        'The site detects each visitor’s graphics hardware and serves a 3D, mobile or plain version.',
        'The studio room’s monitor runs live demos of my other projects.',
        'Playwright checks cover the interactions.',
      ],
      result: [
        'It holds 30 to 60 FPS on integrated graphics.',
        'The same content is reachable on every tier, including the plain work page.',
      ],
      pdf: {
        problem: 'A 3D portfolio is slow or unusable on weak graphics hardware, on phones and in browsers without 3D support.',
        decisions: 'The site detects each visitor’s graphics hardware and serves a 3D, mobile or plain version. The studio room’s monitor runs live demos of other projects, and automated browser tests cover the interactions.',
        result: 'Holds 30 to 60 FPS on integrated graphics; the same content is reachable on every tier, including the plain work page.',
      },
    },
    links: { live: '/room/', github: '' },
  },
  {
    id: 'blackout',
    name: 'Blackout',
    year: 2026,
    kind: 'product',
    tagline: 'Turns an OLED phone screen fully black while audio keeps playing.',
    description: '',
    decision: '',
    broke: '',
    summary: 'Turns an OLED phone screen fully black while audio keeps playing, saving battery.',
    detail:
      'Fingerprint unlock, a Quick Settings tile, and it uncovers automatically for calls and alarms. No internet permission.',
    tech: ['Kotlin', 'Android'],
    links: { live: '', github: 'https://github.com/dhruv4740/blackout' },
    caseStudy: {
      problem: [
        'On an OLED phone, listening to audio keeps the screen lit and drains battery.',
      ],
      decisions: [
        'Blackout turns the screen fully black while audio keeps playing.',
        'Fingerprint unlock and a Quick Settings tile control it.',
        'It uncovers for calls and alarms and has no internet permission.',
      ],
      result: [
        'The code is open on GitHub.',
      ],
      pdf: {
        problem: 'On an OLED phone, listening to audio keeps the screen lit and drains battery.',
        decisions: 'Blackout turns the screen fully black while audio keeps playing. Fingerprint unlock and a Quick Settings tile control it, and it uncovers by itself for calls and alarms. It requests no internet permission.',
        result: 'A Kotlin Android app; source at https://github.com/dhruv4740/blackout.',
      },
    },
  },
  {
    id: 'cellbook',
    name: 'Cellbook',
    year: 2026,
    kind: 'product',
    tagline: 'A Windows spreadsheet app that opens and saves Excel files.',
    description: '',
    decision: '',
    broke: '',
    summary: 'A desktop spreadsheet app for Windows that works like Excel, with the same ribbon, menus and formulas. It opens and saves .xlsx and .csv files.',
    detail: 'The formula engine is HyperFormula and the grid is drawn on a canvas.',
    tech: ['Electron', 'React', 'HyperFormula'],
    caseStudy: {
      decisions: [
        'The formula engine is HyperFormula and the grid is drawn on a canvas.',
        'It reads and writes .xlsx and .csv files. The Windows installer registers those file types.',
      ],
    },
    links: { live: '', github: 'https://github.com/dhruv4740/cellbook' },
  },
];

// Anchors are authored against the modeled room. `ref` points at a project id,
// or one of the special values: 'lab', 'about', 'contact'.
export const anchors = [
  {
    id: 'monitor',
    label: 'Monitor',
    ref: 'lab',
    readout: 'READY',
    body: 'Apps, sketches and projects, running live on the desk computer.',
  },
  {
    id: 'resume',
    label: 'Résumé',
    ref: 'contact',
    readout: 'READ RÉSUMÉ',
    body: 'One page: experience, highlights, education and skills.',
    href: '/resume/',
    hrefLabel: 'OPEN THE RÉSUMÉ PAGE',
  },
  {
    id: 'window',
    label: 'Contact',
    ref: 'contact',
    readout: 'GET IN TOUCH',
    body: `Based in ${identity.location}. Reach me at ${contact.email}.`,
    href: `mailto:${contact.email}`,
    hrefLabel: 'EMAIL ME',
  },
];

// /work sections after the featured cards, in display order.
export const blinkTools = [
  { id: 'outreach', name: 'Creator outreach pipeline', detail: 'Works with YouTube and Gmail. An AI model drafts each message and a human approves it before every send.' },
  { id: 'links', name: 'Link-building engine', detail: 'Found and ranked 676 websites that might link to Blink, and pulled their contact details.' },
  { id: 'seo', name: 'SEO and AI-search mention tracking', detail: 'Checked how often Blink shows up in Google and in AI chat answers, across 18 common questions.' },
  { id: 'reddit', name: 'Reddit growth copilot', detail: 'A Chrome extension that drafts replies to Reddit threads with AI. Reddit was 29.85% of Blink social traffic in Jun 2026.' },
];

export const personalProjectIds = ['cellbook', 'blackout', 'basket'];

export const hackathonProjectIds = ['darksentinel', 'hexfence', 'crisiswatch', 'fraud'];

// The cards in the "Featured" band, after Blink (built from experience[0]).
export const featuredProjectIds = ['focuslock', 'expense'];

// Facts only, taken from public/resume.pdf. Projects with no résumé line get none.
export const whatIDid = {
  focuslock: 'An Android app and a Windows app, kept in sync. Over 250 automated tests check it. Every change builds a signed Android install file and a Windows installer by itself.',
  portfolio3d: 'The site checks each visitor’s device and serves a full 3D room, a lighter phone version, or a plain page if 3D is not supported. It holds 30 to 60 frames per second on a laptop without a dedicated graphics card.',
  darksentinel: 'Team project. I built the dashboards and the step that sends only unclear cases to an AI model, which keeps the cost low.',
  blackout: 'It unlocks with a fingerprint, has a one-tap button in the quick settings menu, and steps aside for calls and alarms. It never uses the internet.',
  hexfence: 'Team project. I built the guard that stops a wallet paying a lookalike address, the payment check that runs inside the Safe wallet app, and the warning screen in the browser extension.',
};

// Project pages at /projects/<slug>/ (built by scripts/seo-pages.mjs). Only projects with case-study or what-I-did text get one.
// `blink` is the Blink.new internship (experience[0]), the rest are project ids.
export const projectSlugs = {
  blink: 'blink-growth-tools',
  focuslock: 'focuslock',
  expense: 'expense-tracker',
  basket: 'basketproof',
  darksentinel: 'darksentinel',
  hexfence: 'hexfence',
  portfolio3d: '3d-portfolio',
  blackout: 'blackout',
  crisiswatch: 'fact-or-cap',
  fraud: 'f-shield',
  cellbook: 'cellbook',
};

// Answer-first summary for each /projects/<slug>/ page: what it is, what I did, the result.
// Read by scripts/seo-pages.mjs only (page top, meta description, llms files). Facts come from the project text above.
export const answerSummaries = {
  blink: 'The Blink.new growth tools are four internal tools I built alone as a growth intern at Blink.new. They cover creator outreach, link building, AI-search tracking and a Reddit copilot. I sourced 650 leads and sent 489 emails, and 41 of 228 contacted creators replied (18%).',
  focuslock: 'FocusLock is a screen-time limiter for Android and Windows. I built the Android app and the Windows app and kept them in sync, so one daily allowance covers both. Over 250 automated tests check it, and every update builds an Android app and a Windows installer automatically.',
  expense: 'Expense Tracker is a phone app that reads your payment texts and logs each expense for you. I built it with React Native and Kotlin. Everything stays on the phone, with no account and no cloud.',
  basket: 'BasketProof works out the final grocery cart total on Zepto, Instamart and Blinkit, after fees. I am rebuilding the interface now. If it cannot fetch a price, it says so and never shows a guess.',
  darksentinel: 'DarkSentinel is a team project that watches network traffic for signs of dark-web use. I built the dashboards and the step that sends only unclear cases to an AI model, which keeps the cost low. It was a top 5 finalist in its problem statement at the Secure AI Software & Systems Hackathon in 2026.',
  hexfence: 'HexFence is a wallet guard that refuses to pay a lookalike of an address you trust. At ETHGlobal Mumbai 2026 I built the guard, the payment check inside the Safe wallet app and the browser warning screen, with a team. On one day of real Ethereum transfers it flagged about 47,000 suspected lookalikes.',
  portfolio3d: '3D Portfolio is this site. It is a 3D studio room whose monitor runs live demos of my other projects. It serves a 3D room, a lighter phone version or a plain page, and it holds 30 to 60 frames per second on a laptop without a dedicated graphics card.',
  blackout: 'Blackout is an Android app that turns an OLED phone screen fully black while audio keeps playing, which saves battery. I built it in Kotlin. It unlocks with a fingerprint, steps aside for calls and alarms, and never uses the internet.',
  crisiswatch: 'Fact or Cap checks a claim against more than 10 sources and returns a verdict with its evidence, in English or Hindi. I built it at MumbaiHacks 2025 on LangGraph, so every verdict follows steps you can trace. It also answers over WhatsApp.',
  fraud: "F-Shield flags likely fraud in a small business's transactions. You upload a CSV file and a trained XGBoost model scores each transaction on a Flask dashboard. We built it as a team and won Innovathon 2025.",
  cellbook: 'Cellbook is a Windows spreadsheet app that works like Excel. It opens and saves .xlsx and .csv files and runs formulas through HyperFormula. I built it with Electron and React.',
};

// Short questions a recruiter or answer engine would ask. Rendered on the home page (Work.jsx and the crawlable block)
// and emitted as FAQPage JSON-LD. Answers are first person and reuse facts from identity, education, skills, experience and contact above.
export const faq = [
  { q: 'Who is Dhruv Kothari?', a: `I'm ${identity.name}, a software engineer in Mumbai. I study Information Technology at ${education.school}, in my third year. I was a growth intern at Blink.new (YC) from January to October 2026.` },
  { q: 'What does Dhruv build?', a: 'I build Android apps, growth tools and hackathon projects. My skills include Kotlin, React, Python and Firebase.' },
  { q: "What is Dhruv's strongest project?", a: 'The featured projects are the best place to start. They are the Blink.new growth tools, FocusLock and Expense Tracker. At Blink I built four internal tools, and 18% of the creators I contacted replied.' },
  { q: 'Is Dhruv available for internships?', a: 'Yes. I am open now to remote software engineering and growth engineering internships.' },
  { q: 'How can I contact Dhruv?', a: `Email ${contact.email}. I am also on GitHub (${contact.githubLabel}) and LinkedIn, and my résumé is at dhruvkothari.com/resume/.` },
];
