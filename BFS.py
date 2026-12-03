import tkinter as tk
from collections import deque

# ==============================
# BFS AI ALGORITHM
# ==============================

HUMAN = "X"
AI = "O"


def check_winner(board):
    winning_positions = [
        (0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6)
    ]

    for a, b, c in winning_positions:
        if board[a] and board[a] == board[b] == board[c]:
            return board[a]

    return None


def get_result(board, depth=0):
    winner = check_winner(board)

    if winner == AI:
        return 10 - depth
    if winner == HUMAN:
        return depth - 10
    if None not in board:
        return 0

    return None


def bfs_best_move(board, return_stats=False):
    # Each node represents a possible game state
    nodes = [{
        "board": tuple(board),
        "turn": AI,
        "depth": 0,
        "children": [],
        "value": None
    }]

    queue = deque([0])

    # Preferred move order
    move_order = [4, 0, 2, 6, 8, 1, 3, 5, 7]

    # Explore the game tree using BFS
    while queue:
        index = queue.popleft()
        node = nodes[index]

        result = get_result(node["board"], node["depth"])

        if result is not None:
            node["value"] = result
            continue

        for position in move_order:
            if node["board"][position] is None:
                new_board = list(node["board"])
                new_board[position] = node["turn"]

                child = {
                    "board": tuple(new_board),
                    "turn": HUMAN if node["turn"] == AI else AI,
                    "depth": node["depth"] + 1,
                    "children": [],
                    "value": None
                }

                child_index = len(nodes)
                nodes.append(child)

                node["children"].append(child_index)
                queue.append(child_index)

    if not nodes[0]["children"]:
        stats = {"nodes": len(nodes), "depth": 0}
        return (None, stats) if return_stats else None

    # Evaluate states from bottom to top
    for index in range(len(nodes) - 1, -1, -1):
        node = nodes[index]

        if node["value"] is not None:
            continue

        child_values = [
            nodes[child]["value"]
            for child in node["children"]
        ]

        if node["turn"] == AI:
            node["value"] = max(child_values)
        else:
            node["value"] = min(child_values)

    # Select the best move for AI
    best_value = max(
        nodes[child]["value"]
        for child in nodes[0]["children"]
    )

    best_move = None
    for child in nodes[0]["children"]:
        if nodes[child]["value"] == best_value:
            new_board = nodes[child]["board"]
            for i in range(9):
                if board[i] is None and new_board[i] == AI:
                    best_move = i
                    break
            break

    if return_stats:
        stats = {"nodes": len(nodes), "depth": nodes[-1]["depth"]}
        return best_move, stats

    return best_move


