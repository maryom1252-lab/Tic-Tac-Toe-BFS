(() => {
  const WINNING_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const state = {
    algorithms: [],
    mode: "human",        // "human" | "ai_vs_ai"
    starter: "human",     // "human" | "ai"
    currentAlgo: "IDS",
    aiX: "IDS",
    aiO: "BFS",
    aiTurn: "X",
    aiRunning: false,
    aiTimer: null,
    dlsLimit: 3,
    inspectMode: false,
    board: Array(9).fill(""),
    lastMoveIndex: null,
    undoStack: [],
    lastOutcome: null,    // "human" | "ai" | "draw" | null
    gameOver: false,
    thinking: false,
    winner: null,
    winningLine: null,
    round: 1,
    sessionId: 0,
    scores: { human: 0, draw: 0, ai: 0 },
    history: {},
    moveLog: [],
    lastBenchmark: null,
    benchmarking: false,
    modalTab: "benchmark",
    soundEnabled: true,
  };

  const $ = (id) => document.getElementById(id);

  function cellCoord(idx) {
    return `R${Math.floor(idx / 3) + 1}C${(idx % 3) + 1}`;
  }

  function formatRam(kb) {
    if (typeof kb !== "number") return "—";
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb.toFixed(1)} KB`;
  }

  // --- Subtle Web Audio tactile tones ---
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
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  // --- SVG & Board Rendering ---
  function ghostSvg() {
    return `
      <svg class="ghost-mark" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round">
        <line x1="22" y1="22" x2="78" y2="78"></line>
        <line x1="78" y1="22" x2="22" y2="78"></line>
      </svg>`;
  }

  function markSvg(symbol, animate = true) {
    const cls = animate ? "mark-svg" : "mark-svg no-anim";
    if (symbol === "X") {
      return `
        <svg class="${cls}" viewBox="0 0 100 100">
          <line class="mark-x-line" x1="20" y1="20" x2="80" y2="80"></line>
          <line class="mark-x-line line-2" x1="80" y1="20" x2="20" y2="80"></line>
        </svg>`;
    }
    return `
      <svg class="${cls}" viewBox="0 0 100 100">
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

  function cellLabel(i) {
    return state.inspectMode ? `${i + 1} · ${cellCoord(i)}` : String(i + 1);
  }

  function rebuildBoardDOM(animateIndex = -1) {
    const grid = $("boardGrid");
    grid.innerHTML = "";
    grid.classList.toggle("is-inspect", state.inspectMode);

    for (let i = 0; i < 9; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cell";
      btn.setAttribute("aria-label", `Cell ${i + 1}`);
      const sym = state.board[i];

      if (sym) {
        btn.classList.add("is-filled");
        btn.disabled = true;
        btn.innerHTML = `<span class="cell-index">${cellLabel(i)}</span>${markSvg(sym, i === animateIndex)}`;
        if (state.inspectMode && state.lastMoveIndex === i) {
          btn.classList.add("is-last-move");
          btn.insertAdjacentHTML("beforeend", `<span class="last-badge">LAST</span>`);
        }
      } else {
        btn.innerHTML = `<span class="cell-index">${cellLabel(i)}</span>${state.mode === "human" ? ghostSvg() : ""}`;
        btn.addEventListener("click", () => handleHumanMove(i));
      }
      grid.appendChild(btn);
    }

    setBoardDisabled(state.thinking || state.mode === "ai_vs_ai");
    if (state.winningLine && state.winner) {
      drawWinningLine(state.winningLine, state.winner);
    }
  }

  function placeAnimatedMark(index, symbol) {
    state.board[index] = symbol;
    state.lastMoveIndex = index;

    const cells = $("boardGrid").children;
    for (let i = 0; i < 9; i++) {
      cells[i].classList.remove("is-last-move");
      const oldBadge = cells[i].querySelector(".last-badge");
      if (oldBadge) oldBadge.remove();
    }

    const cell = cells[index];
    if (!cell) return;
    cell.classList.add("is-filled");
    cell.disabled = true;
    cell.innerHTML = `<span class="cell-index">${cellLabel(index)}</span>${markSvg(symbol, true)}`;
    if (state.inspectMode) {
      cell.classList.add("is-last-move");
      cell.insertAdjacentHTML("beforeend", `<span class="last-badge">LAST</span>`);
    }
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

  function drawWinningLine(line, winner) {
    const overlay = $("winOverlay");
    overlay.innerHTML = "";
    if (!line) return;

    const cells = $("boardGrid").children;
    line.forEach((idx) => cells[idx].classList.add(winner === "X" ? "is-win-x" : "is-win-o"));

    const sCell = cells[line[0]];
    const eCell = cells[line[2]];
    const x1 = sCell.offsetLeft + sCell.offsetWidth / 2;
    const y1 = sCell.offsetTop + sCell.offsetHeight / 2;
    const x2 = eCell.offsetLeft + eCell.offsetWidth / 2;
    const y2 = eCell.offsetTop + eCell.offsetHeight / 2;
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

  function updateUndoButton() {
    $("undoBtn").disabled = state.mode !== "human" || state.thinking || state.undoStack.length === 0;
  }

  function updateScoreboard() {
    $("scoreHuman").textContent = String(state.scores.human);
    $("scoreDraw").textContent = String(state.scores.draw);
    $("scoreAi").textContent = String(state.scores.ai);
    $("roundCounter").textContent = `ROUND ${String(state.round).padStart(2, "0")}`;

    if (state.mode === "human") {
      $("scoreXLabel").textContent = "YOU (X)";
      $("scoreOLabel").textContent = `${state.currentAlgo} (O)`;
    } else {
      $("scoreXLabel").textContent = `${state.aiX} (X)`;
      $("scoreOLabel").textContent = `${state.aiO} (O)`;
    }
  }

  function finishRound(winner, line) {
    state.gameOver = true;
    state.thinking = false;
    state.winner = winner;
    state.winningLine = line;
    stopAiLoop();
    setBoardDisabled(true);

    if (winner === "X") {
      state.scores.human += 1;
      state.lastOutcome = "human";
      const label = state.mode === "human" ? "You win this round" : `${state.aiX} (X) wins`;
      setStatus(label, "win-x");
      drawWinningLine(line, "X");
      playTone("win");
    } else if (winner === "O") {
      state.scores.ai += 1;
      state.lastOutcome = "ai";
      const label = state.mode === "human" ? `${state.currentAlgo} wins this round` : `${state.aiO} (O) wins`;
      setStatus(label, "win-o");
      drawWinningLine(line, "O");
      playTone("win");
    } else {
      state.scores.draw += 1;
      state.lastOutcome = "draw";
      setStatus("Round ended in a draw", "draw");
      playTone("draw");
    }
    updateScoreboard();
    updateUndoButton();
  }

  // --- Shared Backend Call for AI Turn ---
  async function requestAiMove(algoId, playerSymbol) {
    const session = state.sessionId;
    const emptyCount = state.board.filter((c) => c === "").length;
    state.thinking = true;
    setBoardDisabled(true);
    updateUndoButton();

    const searchMsg = emptyCount === 9
      ? `${algoId} (${playerSymbol}) searching full empty board...`
      : `${algoId} (${playerSymbol}) is searching...`;
    setStatus(searchMsg, "thinking");

    try {
      const [res] = await Promise.all([
        fetch("/api/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            algorithm: algoId,
            board: state.board,
            player: playerSymbol,
            dls_limit: state.dlsLimit,
          }),
        }),
        new Promise((r) => setTimeout(r, 180)),
      ]);

      const data = await res.json();
      if (session !== state.sessionId) return null;
      if (!res.ok) throw new Error(data.error || "Move failed");

      state.thinking = false;
      recordStats(algoId, playerSymbol, data.move, data.stats);

      if (data.move !== null && data.move !== undefined && state.board[data.move] === "") {
        placeAnimatedMark(data.move, playerSymbol);
        playTone(playerSymbol === "X" ? "human" : "ai");
      }

      if (data.winner) {
        finishRound(data.winner, data.winning_line);
        return data;
      }

      if (state.mode === "human") {
        setBoardDisabled(false);
        setStatus("Your turn — play X");
      }
      updateUndoButton();
      return data;
    } catch (err) {
      if (session !== state.sessionId) return null;
      state.thinking = false;
      stopAiLoop();
      if (state.mode === "human") {
        setBoardDisabled(false);
        setStatus("Your turn — play X");
      }
      updateUndoButton();
      showToast(err.message || "Backend error");
      return null;
    }
  }

  async function handleHumanMove(index) {
    if (state.mode !== "human" || state.gameOver || state.thinking || state.board[index] !== "") return;

    state.undoStack.push({
      board: [...state.board],
      lastMoveIndex: state.lastMoveIndex,
    });

    placeAnimatedMark(index, "X");
    playTone("human");
    updateUndoButton();

    const local = checkLocalWinner(state.board);
    if (local.winner) {
      finishRound(local.winner, local.line);
      return;
    }

    await requestAiMove(state.currentAlgo, "O");
  }

  function undoLastTurn() {
    if (state.mode !== "human" || state.thinking || state.undoStack.length === 0) return;

    // If round just finished, revert the +1 score from that round
    if (state.gameOver && state.lastOutcome) {
      state.scores[state.lastOutcome] = Math.max(0, state.scores[state.lastOutcome] - 1);
      state.lastOutcome = null;
    }

    const prev = state.undoStack.pop();
    state.sessionId += 1;
    state.board = [...prev.board];
    state.lastMoveIndex = prev.lastMoveIndex;
    state.gameOver = false;
    state.winner = null;
    state.winningLine = null;

    $("winOverlay").innerHTML = "";
    $("metricTime").textContent = "—";
    $("metricNodes").textContent = "—";
    $("metricMem").textContent = "—";
    $("metricDepth").textContent = "—";
    $("inspectText").textContent = "Move undone — waiting for next move.";
    rebuildBoardDOM();
    setStatus("Move undone — your turn (X)");
    updateScoreboard();
    updateUndoButton();
    showToast("Undid last move");
  }

  // --- AI vs AI Loop ---
  function stopAiLoop() {
    state.aiRunning = false;
    clearTimeout(state.aiTimer);
    state.aiTimer = null;
    $("aiPlayBtn").textContent = state.gameOver ? "Rematch" : "Start Match";
  }

  async function runOneAiStep() {
    if (state.mode !== "ai_vs_ai" || state.thinking) return;
    if (state.gameOver) {
      resetRound(true);
    }
    const player = state.aiTurn;
    const algo = player === "X" ? state.aiX : state.aiO;
    updateAlgoSpecById(algo);

    const data = await requestAiMove(algo, player);
    if (!data || state.gameOver) return;

    state.aiTurn = player === "X" ? "O" : "X";
    const nextAlgo = state.aiTurn === "X" ? state.aiX : state.aiO;
    setStatus(`Next: ${nextAlgo} (${state.aiTurn})`);

    if (state.aiRunning) {
      state.aiTimer = setTimeout(runOneAiStep, 380);
    }
  }

  function toggleAiMatch() {
    if (state.aiRunning) {
      stopAiLoop();
      setStatus("Match paused");
      return;
    }
    if (state.gameOver) {
      resetRound(true);
    }
    state.aiRunning = true;
    $("aiPlayBtn").textContent = "Pause Match";
    runOneAiStep();
  }

  // --- Telemetry & Benchmark ---
  function recordStats(algo, player, moveIdx, stats) {
    if (!stats) return;
    const t = typeof stats.time_ms === "number" ? `${stats.time_ms.toFixed(1)} ms` : "—";
    const n = typeof stats.nodes === "number" ? stats.nodes.toLocaleString() : "—";
    const m = formatRam(stats.memory_kb);
    const d = stats.depth !== null && stats.depth !== undefined ? String(stats.depth) : "—";

    $("metricTime").textContent = t;
    $("metricNodes").textContent = n;
    $("metricMem").textContent = m;
    $("metricDepth").textContent = d;

    if (moveIdx !== null && moveIdx !== undefined) {
      $("inspectText").textContent =
        `${algo} (${player}) -> Cell ${moveIdx + 1} (${cellCoord(moveIdx)}) · ${n} nodes · ${m} · ${t}`;
    }

    state.history[algo] = state.history[algo] || [];
    state.history[algo].push(stats);

    state.moveLog.unshift({
      algo,
      player,
      cell: moveIdx != null ? `${moveIdx + 1}` : "—",
      nodes: n,
      ram: m,
      time: t,
    });
    if (state.moveLog.length > 30) state.moveLog.pop();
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
          <span class="log-row-left">
            <span class="log-algo ${e.player === "X" ? "is-x" : ""}">${e.algo}(${e.player})</span>
            <span>#${e.cell}</span>
          </span>
          <span class="log-meta">${e.nodes}n · ${e.ram} · ${e.time}</span>
        </li>`)
      .join("");
  }

  async function runBoardBenchmark() {
    if (state.benchmarking) return;
    if (state.thinking) {
      showToast("Wait for the current search to finish");
      return;
    }
    if (state.gameOver) {
      showToast("Round finished — click Undo or New Round to benchmark");
      return;
    }
    if (state.aiRunning) stopAiLoop();

    const countX = state.board.filter((c) => c === "X").length;
    const countO = state.board.filter((c) => c === "O").length;
    const player = state.mode === "ai_vs_ai" ? state.aiTurn : (countX > countO ? "O" : "X");
    const empty = state.board.filter((c) => c === "").length;

    state.benchmarking = true;
    $("benchmarkBtn").disabled = true;
    $("rerunBenchmarkBtn").disabled = true;
    showToast(empty === 9 ? "Benchmarking full empty board (may take a few seconds)..." : "Running benchmark on current board...");

    try {
      const res = await fetch("/api/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: state.board,
          player,
          dls_limit: state.dlsLimit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Benchmark failed");

      state.lastBenchmark = data;
      state.modalTab = "benchmark";
      renderModalContent();
      $("compareModal").classList.remove("hidden");
    } catch (err) {
      showToast(err.message || "Benchmark error");
    } finally {
      state.benchmarking = false;
      $("benchmarkBtn").disabled = false;
      $("rerunBenchmarkBtn").disabled = false;
    }
  }

  function renderModalContent() {
    const isBench = state.modalTab === "benchmark";
    $("tabBenchmarkBtn").classList.toggle("is-active", isBench);
    $("tabSessionBtn").classList.toggle("is-active", !isBench);
    $("rerunBenchmarkBtn").classList.toggle("hidden", !isBench);
    $("clearHistoryBtn").classList.toggle("hidden", isBench);

    if (isBench) {
      if (!state.lastBenchmark || !state.lastBenchmark.results.length) {
        $("modalSubnote").textContent = "Click 'Run on Current Board' to test all active algorithms on the exact same position.";
        $("chartSection").innerHTML = "";
        $("compareTableHead").innerHTML = "";
        $("compareTableBody").innerHTML = "";
        return;
      }

      const b = state.lastBenchmark;
      $("modalSubnote").textContent =
        `Exact same board (${b.empty_cells} empty cells, turn: ${b.player}) — fair head-to-head comparison.`;

      const rows = b.results;
      renderThreeCharts(rows, (r) => r.memory_kb, (r) => r.nodes, (r) => r.time_ms);

      $("compareTableHead").innerHTML = `
        <tr>
          <th>Algo</th>
          <th>Move</th>
          <th>Peak RAM</th>
          <th>Nodes</th>
          <th>Time</th>
          <th>Depth</th>
          <th>Space Theory</th>
        </tr>`;

      $("compareTableBody").innerHTML = rows.map((r) => `
        <tr>
          <td><strong>${r.id}</strong></td>
          <td>${r.move !== null ? `#${r.move + 1} (${cellCoord(r.move)})` : "—"}</td>
          <td>${formatRam(r.memory_kb)}</td>
          <td>${r.nodes !== null ? r.nodes.toLocaleString() : "—"}</td>
          <td>${r.time_ms.toFixed(1)} ms</td>
          <td>${r.depth !== null ? r.depth : "—"}</td>
          <td>${r.space_comp}</td>
        </tr>`).join("");
      return;
    }

    // Session Averages Tab
    $("modalSubnote").textContent = "Cumulative averages across all moves played during this session.";
    const rows = state.algorithms.map((a) => {
      const recs = state.history[a.id] || [];
      const avg = (key) => {
        const vals = recs.map((r) => r[key]).filter((v) => typeof v === "number");
        return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
      };
      return {
        ...a,
        moves: recs.length,
        avgTime: avg("time_ms"),
        avgNodes: avg("nodes") !== null ? Math.round(avg("nodes")) : null,
        avgMem: avg("memory_kb"),
      };
    });

    renderThreeCharts(rows, (r) => r.avgMem, (r) => r.avgNodes, (r) => r.avgTime);

    $("compareTableHead").innerHTML = `
      <tr>
        <th>Algo</th>
        <th>Owner</th>
        <th>Moves</th>
        <th>Avg RAM</th>
        <th>Avg Nodes</th>
        <th>Avg Time</th>
        <th>Space</th>
      </tr>`;

    $("compareTableBody").innerHTML = rows.map((r) => `
      <tr>
        <td><strong>${r.id}</strong></td>
        <td>${r.owner}</td>
        <td>${r.moves}</td>
        <td>${formatRam(r.avgMem)}</td>
        <td>${r.avgNodes !== null ? r.avgNodes.toLocaleString() : "—"}</td>
        <td>${r.avgTime !== null ? `${r.avgTime.toFixed(1)} ms` : "—"}</td>
        <td>${r.space}</td>
      </tr>`).join("");
  }

  function renderThreeCharts(rows, getRam, getNodes, getTime) {
    const maxRam = Math.max(0.1, ...rows.map((r) => getRam(r) || 0));
    const maxNodes = Math.max(1, ...rows.map((r) => getNodes(r) || 0));
    const maxTime = Math.max(0.1, ...rows.map((r) => getTime(r) || 0));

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
        <div class="chart-title">Peak RAM Usage</div>
        ${makeBars(getRam, maxRam, formatRam, "is-ram")}
      </div>
      <div class="chart-box">
        <div class="chart-title">Nodes Explored</div>
        ${makeBars(getNodes, maxNodes, (v) => Math.round(v).toLocaleString())}
      </div>
      <div class="chart-box">
        <div class="chart-title">Response Time</div>
        ${makeBars(getTime, maxTime, (v) => `${v.toFixed(1)} ms`, "is-time")}
      </div>`;
  }

  // --- Round, Mode & Selectors ---
  function resetRound(bumpRound = true) {
    const hadMoves = state.board.some(Boolean);
    stopAiLoop();
    state.sessionId += 1;
    state.board = Array(9).fill("");
    state.lastMoveIndex = null;
    state.undoStack = [];
    state.lastOutcome = null;
    state.gameOver = false;
    state.thinking = false;
    state.winner = null;
    state.winningLine = null;
    state.aiTurn = "X";
    if (bumpRound && hadMoves) state.round += 1;

    $("winOverlay").innerHTML = "";
    $("metricTime").textContent = "—";
    $("metricNodes").textContent = "—";
    $("metricMem").textContent = "—";
    $("metricDepth").textContent = "—";
    $("inspectText").textContent = "Inspect mode active — coordinates and last decision highlighted.";

    rebuildBoardDOM();
    updateScoreboard();
    updateUndoButton();

    if (state.mode === "human") {
      if (state.starter === "ai") {
        requestAiMove(state.currentAlgo, "O");
      } else {
        setStatus("Your turn — play X");
      }
    } else {
      setStatus(`Ready: ${state.aiX} (X) vs ${state.aiO} (O)`);
    }
  }

  function setMode(newMode) {
    if (state.mode === newMode) return;
    stopAiLoop();
    state.mode = newMode;
    state.scores = { human: 0, draw: 0, ai: 0 };
    state.round = 1;

    const isHuman = newMode === "human";
    $("modeHumanBtn").classList.toggle("is-active", isHuman);
    $("modeAiBtn").classList.toggle("is-active", !isHuman);
    $("starterWrap").classList.toggle("hidden", !isHuman);
    $("humanAlgoWrap").classList.toggle("hidden", !isHuman);
    $("aiMatchupWrap").classList.toggle("hidden", isHuman);
    $("humanFooter").classList.toggle("hidden", !isHuman);
    $("aiFooter").classList.toggle("hidden", isHuman);
    $("shortcutHint").textContent = isHuman ? "1–9 · Z Undo · R Reset" : "AI vs AI Live Arena";

    updateAlgoSpecById(isHuman ? state.currentAlgo : state.aiX);
    updateDlsVisibility();
    resetRound(false);
  }

  function updateDlsVisibility() {
    const showDls =
      (state.mode === "human" && state.currentAlgo === "DLS") ||
      (state.mode === "ai_vs_ai" && (state.aiX === "DLS" || state.aiO === "DLS"));
    $("dlsControl").classList.toggle("hidden", !showDls);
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
        updateAlgoSpecById(algo.id);
        updateDlsVisibility();
        resetRound(false);
        showToast(`Switched to ${algo.name}`);
      });
      wrap.appendChild(btn);
    });
  }

  function populateAiSelectors() {
    const readyAlgos = state.algorithms.filter((a) => a.ready);
    if (!readyAlgos.length) return;

    const fill = (selectEl, selectedId) => {
      selectEl.innerHTML = state.algorithms
        .map((a) => `<option value="${a.id}" ${a.ready ? "" : "disabled"}>${a.id}${a.ready ? "" : " (pending)"}</option>`)
        .join("");
      selectEl.value = selectedId;
    };

    state.aiX = readyAlgos.find((a) => a.id === "IDS")?.id || readyAlgos[0].id;
    state.aiO = readyAlgos.find((a) => a.id !== state.aiX)?.id || readyAlgos[0].id;
    fill($("aiSelectX"), state.aiX);
    fill($("aiSelectO"), state.aiO);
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

  function updateAlgoSpecById(id) {
    const info = state.algorithms.find((a) => a.id === id);
    if (!info) return;
    $("activeAlgoTag").textContent = info.id;
    $("ownerTag").textContent = info.owner;
    $("specTitle").textContent = info.name;
    $("specType").textContent = info.type;
    $("specNote").textContent = info.note;
    $("specStructure").textContent = info.structure;
    $("specTime").textContent = info.time;
    $("specSpace").textContent = info.space;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ox_lab_theme", theme);
    $("moonIcon").classList.toggle("hidden", theme === "dark");
    $("sunIcon").classList.toggle("hidden", theme === "light");
  }

  function bindEvents() {
    $("modeHumanBtn").addEventListener("click", () => setMode("human"));
    $("modeAiBtn").addEventListener("click", () => setMode("ai_vs_ai"));

    $("startHumanBtn").addEventListener("click", () => {
      if (state.starter === "human") return;
      state.starter = "human";
      $("startHumanBtn").classList.add("is-active");
      $("startAiBtn").classList.remove("is-active");
      resetRound(false);
    });

    $("startAiBtn").addEventListener("click", () => {
      if (state.starter === "ai") return;
      state.starter = "ai";
      $("startAiBtn").classList.add("is-active");
      $("startHumanBtn").classList.remove("is-active");
      resetRound(false);
    });

    $("aiSelectX").addEventListener("change", (e) => {
      state.aiX = e.target.value;
      updateDlsVisibility();
      resetRound(false);
    });

    $("aiSelectO").addEventListener("change", (e) => {
      state.aiO = e.target.value;
      updateDlsVisibility();
      resetRound(false);
    });

    $("newRoundBtn").addEventListener("click", () => resetRound(true));
    $("undoBtn").addEventListener("click", undoLastTurn);
    $("resetScoresBtn").addEventListener("click", () => {
      state.scores = { human: 0, draw: 0, ai: 0 };
      state.round = 1;
      resetRound(false);
      showToast("Scores reset");
    });

    $("aiPlayBtn").addEventListener("click", toggleAiMatch);
    $("aiStepBtn").addEventListener("click", () => { stopAiLoop(); runOneAiStep(); });
    $("aiResetBtn").addEventListener("click", () => resetRound(true));

    $("clearLogBtn").addEventListener("click", () => {
      state.moveLog = [];
      renderMoveLog();
    });

    $("benchmarkBtn").addEventListener("click", runBoardBenchmark);
    $("rerunBenchmarkBtn").addEventListener("click", runBoardBenchmark);

    $("compareBtn").addEventListener("click", () => {
      state.modalTab = state.lastBenchmark ? "benchmark" : "session";
      renderModalContent();
      $("compareModal").classList.remove("hidden");
    });

    $("tabBenchmarkBtn").addEventListener("click", () => {
      state.modalTab = "benchmark";
      renderModalContent();
    });

    $("tabSessionBtn").addEventListener("click", () => {
      state.modalTab = "session";
      renderModalContent();
    });

    $("closeModalBtn").addEventListener("click", () => $("compareModal").classList.add("hidden"));
    $("doneModalBtn").addEventListener("click", () => $("compareModal").classList.add("hidden"));
    $("compareModal").addEventListener("click", (e) => {
      if (e.target === $("compareModal")) $("compareModal").classList.add("hidden");
    });

    $("clearHistoryBtn").addEventListener("click", () => {
      state.history = {};
      state.moveLog = [];
      renderMoveLog();
      renderModalContent();
      showToast("Session log cleared");
    });

    $("inspectBtn").addEventListener("click", () => {
      state.inspectMode = !state.inspectMode;
      $("inspectBtn").classList.toggle("is-toggled", state.inspectMode);
      $("inspectBanner").classList.toggle("hidden", !state.inspectMode);
      rebuildBoardDOM();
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
      if (state.mode !== "human") return;

      if (e.key >= "1" && e.key <= "9") handleHumanMove(Number(e.key) - 1);
      else if (e.key === "r" || e.key === "R") resetRound(true);
      else if (e.key === "z" || e.key === "Z") undoLastTurn();
    });
  }

  async function init() {
    applyTheme(localStorage.getItem("ox_lab_theme") || "light");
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
      populateAiSelectors();
      updateAlgoSpecById(state.currentAlgo);
      updateDlsVisibility();
      rebuildBoardDOM();
      updateScoreboard();
      updateUndoButton();
    } catch {
      showToast("Could not connect to Python server");
    }
  }

  init();
})();