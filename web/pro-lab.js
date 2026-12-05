(() => {
  if (window.__OX_PRO_INIT__) return;
  window.__OX_PRO_INIT__ = true;

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lab = () => window.__OX_LAB__;

  const PRESETS = [
    {
      id: "win1",
      title: "Win in 1",
      turn: "O",
      board: ["O", "O", "", "X", "X", "", "X", "", ""],
      history: [
        { player: "X", index: 3 },
        { player: "O", index: 0 },
        { player: "X", index: 4 },
        { player: "O", index: 1 },
        { player: "X", index: 6 },
      ],
      note: "Defense check: O has 2-in-a-row at #1,#2 \u2014 every valid engine must pick #3 immediately.",
    },
    {
      id: "block1",
      title: "Must Block",
      turn: "O",
      board: ["X", "X", "", "", "O", "", "", "", ""],
      history: [
        { player: "X", index: 0 },
        { player: "O", index: 4 },
        { player: "X", index: 1 },
      ],
      note: "Defense check: X threatens #3 \u2014 test whether the search algorithm blocks in time.",
    },
    {
      id: "fork",
      title: "Diagonal Fork Trap",
      turn: "O",
      board: ["X", "", "", "", "O", "", "", "", "X"],
      history: [
        { player: "X", index: 0 },
        { player: "O", index: 4 },
        { player: "X", index: 8 },
      ],
      note: "Classic AI Trap: Optimal search (BFS/DFS/IDS) plays an edge (#2,#4,#6,#8) to neutralize X's double fork.",
    },
    {
      id: "dls_trap",
      title: "DLS Cutoff Trap (l=1)",
      turn: "O",
      algo: "DLS",
      dlsLimit: 1,
      board: ["X", "", "", "", "", "", "", "X", "O"],
      history: [
        { player: "X", index: 0 },
        { player: "O", index: 8 },
        { player: "X", index: 7 },
      ],
      note: "Depth Limit Demo: Click 'Board Votes' or 'Search Tree' to see how DLS (l=1) cuts off early vs IDS/BFS.",
    },
  ];

  let replayTimer = null;
  let replaySnapshot = null;
  let inspectReqId = 0;
  let treeAlgo = null;
  let treeData = null;
  let selectedD1Move = null;
  let votesLoading = false;

  function activeTurnForBoard(state) {
    if (state.mode === "ai_vs_ai") return state.aiTurn;
    if (state.mode === "pvp") return state.pvpTurn;
    const xs = state.board.filter((c) => c === "X").length;
    const os = state.board.filter((c) => c === "O").length;
    return xs > os ? "O" : "X";
  }

  // --- 1. Board Votes Overlay ---
  function decorateBoard() {
    const api = lab();
    if (!api) return;
    const state = api.getState();
    const grid = $("boardGrid");
    if (!grid) return;

    const strip = $("proVoteStrip");
    const cells = grid.children;
    for (let i = 0; i < cells.length; i++) {
      cells[i].classList.remove("has-votes", "is-vote-consensus", "is-neighbor-hover");
      cells[i].querySelector(".cell-votes")?.remove();
    }

    const votes = state.boardVotes;
    if (!votes || !votes.byCell) {
      if (strip) strip.classList.add("hidden");
      $("boardVotesBtn")?.classList.remove("is-active");
      return;
    }

    $("boardVotesBtn")?.classList.add("is-active");
    const distinctCells = Object.keys(votes.byCell).map(Number);
    const isConsensus = distinctCells.length === 1;

    distinctCells.forEach((cellIdx) => {
      const cell = cells[cellIdx];
      if (!cell || state.board[cellIdx] !== "") return;
      const algos = votes.byCell[cellIdx];
      cell.classList.add("has-votes");
      if (isConsensus) cell.classList.add("is-vote-consensus");

      const wrap = document.createElement("div");
      wrap.className = "cell-votes";
      wrap.innerHTML = algos
        .map((r) => `<span class="vote-chip is-${r.id.toLowerCase()}" title="${r.id}: ${r.nodes ?? "?"} nodes">${r.id}</span>`)
        .join("");
      cell.appendChild(wrap);
    });

    if (strip) {
      const summary = distinctCells
        .map((c) => `${votes.byCell[c].map((r) => r.id).join(", ")} \u2192 #${c + 1} (${api.cellCoord(c)})`)
        .join("  |  ");
      strip.innerHTML = `
        <span>
          <span class="pro-strip-badge ${isConsensus ? "" : "is-split"}">${isConsensus ? "ALL AGREE" : "SPLIT VOTE"}</span>
          <span style="margin-left:8px">${summary}</span>
        </span>
        <button type="button" class="pro-strip-close" id="clearVotesStripBtn">Clear</button>`;
      strip.classList.remove("hidden");
      $("clearVotesStripBtn")?.addEventListener("click", () => api.setBoardVotes(null));
    }
  }

  async function toggleBoardVotes() {
    const api = lab();
    if (!api || votesLoading) return;
    const state = api.getState();

    if (state.boardVotes) {
      api.setBoardVotes(null);
      return;
    }
    if (state.gameOver) {
      api.showToast("Round finished \u2014 reset or undo to compare moves");
      return;
    }
    if (state.thinking) {
      api.showToast("Wait for current search to finish");
      return;
    }

    const btn = $("boardVotesBtn");
    votesLoading = true;
    if (btn) btn.disabled = true;
    api.showToast("Computing moves for all active algorithms...");

    try {
      const player = activeTurnForBoard(state);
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
      if (!res.ok) throw new Error(data.error || "Vote comparison failed");

      const byCell = {};
      (data.results || []).forEach((r) => {
        if (r.move === null || r.move === undefined) return;
        byCell[r.move] = byCell[r.move] || [];
        byCell[r.move].push(r);
      });
      api.setBoardVotes({ player, byCell, results: data.results || [] });
      const uniqueMoves = Object.keys(byCell).length;
      api.setAdvisor(
        uniqueMoves === 1
          ? `Consensus: All ${data.results.length} active engines agree on the exact same move.`
          : `Divergence detected: Active engines split across ${uniqueMoves} different cells!`
      );
    } catch (err) {
      api.showToast(err.message || "Could not compare board moves");
    } finally {
      votesLoading = false;
      if (btn) btn.disabled = false;
    }
  }

  // --- 2. Live problem.py Inspector (Mostafa) ---
  async function refreshProblemInspector() {
    const api = lab();
    const panel = $("problemInspectorPanel");
    if (!api || !panel) return;
    const state = api.getState();

    panel.classList.toggle("hidden", !state.inspectMode);
    if (!state.inspectMode) return;

    const reqId = ++inspectReqId;
    const nextPlayer = activeTurnForBoard(state);

    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: state.board,
          next_player: nextPlayer,
          history: state.moveSequence,
        }),
      });
      if (reqId !== inspectReqId) return;
      const data = await res.json();
      if (!res.ok) return;

      const goalLabel = data.is_goal
        ? `is_goal() = True (${data.winner === "Draw" ? "Draw" : `${data.winner} Wins`})`
        : "is_goal() = False (Ongoing)";

      const nbHtml = data.neighbors.length
        ? data.neighbors
            .map(
              (nb) => `
              <button type="button" class="pi-nb-chip ${nb.is_goal ? "is-goal-nb" : ""}" data-nb-idx="${nb.move}">
                ${nb.label}${nb.is_goal ? " \u2605 GOAL" : ""}
              </button>`
            )
            .join("")
        : `<span style="font-size:12px;color:var(--pro-muted)">Terminal state \u2014 0 legal neighbors</span>`;

      const pathHtml = data.path.length
        ? `<span class="pi-step">Start</span>` +
          data.path
            .map(
              (s) =>
                `<span class="pi-arrow">\u2192</span><span class="pi-step">${s.step}. ${s.player} #${s.move + 1}</span>`
            )
            .join("")
        : `<span style="font-size:12px;color:var(--pro-muted)">Empty board \u2014 play a move or load a preset to trace construct_path()</span>`;

      const presetBtns = PRESETS.map(
        (p) => `<button type="button" class="pi-preset-btn" data-preset-id="${p.id}">${p.title}</button>`
      ).join("");

      panel.innerHTML = `
        <div class="pi-head">
          <div class="pi-title">
            <span>problem.py Live Inspector</span>
            <span class="pi-owner-pill">Owner: ${escapeHtml(data.owner)}</span>
          </div>
          <span class="pi-goal-pill ${data.is_goal ? "is-true" : ""}">${goalLabel}</span>
        </div>
        <div>
          <div class="pi-row-label">get_neighbors(board, "${data.next_player}") \u2014 ${data.neighbor_count} successor states (hover to highlight, click to play)</div>
          <div class="pi-chips">${nbHtml}</div>
        </div>
        <div>
          <div class="pi-row-label">construct_path(came_from, current_state)</div>
          <div class="pi-path-trail">${pathHtml}</div>
        </div>
        <div class="pi-presets">
          <div class="pi-row-label">1-Click Defense Presets (Test Cases)</div>
          <div class="pi-chips">${presetBtns}</div>
        </div>`;

      panel.querySelectorAll("[data-nb-idx]").forEach((btn) => {
        const idx = Number(btn.getAttribute("data-nb-idx"));
        btn.addEventListener("mouseenter", () => {
          $("boardGrid")?.children[idx]?.classList.add("is-neighbor-hover");
        });
        btn.addEventListener("mouseleave", () => {
          $("boardGrid")?.children[idx]?.classList.remove("is-neighbor-hover");
        });
        btn.addEventListener("click", () => {
          $("boardGrid")?.children[idx]?.classList.remove("is-neighbor-hover");
          if (state.mode === "human" || state.mode === "pvp") {
            api.playCell(idx);
          }
        });
      });

      panel.querySelectorAll("[data-preset-id]").forEach((btn) => {
        const pid = btn.getAttribute("data-preset-id");
        btn.addEventListener("click", () => {
          const preset = PRESETS.find((p) => p.id === pid);
          if (preset) api.loadPreset(preset);
        });
      });
    } catch {}
  }

  // --- 3. Replay Path ---
  function stopReplay(silent = false) {
    const api = lab();
    clearTimeout(replayTimer);
    replayTimer = null;
    const strip = $("proReplayStrip");
    if (strip) strip.classList.add("hidden");
    if (replaySnapshot && api && !silent) {
      const snap = replaySnapshot;
      replaySnapshot = null;
      api.restoreAfterReplay(snap);
    } else {
      replaySnapshot = null;
    }
    if (api) api.getState().replaying = false;
  }

  function startReplay() {
    const api = lab();
    if (!api) return;
    const state = api.getState();

    if (state.replaying) {
      stopReplay(false);
      return;
    }
    if (!state.moveSequence.length) {
      api.showToast("Play a few moves first to replay the path");
      return;
    }
    if (state.thinking) {
      api.showToast("Wait for AI move to finish");
      return;
    }

    const seq = state.moveSequence.slice();
    replaySnapshot = {
      board: state.board.slice(),
      lastMoveIndex: state.lastMoveIndex,
      winningLine: state.winningLine,
      winner: state.winner,
      gameOver: state.gameOver,
    };
    state.replaying = true;

    const strip = $("proReplayStrip");
    const renderStrip = (step, total, label) => {
      if (!strip) return;
      strip.innerHTML = `
        <span>
          <span class="pro-strip-badge">REPLAY ${step}/${total}</span>
          <span style="margin-left:8px">${label}</span>
        </span>
        <button type="button" class="pro-strip-close" id="stopReplayBtn">Stop</button>`;
      strip.classList.remove("hidden");
      $("stopReplayBtn")?.addEventListener("click", () => stopReplay(false));
    };

    const simBoard = Array(9).fill("");
    let step = 0;

    const tick = () => {
      if (!replaySnapshot) return;
      if (step === 0) {
        api.renderReplayFrame(simBoard, -1, null, null);
        renderStrip(0, seq.length, "Initial empty state");
        step += 1;
        replayTimer = setTimeout(tick, 520);
        return;
      }
      const mv = seq[step - 1];
      simBoard[mv.index] = mv.player;
      const isFinal = step === seq.length;
      api.renderReplayFrame(
        simBoard,
        mv.index,
        isFinal ? replaySnapshot.winningLine : null,
        isFinal ? replaySnapshot.winner : null
      );
      renderStrip(step, seq.length, `${mv.player} \u2192 #${mv.index + 1} (${api.cellCoord(mv.index)})`);

      if (isFinal) {
        replayTimer = setTimeout(() => stopReplay(false), 1200);
      } else {
        step += 1;
        replayTimer = setTimeout(tick, 620);
      }
    };

    tick();
  }

  // --- 4. Export CSV ---
  function exportCurrentModalCsv() {
    const api = lab();
    if (!api) return;
    const state = api.getState();
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    let filename = "tic-tac-toe-benchmark.csv";
    let rows = [];

    if (state.modalTab === "benchmark") {
      if (!state.lastBenchmark?.results?.length) {
        api.showToast("Run a Benchmark first to export CSV");
        return;
      }
      rows.push(["Algorithm", "Name", "Move", "Coord", "Peak_RAM_KB", "Nodes", "Time_ms", "Depth", "Time_Theory", "Space_Theory"]);
      state.lastBenchmark.results.forEach((r) => {
        rows.push([
          r.id,
          r.name,
          r.move !== null ? `#${r.move + 1}` : "",
          r.move !== null ? api.cellCoord(r.move) : "",
          r.memory_kb,
          r.nodes ?? "",
          r.time_ms,
          r.depth ?? "",
          r.time_comp,
          r.space_comp,
        ]);
      });
    } else {
      filename = "tic-tac-toe-session-averages.csv";
      rows.push(["Algorithm", "Owner", "Ready", "Moves", "Avg_RAM_KB", "Avg_Nodes", "Avg_Time_ms", "Space_Theory"]);
      state.algorithms.forEach((a) => {
        const recs = state.history[a.id] || [];
        const avg = (k) => {
          const vs = recs.map((r) => r[k]).filter((v) => typeof v === "number");
          return vs.length ? (vs.reduce((s, v) => s + v, 0) / vs.length).toFixed(2) : "";
        };
        rows.push([a.id, a.owner, a.ready ? "Yes" : "Pending", recs.length, avg("memory_kb"), avg("nodes"), avg("time_ms"), a.space]);
      });
    }

    const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    api.showToast(`Exported ${filename}`);
  }

  // --- 5. EXCLUSIVE: Interactive SVG Search Tree & Frontier Explorer ---
  function miniBoardSvg(board, x, y, size, highlightIdx = -1, isDark = false) {
    const cell = size / 3;
    const gridStroke = isDark ? "rgba(148,179,255,0.28)" : "rgba(16,53,115,0.22)";
    const hlFill = isDark ? "rgba(255,222,2,0.24)" : "rgba(255,222,2,0.42)";
    let out = `<g transform="translate(${x},${y})">`;
    out += `<rect width="${size}" height="${size}" rx="5" fill="${isDark ? "#0d1629" : "#f7f9fc"}" stroke="${gridStroke}" stroke-width="1"/>`;

    if (highlightIdx >= 0 && highlightIdx < 9) {
      const hr = Math.floor(highlightIdx / 3);
      const hc = highlightIdx % 3;
      out += `<rect x="${hc * cell + 1}" y="${hr * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="2" fill="${hlFill}"/>`;
    }

    for (let k = 1; k <= 2; k++) {
      out += `<line x1="${k * cell}" y1="2" x2="${k * cell}" y2="${size - 2}" stroke="${gridStroke}" stroke-width="0.9"/>`;
      out += `<line x1="2" y1="${k * cell}" x2="${size - 2}" y2="${k * cell}" stroke="${gridStroke}" stroke-width="0.9"/>`;
    }

    for (let i = 0; i < 9; i++) {
      const sym = board[i];
      if (!sym) continue;
      const r = Math.floor(i / 3);
      const c = i % 3;
      const cx = c * cell + cell / 2;
      const cy = r * cell + cell / 2;
      const rad = cell * 0.28;
      if (sym === "X") {
        const col = isDark ? "#7aa7ff" : "#103573";
        out += `<line x1="${cx - rad}" y1="${cy - rad}" x2="${cx + rad}" y2="${cy + rad}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
        out += `<line x1="${cx + rad}" y1="${cy - rad}" x2="${cx - rad}" y2="${cy + rad}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
      } else {
        const col = isDark ? "#ffde02" : "#c78300";
        out += `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${col}" stroke-width="2"/>`;
      }
    }
    out += "</g>";
    return out;
  }

  function renderTreeSvg() {
    const wrap = $("treeCanvasWrap");
    if (!wrap || !treeData) return;
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const children = treeData.children || [];
    const selectedNode = children.find((c) => c.move === selectedD1Move) || children[0] || null;
    const d2 = selectedNode ? selectedNode.children || [] : [];

    const cardW = 86;
    const cardH = 98;
    const gap = 14;
    const maxRowCount = Math.max(children.length, d2.length, 1);
    const svgW = Math.max(760, maxRowCount * (cardW + gap) + 40);
    const rootX = svgW / 2;
    const rootY = 16;
    const d1Y = 152;
    const d2Y = 304;
    const svgH = selectedNode && (d2.length > 0 || selectedNode.cutoff) ? 426 : 276;

    const cardBg = isDark ? "#131e36" : "#ffffff";
    const borderCol = isDark ? "rgba(148,179,255,0.28)" : "rgba(16,53,115,0.2)";
    const textCol = isDark ? "#eef3ff" : "#0f2242";
    const mutedCol = isDark ? "#9aa9c4" : "#5a6b86";
    const edgeCol = isDark ? "rgba(148,179,255,0.28)" : "rgba(16,53,115,0.24)";
    const chosenStroke = isDark ? "#ffde02" : "#103573";

    let svg = `<svg class="tree-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`;

    const rx = rootX - cardW / 2;
    svg += `<rect x="${rx}" y="${rootY}" width="${cardW}" height="${cardH}" rx="10" fill="${cardBg}" stroke="${chosenStroke}" stroke-width="2"/>`;
    svg += `<text x="${rootX}" y="${rootY + 14}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${mutedCol}">ROOT \u00b7 ${treeData.player} TURN</text>`;
    svg += miniBoardSvg(treeData.root.board, rx + 16, rootY + 21, 54, -1, isDark);
    svg += `<text x="${rootX}" y="${rootY + 90}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textCol}">${children.length} neighbors</text>`;

    const d1TotalW = children.length * cardW + Math.max(0, children.length - 1) * gap;
    const d1StartX = (svgW - d1TotalW) / 2;
    let selectedCenterX = rootX;

    children.forEach((child, idx) => {
      const cx = d1StartX + idx * (cardW + gap) + cardW / 2;
      const nx = cx - cardW / 2;
      const isSelected = selectedNode && child.move === selectedNode.move;
      if (isSelected) selectedCenterX = cx;

      const isChosen = child.is_chosen;
      const stroke = isChosen ? chosenStroke : child.is_goal ? "#108556" : borderCol;
      const sw = isChosen || isSelected ? 2.4 : 1.2;

      const cStroke = isChosen ? chosenStroke : edgeCol;
      const cW = isChosen ? 2.4 : 1.3;
      svg += `<path d="M ${rootX} ${rootY + cardH} C ${rootX} ${rootY + cardH + 22}, ${cx} ${d1Y - 22}, ${cx} ${d1Y}" fill="none" stroke="${cStroke}" stroke-width="${cW}"/>`;

      svg += `<g class="tree-node-clickable" data-d1-move="${child.move}">`;
      svg += `<rect class="tree-node-rect" x="${nx}" y="${d1Y}" width="${cardW}" height="${cardH}" rx="10" fill="${cardBg}" stroke="${stroke}" stroke-width="${sw}" ${isSelected && !isChosen ? 'stroke-dasharray="4 2"' : ""}/>`;

      const tag = isChosen ? "\u2605 CHOSEN" : child.is_goal ? "GOAL" : `MOVE #${child.move + 1}`;
      const tagCol = isChosen ? (isDark ? "#ffde02" : "#103573") : child.is_goal ? "#108556" : mutedCol;
      svg += `<text x="${cx}" y="${d1Y + 14}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${tagCol}">${tag}</text>`;
      svg += miniBoardSvg(child.board, nx + 16, d1Y + 21, 54, child.move, isDark);
      svg += `<text x="${cx}" y="${d1Y + 90}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textCol}">#${child.move + 1} \u00b7 ${lab().cellCoord(child.move)}</text>`;
      svg += "</g>";
    });

    if (selectedNode) {
      if (selectedNode.cutoff) {
        const boxW = 270;
        const bx = Math.max(16, Math.min(svgW - boxW - 16, selectedCenterX - boxW / 2));
        svg += `<line x1="${selectedCenterX}" y1="${d1Y + cardH}" x2="${bx + boxW / 2}" y2="${d2Y}" stroke="#b45309" stroke-width="1.8" stroke-dasharray="4 3"/>`;
        svg += `<rect x="${bx}" y="${d2Y}" width="${boxW}" height="52" rx="10" fill="${isDark ? "rgba(180,83,9,0.22)" : "rgba(255,222,2,0.22)"}" stroke="#b45309" stroke-width="1.5" stroke-dasharray="5 3"/>`;
        svg += `<text x="${bx + boxW / 2}" y="${d2Y + 22}" text-anchor="middle" font-size="11" font-weight="800" fill="#b45309">DLS DEPTH CUTOFF (l = ${treeData.dls_limit})</text>`;
        svg += `<text x="${bx + boxW / 2}" y="${d2Y + 39}" text-anchor="middle" font-size="10" fill="${mutedCol}">Search stopped expanding Depth-2 replies here</text>`;
      } else if (d2.length > 0) {
        const d2TotalW = d2.length * cardW + Math.max(0, d2.length - 1) * gap;
        const d2StartX = (svgW - d2TotalW) / 2;

        d2.forEach((c2, idx) => {
          const cx = d2StartX + idx * (cardW + gap) + cardW / 2;
          const nx = cx - cardW / 2;
          const stroke = c2.is_goal ? "#c4364a" : borderCol;
          svg += `<path d="M ${selectedCenterX} ${d1Y + cardH} C ${selectedCenterX} ${d1Y + cardH + 22}, ${cx} ${d2Y - 22}, ${cx} ${d2Y}" fill="none" stroke="${edgeCol}" stroke-width="1.2"/>`;
          svg += `<rect x="${nx}" y="${d2Y}" width="${cardW}" height="${cardH}" rx="10" fill="${cardBg}" stroke="${stroke}" stroke-width="${c2.is_goal ? 2 : 1.1}"/>`;
          svg += `<text x="${cx}" y="${d2Y + 14}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${c2.is_goal ? "#c4364a" : mutedCol}">${c2.is_goal ? `${c2.winner} GOAL` : `${treeData.opponent} REPLY`}</text>`;
          svg += miniBoardSvg(c2.board, nx + 16, d2Y + 21, 54, c2.move, isDark);
          svg += `<text x="${cx}" y="${d2Y + 90}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textCol}">#${c2.move + 1} \u00b7 ${lab().cellCoord(c2.move)}</text>`;
        });
      }
    }

    svg += "</svg>";
    wrap.innerHTML = svg;

    wrap.querySelectorAll("[data-d1-move]").forEach((node) => {
      node.addEventListener("click", () => {
        selectedD1Move = Number(node.getAttribute("data-d1-move"));
        renderTreeSvg();
      });
    });
  }

  async function loadSearchTree(algoOverride = null) {
    const api = lab();
    if (!api) return;
    const state = api.getState();
    treeAlgo = algoOverride || treeAlgo || (state.mode === "ai_vs_ai" ? state.aiX : state.currentAlgo);

    const modal = $("treeModalBackdrop");
    if (!modal) return;
    modal.classList.remove("hidden");

    const switchBox = $("treeAlgoSwitch");
    if (switchBox) {
      switchBox.innerHTML = state.algorithms
        .filter((a) => a.ready)
        .map(
          (a) =>
            `<button type="button" class="tree-algo-pill ${a.id === treeAlgo ? "is-active" : ""}" data-tree-algo="${a.id}">${a.id}</button>`
        )
        .join("");
      switchBox.querySelectorAll("[data-tree-algo]").forEach((btn) => {
        btn.addEventListener("click", () => loadSearchTree(btn.getAttribute("data-tree-algo")));
      });
    }

    $("treeMetaBar").innerHTML = `<span>Tracing <strong>${treeAlgo}</strong> search tree from current board...</span>`;
    $("treeCanvasWrap").innerHTML = "";

    try {
      const player = activeTurnForBoard(state);
      const res = await fetch("/api/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: state.board,
          player,
          algorithm: treeAlgo,
          dls_limit: state.dlsLimit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Trace failed");

      treeData = data;
      selectedD1Move = data.chosen_move !== null ? data.chosen_move : (data.children[0]?.move ?? null);

      const frontierList = (data.children || []).map((c) => `#${c.move + 1}`).join(", ") || "Empty";
      const statsStr = data.stats?.nodes != null
        ? `${data.stats.nodes.toLocaleString()} nodes \u00b7 ${api.formatRam(data.stats.memory_kb)} \u00b7 ${data.stats.time_ms.toFixed(1)} ms`
        : "Terminal board";

      $("treeMetaBar").innerHTML = `
        <span><strong>${escapeHtml(data.name)}</strong> \u2014 ${escapeHtml(data.frontier_desc)}</span>
        <span><strong>Frontier:</strong> [${frontierList}] &nbsp;|&nbsp; ${statsStr}</span>`;
      renderTreeSvg();
    } catch (err) {
      const _mb = $("treeMetaBar");
      if (_mb) {
        _mb.textContent = "";
        const _sp = document.createElement("span");
        _sp.style.color = "var(--pro-rose)";
        _sp.textContent = err.message || "Error loading search tree";
        _mb.appendChild(_sp);
      }
    }
  }

  // --- Mount UI Elements ---
  function mountProUi() {
    const api = lab();
    if (!api) return;

    const inspectBtn = $("inspectBtn");
    if (inspectBtn && !$("boardVotesBtn")) {
      const votesBtn = document.createElement("button");
      votesBtn.type = "button";
      votesBtn.id = "boardVotesBtn";
      votesBtn.className = "pro-action-btn";
      votesBtn.title = "Show which cell each active algorithm would pick right now";
      votesBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 17.5l2 2 4.5-4.5"/></svg><span>Board Votes</span>`;
      votesBtn.addEventListener("click", toggleBoardVotes);

      const treeBtn = document.createElement("button");
      treeBtn.type = "button";
      treeBtn.id = "searchTreeBtn";
      treeBtn.className = "pro-action-btn is-tree-accent";
      treeBtn.title = "Open live interactive Search Tree & Frontier Explorer";
      treeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M12 7.5v4m0 0l-6 5m6-5l6 5"/></svg><span>Search Tree</span>`;
      treeBtn.addEventListener("click", () => loadSearchTree(null));

      inspectBtn.insertAdjacentElement("afterend", treeBtn);
      inspectBtn.insertAdjacentElement("afterend", votesBtn);
    }

    const boardGrid = $("boardGrid");
    if (boardGrid && !$("proVoteStrip")) {
      const voteStrip = document.createElement("div");
      voteStrip.id = "proVoteStrip";
      voteStrip.className = "pro-strip hidden";
      const replayStrip = document.createElement("div");
      replayStrip.id = "proReplayStrip";
      replayStrip.className = "pro-strip hidden";
      boardGrid.parentElement?.insertBefore(voteStrip, boardGrid);
      boardGrid.parentElement?.insertBefore(replayStrip, boardGrid);
    }

    const inspectBanner = $("inspectBanner");
    if (inspectBanner && !$("problemInspectorPanel")) {
      const panel = document.createElement("div");
      panel.id = "problemInspectorPanel";
      panel.className = "problem-inspector hidden";
      inspectBanner.insertAdjacentElement("afterend", panel);
    }

    const humanFooter = $("humanFooter");
    if (humanFooter && !$("replayHumanBtn")) {
      const rBtn = document.createElement("button");
      rBtn.type = "button";
      rBtn.id = "replayHumanBtn";
      rBtn.className = "pro-action-btn";
      rBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>Replay</span>`;
      rBtn.addEventListener("click", startReplay);
      humanFooter.appendChild(rBtn);
    }

    const aiFooter = $("aiFooter");
    if (aiFooter && !$("aiSpeedWrap")) {
      const speedWrap = document.createElement("div");
      speedWrap.id = "aiSpeedWrap";
      speedWrap.className = "ai-speed-wrap";
      const speeds = [
        { label: "0.5\u00d7", ms: 850 },
        { label: "1\u00d7", ms: 380 },
        { label: "2.5\u00d7", ms: 130 },
      ];
      speedWrap.innerHTML = speeds
        .map((s) => `<button type="button" class="ai-speed-btn ${s.ms === 380 ? "is-active" : ""}" data-ms="${s.ms}">${s.label}</button>`)
        .join("");
      speedWrap.querySelectorAll(".ai-speed-btn").forEach((b) => {
        b.addEventListener("click", () => {
          speedWrap.querySelectorAll(".ai-speed-btn").forEach((x) => x.classList.remove("is-active"));
          b.classList.add("is-active");
          api.setAiDelay(Number(b.getAttribute("data-ms")));
        });
      });

      const rAiBtn = document.createElement("button");
      rAiBtn.type = "button";
      rAiBtn.id = "replayAiBtn";
      rAiBtn.className = "pro-action-btn";
      rAiBtn.textContent = "Replay";
      rAiBtn.addEventListener("click", startReplay);

      aiFooter.appendChild(speedWrap);
      aiFooter.appendChild(rAiBtn);
    }

    const printBtn = $("printBenchmarkBtn");
    if (printBtn && !$("exportCsvBtn")) {
      const csvBtn = document.createElement("button");
      csvBtn.type = "button";
      csvBtn.id = "exportCsvBtn";
      csvBtn.className = "pro-action-btn";
      csvBtn.textContent = "Export CSV";
      csvBtn.addEventListener("click", exportCurrentModalCsv);
      printBtn.insertAdjacentElement("afterend", csvBtn);
    }

    if (!$("treeModalBackdrop")) {
      const backdrop = document.createElement("div");
      backdrop.id = "treeModalBackdrop";
      backdrop.className = "tree-modal-backdrop hidden";
      backdrop.innerHTML = `
        <div class="tree-modal" role="dialog" aria-modal="true" aria-label="Interactive Search Tree">
          <div class="tree-modal-head">
            <div class="tree-modal-title">
              <span>Interactive Search Tree &amp; Frontier Explorer</span>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <div class="tree-algo-switch" id="treeAlgoSwitch"></div>
              <button type="button" class="pro-action-btn" id="closeTreeModalBtn">Close</button>
            </div>
          </div>
          <div class="tree-meta-bar" id="treeMetaBar"></div>
          <div class="tree-canvas-wrap" id="treeCanvasWrap"></div>
          <div class="tree-legend">
            <div class="tree-legend-items">
              <span><span class="tree-dot" style="background:#103573"></span>Chosen Move</span>
              <span><span class="tree-dot" style="background:#108556"></span>Goal State (Win)</span>
              <span><span class="tree-dot" style="background:#c4364a"></span>Opponent Win Threat</span>
              <span><span class="tree-dot" style="background:#b45309"></span>DLS Cutoff</span>
            </div>
            <span>Tip: Click any Depth-1 board to expand its Depth-2 opponent responses</span>
          </div>
        </div>`;
      document.body.appendChild(backdrop);

      $("closeTreeModalBtn").addEventListener("click", () => backdrop.classList.add("hidden"));
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") backdrop.classList.add("hidden");
      });
    }

    if (!$("proRolesBar")) {
      const bar = document.createElement("footer");
      bar.id = "proRolesBar";
      bar.className = "pro-roles-bar";
      const mainEl = document.querySelector("main") || document.body;
      mainEl.appendChild(bar);
    }
  }

  function updateRolesBar() {
    const api = lab();
    const bar = $("proRolesBar");
    if (!api || !bar) return;
    const state = api.getState();
    const guiOwner = state.roles?.gui || "Nour";
    const probOwner = state.roles?.problem_setup || "Mostafa";
    const readyCount = state.algorithms.filter((a) => a.ready).length;
    bar.innerHTML = `
      <span><strong>Web GUI &amp; Server (Bonus):</strong> ${guiOwner} &nbsp;\u00b7&nbsp; <strong>Problem Setup (problem.py):</strong> ${probOwner}</span>
      <span><strong>Active Engines:</strong> ${readyCount}/${state.algorithms.length || 5} &nbsp;\u00b7&nbsp; Zero External Dependencies</span>`;
  }

  window.__OX_PRO__ = {
    decorateBoard,
    stopReplay,
    openSearchTree: () => loadSearchTree(null),
  };

  window.addEventListener("ox:statechange", () => {
    decorateBoard();
    refreshProblemInspector();
    updateRolesBar();
    if ($("treeModalBackdrop") && !$("treeModalBackdrop").classList.contains("hidden")) {
      renderTreeSvg();
    }
  });

  const boot = () => {
    mountProUi();
    updateRolesBar();
    decorateBoard();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
