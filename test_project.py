import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import main

OPTIMAL_ALGOS = {"BFS", "DFS", "IDS"}
failures = []


def check(label, condition, detail=""):
    status = "PASS" if condition else "FAIL"
    suffix = f" ({detail})" if detail else ""
    print(f"  [{status}] {label}{suffix}")
    if not condition:
        failures.append(f"{label}{suffix}")


def test_algorithms():
    print("\n=== 1. AI LOGIC AUDIT ===")
    ready = [a["id"] for a in main.ALGORITHMS if main.is_algo_ready(a["id"])]
    print(f"Active algorithms: {', '.join(ready)}")

    for algo in ready:
        print(f"\n-- Testing {algo} --")

        # 1) Immediate Win: O at 0,1 must take 2
        b_win = ["O", "O", "", "X", "X", "", "", "", ""]
        move, stats = main.run_algorithm(algo, b_win)
        check("Immediate Win", move == 2, f"move={move}, nodes={stats['nodes']}, {stats['time_ms']}ms")

        # 2) Must Block: X at 0,1 must block at 2
        b_block = ["X", "X", "", "", "O", "", "", "", ""]
        move, stats = main.run_algorithm(algo, b_block)
        if algo in OPTIMAL_ALGOS:
            check("Must Block", move == 2, f"move={move}, nodes={stats['nodes']}, {stats['time_ms']}ms")
        else:
            check("Must Block (legal move)", move in range(9) and b_block[move] == "", f"move={move}")

        # 3) Diagonal Fork Trap: X at 0,8 and O at 4 -> optimal AI must play edge (1,3,5,7)
        b_fork = ["X", "", "", "", "O", "", "", "", "X"]
        move, stats = main.run_algorithm(algo, b_fork)
        if algo in OPTIMAL_ALGOS:
            check("Diagonal Fork Defense", move in (1, 3, 5, 7), f"move={move}, nodes={stats['nodes']}, {stats['time_ms']}ms")
        else:
            check("Diagonal Fork (legal move)", move in range(9) and b_fork[move] == "", f"move={move}")

        # 4) Edge Case: Full draw board -> must return None safely
        b_full = ["X", "O", "X", "X", "O", "O", "O", "X", "X"]
        move, _ = main.run_algorithm(algo, b_full)
        check("Full Board Edge Case", move is None, f"move={move}")

        # 5) Edge Case: Already won board -> must return None safely
        b_done = ["X", "X", "X", "O", "O", "", "", "", ""]
        move, _ = main.run_algorithm(algo, b_done)
        check("Already Won Edge Case", move is None, f"move={move}")


def test_web_api():
    print("\n=== 2. WEB & BACKEND API AUDIT ===")
    server = ThreadingHTTPServer(("127.0.0.1", 0), main.GameHandler)
    port = server.server_address[1]
    base = f"http://127.0.0.1:{port}"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        # GET /
        with urllib.request.urlopen(f"{base}/") as r:
            body = r.read().decode("utf-8")
            check("GET / (index.html)", r.status == 200 and "Tic-Tac-Toe Lab" in body)

        # GET /favicon.ico (must be 200, no 404 console error)
        with urllib.request.urlopen(f"{base}/favicon.ico") as r:
            check("GET /favicon.ico (no 404)", r.status == 200 and "svg" in r.headers.get("Content-Type", ""))

        # GET /api/status
        with urllib.request.urlopen(f"{base}/api/status") as r:
            data = json.loads(r.read().decode("utf-8"))
            check("GET /api/status (5 algos)", r.status == 200 and len(data.get("algorithms", [])) == 5)

        # POST /api/move with IDS
        req = urllib.request.Request(
            f"{base}/api/move",
            data=json.dumps({"algorithm": "IDS", "board": ["X", "", "", "", "", "", "", "", ""]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as r:
            data = json.loads(r.read().decode("utf-8"))
            check(
                "POST /api/move (IDS center)",
                r.status == 200 and data.get("move") == 4 and data["stats"]["nodes"] > 0,
                f"move={data.get('move')}, nodes={data['stats']['nodes']}",
            )

        # POST /api/move invalid board -> must return 400 safely
        bad_req = urllib.request.Request(
            f"{base}/api/move",
            data=json.dumps({"algorithm": "IDS", "board": ["X"]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(bad_req)
            check("POST /api/move invalid payload -> 400", False, "Expected HTTP 400")
        except urllib.error.HTTPError as e:
            check("POST /api/move invalid payload -> 400", e.code == 400, f"HTTP {e.code}")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    test_algorithms()
    test_web_api()
    print("\n" + "=" * 42)
    if failures:
        print(f"RESULT: {len(failures)} FAILED")
        for f in failures:
            print("  -", f)
        raise SystemExit(1)
    print("RESULT: ALL CHECKS PASSED 100%")
    print("=" * 42)