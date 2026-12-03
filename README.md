# Tic-Tac-Toe | AI Search Algorithms Lab

Interactive Tic-Tac-Toe workbench comparing **5 classical AI search algorithms** with live telemetry (response time, explored nodes, search depth) and side-by-side benchmarking.

## Run the Project (Zero External Dependencies)

    python main.py

The app starts a local Python server (built-in `http.server`) and opens the UI automatically in your browser. Each algorithm file (`BFS.py`, `DFS.py`, `IDS.py`) can also run standalone.

## Run Automated Tests

    python test_project.py

## Team & Algorithms

| Algorithm | File | Team Member(s) | Data Structure | Time | Space | Optimal |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BFS** | `BFS.py` | Mariam Kamal | Queue (`deque`) | O(b^d) | O(b^d) | Yes |
| **DFS** | `DFS.py` | Malak Elshaikh | Recursion / Stack | O(b^m) | O(b*m) | Full Tree |
| **DLS** | `DLS.py` | Mariam Zaki | Depth-Limited Stack | O(b^l) | O(b*l) | No |
| **IDS** | `IDS.py` | Nour & Mostafa | Repeated DLS | O(b^d) | O(b*d) | Yes |
| **Greedy** | `Greedy.py` | Mohamed & Mohamed | Heuristic h(n) | O(b^m) | O(b*m) | No |

## How to Plug In DLS.py and Greedy.py

Drop the file next to `main.py` with the matching function signature and the UI activates automatically:

    # In DLS.py:
    def dls_move(board, limit=3, return_stats=False):
        # board: 9-item list containing "", "X", or "O"
        # return best_move (0..8), or (best_move, {"nodes": count, "depth": limit})
        ...

    # In Greedy.py:
    def greedy_move(board, return_stats=False):
        # board: 9-item list containing "", "X", or "O"
        # return best_move (0..8), or (best_move, {"nodes": count, "depth": 1})
        ...