"""
Tic-Tac-Toe Problem Setup
Owner: Mostafa
Defines the state representation, goal test, neighbor generation, and path reconstruction.
"""

HUMAN = "X"
COMPUTER = "O"

WINNING_LINES = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
)


def initial_state():
    """Return an empty 3x3 board represented as a 9-element list."""
    return [""] * 9


def check_winner(board):
    """Return (winner, winning_line) or ('Draw', None) or (None, None)."""
    for line in WINNING_LINES:
        a, b, c = line
        if board[a] and board[a] == board[b] == board[c]:
            return board[a], list(line)
    if "" not in board:
        return "Draw", None
    return None, None


def is_goal(board, target_player=None):
    """
    Goal test for search algorithms.
    - If target_player is given ('X' or 'O'): True only when that player wins.
    - If target_player is None: True on any terminal state (win or draw).
    """
    winner, _ = check_winner(board)
    if target_player is not None:
        return winner == target_player
    return winner is not None


def get_neighbors(board, player=COMPUTER):
    """
    Generate all valid successor states from the current board.
    Returns a list of (move_index, next_board) tuples.
    """
    if check_winner(board)[0] is not None:
        return []

    neighbors = []
    for idx, cell in enumerate(board):
        if cell == "":
            next_board = list(board)
            next_board[idx] = player
            neighbors.append((idx, next_board))
    return neighbors


# Alias matching standard search terminology
get_children = get_neighbors


def construct_path(came_from, goal_state):
    """
    Reconstruct the solution path from start state to goal_state.
    came_from maps tuple(state) -> (parent_state_tuple, move_index).
    Returns an ordered list of (move_index, state_list) steps.
    """
    path = []
    current = tuple(goal_state)
    visited_guard = set()

    while current in came_from and current not in visited_guard:
        visited_guard.add(current)
        parent, move = came_from[current]
        path.append((move, list(current)))
        current = parent

    path.reverse()
    return path


def flip_perspective(board):
    """Swap X and O on a copy so O-only algorithms can also play as X."""
    return [COMPUTER if c == HUMAN else (HUMAN if c == COMPUTER else "") for c in board]


def format_move(index):
    """Format cell index 0..8 into human-readable grid coordinates."""
    row, col = divmod(index, 3)
    return f"#{index + 1} (R{row + 1}C{col + 1})"


if __name__ == "__main__":
    start = initial_state()
    print("Initial board empty cells:", start.count(""))
    print("Neighbors from start:", len(get_neighbors(start, HUMAN)))

    # Quick demo of is_goal & construct_path
    s1 = ["X", "X", "", "O", "O", "", "", "", ""]
    came_from = {}
    for move, nxt in get_neighbors(s1, HUMAN):
        came_from[tuple(nxt)] = (tuple(s1), move)
        if is_goal(nxt, HUMAN):
            path = construct_path(came_from, nxt)
            print("Goal reached via:", [(format_move(m), st) for m, st in path])
            break
