(() => {
  const WINNING_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const MODE_META = {
    human: { title: "Human vs AI Lab", sub: "Classical Uninformed & Informed Search" },
    pvp: { title: "2 Players (1v1 Local)", sub: "Head-to-head on the same device · Live Dead-Draw guard" },
    ai_vs_ai: { title: "AI vs AI Arena", sub: "Watch search engines compete move by move" },
  };

  const state = {
    algorithms: [],
    mode: "human",        // "human" | "pvp" | "ai_vs_ai"
    starter: "human",     // "human" | "ai"
    pvpTurn: "X",         // "X" | "O"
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
    lastOutcome: null,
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
    deadDrawNotified: false,
    modalTab: "benchmark",
    soundEnabled: true,
    aiDelay: 380,
    moveSequence: [],
    boardVotes: null,
    roles: {},
    replaying: false,
  };

  const $ = (id) => document.getElementById(id);

  function cellCoord(idx) {
    return `R${Math.floor(idx / 3) + 1}C${(idx % 3) + 1}`;
  }

  function formatRam(kb) {
    if (typeof kb !== "number") return "—";
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb.toFixed(1)} KB`;
  }

  function emitLabState() {
    window.dispatchEvent(new CustomEvent("ox:statechange"));
  }

  function animateMetric(el, targetNum, formatter) {
    if (!el) return;
    if (typeof targetNum !== "number" || Number.isNaN(targetNum) || reducedMotion) {
      el.textContent = typeof targetNum === "number" ? formatter(targetNum) : "\u2014";
      return;
    }
    const dur = 240;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatter(targetNum * eased);
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = formatter(targetNum);
    };
    requestAnimationFrame(tick);
  }

  function setAdvisor(msg) {
    const el = $("advisorText");
    if (el) el.textContent = msg;
  }

  function setSidebarOpen(open) {
    $("sidebar")?.classList.toggle("is-open", open);
    $("sidebarBackdrop")?.classList.toggle("is-visible", open);
  }

  // --- Interactive Pointer Spotlight Engine (rAF-throttled, ChooseU) ---
  let spotRaf = 0;
  let spotEvt = null;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!reducedMotion) {
    document.addEventListener("pointermove", (e) => {
      spotEvt = e;
      if (spotRaf) return;
      spotRaf = requestAnimationFrame(() => {
        spotRaf = 0;
        const card = spotEvt?.target?.closest?.(".fx-card");
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${spotEvt.clientX - rect.left}px`);
        card.style.setProperty("--my", `${spotEvt.clientY - rect.top}px`);
      });
    }, { passive: true });
  }

  // --- Subtle Web Audio ---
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
  function ghostSvg(symbol = "X") {
    if (symbol === "O") {
      return `
        <svg class="ghost-mark is-o" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round">
          <circle cx="50" cy="50" r="30"></circle>
        </svg>`;
    }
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

  function canAnyoneWin(board, turn) {
    const res = checkLocalWinner(board);
    if (res.winner === "X" || res.winner === "O") return true;
    if (res.winner === "Draw") return false;
    if (board.filter((c) => c === "").length >= 5) return true;
    const next = turn === "X" ? "O" : "X";
    for (let i = 0; i < 9; i++) {
      if (board[i] === "") {
        board[i] = turn;
        const winnable = canAnyoneWin(board, next);
        board[i] = "";
        if (winnable) return true;
      }
    }
    return false;
  }

  function hideDeadDrawNotice() {
    $("deadDrawNotice")?.classList.remove("is-visible");
  }

  function checkDeadDraw(nextTurn) {
    if (state.gameOver || state.deadDrawNotified) return;
    if (state.mode !== "human" && state.mode !== "pvp") return;
    const empty = state.board.filter((c) => c === "").length;
    if (empty === 0 || empty >= 5) return;
    if (!canAnyoneWin([...state.board], nextTurn)) {
      state.deadDrawNotified = true;
      $("deadDrawNotice")?.classList.add("is-visible");
      setAdvisor("Dead-Draw detected: zero winning lines remain for either player.");
    }
  }

  function cellLabel(i) {
    return state.inspectMode ? `${i + 1} · ${cellCoord(i)}` : String(i + 1);
  }

  function refreshEmptyGhosts() {
    if (state.mode !== "pvp") return;
    const cells = $("boardGrid").children;
    for (let i = 0; i < 9; i++) {
      if (state.board[i] === "" && cells[i]) {
        cells[i].innerHTML = `<span class="cell-index">${cellLabel(i)}</span>${ghostSvg(state.pvpTurn)}`;
      }
    }
  }

  function rebuildBoardDOM(animateIndex = -1) {
    const grid = $("boardGrid");
    grid.innerHTML = "";
    grid.classList.toggle("is-inspect", state.inspectMode);

    const showGhost = state.mode === "human" || state.mode === "pvp";
    const ghostSym = state.mode === "pvp" ? state.pvpTurn : "X";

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
        btn.innerHTML = `<span class="cell-index">${cellLabel(i)}</span>${showGhost ? ghostSvg(ghostSym) : ""}`;
        btn.addEventListener("click", () => handleCellClick(i));
      }
      grid.appendChild(btn);
    }

    setBoardDisabled(state.thinking || state.mode === "ai_vs_ai");
    if (state.winningLine && state.winner) {
      drawWinningLine(state.winningLine, state.winner);
    }
    window.__OX_PRO__?.decorateBoard?.();
  }

  function placeAnimatedMark(index, symbol, trackMove = true) {
    state.board[index] = symbol;
    state.lastMoveIndex = index;
    if (trackMove) {
      state.moveSequence.push({ index, player: symbol });
      state.boardVotes = null;
    }

    const cells = $("boardGrid").children;
    for (let i = 0; i < 9; i++) {
      cells[i].classList.remove("is-last-move");
      cells[i].querySelector(".last-badge")?.remove();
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
    if (trackMove) {
      window.__OX_PRO__?.decorateBoard?.();
      emitLabState();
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
    const allowUndo = state.mode === "human" || state.mode === "pvp";
    $("undoBtn").disabled = !allowUndo || state.thinking || state.undoStack.length === 0;
  }

  function updateScoreboard() {
    const rStr = String(state.round).padStart(2, "0");
    $("scoreHuman").textContent = String(state.scores.human);
    $("scoreDraw").textContent = String(state.scores.draw);
    $("scoreAi").textContent = String(state.scores.ai);
    $("roundCounter").textContent = `ROUND ${rStr}`;
    if ($("sidebarRoundNum")) $("sidebarRoundNum").textContent = `R${rStr}`;

    if (state.mode === "human") {
      $("scoreXLabel").textContent = "YOU (X)";
      $("scoreOLabel").textContent = `${state.currentAlgo} (O)`;
    } else if (state.mode === "pvp") {
      $("scoreXLabel").textContent = "PLAYER 1 (X)";
      $("scoreOLabel").textContent = "PLAYER 2 (O)";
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
    $("stageShell")?.classList.remove("is-thinking-beam");
    stopAiLoop();
    hideDeadDrawNotice();
    setBoardDisabled(true);

    if (winner === "X") {
      state.scores.human += 1;
      state.lastOutcome = "human";
      const label = state.mode === "human"
        ? "You win this round"
        : state.mode === "pvp"
          ? "Player 1 (X) wins"
          : `${state.aiX} (X) wins`;
      setStatus(label, "win-x");
      drawWinningLine(line, "X");
      playTone("win");
    } else if (winner === "O") {
      state.scores.ai += 1;
      state.lastOutcome = "ai";
      const label = state.mode === "human"
        ? `${state.currentAlgo} wins this round`
        : state.mode === "pvp"
          ? "Player 2 (O) wins"
          : `${state.aiO} (O) wins`;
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
    emitLabState();
  }

  // --- Backend AI Move ---
  async function requestAiMove(algoId, playerSymbol) {
    const session = state.sessionId;
    const emptyCount = state.board.filter((c) => c === "").length;
    state.thinking = true;
    $("stageShell")?.classList.add("is-thinking-beam");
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
      $("stageShell")?.classList.remove("is-thinking-beam");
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
        checkDeadDraw("X");
      }
      updateUndoButton();
      return data;
    } catch (err) {
      if (session !== state.sessionId) return null;
      state.thinking = false;
      $("stageShell")?.classList.remove("is-thinking-beam");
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

  function handleCellClick(index) {
    if (state.mode === "pvp") handlePvpMove(index);
    else if (state.mode === "human") handleHumanMove(index);
  }

  function handlePvpMove(index) {
    if (state.mode !== "pvp" || state.gameOver || state.thinking || state.board[index] !== "") return;

    const currentPlayer = state.pvpTurn;
    state.undoStack.push({
      board: [...state.board],
      lastMoveIndex: state.lastMoveIndex,
      pvpTurn: currentPlayer,
      moveSequence: state.moveSequence.slice(),
    });

    placeAnimatedMark(index, currentPlayer);
    playTone(currentPlayer === "X" ? "human" : "ai");
    updateUndoButton();

    const pName = currentPlayer === "X" ? "Player 1" : "Player 2";
    $("inspectText").textContent = `${pName} (${currentPlayer}) -> Cell ${index + 1} (${cellCoord(index)})`;

    state.moveLog.unshift({
      algo: currentPlayer === "X" ? "P1" : "P2",
      player: currentPlayer,
      cell: String(index + 1),
      meta: `1v1 · ${cellCoord(index)}`,
    });
    if (state.moveLog.length > 30) state.moveLog.pop();
    renderMoveLog();

    const local = checkLocalWinner(state.board);
    if (local.winner) {
      finishRound(local.winner, local.line);
      return;
    }

    state.pvpTurn = currentPlayer === "X" ? "O" : "X";
    if (state.pvpTurn === "X") setStatus("Player 1's turn — play X");
    else setStatus("Player 2's turn — play O", "turn-o");
    refreshEmptyGhosts();
    checkDeadDraw(state.pvpTurn);
  }

  async function handleHumanMove(index) {
    if (state.mode !== "human" || state.gameOver || state.thinking || state.board[index] !== "") return;

    state.undoStack.push({
      board: [...state.board],
      lastMoveIndex: state.lastMoveIndex,
      moveSequence: state.moveSequence.slice(),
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
    if ((state.mode !== "human" && state.mode !== "pvp") || state.thinking || state.undoStack.length === 0) return;

    if (state.gameOver && state.lastOutcome) {
      state.scores[state.lastOutcome] = Math.max(0, state.scores[state.lastOutcome] - 1);
      state.lastOutcome = null;
    }

    const prev = state.undoStack.pop();
    state.sessionId += 1;
    state.board = [...prev.board];
    state.lastMoveIndex = prev.lastMoveIndex;
    state.moveSequence = Array.isArray(prev.moveSequence) ? prev.moveSequence.slice() : [];
    state.boardVotes = null;
    state.gameOver = false;
    state.winner = null;
    state.winningLine = null;
    state.deadDrawNotified = false;
    hideDeadDrawNotice();
    if (state.mode === "pvp") {
      state.pvpTurn = prev.pvpTurn || "X";
    }

    $("winOverlay").innerHTML = "";
    $("metricTime").textContent = "—";
    $("metricNodes").textContent = "—";
    $("metricMem").textContent = "—";
    $("metricDepth").textContent = "—";
    $("inspectText").textContent = "Move undone — waiting for next move.";
    rebuildBoardDOM();

    if (state.mode === "pvp") {
      if (state.pvpTurn === "X") setStatus("Move undone — Player 1 (X) turn");
      else setStatus("Move undone — Player 2 (O) turn", "turn-o");
    } else {
      setStatus("Move undone — your turn (X)");
    }

    updateScoreboard();
    updateUndoButton();
    emitLabState();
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
    if (state.gameOver) resetRound(true);

    const player = state.aiTurn;
    const algo = player === "X" ? state.aiX : state.aiO;
    updateAlgoSpecById(algo);

    const data = await requestAiMove(algo, player);
    if (!data || state.gameOver) return;

    state.aiTurn = player === "X" ? "O" : "X";
    const nextAlgo = state.aiTurn === "X" ? state.aiX : state.aiO;
    setStatus(`Next: ${nextAlgo} (${state.aiTurn})`);

    if (state.aiRunning) {
      state.aiTimer = setTimeout(runOneAiStep, state.aiDelay || 380);
    }
  }

  function toggleAiMatch() {
    if (state.aiRunning) {
      stopAiLoop();
      setStatus("Match paused");
      return;
    }
    if (state.gameOver) resetRound(true);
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

    animateMetric($("metricTime"), stats.time_ms, (v) => `${v.toFixed(1)} ms`);
    animateMetric($("metricNodes"), stats.nodes, (v) => Math.round(v).toLocaleString());
    animateMetric($("metricMem"), stats.memory_kb, (v) => formatRam(v));
    $("metricDepth").textContent = d;

    if (moveIdx !== null && moveIdx !== undefined) {
      $("inspectText").textContent =
        `${algo} (${player}) -> Cell ${moveIdx + 1} (${cellCoord(moveIdx)}) · ${n} nodes · ${m} · ${t}`;
      setAdvisor(`${algo} picked #${moveIdx + 1} (${cellCoord(moveIdx)}) using ${m} peak RAM across ${n} nodes.`);
    }

    state.history[algo] = state.history[algo] || [];
    state.history[algo].push(stats);

    state.moveLog.unshift({
      algo,
      player,
      cell: moveIdx != null ? `${moveIdx + 1}` : "—",
      meta: `${n}n · ${m} · ${t}`,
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
          <span class="log-meta">${e.meta}</span>
        </li>`)
      .join("");
  }

  async function runBoardBenchmark() {
    setSidebarOpen(false);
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
    const player = state.mode === "ai_vs_ai"
      ? state.aiTurn
      : state.mode === "pvp"
        ? state.pvpTurn
        : (countX > countO ? "O" : "X");
    const empty = state.board.filter((c) => c === "").length;

    state.benchmarking = true;
    $("benchmarkBtn").disabled = true;
    $("rerunBenchmarkBtn").disabled = true;
    showToast(empty === 9 ? "Benchmarking full empty board..." : "Running fair benchmark on current board...");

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

    const emptyBox = $("modalEmpty");
    const chartBox = $("chartSection");
    const tableWrap = $("compareTableWrap");

    if (isBench) {
      if (!state.lastBenchmark || !state.lastBenchmark.results.length) {
        $("modalSubnote").textContent = "";
        if (emptyBox) {
          $("modalEmptyTitle").textContent = "Ready to Benchmark Current Board";
          $("modalEmptyDesc").textContent = "Run BFS, DFS, and IDS on the exact same board position for a fair RAM, nodes, and speed race.";
          emptyBox.classList.remove("hidden");
        }
        chartBox.innerHTML = "";
        chartBox.classList.add("hidden");
        tableWrap?.classList.add("hidden");
        return;
      }

      emptyBox?.classList.add("hidden");
      chartBox.classList.remove("hidden");
      tableWrap?.classList.remove("hidden");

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

    const totalMoves = Object.values(state.history).reduce((sum, arr) => sum + (arr ? arr.length : 0), 0);
    if (totalMoves === 0) {
      $("modalSubnote").textContent = "";
      if (emptyBox) {
        $("modalEmptyTitle").textContent = "No Moves Recorded in This Session";
        $("modalEmptyDesc").textContent = "Play against any AI algorithm to build session averages, or run a live Same-Board Benchmark right now.";
        emptyBox.classList.remove("hidden");
      }
      chartBox.innerHTML = "";
      chartBox.classList.add("hidden");
      tableWrap?.classList.add("hidden");
      return;
    }

    emptyBox?.classList.add("hidden");
    chartBox.classList.remove("hidden");
    tableWrap?.classList.remove("hidden");

    $("modalSubnote").textContent = `Cumulative averages across ${totalMoves} AI move${totalMoves === 1 ? "" : "s"} played in this session.`;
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

    const chartRows = rows.filter((r) => r.ready);
    renderThreeCharts(chartRows, (r) => r.avgMem, (r) => r.avgNodes, (r) => r.avgTime);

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
        <td>${r.ready ? r.moves : '<span class="pending-pill">Pending</span>'}</td>
        <td>${r.ready ? formatRam(r.avgMem) : "—"}</td>
        <td>${r.ready && r.avgNodes !== null ? r.avgNodes.toLocaleString() : "—"}</td>
        <td>${r.ready && r.avgTime !== null ? `${r.avgTime.toFixed(1)} ms` : "—"}</td>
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
    $("stageShell")?.classList.remove("is-thinking-beam");
    state.sessionId += 1;
    state.board = Array(9).fill("");
    state.lastMoveIndex = null;
    state.undoStack = [];
    state.moveSequence = [];
    state.boardVotes = null;
    window.__OX_PRO__?.stopReplay?.(true);
    state.lastOutcome = null;
    state.gameOver = false;
    state.thinking = false;
    state.winner = null;
    state.winningLine = null;
    state.aiTurn = "X";
    state.pvpTurn = "X";
    state.deadDrawNotified = false;
    hideDeadDrawNotice();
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
      if (state.starter === "ai") requestAiMove(state.currentAlgo, "O");
      else setStatus("Your turn — play X");
    } else if (state.mode === "pvp") {
      setStatus("Player 1's turn — play X");
    } else {
      setStatus(`Ready: ${state.aiX} (X) vs ${state.aiO} (O)`);
    }
    emitLabState();
  }

  function setMode(newMode) {
    setSidebarOpen(false);
    if (state.mode === newMode) return;
    stopAiLoop();
    state.mode = newMode;
    state.scores = { human: 0, draw: 0, ai: 0 };
    state.round = 1;

    const isHuman = newMode === "human";
    const isPvp = newMode === "pvp";
    const isAi = newMode === "ai_vs_ai";

    $("modeHumanBtn").classList.toggle("is-active", isHuman);
    $("modePvpBtn").classList.toggle("is-active", isPvp);
    $("modeAiBtn").classList.toggle("is-active", isAi);
    $("navHumanBtn")?.classList.toggle("is-active", isHuman);
    $("navPvpBtn")?.classList.toggle("is-active", isPvp);
    $("navAiBtn")?.classList.toggle("is-active", isAi);

    const meta = MODE_META[newMode];
    if (meta) {
      if ($("topbarModeTitle")) $("topbarModeTitle").textContent = meta.title;
      if ($("topbarModeSub")) $("topbarModeSub").textContent = meta.sub;
    }

    $("starterWrap").classList.toggle("hidden", !isHuman);
    $("humanAlgoWrap").classList.toggle("hidden", !isHuman);
    $("aiMatchupWrap").classList.toggle("hidden", !isAi);
    $("humanFooter").classList.toggle("hidden", isAi);
    $("aiFooter").classList.toggle("hidden", !isAi);
    $("telemetryCardShell")?.classList.toggle("hidden", isPvp);
    $("shortcutHint").textContent = isAi ? "AI vs AI Live Arena" : "1–9 · Z Undo · R Reset";

    if (isPvp) setAdvisor("Local 1v1 active — press Benchmark anytime to see what the AI would play.");
    else if (isAi) setAdvisor(`Arena ready: ${state.aiX} (X) vs ${state.aiO} (O). Use Step for move-by-move inspection.`);
    else setAdvisor(`Playing against ${state.currentAlgo}. Watch the dark telemetry card after each move.`);

    updateAlgoSpecById(isAi ? state.aiX : state.currentAlgo);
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
        setAdvisor(`Switched to ${algo.name} (${algo.space} space complexity).`);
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

  function openCompareModal() {
    setSidebarOpen(false);
    state.modalTab = state.lastBenchmark ? "benchmark" : "session";
    renderModalContent();
    $("compareModal").classList.remove("hidden");
  }

  function bindEvents() {
    $("mobileMenuBtn")?.addEventListener("click", () => setSidebarOpen(true));
    $("closeSidebarBtn")?.addEventListener("click", () => setSidebarOpen(false));
    $("sidebarBackdrop")?.addEventListener("click", () => setSidebarOpen(false));

    $("modeHumanBtn").addEventListener("click", () => setMode("human"));
    $("modePvpBtn").addEventListener("click", () => setMode("pvp"));
    $("modeAiBtn").addEventListener("click", () => setMode("ai_vs_ai"));

    $("navHumanBtn")?.addEventListener("click", () => setMode("human"));
    $("navPvpBtn")?.addEventListener("click", () => setMode("pvp"));
    $("navAiBtn")?.addEventListener("click", () => setMode("ai_vs_ai"));
    $("navBenchmarkBtn")?.addEventListener("click", runBoardBenchmark);
    $("navCompareBtn")?.addEventListener("click", openCompareModal);
    $("sidebarBenchmarkBtn")?.addEventListener("click", runBoardBenchmark);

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
    $("deadDrawNewBtn")?.addEventListener("click", () => resetRound(true));
    $("deadDrawCloseBtn")?.addEventListener("click", hideDeadDrawNotice);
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
    $("emptyRunBenchmarkBtn")?.addEventListener("click", runBoardBenchmark);
    $("compareBtn").addEventListener("click", openCompareModal);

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
    $("printBenchmarkBtn")?.addEventListener("click", () => window.print());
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
      emitLabState();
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
      if (e.key === "Escape") {
        $("compareModal").classList.add("hidden");
        setSidebarOpen(false);
        return;
      }
      if (!$("compareModal").classList.contains("hidden")) return;
      if (state.mode !== "human" && state.mode !== "pvp") return;

      if (e.key >= "1" && e.key <= "9") handleCellClick(Number(e.key) - 1);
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
      state.roles = data.roles || {};
      const readyCount = state.algorithms.filter((a) => a.ready).length;
      if ($("sidebarEngineStatus")) {
        $("sidebarEngineStatus").textContent = `${readyCount}/${state.algorithms.length} Engines Active`;
      }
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
      emitLabState();
    } catch {
      if ($("sidebarEngineStatus")) $("sidebarEngineStatus").textContent = "Server Offline";
      showToast("Could not connect to Python server");
    }
  }

  window.__OX_LAB__ = {
    getState: () => state,
    cellCoord,
    formatRam,
    showToast,
    setAdvisor,
    rebuildBoard: () => rebuildBoardDOM(),
    playCell: (idx) => handleCellClick(idx),
    setAiDelay: (ms) => { state.aiDelay = ms; },
    setBoardVotes: (votes) => {
      state.boardVotes = votes;
      rebuildBoardDOM();
      emitLabState();
    },
    setDlsLimit: (lvl) => {
      state.dlsLimit = Math.max(1, Math.min(6, Number(lvl) || 3));
      renderDlsLevels();
      emitLabState();
    },
    loadPreset: (preset) => {
      window.__OX_PRO__?.stopReplay?.(true);
      stopAiLoop();
      if (state.mode !== "human") setMode("human");
      state.sessionId += 1;
      state.board = [...preset.board];
      state.moveSequence = (preset.history || []).map((s) => ({ ...s }));
      state.lastMoveIndex = state.moveSequence.length
        ? state.moveSequence[state.moveSequence.length - 1].index
        : null;
      state.undoStack = [];
      state.gameOver = false;
      state.thinking = false;
      state.winner = null;
      state.winningLine = null;
      state.boardVotes = null;
      state.deadDrawNotified = false;
      hideDeadDrawNotice();
      $("winOverlay").innerHTML = "";
      if (preset.dlsLimit) {
        state.dlsLimit = preset.dlsLimit;
        renderDlsLevels();
      }
      if (preset.algo && state.algorithms.some((a) => a.id === preset.algo && a.ready)) {
        state.currentAlgo = preset.algo;
        renderAlgoTabs();
        updateAlgoSpecById(preset.algo);
        updateDlsVisibility();
      }
      rebuildBoardDOM();
      setBoardDisabled(false);
      updateScoreboard();
      updateUndoButton();
      setStatus(`Preset loaded: ${preset.title} (${preset.turn} to play)`);
      setAdvisor(preset.note);
      showToast(`Loaded preset: ${preset.title}`);
      emitLabState();
    },
    renderReplayFrame: (boardArr, lastIdx, winLine, winner) => {
      state.board = [...boardArr];
      state.lastMoveIndex = lastIdx;
      state.winningLine = winLine;
      state.winner = winner;
      $("winOverlay").innerHTML = "";
      rebuildBoardDOM(lastIdx);
      setBoardDisabled(true);
    },
    restoreAfterReplay: (snap) => {
      state.board = [...snap.board];
      state.lastMoveIndex = snap.lastMoveIndex;
      state.winningLine = snap.winningLine;
      state.winner = snap.winner;
      state.gameOver = snap.gameOver;
      $("winOverlay").innerHTML = "";
      rebuildBoardDOM();
      setBoardDisabled(state.gameOver || state.mode === "ai_vs_ai");
      emitLabState();
    },
  };

  init();
})();
/* === RESTORED_FX_START === */
(() => {
  if (window.__oxRestoredFxInit) return;
  window.__oxRestoredFxInit = true;

  const initRestoredFx = () => {
    document.querySelectorAll(".stage-card, .info-sheet").forEach((card) => {
      if (!card.querySelector(":scope > .spotlight-layer")) {
        const layer = document.createElement("div");
        layer.className = "spotlight-layer";
        layer.setAttribute("aria-hidden", "true");
        card.appendChild(layer);
      }
      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
        card.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
        card.classList.add("is-spot-active");
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("is-spot-active");
      });
    });

    const boardStage = document.getElementById("boardStage");
    if (boardStage && !boardStage.querySelector(":scope > .board-beam")) {
      const beam = document.createElement("div");
      beam.className = "board-beam";
      beam.setAttribute("aria-hidden", "true");
      boardStage.appendChild(beam);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRestoredFx, { once: true });
  } else {
    initRestoredFx();
  }
})();
/* === RESTORED_FX_END === */
