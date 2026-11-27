import tkinter as tk
from collections import deque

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
        self.root.title("Tic Tac Toe")

        self.board = [""] * 9
        self.buttons = []

        for i in range(9):
            button = tk.Button(
                root,
                text="",
                font=("Arial", 25),
                width=5,
                height=2,
                command=lambda i=i: self.player_move(i)
            )

            button.grid(row=i // 3, column=i % 3)
            self.buttons.append(button)

        self.status = tk.Label(root, text="Your turn: X", font=("Arial", 14))
        self.status.grid(row=3, column=0, columnspan=3)

        self.restart_button = tk.Button(
            root,
            text="Restart",
            command=self.restart
        )
        self.restart_button.grid(row=4, column=0, columnspan=3)

    def player_move(self, i):
        if self.board[i] != "":
            return

        self.board[i] = "X"
        self.buttons[i].config(text="X", state="disabled")

        if check_winner(self.board) == "X":
            self.status.config(text="You Win!")
            self.disable_board()
            return

        if "" not in self.board:
            self.status.config(text="Draw!")
            return

        self.status.config(text="Computer thinking...")
        self.root.after(300, self.computer_move)

    def computer_move(self):
        move = bfs_move(self.board)

        if move is not None:
            self.board[move] = "O"
            self.buttons[move].config(text="O", state="disabled")

        if check_winner(self.board) == "O":
            self.status.config(text="Computer Wins!")
        elif "" not in self.board:
            self.status.config(text="Draw!")
        else:
            self.status.config(text="Your turn: X")

    def disable_board(self):
        for button in self.buttons:
            button.config(state="disabled")

    def restart(self):
        self.board = [""] * 9

        for button in self.buttons:
            button.config(text="", state="normal")

        self.status.config(text="Your turn: X")


root = tk.Tk()
game = TicTacToe(root)
root.mainloop()
