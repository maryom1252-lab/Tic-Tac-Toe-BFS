import inspect
import json
import mimetypes
import socket
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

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

HUMAN = "X"
COMPUTER = "O"

FAVICON_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<rect width="64" height="64" rx="14" fill="#171614"/>'
    '<text x="10" y="43" font-family="monospace" font-size="30" font-weight="700" fill="#e96b49">X</text>'
    '<text x="33" y="43" font-family="monospace" font-size="30" font-weight="700" fill="#54a8c9">O</text>'
    "</svg>"
).encode("utf-8")

WINNING_LINES = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
)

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
        "owner": "Nour & Mostafa",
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


def is_algo_ready(algo_id):
    registry = {
        "BFS": bfs_best_move,
        "DFS": dfs_move or dfs_legacy,
        "DLS": dls_move,
        "IDS": ids_move,
        "Greedy": greedy_move,
    }
    return registry.get(algo_id) is not None


def check_winner(board):
    for line in WINNING_LINES:
        a, b, c = line
        if board[a] and board[a] == board[b] == board[c]:
            return board[a], list(line)
    if "" not in board:
        return "Draw", None
    return None, None


def supports_arg(fn, arg_name):
    try:
        return arg_name in inspect.signature(fn).parameters
    except (TypeError, ValueError):
        return False


def unpack_result(result):
    if isinstance(result, tuple) and len(result) == 2 and isinstance(result[1], dict):
        return result[0], result[1]
    return result, {}


def run_algorithm(algo_id, board, dls_limit=3):
    """Thread-safe adapter that executes any team algorithm and records telemetry."""
    with ALGO_LOCK:
        start = time.perf_counter()
        move = None
        extra = {}

        if algo_id == "BFS" and bfs_best_move:
            adapted = [None if c == "" else c for c in board]
            if supports_arg(bfs_best_move, "return_stats"):
                move, extra = unpack_result(bfs_best_move(adapted, return_stats=True))
            else:
                move = bfs_best_move(adapted)

        elif algo_id == "DFS":
            adapted = [" " if c == "" else c for c in board]
            if dfs_move:
                if supports_arg(dfs_move, "return_stats"):
                    move, extra = unpack_result(dfs_move(adapted, return_stats=True))
                else:
                    move = dfs_move(adapted)
            elif dfs_legacy:
                _, move = dfs_legacy(adapted, COMPUTER)

        elif algo_id == "IDS" and ids_move:
            if supports_arg(ids_move, "return_stats"):
                move, extra = unpack_result(ids_move(board.copy(), return_stats=True))
            else:
                move = ids_move(board.copy())

        elif algo_id == "DLS" and dls_move:
            kwargs = {}
            if supports_arg(dls_move, "limit"):
                kwargs["limit"] = dls_limit
            if supports_arg(dls_move, "return_stats"):
                kwargs["return_stats"] = True
            move, extra = unpack_result(dls_move(board.copy(), **kwargs))
            extra.setdefault("depth", dls_limit)

        elif algo_id == "Greedy" and greedy_move:
            if supports_arg(greedy_move, "return_stats"):
                move, extra = unpack_result(greedy_move(board.copy(), return_stats=True))
            else:
                move = greedy_move(board.copy())

        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)

    if not isinstance(move, int) or not (0 <= move < 9) or board[move] != "":
        move = None

    return move, {
        "time_ms": elapsed_ms,
        "nodes": extra.get("nodes"),
        "depth": extra.get("depth"),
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
            self.send_json({"algorithms": items})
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
        if self.path.split("?", 1)[0] != "/api/move":
            self.send_error(404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 16384:
                raise ValueError("Invalid body size")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Payload must be a JSON object")
        except (ValueError, json.JSONDecodeError):
            self.send_json({"error": "Invalid JSON payload"}, status=400)
            return

        algo_id = payload.get("algorithm", "IDS")
        board = payload.get("board", [""] * 9)

        try:
            dls_limit = max(1, min(9, int(payload.get("dls_limit", 3))))
        except (TypeError, ValueError):
            dls_limit = 3

        if not isinstance(board, list) or len(board) != 9:
            self.send_json({"error": "Board must be a 9-element list"}, status=400)
            return

        board = [c if c in (HUMAN, COMPUTER) else "" for c in board]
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
                "stats": {"time_ms": 0.0, "nodes": 0, "depth": 0},
            })
            return

        move, stats = run_algorithm(algo_id, board, dls_limit=dls_limit)
        if move is not None:
            board[move] = COMPUTER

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

    port = find_free_port(8080)
    server = ThreadingHTTPServer(("127.0.0.1", port), GameHandler)
    url = f"http://127.0.0.1:{server.server_address[1]}"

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

    threading.Timer(0.35, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()