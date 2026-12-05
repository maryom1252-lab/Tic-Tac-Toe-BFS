# Tic-Tac-Toe | AI Search Algorithms Lab

Interactive Tic-Tac-Toe workbench comparing classical AI search algorithms with live telemetry (response time, explored nodes, search depth, and peak RAM via `tracemalloc`) and fair same-board benchmarking.

## Run the Project (Zero External Dependencies)

    python main.py

Starts a local Python `ThreadingHTTPServer` and opens the web interface automatically. Each algorithm file (`BFS.py`, `DFS.py`, `IDS.py`, `Tic tac toe DLS`) and `problem.py` can also run standalone.

## Run Automated Tests

    python test_project.py

## Team & Roles

| Role / Algorithm | File | Team Member(s) | Data Structure / Scope | Time | Space | Optimal |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Web GUI & Server (Bonus)** | `main.py`, `web/` | Nour | Local HTTP API, Benchmark, 1v1 & AI vs AI | — | — | — |
| **Problem Setup** | `problem.py` | Mostafa | `is_goal`, `get_neighbors`, `construct_path` | — | — | — |
| **BFS** | `BFS.py` | Mariam Kamal | Queue (`deque`) | O(b^d) | O(b^d) | Yes |
| **DFS** | `DFS.py` | Malak Elshaikh | Recursion / Stack | O(b^m) | O(b*m) | Full Tree |
| **DLS** | `DLS.py` (`Tic tac toe DLS`) | Mariam Zaki | Depth-Limited Search | O(b^l) | O(b*l) | No |
| **IDS** | `IDS.py` | Mariam Zaki | Repeated DLS | O(b^d) | O(b*d) | Yes |
| **Greedy** | `Greedy.py` *(pending)* | Mohamed & Mohamed | Heuristic h(n) | O(b^m) | O(b^m) | No |

## How to Plug In Greedy.py

Drop `Greedy.py` next to `main.py` with the signature below and the UI + Benchmark activate automatically:

    def greedy_move(board, return_stats=False):
        # board: 9-item list containing "", "X", or "O"
        # return best_move (0..8), or (best_move, {"nodes": count, "depth": 1})
        ...
