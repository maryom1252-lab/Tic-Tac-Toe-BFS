(() => {
  if (window.__OX_I18N_INIT__) return;
  window.__OX_I18N_INIT__ = true;

  const STORAGE_KEY = "ox_lab_lang";
  let currentLang = localStorage.getItem(STORAGE_KEY) === "ar" ? "ar" : "en";
  let isApplying = false;

  // Store original English string for every mutated TextNode so EN restore is 100% lossless
  const nodeMeta = new WeakMap();

  const SKIP_SELECTOR = [
    "script", "style", "noscript", "code", "pre",
    "[data-i18n-skip]",
    "#boardGrid",
    "#treeCanvasWrap",
    "#metricTime", "#metricNodes", "#metricMem", "#metricDepth",
    "#scoreHuman", "#scoreDraw", "#scoreAi",
  ].join(",");

  const EXACT = new Map([
    // Header & Modes
    ["Tic-Tac-Toe Lab", "مختبر إكس أو الذكي"],
    ["Classical Uninformed & Informed Search", "خوارزميات البحث الكلاسيكية (غير الموجّهة والموجّهة)"],
    ["Human vs AI Lab", "مختبر لاعب ضد الذكاء الاصطناعي"],
    ["2 Players (1v1 Local)", "لاعبان (١ ضد ١ محلياً)"],
    ["Head-to-head on the same device · Live Dead-Draw guard", "مواجهة مباشرة على نفس الجهاز · كاشف التعادل المضمون"],
    ["AI vs AI Arena", "حلبة الذكاء الاصطناعي ضد نفسه"],
    ["Watch search engines compete move by move", "شاهد محركات البحث تتنافس نقلة بنقلة"],

    // Top Buttons
    ["Inspect", "فحص"],
    ["Board Votes", "تصويت البورد"],
    ["Search Tree", "شجرة البحث"],
    ["Compare", "مقارنة"],
    ["Benchmark", "اختبار الأداء"],

    // Mode Tabs & Controls
    ["Human vs AI", "أنت ضد AI"],
    ["2 Players", "لاعبان"],
    ["AI vs AI", "AI ضد AI"],
    ["You First", "أنت أولاً"],
    ["AI First", "الـ AI أولاً"],
    ["Algorithm", "الخوارزمية"],
    ["Depth Limit", "حد العمق"],
    ["DLS Limit", "حد عمق DLS"],
    ["New Round", "جولة جديدة"],
    ["Undo", "تراجع"],
    ["Reset", "إعادة ضبط"],
    ["Replay", "إعادة العرض"],
    ["Replay Path", "إعادة المسار"],
    ["Start Match", "ابدأ المباراة"],
    ["Pause Match", "إيقاف مؤقت"],
    ["Rematch", "إعادة المباراة"],
    ["Step", "خطوة"],
    ["AI vs AI Live Arena", "حلبة الذكاء الاصطناعي المباشرة"],
    ["1–9 · Z Undo · R Reset", "١–٩ للعب · Z تراجع · R إعادة"],
    ["1-9 · Z Undo · R Reset", "١–٩ للعب · Z تراجع · R إعادة"],

    // Right Telemetry Panel
    ["Score", "النتيجة"],
    ["YOU (X)", "أنت (X)"],
    ["DRAWS", "التعادل"],
    ["DRAW", "التعادل"],
    ["PLAYER 1 (X)", "لاعب ١ (X)"],
    ["PLAYER 2 (O)", "لاعب ٢ (O)"],
    ["Last Move", "آخر نقلة"],
    ["Time", "الوقت"],
    ["Nodes", "العُقد (Nodes)"],
    ["Peak RAM", "أقصى ذاكرة RAM"],
    ["Depth", "العمق"],
    ["Uninformed", "بحث غير موجّه"],
    ["Informed", "بحث موجّه (Heuristic)"],
    ["Structure", "بنية البيانات"],
    ["Space", "الذاكرة"],
    ["Moves", "سجل النقلات"],
    ["Clear", "مسح"],
    ["Play a move to record live search metrics.", "العب نقلة لتسجيل قياسات البحث مباشرة."],

    // Algorithm Names, Notes & Data Structures
    ["Breadth-First Search", "البحث بالعرض أولاً (BFS)"],
    ["Depth-First Search", "البحث بالعمق أولاً (DFS)"],
    ["Depth-Limited Search", "البحث محدود العمق (DLS)"],
    ["Iterative Deepening Search", "البحث المتعمّق التكراري (IDS)"],
    ["Greedy Best-First Search", "البحث الجشع الأفضل أولاً (Greedy)"],
    ["Queue (deque)", "طابور (Queue)"],
    ["Recursion / Stack", "مكدس / استدعاء ذاتي (Stack)"],
    ["Depth-Limited Stack", "مكدس محدود العمق"],
    ["Repeated DLS", "تكرار DLS تدريجياً"],
    ["Heuristic h(n)", "دالة إرشادية h(n)"],
    ["Explores level by level using a FIFO queue; guarantees shortest optimal path at higher RAM cost.", "يستكشف مستوى بمستوى باستخدام طابور FIFO؛ يضمن أقصر مسار مثالي لكن باستهلاك ذاكرة أعلى."],
    ["Explores deep branches first using a stack/recursion; very low memory footprint.", "يستكشف الفروع بعمق أولاً باستخدام Stack؛ استهلاك ذاكرة منخفض جداً."],
    ["Runs DFS up to a fixed depth cutoff l to prevent deep exploration; incomplete if solution is deeper.", "يشغّل DFS حتى حد عمق ثابت l؛ سريع لكنه قد يخطئ إذا كان الحل أعمق من l."],
    ["Repeats DLS with limit = 1, 2, ...; combines BFS optimality with DFS low memory.", "يكرر DLS بعمق ١، ٢، ...؛ يجمع بين مثالية BFS وقلة ذاكرة DFS."],
    ["Uses a heuristic function h(n) to prioritize promising board states; fast but not guaranteed optimal.", "يستخدم دالة إرشادية h(n) لتقييم الحالات؛ سريع لكنه لا يضمن الحل الأمثل دائماً."],

    // Status & Notices
    ["Your turn — play X", "دورك الآن — العب X"],
    ["Player 1's turn — play X", "دور اللاعب ١ — العب X"],
    ["Player 2's turn — play O", "دور اللاعب ٢ — العب O"],
    ["You win this round", "لقد فزت بهذه الجولة!"],
    ["Player 1 (X) wins", "فاز اللاعب ١ (X)"],
    ["Player 2 (O) wins", "فاز اللاعب ٢ (O)"],
    ["Round ended in a draw", "انتهت الجولة بالتعادل"],
    ["Match paused", "تم إيقاف المباراة مؤقتاً"],
    ["Move undone — your turn (X)", "تم التراجع — دورك الآن (X)"],
    ["Move undone — Player 1 (X) turn", "تم التراجع — دور اللاعب ١ (X)"],
    ["Move undone — Player 2 (O) turn", "تم التراجع — دور اللاعب ٢ (O)"],
    ["Move undone — waiting for next move.", "تم التراجع — بانتظار النقلة التالية."],
    ["Undid last move", "تم التراجع عن آخر نقلة"],
    ["Scores reset", "تم تصفير النتائج"],
    ["Session log cleared", "تم مسح سجل الجلسة"],
    ["Inspect mode active — coordinates and last decision highlighted.", "وضع الفحص نشط — الإحداثيات وآخر قرار مميّزة على البورد."],
    ["Dead-Draw detected: zero winning lines remain for either player.", "تم رصد تعادل مضمون: لم تعد هناك أي فرصة فوز لأي طرف."],
    ["Local 1v1 active — press Benchmark anytime to see what the AI would play.", "وضع ١ ضد ١ نشط — اضغط اختبار الأداء في أي لحظة لترى ماذا سيلعب الـ AI."],

    // Pro Lab: Problem Inspector & Presets
    ["problem.py Live Inspector", "فاحص ملف problem.py المباشر"],
    ["is_goal() = False (Ongoing)", "is_goal() = خطأ (اللعبة مستمرة)"],
    ["is_goal() = True (Draw)", "is_goal() = صح (تعادل)"],
    ["is_goal() = True (X Wins)", "is_goal() = صح (فوز X)"],
    ["is_goal() = True (O Wins)", "is_goal() = صح (فوز O)"],
    ["construct_path(came_from, current_state)", "construct_path() — بناء مسار الحل خطوة بخطوة"],
    ["Start", "البداية"],
    ["Empty board — play a move or load a preset to trace construct_path()", "البورد فارغة — العب نقلة أو اختر سيناريو جاهز لتتبّع construct_path()"],
    ["Terminal state — 0 legal neighbors", "حالة نهائية — لا توجد حالات تالية"],
    ["1-Click Defense Presets (Test Cases)", "سيناريوهات المناقشة الجاهزة (ضغطة واحدة)"],
    ["Win in 1", "فوز في نقلة"],
    ["Must Block", "صد إجباري"],
    ["Diagonal Fork Trap", "فخ الشوكة القطرية"],
    ["DLS Cutoff Trap (l=1)", "فخ قطع عمق DLS (l=1)"],

    // Board Votes & Replay
    ["ALL AGREE", "اتفاق كامل"],
    ["SPLIT VOTE", "انقسام في الآراء"],
    ["Initial empty state", "الحالة الابتدائية الفارغة"],
    ["Stop", "إيقاف"],
    ["Computing moves for all active algorithms...", "جاري حساب قرارات جميع الخوارزميات النشطة..."],
    ["Running fair benchmark on current board...", "جاري تشغيل مقارنة عادلة على البورد الحالية..."],
    ["Benchmarking full empty board...", "جاري اختبار البورد الفارغة بالكامل..."],
    ["Play a few moves first to replay the path", "العب بعض النقلات أولاً لتتمكن من إعادة المسار"],
    ["Round finished — reset or undo to compare moves", "انتهت الجولة — أعد التشغيل أو تراجع للمقارنة"],
    ["Round finished — click Undo or New Round to benchmark", "انتهت الجولة — اضغط تراجع أو جولة جديدة لبدء المقارنة"],
    ["Wait for the current search to finish", "انتظر حتى ينتهي البحث الحالي"],
    ["Wait for current search to finish", "انتظر حتى ينتهي البحث الحالي"],
    ["Wait for AI move to finish", "انتظر حتى تنتهي نقلة الذكاء الاصطناعي"],
    ["Run a Benchmark first to export CSV", "شغّل اختبار الأداء أولاً لتصدير ملف CSV"],

    // Benchmark & Compare Modal
    ["BENCHMARK", "اختبار الأداء"],
    ["Algorithm Comparison", "مقارنة الخوارزميات"],
    ["Same-Board Benchmark", "سباق نفس البورد"],
    ["Session Averages", "متوسطات الجلسة"],
    ["Run on Current Board", "تشغيل على البورد الحالية"],
    ["No Moves Recorded in This Session", "لا توجد نقلات مسجلة في هذه الجلسة"],
    ["Play against any AI algorithm to build session averages, or run a live Same-Board Benchmark right now.", "العب ضد أي خوارزمية لبناء متوسطات الجلسة، أو شغّل سباق نفس البورد الآن."],
    ["Run Live Benchmark Now", "شغّل المقارنة الآن"],
    ["Ready to Benchmark Current Board", "جاهز لمقارنة البورد الحالية"],
    ["Run BFS, DFS, and IDS on the exact same board position for a fair RAM, nodes, and speed race.", "شغّل الخوارزميات على نفس البورد بالضبط لسباق عادل في الذاكرة والعُقد والسرعة."],
    ["Peak RAM Usage", "أقصى استهلاك للذاكرة (RAM)"],
    ["Nodes Explored", "العُقد المستكشفة (Nodes)"],
    ["Response Time", "زمن الاستجابة"],
    ["Algo", "الخوارزمية"],
    ["Owner", "المسؤول"],
    ["Move", "النقلة"],
    ["Avg RAM", "متوسط الرام"],
    ["Avg Nodes", "متوسط العُقد"],
    ["Avg Time", "متوسط الوقت"],
    ["Space Theory", "التعقيد المكاني"],
    ["Pending", "قريباً"],
    ["Clear Session Log", "مسح سجل الجلسة"],
    ["Print A4", "طباعة A4"],
    ["Export CSV", "تصدير CSV"],
    ["Done", "تم"],

    // Search Tree Modal
    ["Interactive Search Tree & Frontier Explorer", "شجرة البحث التفاعلية ومستكشف الـ Frontier"],
    ["Close", "إغلاق"],
    ["Chosen Move", "النقلة المختارة"],
    ["Goal State (Win)", "حالة هدف (فوز)"],
    ["Opponent Win Threat", "تهديد فوز الخصم"],
    ["DLS Cutoff", "قطع عمق DLS"],
    ["Tip: Click any Depth-1 board to expand its Depth-2 opponent responses", "نصيحة: اضغط على أي بورد في العمق ١ لعرض ردود الخصم في العمق ٢"],
    ["Frontier:", "الـ Frontier:"],
    ["Terminal board", "حالة نهائية"],

    // Footer Roles Bar
    ["Web GUI & Server (Bonus):", "واجهة الويب والسيرفر (بونص):"],
    ["Problem Setup (problem.py):", "إعداد المشكلة (problem.py):"],
    ["Active Engines:", "المحركات النشطة:"],
    ["Zero External Dependencies", "بدون مكتبات خارجية"],
  ]);

  const PATTERNS = [
    [/^ROUND\s+(\d+)$/, "الجولة $1"],
    [/^Owner:\s*(.+)$/, "المسؤول: $1"],
    [/^(\d+)\/(\d+)\s+Engines Active$/, "$1/$2 محركات نشطة"],
    [/^(.+?)\s+wins this round$/, "فازت $1 بهذه الجولة"],
    [/^(.+?)\s+\((X|O)\)\s+wins$/, "فاز $1 ($2)"],
    [/^(.+?)\s+\((X|O)\)\s+is searching\.\.\.$/, "$1 ($2) جاري البحث..."],
    [/^(.+?)\s+\((X|O)\)\s+searching full empty board\.\.\.$/, "$1 ($2) يبحث في البورد الفارغة بالكامل..."],
    [/^Ready:\s*(.+?)\s+\(X\)\s+vs\s+(.+?)\s+\(O\)$/, "جاهز: $1 (X) ضد $2 (O)"],
    [/^Next:\s*(.+?)\s+\((X|O)\)$/, "التالي: $1 ($2)"],
    [/^Switched to\s+(.+)$/, "تم التبديل إلى $1"],
    [/^Loaded preset:\s*(.+)$/, "تم تحميل السيناريو: $1"],
    [/^Preset loaded:\s*(.+?)\s+\((X|O) to play\)$/, "سيناريو جاهز: $1 (الدور على $2)"],
    [/^Exported\s+(.+)$/, "تم تصدير $1"],
    [/^REPLAY\s+(\d+\/\d+)$/, "إعادة $1"],
    [/^(.+?)\.py not added yet \((.+?)\)$/, "ملف $1.py لم يُضف بعد ($2)"],
    [
      /^get_neighbors\(board,\s*"(X|O)"\)\s*[—-]\s*(\d+)\s+successor states\s*\(hover to highlight, click to play\)$/,
      'get_neighbors(board, "$1") — $2 حالة تالية (مرّر للتحديد أو اضغط للعب)',
    ],
    [
      /^Exact same board \((\d+) empty cells, turn: (X|O)\)\s*[—-]\s*fair head-to-head comparison\.$/,
      "نفس البورد تماماً ($1 خانات فارغة، الدور: $2) — مقارنة عادلة مباشرة.",
    ],
    [
      /^Cumulative averages across (\d+) AI moves? played in this session\.$/,
      "المتوسطات التراكمية عبر $1 نقلة للذكاء الاصطناعي في هذه الجلسة.",
    ],
    [
      /^Consensus: All (\d+) active engines agree on the exact same move\.$/,
      "إجماع كامل: جميع المحركات النشطة ($1) اتفقت على نفس النقلة.",
    ],
    [
      /^Divergence detected: Active engines split across (\d+) different cells!$/,
      "اختلاف في القرار: المحركات انقسمت على $1 خانات مختلفة!",
    ],
    [
      /^Playing against (.+?)\. Watch the dark telemetry card after each move\.$/,
      "أنت تلعب ضد $1. راقب بطاقة القياسات بعد كل نقلة.",
    ],
    [
      /^Arena ready: (.+?) \(X\) vs (.+?) \(O\)\. Use Step for move-by-move inspection\.$/,
      "الحلبة جاهزة: $1 (X) ضد $2 (O). استخدم زر خطوة للفحص نقلة بنقلة.",
    ],
    [
      /^—\s*Queue \(FIFO\)\s*[—-]\s*expands all Depth-1 nodes before visiting Depth-2$/,
      "— طابور FIFO: يستكشف كل عُقد العمق ١ قبل الانتقال للعمق ٢",
    ],
    [
      /^—\s*Stack \(LIFO\)\s*[—-]\s*dives fully down the first branch before backtracking$/,
      "— مكدس LIFO: يتعمق بالكامل في أول فرع قبل التراجع",
    ],
    [
      /^—\s*Limited Stack\s*[—-]\s*stops expanding past depth limit l = (\d+)$/,
      "— مكدس محدود: يتوقف عن التوسّع بعد حد العمق l = $1",
    ],
    [
      /^—\s*Repeated DLS\s*[—-]\s*runs l = 1, 2, \.\.\. until the optimal solution depth$/,
      "— تكرار DLS: يختبر العمق 1، 2، ... حتى يصل للحل الأمثل",
    ],
    [
      /^—\s*Priority Heuristic h\(n\)\s*[—-]\s*picks the highest immediate heuristic score$/,
      "— دالة إرشادية h(n): تختار أعلى تقييم فوري",
    ],
    [/^(.+?)\s+\(pending\)$/, "$1 (قريباً)"],
  ];

  function translateText(raw) {
    if (!raw) return raw;
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    const core = raw.trim();
    if (!core) return raw;

    if (EXACT.has(core)) return lead + EXACT.get(core) + trail;

    for (const [re, rep] of PATTERNS) {
      if (re.test(core)) {
        return lead + core.replace(re, rep) + trail;
      }
    }
    return raw;
  }

  function isSkippedNode(node) {
    const parent = node.parentElement;
    if (!parent) return true;
    return Boolean(parent.closest(SKIP_SELECTOR));
  }

  function processTextNode(node) {
    if (!node || node.nodeType !== Node.TEXT_NODE) return;
    if (isSkippedNode(node)) return;

    const val = node.nodeValue;
    if (!val || !val.trim()) return;

    let rec = nodeMeta.get(node);
    if (!rec) {
      rec = { en: val, ar: null };
      nodeMeta.set(node, rec);
    } else if (val !== rec.ar && val !== rec.en) {
      // Underlying app updated this node with fresh English text
      rec.en = val;
      rec.ar = null;
    }

    if (currentLang === "ar") {
      if (rec.ar === null) rec.ar = translateText(rec.en);
      if (node.nodeValue !== rec.ar) node.nodeValue = rec.ar;
    } else {
      if (node.nodeValue !== rec.en) node.nodeValue = rec.en;
    }
  }

  function applyLanguageToSubtree(root = document.body) {
    if (!root || isApplying) return;
    isApplying = true;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        processTextNode(n);
      }
    } finally {
      isApplying = false;
    }
  }

  function updateToggleBtn() {
    const btn = document.getElementById("langToggleBtn");
    if (!btn) return;
    const isAr = currentLang === "ar";
    btn.classList.toggle("is-ar", isAr);
    btn.innerHTML = isAr
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg><span>EN</span>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg><span>عربي</span>`;
    btn.title = isAr ? "Switch to English" : "التبديل إلى العربية";
  }

  function setLanguage(lang) {
    currentLang = lang === "ar" ? "ar" : "en";
    localStorage.setItem(STORAGE_KEY, currentLang);
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    updateToggleBtn();
    applyLanguageToSubtree(document.body);
  }

  function mountToggleBtn() {
    if (document.getElementById("langToggleBtn")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "langToggleBtn";
    btn.className = "pro-lang-btn";
    btn.setAttribute("data-i18n-skip", "true");
    btn.addEventListener("click", () => setLanguage(currentLang === "ar" ? "en" : "ar"));

    const anchor = document.getElementById("themeBtn") || document.getElementById("benchmarkBtn");
    if (anchor) anchor.insertAdjacentElement("beforebegin", btn);
    else document.body.prepend(btn);
    updateToggleBtn();
  }

  function startObserver() {
    const observer = new MutationObserver((mutations) => {
      if (isApplying || currentLang !== "ar") return;
      isApplying = true;
      try {
        for (const m of mutations) {
          if (m.type === "characterData") {
            processTextNode(m.target);
          } else if (m.type === "childList") {
            for (const added of m.addedNodes) {
              if (added.nodeType === Node.TEXT_NODE) {
                processTextNode(added);
              } else if (added.nodeType === Node.ELEMENT_NODE) {
                const w = document.createTreeWalker(added, NodeFilter.SHOW_TEXT);
                let tn;
                while ((tn = w.nextNode())) processTextNode(tn);
              }
            }
          }
        }
      } finally {
        isApplying = false;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  window.__OX_I18N__ = {
    setLanguage,
    getLanguage: () => currentLang,
    refresh: () => applyLanguageToSubtree(document.body),
  };

  window.addEventListener("ox:statechange", () => {
    if (currentLang === "ar") setTimeout(() => applyLanguageToSubtree(document.body), 20);
  });

  const boot = () => {
    mountToggleBtn();
    startObserver();
    setLanguage(currentLang);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
