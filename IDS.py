import tkinter as tk
from tkinter import messagebox

HUMAN = "X"
COMPUTER = "O"

BG = "#101426"
CARD = "#1B223A"
EMPTY = "#252E4B"
HOVER = "#343F65"
PINK = "#FF5C93"
CYAN = "#42D9E8"
WHITE = "#F4F5FF"
MUTED = "#929BB8"

WINNING_COMBINATIONS = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
)


# Check Winner
def check_winner(board):
    for a, b, c in WINNING_COMBINATIONS:
        if board[a] == board[b] == board[c] and board[a] != "":
            return board[a]

    if "" not in board:
        return "Draw"

    return None


# Depth-Limited Search (DLS) with depth cutoff
def dls(board, player, depth, limit, stats=None):
    if stats is not None:
        stats["nodes"] += 1

    winner = check_winner(board)

    if winner == COMPUTER:
        return 10 - depth, None

    if winner == HUMAN:
        return depth - 10, None

    if winner == "Draw":
        return 0, None

    # Stop expanding if we reached the depth limit
    if depth == limit:
        return 0, None

    best_move = None

    # Computer tries to maximize score
    if player == COMPUTER:
        best_score = float("-inf")
        for i in range(9):
            if board[i] == "":
                board[i] = COMPUTER
                score, _ = dls(board, HUMAN, depth + 1, limit, stats)
                board[i] = ""  # Backtracking

                if score > best_score:
                    best_score = score
                    best_move = i

        return best_score, best_move

    # Human tries to minimize score
    else:
        best_score = float("inf")
        for i in range(9):
            if board[i] == "":
                board[i] = HUMAN
                score, _ = dls(board, COMPUTER, depth + 1, limit, stats)
                board[i] = ""  # Backtracking

                if score < best_score:
                    best_score = score
                    best_move = i

        return best_score, best_move


# Iterative Deepening Search (IDS): repeat DLS with limit = 1, 2, ..., max_depth
def ids_move(board, return_stats=False):
    max_depth = board.count("")
    best_move = None
    stats = {"nodes": 0, "depth": 0}

    for limit in range(1, max_depth + 1):
        stats["depth"] = limit
        score, move = dls(board.copy(), COMPUTER, 0, limit, stats)

        if move is not None:
            best_move = move

        # Guaranteed winning path found at this depth -> stop early (Optimal)
        if score > 0:
            break

    if return_stats:
        return best_move, stats
    return best_move