if __name__ == "__main__":
    # ==============================
    # GUI DESIGN
    # ==============================

    root = tk.Tk()
    root.title("Tic Tac Toe | BFS AI")
    root.geometry("450x650")
    root.configure(bg="#101B50")
    root.resizable(True, True)

    BG = "#101B50"
    BOX = "#3858A6"
    PINK = "#FF5CA8"
    CYAN = "#40E6E6"
    WHITE = "#FFFFFF"
    PURPLE = "#8650EF"

    board = [None] * 9
    buttons = []
    game_over = False
    thinking = False
    after_id = None

    # ==============================
    # TITLE
    # ==============================

    title = tk.Label(
        root,
        text="TIC TAC TOE",
        font=("Arial", 30, "bold"),
        bg=BG,
        fg=WHITE
    )
    title.pack(pady=(25, 5))

    subtitle = tk.Label(
        root,
        text="CHALLENGE THE AI",
        font=("Arial", 16, "bold"),
        bg=BG,
        fg=CYAN
    )
    subtitle.pack(pady=5)

    algorithm = tk.Label(
        root,
        text="AI ALGORITHM  |  BREADTH FIRST SEARCH",
        font=("Arial", 12, "bold"),
        bg=BOX,
        fg=WHITE,
        padx=12,
        pady=15
    )
    algorithm.pack(fill="x", padx=25, pady=20)

    # ==============================
    # PLAYER INFORMATION
    # ==============================

    players = tk.Frame(root, bg=BG)
    players.pack(pady=10)

    tk.Label(
        players,
        text="X  YOU",
        font=("Arial", 19, "bold"),
        bg=BG,
        fg=PINK
    ).pack(side="left", padx=35)

    tk.Label(
        players,
        text="O  AI",
        font=("Arial", 19, "bold"),
        bg=BG,
        fg=CYAN
    ).pack(side="left", padx=35)

    status = tk.Label(
        root,
        text="YOUR TURN",
        font=("Arial", 21, "bold"),
        bg=BG,
        fg=CYAN
    )
    status.pack(pady=15)

    # ==============================
    # GAME FUNCTIONS
    # ==============================

    def finish_game():
        global game_over

        winner = check_winner(board)

        if winner == HUMAN:
            status.config(text="YOU WIN!", fg=PINK)
            game_over = True

        elif winner == AI:
            status.config(text="COMPUTER WINS!", fg=CYAN)
            game_over = True

        elif None not in board:
            status.config(text="IT'S A DRAW!", fg=WHITE)
            game_over = True

        return game_over

    def computer_move():
        global thinking, after_id
        after_id = None

        if game_over:
            thinking = False
            return

        status.config(text="AI IS THINKING...", fg=CYAN)
        root.update_idletasks()

        move = bfs_best_move(board)

        if move is not None:
            board[move] = AI
            buttons[move].config(
                text="O",
                fg=CYAN,
                disabledforeground=CYAN,
                state="disabled"
            )

        thinking = False

        if not finish_game():
            status.config(text="YOUR TURN", fg=CYAN)

    def player_move(position):
        global thinking, after_id

        if game_over or thinking or board[position] is not None:
            return

        board[position] = HUMAN

        buttons[position].config(
            text="X",
            fg=PINK,
            disabledforeground=PINK,
            state="disabled"
        )

        if finish_game():
            return

        thinking = True
        status.config(text="AI IS THINKING...", fg=CYAN)

        after_id = root.after(300, computer_move)

    # ==============================
    # GAME BOARD
    # ==============================

    game_frame = tk.Frame(root, bg=BG)
    game_frame.pack(pady=8)

    for i in range(9):
        button = tk.Button(
            game_frame,
            text="",
            font=("Arial", 30, "bold"),
            width=3,
            height=1,
            bg=BOX,
            fg=WHITE,
            activebackground="#506DBA",
            relief="flat",
            bd=0,
            command=lambda pos=i: player_move(pos)
        )

        button.grid(
            row=i // 3,
            column=i % 3,
            padx=4,
            pady=4
        )

        buttons.append(button)

    # ==============================
    # NEW GAME
    # ==============================

    def new_game():
        global board, game_over, thinking, after_id

        if after_id is not None:
            root.after_cancel(after_id)
            after_id = None

        board = [None] * 9
        game_over = False
        thinking = False

        for button in buttons:
            button.config(
                text="",
                state="normal",
                fg=WHITE
            )

        status.config(text="YOUR TURN", fg=CYAN)

    new_button = tk.Button(
        root,
        text="NEW GAME",
        font=("Arial", 16, "bold"),
        bg=PURPLE,
        fg=WHITE,
        activebackground="#A16BFF",
        activeforeground=WHITE,
        relief="flat",
        bd=0,
        width=16,
        height=2,
        command=new_game
    )

    new_button.pack(pady=10)

    footer = tk.Label(
        root,
        text="POWERED BY BFS ALGORITHM",
        font=("Arial", 10, "bold"),
        bg=BG,
        fg=WHITE
    )
    footer.pack(pady=5)

    # ==============================
    # RUN APPLICATION
    # ==============================

    root.mainloop()