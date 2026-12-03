import tkinter as tk
from tkinter import messagebox
from collections import deque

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


# Check if someone wins
def check_winner(board):
    wins = [
        (0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6)
    ]

    for a, b, c in wins:
        if board[a] == board[b] == board[c] and board[a] != "":
            return board[a]

    return None


# BFS to find a winning move for O
def bfs_move(board):
    queue = deque([(board.copy(), None)])

    while queue:
        current, first_move = queue.popleft()

        if check_winner(current) == "O":
            return first_move

        if check_winner(current) == "X":
            continue

        for i in range(9):
            if current[i] == "":
                new_board = current.copy()
                new_board[i] = "O"

                move = i if first_move is None else first_move

                queue.append((new_board, move))

    return None


# GUI Game
class TicTacToe:

    def __init__(self, root):
        self.root = root
        self.root.title("Tic Tac Toe | BFS AI")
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
            text="AI ALGORITHM  |  BREADTH FIRST SEARCH",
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

        self.canvas.bind("<Button-1>", self.player_move)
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
            command=self.restart,
        ).pack(pady=10)

        tk.Label(
            container,
            text="POWERED BY BFS ALGORITHM",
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

    def player_move(self, event):
        if self.game_over or self.thinking:
            return

        col = int(event.x // 116)
        row = int(event.y // 116)
        if not (0 <= row < 3 and 0 <= col < 3):
            return

        i = row * 3 + col
        if self.board[i] != "":
            return

        self.board[i] = HUMAN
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

        move = bfs_move(self.board)
        self.thinking = False

        if move is not None:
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
        elif "" not in self.board:
            self.game_over = True
            self.status_label.config(text="IT'S A DRAW!", fg=WHITE)
            messagebox.showinfo("Game Over", "It's a Draw!")
        else:
            self.status_label.config(text="YOUR TURN", fg=WHITE)

    def restart(self):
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
    game = TicTacToe(root)
    root.mainloop()