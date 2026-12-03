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
    print("\n=== 1. AI LOGIC & MEMORY AUDIT ===")
    ready = [a["id"] for a in main.ALGORITHMS if main.is_algo_ready(a["id"])]
    print(f"Active algorithms: {', '.join(ready)}")

    ram_by_algo = {}

    for algo in ready:
        print(f"\n-- Testing {algo} --")

        # 1) Immediate Win as O
        b_win = ["O", "O", "", "X", "X", "", "", "", ""]
        move, stats = main.run_algorithm(algo, b_win, player="O")
        check("Immediate Win (as O)", move == 2, f"move={move}, nodes={stats['nodes']}, ram={stats['memory_kb']}KB")

        # 2) Perspective Flip: Immediate Win as X (for AI vs AI mode)
        b_win_x = ["X", "X", "", "O", "O", "", "", "", ""]
        move_x, _ = main.run_algorithm(algo, b_win_x, player="X")
        check("Perspective Flip Win (as X)", move_x == 2, f"move={move_x}")

        # 3) Must Block
        b_block = ["X", "X", "", "", "O", "", "", "", ""]
        move, stats = main.run_algorithm(algo, b_block, player="O")
        if algo in OPTIMAL_ALGOS:
            check("Must Block", move == 2, f"move={move}, ram={stats['memory_kb']}KB")
        else:
            check("Must Block (legal move)", move in range(9) and b_block[move] == "", f"move={move}")

        # 4) Diagonal Fork Defense + RAM comparison board
        b_fork = ["X", "", "", "", "O", "", "", "", "X"]
        move, stats = main.run_algorithm(algo, b_fork, player="O")
        ram_by_algo[algo] = stats["memory_kb"]
        if algo in OPTIMAL_ALGOS:
            check("Diagonal Fork Defense", move in (1, 3, 5, 7), f"move={move}, ram={stats['memory_kb']}KB")
        else:
            check("Diagonal Fork (legal move)", move in range(9) and b_fork[move] == "", f"move={move}")

        # 5) Edge cases
        b_full = ["X", "O", "X", "X", "O", "O", "O", "X", "X"]
        move, _ = main.run_algorithm(algo, b_full)
        check("Full Board Edge Case", move is None, f"move={move}")

        b_done = ["X", "X", "X", "O", "O", "", "", "", ""]
        move, _ = main.run_algorithm(algo, b_done)
        check("Already Won Edge Case", move is None, f"move={move}")

    if "BFS" in ram_by_algo and "DFS" in ram_by_algo:
        print("\n-- Empirical Space Complexity Proof --")
        check(
            "BFS Peak RAM > DFS Peak RAM",
            ram_by_algo["BFS"] > ram_by_algo["DFS"],
            f"BFS={ram_by_algo['BFS']}KB vs DFS={ram_by_algo['DFS']}KB",
        )


def test_web_api():
    print("\n=== 2. WEB & BACKEND API AUDIT ===")
    server = ThreadingHTTPServer(("127.0.0.1", 0), main.GameHandler)
    port = server.server_address[1]
    base = f"http://127.0.0.1:{port}"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        with urllib.request.urlopen(f"{base}/") as r:
            body = r.read().decode("utf-8")
            check("GET / (index.html)", r.status == 200 and "Benchmark Board" in body)

        with urllib.request.urlopen(f"{base}/favicon.ico") as r:
            check("GET /favicon.ico", r.status == 200)

        with urllib.request.urlopen(f"{base}/api/status") as r:
            data = json.loads(r.read().decode("utf-8"))
            check("GET /api/status (5 algos)", r.status == 200 and len(data["algorithms"]) == 5)

        # POST /api/move with player X
        req = urllib.request.Request(
            f"{base}/api/move",
            data=json.dumps({
                "algorithm": "IDS",
                "player": "X",
                "board": ["X", "X", "", "O", "O", "", "", "", ""],
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as r:
            data = json.loads(r.read().decode("utf-8"))
            check(
                "POST /api/move (AI as X win + RAM)",
                r.status == 200 and data["move"] == 2 and data["winner"] == "X" and data["stats"]["memory_kb"] >= 0,
                f"ram={data['stats']['memory_kb']}KB",
            )

        # POST /api/benchmark on same board
        bench_req = urllib.request.Request(
            f"{base}/api/benchmark",
            data=json.dumps({
                "board": ["X", "", "", "", "O", "", "", "", "X"],
                "player": "O",
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(bench_req) as r:
            data = json.loads(r.read().decode("utf-8"))
            check(
                "POST /api/benchmark (all active algos)",
                r.status == 200 and len(data["results"]) >= 3 and all("memory_kb" in x for x in data["results"]),
                f"{len(data['results'])} algorithms benchmarked",
            )

        # Invalid payload -> 400
        bad_req = urllib.request.Request(
            f"{base}/api/benchmark",
            data=json.dumps({"board": ["X"]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(bad_req)
            check("POST /api/benchmark invalid -> 400", False)
        except urllib.error.HTTPError as e:
            check("POST /api/benchmark invalid -> 400", e.code == 400, f"HTTP {e.code}")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    test_algorithms()
    test_web_api()
    print("\n" + "=" * 44)
    if failures:
        print(f"RESULT: {len(failures)} FAILED")
        for f in failures:
            print("  -", f)
        raise SystemExit(1)
    print("RESULT: ALL CHECKS PASSED 100%")
    print("=" * 44)