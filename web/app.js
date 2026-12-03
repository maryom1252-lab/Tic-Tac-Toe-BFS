(() => {
  const WINNING_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const state = {
    algorithms: [],
    currentAlgo: "IDS",
    dlsLimit: 3,
    board: Array(9).fill(""),
    gameOver: false,
    thinking: false,
    winner: null,
    winningLine: null,
    round: 1,
    sessionId: 0,
    scores: { human: 0, draw: 0, ai: 0 },
    history: {},
    moveLog: [],
    soundEnabled: true,
  };

  const $ = (id) => document.getElementById(id);

  let audioCtx = null;
  function playTone(kind) {
    if (!state.soundEnabled) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;

      const note = (freq, dur, offset = 0, vol = 0.045, wave = "triangle") => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(vol, now + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      };

      if (kind === "human") note(520, 0.07);
      else if (kind === "ai") note(360, 0.09, 0, 0.045, "sine");
      else if (kind === "win") {
        note(523.25, 0.14, 0);
        note(659.25, 0.14, 0.09);
        note(783.99, 0.22, 0.18, 0.055);
      } else if (kind === "draw") {
        note(330, 0.12, 0, 0.04, "sine");
        note(293.66, 0.16, 0.1, 0.04, "sine");
      }
    } catch {}
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2400);
  }

  function ghostSvg() {
    return `
      <svg class="ghost-mark" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round">
        <line x1="22" y1="22" x2="78" y2="78"></line>
        <line x1="78" y1="22" x2="22" y2="78"></line>
      </svg>`;
  }

  function markSvg(symbol) {
    if (symbol === "X") {
      return `
        <svg class="mark-svg" viewBox="0 0 100 100">
          <line class="mark-x-line" x1="20" y1="20" x2="80" y2="80"></line>
          <line class="mark-x-line line-2" x1="80" y1="20" x2="20" y2="80"></line>
        </svg>`;
    }
    return `
      <svg class="mark-svg" viewBox="0 0 100 100">
        <circle class="mark-o-circle" cx="50" cy="50" r="32"></circle>
      </svg>`;
  }

  function checkLocalWinner(board) {
    for (const line of WINNING_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line };
      }
    }
    return board.includes("") ? { winner: null, line: null } : { winner: "Draw", line: null };
  }

  function initBoardDOM() {
    const grid = $("boardGrid");
    grid.innerHTML = "";
    grid.setAttribute("aria-busy", "false");
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cell";
      btn.setAttribute("aria-label", `Cell ${i + 1}`);
      btn.innerHTML = `<span class="cell-index">${i + 1}</span>${ghostSvg()}`;
      btn.addEventListener("click", () => handleHumanMove(i));
      grid.appendChild(btn);
    }
  }

  function renderCell(index, symbol) {
    const cell = $("boardGrid").children[index];
    if (!cell) return;
    cell.classList.add("is-filled");
    cell.disabled = true;
    cell.innerHTML = `<span class="cell-index">${index + 1}</span>${markSvg(symbol)}`;
  }

  function setBoardDisabled(disabled) {
    const grid = $("boardGrid");
    grid.setAttribute("aria-busy", state.thinking ? "true" : "false");
    const cells = grid.children;
    for (let i = 0; i < 9; i++) {
      cells[i].disabled = disabled || state.board[i] !== "" || state.gameOver;
    }
  }

  function setStatus(text, mode = "turn") {
    $("statusText").textContent = text;
    const pill = $("statusPill");
    pill.className = "status-pill";
    if (mode !== "turn") pill.classList.add(`is-${mode}`);
  }

  // Uses offsetLeft/offsetTop so CSS hover/win transforms never shift the strike line
  function drawWinningLine(line, winner) {
    const overlay = $("winOverlay");
    overlay.innerHTML = "";
    if (!line) return;

    const cells = $("boardGrid").children;
    line.forEach((idx) => cells[idx].classList.add(winner === "X" ? "is-win-x" : "is-win-o"));

    const startCell = cells[line[0]];
    const endCell = cells[line[2]];

    const x1 = startCell.offsetLeft + startCell.offsetWidth / 2;
    const y1 = startCell.offsetTop + startCell.offsetHeight / 2;
    const x2 = endCell.offsetLeft + endCell.offsetWidth / 2;
    const y2 = endCell.offsetTop + endCell.offsetHeight / 2;
    const len = Math.hypot(x2 - x1, y2 - y1);

    const svgLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    svgLine.setAttribute("x1", x1);
    svgLine.setAttribute("y1", y1);
    svgLine.setAttribute("x2", x2);
    svgLine.setAttribute("y2", y2);
    svgLine.setAttribute("class", "win-strike-line");
    svgLine.setAttribute("stroke", winner === "X" ? "var(--x-color)" : "var(--o-color)");
    svgLine.style.strokeDasharray = `${len}`;
    svgLine.style.strokeDashoffset = `${len}`;

    overlay.appendChild(svgLine);
    requestAnimationFrame(() => { svgLine.style.strokeDashoffset = "0"; });
  }

  function finishRound(winner, line) {
    state.gameOver = true;
    state.thinking = false;
    state.winner = winner;
    state.winningLine = line;
    setBoardDisabled(true);

    if (winner === "X") {
      state.scores.human += 1;
      setStatus("You win this round", "win-x");
      drawWinningLine(line, "X");
      playTone("win");
    } else if (winner === "O") {
      state.scores.ai += 1;
      setStatus(`${state.currentAlgo} wins this round`, "win-o");
      drawWinningLine(line, "O");
      playTone("win");
    } else {
      state.scores.draw += 1;
      setStatus("Round ended in a draw", "draw");
      playTone("draw");
    }
    updateScoreboard();
  }

  async function handleHumanMove(index) {
    if (state.gameOver || state.thinking || state.board[index] !== "") return;

    state.board[index] = "X";
    renderCell(index, "X");
    playTone("human");

    const local = checkLocalWinner(state.board);
    if (local.winner) {
      finishRound(local.winner, local.line);
      return;
    }

    const session = state.sessionId;
    const algo = state.currentAlgo;
    state.thinking = true;
    setBoardDisabled(true);
    setStatus(`${algo} is searching...`, "thinking");

    try {
      const [res] = await Promise.all([
        fetch("/api/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            algorithm: algo,
            board: state.board,
            dls_limit: state.dlsLimit,
          }),
        }),
        new Promise((r) => setTimeout(r, 200)),
      ]);

      const data = await res.json();
      if (session !== state.sessionId) return;
      if (!res.ok) throw new Error(data.error || "Move failed");

      state.thinking = false;
      recordStats(algo, data.move, data.stats);

      if (data.move !== null && data.move !== undefined && state.board[data.move] === "") {
        state.board[data.move] = "O";
        renderCell(data.move, "O");
        playTone("ai");
      }

      if (data.winner) {
        finishRound(data.winner, data.winning_line);
      } else {
        setBoardDisabled(false);
        setStatus("Your turn — play X");
      }
    } catch (err) {
      if (session !== state.sessionId) return;
      state.thinking = false;
      setBoardDisabled(false);
      setStatus("Your turn — play X");
      showToast(err.message || "Backend error");
    }
  }

  function recordStats(algo, moveIdx, stats) {
    if (!stats) return;
    const t = typeof stats.time_ms === "number" ? `${stats.time_ms.toFixed(1)} ms` : "—";
    const n = typeof stats.nodes === "number" ? stats.nodes.toLocaleString() : "—";
    const d = stats.depth !== null && stats.depth !== undefined ? String(stats.depth) : "—";

    $("metricTime").textContent = t;
    $("metricNodes").textContent = n;
    $("metricDepth").textContent = d;

    state.history[algo] = state.history[algo] || [];
    state.history[algo].push(stats);

    state.moveLog.unshift({ algo, cell: moveIdx != null ? moveIdx + 1 : "—", nodes: n, time: t });
    if (state.moveLog.length > 25) state.moveLog.pop();
    renderMoveLog();
  }

  function renderMoveLog() {
    const list = $("moveLog");
    if (!state.moveLog.length) {
      list.innerHTML = `<li class="log-empty">Play a move to record live search metrics.</li>`;
      return;
    }
    list.innerHTML = state.moveLog
      .map((e) => `
        <li class="log-row">
          <span class="log-row-left"><span class="log-algo">${e.algo}</span><span>Cell ${e.cell}</span></span>
          <span class="log-meta">${e.nodes} nodes · ${e.time}</span>
        </li>`)
      .join("");
  }

  function updateScoreboard() {
    $("scoreHuman").textContent = String(state.scores.human);
    $("scoreDraw").textContent = String(state.scores.draw);
    $("scoreAi").textContent = String(state.scores.ai);
    $("roundCounter").textContent = `ROUND ${String(state.round).padStart(2, "0")}`;
  }

  function resetRound(bumpRound = true) {
    const hadMoves = state.board.some(Boolean);
    state.sessionId += 1;
    state.board = Array(9).fill("");
    state.gameOver = false;
    state.thinking = false;
    state.winner = null;
    state.winningLine = null;
    if (bumpRound && hadMoves) state.round += 1;

    $("winOverlay").innerHTML = "";
    initBoardDOM();
    setStatus("Your turn — play X");
    $("metricTime").textContent = "—";
    $("metricNodes").textContent = "—";
    $("metricDepth").textContent = "—";
    updateScoreboard();
  }

  function renderAlgoTabs() {
    const wrap = $("algoTabs");
    wrap.innerHTML = "";
    state.algorithms.forEach((algo) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "algo-tab";
      btn.textContent = algo.id;
      if (!algo.ready) btn.classList.add("is-pending");
      if (algo.id === state.currentAlgo) btn.classList.add("is-active");

      btn.addEventListener("click", () => {
        if (!algo.ready) {
          showToast(`${algo.id}.py not added yet (${algo.owner})`);
          return;
        }
        if (state.currentAlgo === algo.id) return;
        state.currentAlgo = algo.id;
        renderAlgoTabs();
        updateAlgoSpec();
        resetRound(false);
        showToast(`Switched to ${algo.name}`);
      });
      wrap.appendChild(btn);
    });
  }

  function renderDlsLevels() {
    const wrap = $("dlsLevels");
    wrap.innerHTML = "";
    for (let lvl = 1; lvl <= 6; lvl++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `dls-btn${state.dlsLimit === lvl ? " is-active" : ""}`;
      btn.textContent = String(lvl);
      btn.addEventListener("click", () => {
        state.dlsLimit = lvl;
        renderDlsLevels();
        resetRound(false);
      });
      wrap.appendChild(btn);
    }
  }

  function updateAlgoSpec() {
    const info = state.algorithms.find((a) => a.id === state.currentAlgo);
    if (!info) return;
    $("activeAlgoTag").textContent = info.id;
    $("ownerTag").textContent = info.owner;
    $("specTitle").textContent = info.name;
    $("specType").textContent = info.type;
    $("specNote").textContent = info.note;
    $("specStructure").textContent = info.structure;
    $("specTime").textContent = info.time;
    $("specSpace").textContent = info.space;
    $("dlsControl").classList.toggle("hidden", info.id !== "DLS");
  }

  function openCompareModal() {
    const rows = state.algorithms.map((a) => {
      const recs = state.history[a.id] || [];
      const avgTime = recs.length ? recs.reduce((s, r) => s + (r.time_ms || 0), 0) / recs.length : null;
      const nRecs = recs.filter((r) => typeof r.nodes === "number");
      const avgNodes = nRecs.length ? Math.round(nRecs.reduce((s, r) => s + r.nodes, 0) / nRecs.length) : null;
      return { ...a, moves: recs.length, avgTime, avgNodes };
    });

    const maxNodes = Math.max(1, ...rows.map((r) => r.avgNodes || 0));
    const maxTime = Math.max(0.1, ...rows.map((r) => r.avgTime || 0));

    const makeBars = (getter, maxVal, fmt, cls = "") =>
      rows.map((r) => {
        const v = getter(r);
        const pct = v !== null ? Math.max(6, (v / maxVal) * 100) : 0;
        return `
          <div class="bar-row">
            <div class="bar-head"><span>${r.id}</span><span>${v !== null ? fmt(v) : "—"}</span></div>
            <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
          </div>`;
      }).join("");

    $("chartSection").innerHTML = `
      <div class="chart-box">
        <div class="chart-title">Avg Nodes Explored</div>
        ${makeBars((r) => r.avgNodes, maxNodes, (v) => v.toLocaleString())}
      </div>
      <div class="chart-box">
        <div class="chart-title">Avg Response Time</div>
        ${makeBars((r) => r.avgTime, maxTime, (v) => `${v.toFixed(1)} ms`, "is-time")}
      </div>`;

    $("compareTableBody").innerHTML = rows.map((r) => `
      <tr>
        <td><strong>${r.id}</strong></td>
        <td>${r.owner}</td>
        <td>${r.moves}</td>
        <td>${r.avgTime !== null ? `${r.avgTime.toFixed(1)} ms` : "—"}</td>
        <td>${r.avgNodes !== null ? r.avgNodes.toLocaleString() : "—"}</td>
        <td>${r.space}</td>
      </tr>`).join("");

    $("compareModal").classList.remove("hidden");
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ox_lab_theme", theme);
    $("moonIcon").classList.toggle("hidden", theme === "dark");
    $("sunIcon").classList.toggle("hidden", theme === "light");
  }

  function bindEvents() {
    $("newRoundBtn").addEventListener("click", () => resetRound(true));
    $("resetScoresBtn").addEventListener("click", () => {
      state.scores = { human: 0, draw: 0, ai: 0 };
      state.round = 1;
      resetRound(false);
      showToast("Scores reset");
    });
    $("clearLogBtn").addEventListener("click", () => {
      state.moveLog = [];
      renderMoveLog();
    });
    $("compareBtn").addEventListener("click", openCompareModal);
    $("closeModalBtn").addEventListener("click", () => $("compareModal").classList.add("hidden"));
    $("doneModalBtn").addEventListener("click", () => $("compareModal").classList.add("hidden"));
    $("compareModal").addEventListener("click", (e) => {
      if (e.target === $("compareModal")) $("compareModal").classList.add("hidden");
    });
    $("clearHistoryBtn").addEventListener("click", () => {
      state.history = {};
      state.moveLog = [];
      renderMoveLog();
      openCompareModal();
      showToast("Benchmark cleared");
    });
    $("soundBtn").addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      $("soundOnIcon").classList.toggle("hidden", !state.soundEnabled);
      $("soundOffIcon").classList.toggle("hidden", state.soundEnabled);
    });
    $("themeBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });
    window.addEventListener("resize", () => {
      if (state.winningLine && state.winner) drawWinningLine(state.winningLine, state.winner);
    });
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") { $("compareModal").classList.add("hidden"); return; }
      if (!$("compareModal").classList.contains("hidden")) return;
      if (e.key >= "1" && e.key <= "9") handleHumanMove(Number(e.key) - 1);
      else if (e.key === "r" || e.key === "R") resetRound(true);
    });
  }

  async function init() {
    applyTheme(localStorage.getItem("ox_lab_theme") || "light");
    initBoardDOM();
    renderDlsLevels();
    bindEvents();
    try {
      const res = await fetch("/api/status");
      const data = await res.json();
      state.algorithms = data.algorithms || [];
      const first = state.algorithms.find((a) => a.id === "IDS" && a.ready)
        || state.algorithms.find((a) => a.ready);
      if (first) state.currentAlgo = first.id;
      renderAlgoTabs();
      updateAlgoSpec();
      updateScoreboard();
    } catch {
      showToast("Could not connect to Python server");
    }
  }

  init();
})();