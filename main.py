import os
import sys
import types
import inspect
import json
import mimetypes
import socket
import threading
import time
import tracemalloc
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from problem import (
    COMPUTER,
    HUMAN,
    WINNING_LINES,
    check_winner,
    construct_path,
    flip_perspective,
    format_move,
    initial_state,
    get_neighbors,
    is_goal,
)

# Headless server fallback: allow importing team files that import tkinter on Linux servers
try:
    import tkinter  # noqa: F401
except Exception:
    class _DummyTkModule(types.ModuleType):
        def __getattr__(self, name):
            return type(name, (), {"__init__": lambda self, *a, **kw: None})

    _tk_stub = _DummyTkModule("tkinter")
    _tk_stub.messagebox = _DummyTkModule("tkinter.messagebox")
    sys.modules["tkinter"] = _tk_stub
    sys.modules["tkinter.messagebox"] = _tk_stub.messagebox

try:
    from BFS import bfs_best_move
except ImportError:
    bfs_best_move = None

try:
    from DFS import dfs_move
except ImportError:
    dfs_move = None

try:
    from DFS import dfs as dfs_legacy
except ImportError:
    dfs_legacy = None

try:
    from IDS import ids_move
except ImportError:
    ids_move = None

try:
    from DLS import dls_move
except ImportError:
    dls_move = None

try:
    from Greedy import greedy_move
except ImportError:
    greedy_move = None


BASE_DIR = Path(__file__).resolve().parent
WEB_DIR = BASE_DIR / "web"
ALGO_LOCK = threading.Lock()

FAVICON_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<rect width="64" height="64" rx="14" fill="#ffde02"/>'
    '<text x="9" y="43" font-family="sans-serif" font-size="28" font-weight="800" fill="#103573">OX</text>'
    "</svg>"
).encode("utf-8")

ALGORITHMS = [
    {
        "id": "BFS",
        "name": "Breadth-First Search",
        "owner": "Mariam Kamal",
        "type": "Uninformed",
        "structure": "Queue (FIFO)",
        "optimal": "Yes",
        "time": "O(b^d)",
        "space": "O(b^d)",
        "note": "Expands level by level using a queue; finds the fastest win but uses the most memory.",
    },
    {
        "id": "DFS",
        "name": "Depth-First Search",
        "owner": "Malak Elshaikh",
        "type": "Uninformed",
        "structure": "Recursion / Stack",
        "optimal": "Full Tree",
        "time": "O(b^m)",
        "space": "O(b*m)",
        "note": "Explores one full branch at a time with backtracking; very low memory usage.",
    },
    {
        "id": "DLS",
        "name": "Depth-Limited Search",
        "owner": "Mariam Zaki",
        "type": "Uninformed",
        "structure": "Limited Stack",
        "optimal": "No",
        "time": "O(b^l)",
        "space": "O(b*l)",
        "note": "Runs DFS up to a fixed depth limit (l); fast, but can miss deeper traps or wins.",
    },
    {
        "id": "IDS",
        "name": "Iterative Deepening Search",
        "owner": "Mariam Zaki",
        "type": "Uninformed",
        "structure": "Repeated DLS",
        "optimal": "Yes",
        "time": "O(b^d)",
        "space": "O(b*d)",
        "note": "Repeats DLS with limit = 1, 2, ...; combines BFS optimality with DFS low memory.",
    },
    {
        "id": "Greedy",
        "name": "Greedy Best-First Search",
        "owner": "Mohamed & Mohamed",
        "type": "Informed",
        "structure": "Heuristic h(n)",
        "optimal": "No",
        "time": "O(b^m)",
        "space": "O(b^m)",
        "note": "Picks the move with the best immediate heuristic score without searching the full tree.",
    },
]


TEAM_ROLES = {
    "gui": "Nour",
    "problem_setup": "Mostafa",
}

def is_algo_ready(algo_id):
    registry = {
        "BFS": bfs_best_move,
        "DFS": dfs_move or dfs_legacy,
        "DLS": dls_move,
        "IDS": ids_move,
        "Greedy": greedy_move,
    }
    return registry.get(algo_id) is not None




def supports_arg(fn, arg_name):
    try:
        return arg_name in inspect.signature(fn).parameters
    except (TypeError, ValueError):
        return False


def unpack_result(result):
    if isinstance(result, tuple) and len(result) == 2 and isinstance(result[1], dict):
        return result[0], result[1]
    return result, {}