# Standalone GUI for IDS
class TicTacToeIDS:
    def __init__(self, root):
        self.root = root
        self.root.title("Tic Tac Toe | IDS AI")
        self.root.resizable(False, False)
        self.root.configure(bg=BG)

        self.board = [""] * 9
        self.game_over = False
        self.thinking = False
        self.hovered = None
        self.after_id = None

        container = tk.Frame(root, bg=BG, padx=26, pady=16)
        container.pack()

        tk.Label(
            container,
            text="TIC TAC TOE",
            font=("Arial", 27, "bold"),
            bg=BG,
            fg=WHITE,
        ).pack(pady=(4, 2))

        tk.Label(
            container,
            text="CHALLENGE THE AI",
            font=("Arial", 10, "bold"),
            bg=BG,
            fg=CYAN,
        ).pack(pady=3)

        algorithm_frame = tk.Frame(container, bg=CARD, padx=18, pady=10)
        algorithm_frame.pack(pady=10)

        tk.Label(
            algorithm_frame,
            text="AI ALGORITHM  |  ITERATIVE DEEPENING SEARCH",
            font=("Arial", 10, "bold"),
            bg=CARD,
            fg=MUTED,
        ).pack()

        players_frame = tk.Frame(container, bg=BG)
        players_frame.pack(pady=6)

        tk.Label(
            players_frame,
            text="  X  YOU  ",
            font=("Arial", 13, "bold"),
            bg=BG,
            fg=PINK,
        ).pack(side="left", padx=25)

        tk.Label(
            players_frame,
            text="  O  AI  ",
            font=("Arial", 13, "bold"),
            bg=BG,
            fg=CYAN,
        ).pack(side="left", padx=25)

        self.status_label = tk.Label(
            container,
            text="YOUR TURN",
            font=("Arial", 14, "bold"),
            bg=BG,
            fg=WHITE,
        )
        self.status_label.pack(pady=7)

        self.canvas = tk.Canvas(
            container,
            width=354,
            height=354,
            bg=BG,
            highlightthickness=0,
        )
        self.canvas.pack(pady=5)

        self.canvas.bind("<Button-1>", self.human_move)
        self.canvas.bind("<Motion>", self.on_hover)
        self.canvas.bind("<Leave>", self.on_leave)

        self.draw_board()

        tk.Button(
            container,
            text="NEW GAME",
            font=("Arial", 12, "bold"),
            bg="#7657E8",
            fg=WHITE,
            activebackground="#9277F5",
            activeforeground=WHITE,
            relief="flat",
            bd=0,
            padx=35,
            pady=12,
            cursor="hand2",
            command=self.reset_game,
        ).pack(pady=10)

        tk.Label(
            container,
            text="POWERED BY IDS ALGORITHM",
            font=("Arial", 8, "bold"),
            bg=BG,
            fg=MUTED,
        ).pack(pady=3)

    def draw_board(self):
        self.canvas.delete("all")

        for i in range(9):
            row = i // 3
            col = i % 3

            x1 = col * 116 + 5
            y1 = row * 116 + 5
            x2 = x1 + 104
            y2 = y1 + 104

            color = EMPTY
            if self.board[i] == "" and not self.game_over and not self.thinking:
                color = HOVER if self.hovered == i else EMPTY

            self.canvas.create_rectangle(x1, y1, x2, y2, fill=color, outline="")

            if self.board[i] == HUMAN:
                self.canvas.create_line(
                    x1 + 29, y1 + 29, x2 - 29, y2 - 29,
                    fill=PINK, width=9, capstyle=tk.ROUND,
                )
                self.canvas.create_line(
                    x2 - 29, y1 + 29, x1 + 29, y2 - 29,
                    fill=PINK, width=9, capstyle=tk.ROUND,
                )
            elif self.board[i] == COMPUTER:
                self.canvas.create_oval(
                    x1 + 27, y1 + 27, x2 - 27, y2 - 27,
                    outline=CYAN, width=9,
                )

    def on_hover(self, event):
        col = int(event.x // 116)
        row = int(event.y // 116)
        if 0 <= row < 3 and 0 <= col < 3:
            self.hovered = row * 3 + col
        else:
            self.hovered = None
        self.draw_board()

    def on_leave(self, event):
        self.hovered = None
        self.draw_board()

    def human_move(self, event):
        if self.game_over or self.thinking:
            return

        col = int(event.x // 116)
        row = int(event.y // 116)
        if not (0 <= row < 3 and 0 <= col < 3):
            return

        index = row * 3 + col
        if self.board[index] != "":
            return

        self.board[index] = HUMAN
        self.draw_board()
        self.check_game()

        if not self.game_over:
            self.thinking = True
            self.status_label.config(text="COMPUTER IS THINKING...", fg=CYAN)
            self.after_id = self.root.after(300, self.computer_move)

    def computer_move(self):
        self.after_id = None
        if self.game_over:
            self.thinking = False
            return

        move = ids_move(self.board)
        self.thinking = False

        if move is not None and self.board[move] == "":
            self.board[move] = COMPUTER
            self.draw_board()
            self.check_game()

    def check_game(self):
        winner = check_winner(self.board)

        if winner == HUMAN:
            self.game_over = True
            self.status_label.config(text="YOU WIN!", fg=PINK)
            messagebox.showinfo("Game Over", "Congratulations! You Win!")
        elif winner == COMPUTER:
            self.game_over = True
            self.status_label.config(text="COMPUTER WINS!", fg=CYAN)
            messagebox.showinfo("Game Over", "Computer Wins!")
        elif winner == "Draw":
            self.game_over = True
            self.status_label.config(text="IT'S A DRAW!", fg=WHITE)
            messagebox.showinfo("Game Over", "It's a Draw!")
        else:
            self.status_label.config(text="YOUR TURN", fg=WHITE)

    def reset_game(self):
        if self.after_id is not None:
            self.root.after_cancel(self.after_id)
            self.after_id = None

        self.board = [""] * 9
        self.game_over = False
        self.thinking = False
        self.hovered = None
        self.draw_board()
        self.status_label.config(text="YOUR TURN", fg=WHITE)


if __name__ == "__main__":
    root = tk.Tk()
    game = TicTacToeIDS(root)
    root.mainloop()