def run_algorithm(algo_id, board, dls_limit=3, player=COMPUTER):
    """Thread-safe adapter that executes any team algorithm and records time + peak RAM."""
    working_board = flip_perspective(board) if player == HUMAN else list(board)

    with ALGO_LOCK:
        was_tracing = tracemalloc.is_tracing()
        if not was_tracing:
            tracemalloc.start()
        tracemalloc.reset_peak()

        move = None
        extra = {}
        try:
            start = time.perf_counter()

            if algo_id == "BFS" and bfs_best_move:
                adapted = [None if c == "" else c for c in working_board]
                if supports_arg(bfs_best_move, "return_stats"):
                    move, extra = unpack_result(bfs_best_move(adapted, return_stats=True))
                else:
                    move = bfs_best_move(adapted)

            elif algo_id == "DFS":
                adapted = [" " if c == "" else c for c in working_board]
                if dfs_move:
                    if supports_arg(dfs_move, "return_stats"):
                        move, extra = unpack_result(dfs_move(adapted, return_stats=True))
                    else:
                        move = dfs_move(adapted)
                elif dfs_legacy:
                    _, move = dfs_legacy(adapted, COMPUTER)

            elif algo_id == "IDS" and ids_move:
                if supports_arg(ids_move, "return_stats"):
                    move, extra = unpack_result(ids_move(working_board.copy(), return_stats=True))
                else:
                    move = ids_move(working_board.copy())

            elif algo_id == "DLS" and dls_move:
                kwargs = {}
                if supports_arg(dls_move, "limit"):
                    kwargs["limit"] = dls_limit
                if supports_arg(dls_move, "return_stats"):
                    kwargs["return_stats"] = True
                move, extra = unpack_result(dls_move(working_board.copy(), **kwargs))
                extra.setdefault("depth", dls_limit)

            elif algo_id == "Greedy" and greedy_move:
                if supports_arg(greedy_move, "return_stats"):
                    move, extra = unpack_result(greedy_move(working_board.copy(), return_stats=True))
                else:
                    move = greedy_move(working_board.copy())

            elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
            _, peak_bytes = tracemalloc.get_traced_memory()
        finally:
            if not was_tracing:
                tracemalloc.stop()

        memory_kb = round(peak_bytes / 1024.0, 2)

    if not isinstance(move, int) or not (0 <= move < 9) or board[move] != "":
        move = None

    return move, {
        "time_ms": elapsed_ms,
        "nodes": extra.get("nodes"),
        "depth": extra.get("depth"),
        "memory_kb": memory_kb,
    }


class GameHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def send_json(self, data, status=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 16384:
            raise ValueError("Invalid body size")
        payload = json.loads(self.rfile.read(length).decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Payload must be a JSON object")
        return payload

    def serve_static(self, file_path):
        if not file_path.exists() or not file_path.is_file():
            self.send_error(404)
            return

        content = file_path.read_bytes()
        mime, _ = mimetypes.guess_type(str(file_path))
        mime = mime or "application/octet-stream"
        if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
            mime += "; charset=utf-8"

        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = self.path.split("?", 1)[0]

        if path == "/favicon.ico":
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml")
            self.send_header("Content-Length", str(len(FAVICON_SVG)))
            self.end_headers()
            self.wfile.write(FAVICON_SVG)
            return

        if path == "/api/status":
            items = [dict(a, ready=is_algo_ready(a["id"])) for a in ALGORITHMS]
            self.send_json({"algorithms": items, "roles": TEAM_ROLES})
            return

        if path in ("/", "/index.html"):
            self.serve_static(WEB_DIR / "index.html")
            return

        target = (WEB_DIR / path.lstrip("/")).resolve()
        if WEB_DIR.resolve() in target.parents:
            self.serve_static(target)
        else:
            self.send_error(403)

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/api/move", "/api/benchmark", "/api/inspect", "/api/trace"):
            self.send_json({"error": f"Unknown endpoint: {path}"}, status=404)
            return

        try:
            payload = self.read_json_body()
        except (ValueError, json.JSONDecodeError):
            self.send_json({"error": "Invalid JSON payload"}, status=400)
            return

        board = payload.get("board", [""] * 9)
        if not isinstance(board, list) or len(board) != 9:
            self.send_json({"error": "Board must be a 9-element list"}, status=400)
            return
        board = [c if c in (HUMAN, COMPUTER) else "" for c in board]

        player = payload.get("player", COMPUTER)
        if player not in (HUMAN, COMPUTER):
            player = COMPUTER

        try:
            dls_limit = max(1, min(9, int(payload.get("dls_limit", 3))))
        except (TypeError, ValueError):
            dls_limit = 3

        if path == "/api/inspect":
            next_player = payload.get("next_player", player)
            if next_player not in (HUMAN, COMPUTER):
                next_player = player

            winner, win_line = check_winner(board)
            raw_neighbors = get_neighbors(board, next_player)
            neighbors_out = []
            for idx, nb in raw_neighbors:
                nb_win, _ = check_winner(nb)
                neighbors_out.append({
                    "move": idx,
                    "label": format_move(idx),
                    "is_goal": is_goal(nb),
                    "winner": nb_win,
                })

            raw_history = payload.get("history", [])
            sim = initial_state()
            came_from = {}
            valid_hist = isinstance(raw_history, list) and len(raw_history) > 0
            if valid_hist:
                for step in raw_history:
                    if not isinstance(step, dict):
                        valid_hist = False
                        break
                    s_idx = step.get("index")
                    s_sym = step.get("player")
                    if isinstance(s_idx, int) and 0 <= s_idx < 9 and s_sym in (HUMAN, COMPUTER) and sim[s_idx] == "":
                        prev_t = tuple(sim)
                        sim[s_idx] = s_sym
                        came_from[tuple(sim)] = (prev_t, s_idx)
                    else:
                        valid_hist = False
                        break

            path_steps = []
            if valid_hist and sim == board:
                reconstructed = construct_path(came_from, sim)
                for step_num, (mv, st_board) in enumerate(reconstructed, start=1):
                    path_steps.append({
                        "step": step_num,
                        "move": mv,
                        "player": st_board[mv],
                        "label": format_move(mv),
                    })

            self.send_json({
                "owner": TEAM_ROLES.get("problem_setup", "Mostafa"),
                "is_goal": is_goal(board),
                "is_goal_x": is_goal(board, HUMAN),
                "is_goal_o": is_goal(board, COMPUTER),
                "winner": winner,
                "winning_line": win_line,
                "next_player": next_player,
                "empty_cells": board.count(""),
                "neighbor_count": len(neighbors_out),
                "neighbors": neighbors_out,
                "path": path_steps,
            })
            return

        if path == "/api/trace":
            algo_id = payload.get("algorithm", "IDS")
            algo_meta = next((a for a in ALGORITHMS if a["id"] == algo_id), ALGORITHMS[0])
            winner, _ = check_winner(board)

            chosen_move = None
            stats = {"time_ms": 0.0, "nodes": 0, "depth": 0, "memory_kb": 0.0}
            if winner is None and is_algo_ready(algo_id):
                chosen_move, stats = run_algorithm(algo_id, board, dls_limit=dls_limit, player=player)

            opp = HUMAN if player == COMPUTER else COMPUTER
            d1_nodes = []
            for mv1, b1 in get_neighbors(board, player):
                w1, _ = check_winner(b1)
                d2_nodes = []
                cutoff = (algo_id == "DLS" and dls_limit <= 1 and w1 is None)
                if w1 is None and not cutoff:
                    for mv2, b2 in get_neighbors(b1, opp):
                        w2, _ = check_winner(b2)
                        d2_nodes.append({
                            "move": mv2,
                            "label": format_move(mv2),
                            "board": b2,
                            "winner": w2,
                            "is_goal": is_goal(b2),
                        })
                d1_nodes.append({
                    "move": mv1,
                    "label": format_move(mv1),
                    "board": b1,
                    "winner": w1,
                    "is_goal": is_goal(b1),
                    "is_chosen": (mv1 == chosen_move),
                    "cutoff": cutoff,
                    "children": d2_nodes,
                })

            frontier_map = {
                "BFS": "Queue (FIFO) — expands all Depth-1 nodes before visiting Depth-2",
                "DFS": "Stack (LIFO) — dives fully down the first branch before backtracking",
                "DLS": f"Limited Stack — stops expanding past depth limit l = {dls_limit}",
                "IDS": "Repeated DLS — runs l = 1, 2, ... until the optimal solution depth",
                "Greedy": "Priority Heuristic h(n) — picks the highest immediate heuristic score",
            }

            self.send_json({
                "algorithm": algo_id,
                "name": algo_meta["name"],
                "structure": algo_meta["structure"],
                "frontier_desc": frontier_map.get(algo_id, algo_meta["structure"]),
                "player": player,
                "opponent": opp,
                "dls_limit": dls_limit,
                "root": {"board": board, "winner": winner, "is_goal": is_goal(board)},
                "chosen_move": chosen_move,
                "stats": stats,
                "children": d1_nodes,
            })
            return

        if path == "/api/benchmark":
            winner, _ = check_winner(board)
            if winner is not None:
                self.send_json({"error": "Round is already finished — reset or undo to benchmark"}, status=400)
                return

            results = []
            for algo in ALGORITHMS:
                if not is_algo_ready(algo["id"]):
                    continue
                move, stats = run_algorithm(algo["id"], board, dls_limit=dls_limit, player=player)
                results.append({
                    "id": algo["id"],
                    "name": algo["name"],
                    "move": move,
                    "time_ms": stats["time_ms"],
                    "nodes": stats["nodes"],
                    "depth": stats["depth"],
                    "memory_kb": stats["memory_kb"],
                    "space_comp": algo["space"],
                    "time_comp": algo["time"],
                })

            self.send_json({
                "empty_cells": board.count(""),
                "player": player,
                "results": results,
            })
            return

        # /api/move
        algo_id = payload.get("algorithm", "IDS")
        if not is_algo_ready(algo_id):
            self.send_json({"error": f"{algo_id}.py is not added yet"}, status=400)
            return

        winner, line = check_winner(board)
        if winner is not None:
            self.send_json({
                "move": None,
                "board": board,
                "winner": winner,
                "winning_line": line,
                "stats": {"time_ms": 0.0, "nodes": 0, "depth": 0, "memory_kb": 0.0},
            })
            return

        move, stats = run_algorithm(algo_id, board, dls_limit=dls_limit, player=player)
        if move is not None:
            board[move] = player

        winner, line = check_winner(board)
        self.send_json({
            "move": move,
            "board": board,
            "winner": winner,
            "winning_line": line,
            "stats": stats,
        })


def find_free_port(start_port=8080):
    for port in range(start_port, start_port + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if sock.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return 0


def main():
    if not (WEB_DIR / "index.html").exists():
        print("Error: web/index.html not found.")
        return

    env_port = os.environ.get("PORT")
    is_cloud = env_port is not None
    host = "0.0.0.0" if is_cloud else "127.0.0.1"
    port = int(env_port) if is_cloud else find_free_port(8080)
    server = ThreadingHTTPServer((host, port), GameHandler)
    url = f"http://{host}:{server.server_address[1]}"

    ready = [a["id"] for a in ALGORITHMS if is_algo_ready(a["id"])]
    pending = [a["id"] for a in ALGORITHMS if not is_algo_ready(a["id"])]

    print("=" * 46)
    print("  Tic-Tac-Toe | Search Algorithms Lab")
    print(f"  URL     : {url}")
    print(f"  Active  : {', '.join(ready) or 'None'}")
    if pending:
        print(f"  Pending : {', '.join(pending)}")
    print("  Press Ctrl+C to stop.")
    print("=" * 46)

    if not is_cloud:
        threading.Timer(0.35, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()



# === SECURITY_HARDENING_START ===
import io as _sec_io
from urllib.parse import unquote as _sec_unquote, urlsplit as _sec_urlsplit

_MAX_BODY_BYTES = 16 * 1024
_MAX_DRAIN_BYTES = 4 * 1024 * 1024
_SEC_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self'"
)

_orig_end_headers = GameHandler.end_headers
_orig_do_GET = GameHandler.do_GET
_orig_do_POST = GameHandler.do_POST


def _sec_send_json(handler, obj, status=400):
    body = json.dumps(obj).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _hardened_end_headers(self):
    self.send_header("X-Content-Type-Options", "nosniff")
    self.send_header("X-Frame-Options", "DENY")
    self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
    self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    self.send_header("Content-Security-Policy", _SEC_CSP)
    return _orig_end_headers(self)


def _hardened_do_GET(self):
    raw_path = _sec_urlsplit(self.path).path
    decoded = _sec_unquote(raw_path)
    if "\x00" in decoded or ".." in decoded or "\\" in decoded:
        _sec_send_json(self, {"error": "Forbidden"}, 403)
        return
    if decoded not in ("/", "/favicon.ico", "/api/status"):
        rel = decoded.lstrip("/")
        web_root = (Path(__file__).resolve().parent / "web").resolve()
        candidate = (web_root / rel).resolve()
        try:
            inside_web = candidate.is_relative_to(web_root)
        except AttributeError:
            inside_web = str(candidate).startswith(str(web_root))
        if not inside_web or not candidate.is_file():
            _sec_send_json(self, {"error": "Not found"}, 404)
            return
    return _orig_do_GET(self)


def _hardened_do_POST(self):
    path = _sec_urlsplit(self.path).path
    if path not in ("/api/move", "/api/benchmark", "/api/inspect", "/api/trace"):
        _sec_send_json(self, {"error": "Not found"}, 404)
        return

    try:
        length = int(self.headers.get("Content-Length", "0"))
    except ValueError:
        _sec_send_json(self, {"error": "Invalid Content-Length"}, 400)
        return

    if length < 0:
        _sec_send_json(self, {"error": "Invalid Content-Length"}, 400)
        return

    if length > _MAX_BODY_BYTES:
        # Drain moderate oversized payloads so TCP peer cleanly reads HTTP 413 without RST
        if length <= _MAX_DRAIN_BYTES:
            rem = length
            while rem > 0:
                chunk = self.rfile.read(min(rem, 65536))
                if not chunk:
                    break
                rem -= len(chunk)
        _sec_send_json(self, {"error": "Payload too large"}, 413)
        self.close_connection = True
        return

    raw_body = self.rfile.read(length) if length > 0 else b""
    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        _sec_send_json(self, {"error": "Invalid JSON payload"}, 400)
        return

    if not isinstance(payload, dict):
        _sec_send_json(self, {"error": "Invalid JSON payload"}, 400)
        return

    board = payload.get("board")
    if not isinstance(board, list) or len(board) != 9:
        _sec_send_json(self, {"error": "Board must be a 9-element list"}, 400)
        return
    if not all(isinstance(c, str) and c in ("", HUMAN, COMPUTER) for c in board):
        _sec_send_json(self, {"error": "Board cells must be 'X', 'O', or ''"}, 400)
        return

    if "player" in payload:
        pl = payload["player"]
        if not isinstance(pl, str) or pl not in (HUMAN, COMPUTER):
            _sec_send_json(self, {"error": "Invalid player"}, 400)
            return

    if path == "/api/inspect" and "next_player" in payload:
        np = payload["next_player"]
        if not isinstance(np, str) or np not in (HUMAN, COMPUTER):
            _sec_send_json(self, {"error": "Invalid next_player"}, 400)
            return

    known_ids = {a["id"] for a in ALGORITHMS}
    if path == "/api/move":
        alg = payload.get("algorithm")
        if not isinstance(alg, str) or alg not in known_ids:
            _sec_send_json(self, {"error": "Unknown algorithm"}, 400)
            return
        if not is_algo_ready(alg):
            _sec_send_json(self, {"error": f"{alg} algorithm is not available yet"}, 400)
            return
    elif path == "/api/trace" and "algorithm" in payload:
        alg = payload["algorithm"]
        if not isinstance(alg, str) or alg not in known_ids:
            _sec_send_json(self, {"error": "Unknown algorithm"}, 400)
            return

    if "dls_limit" in payload:
        try:
            lim = int(payload["dls_limit"])
        except Exception:
            lim = 3
        payload["dls_limit"] = max(1, min(9, lim))

    clean_bytes = json.dumps(payload).encode("utf-8")
    self.rfile = _sec_io.BytesIO(clean_bytes)
    if "Content-Length" in self.headers:
        self.headers.replace_header("Content-Length", str(len(clean_bytes)))
    else:
        self.headers.add_header("Content-Length", str(len(clean_bytes)))

    try:
        return _orig_do_POST(self)
    except Exception:
        _sec_send_json(self, {"error": "Internal server error"}, 500)


GameHandler.server_version = "OX-Lab"
GameHandler.sys_version = ""
GameHandler.end_headers = _hardened_end_headers
GameHandler.do_GET = _hardened_do_GET
GameHandler.do_POST = _hardened_do_POST
# === SECURITY_HARDENING_END ===


if __name__ == "__main__":
    main()