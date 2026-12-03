import tkinter as tk
from tkinter import messagebox

# Game Variables

board = [" "] * 9
game_over = False
thinking = False
after_id = None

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


# Check Winner

def check_winner(board):
    winning_combinations = [
        (0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6)
    ]

    for a, b, c in winning_combinations:
        if board[a] == board[b] == board[c] != " ":
            return board[a]

    if " " not in board:
        return "Draw"

    return None


# DFS Algorithm

def dfs(board, player, depth=0, stats=None):
    if stats is not None:
        stats["nodes"] += 1
        if depth > stats["depth"]:
            stats["depth"] = depth

    winner = check_winner(board)

    if winner == COMPUTER:
        return 10 - depth, None

    if winner == HUMAN:
        return depth - 10, None

    if winner == "Draw":
        return 0, None

    best_move = None

    # Computer maximizes score
    if player == COMPUTER:
        best_score = float("-inf")

        for i in range(9):
            if board[i] == " ":
                board[i] = COMPUTER
                score, _ = dfs(board, HUMAN, depth + 1, stats)
                board[i] = " "

                if score > best_score:
                    best_score = score
                    best_move = i

        return best_score, best_move

    # Human minimizes score
    else:
        best_score = float("inf")

        for i in range(9):
            if board[i] == " ":
                board[i] = HUMAN
                score, _ = dfs(board, COMPUTER, depth + 1, stats)
                board[i] = " "

                if score < best_score:
                    best_score = score
                    best_move = i

        return best_score, best_move


def dfs_move(board, return_stats=False):
    stats = {"nodes": 0, "depth": 0}
    _, move = dfs(board.copy(), COMPUTER, 0, stats)

    if return_stats:
        return move, stats
    return move


# Draw Board

def draw_board():
    canvas.delete("all")

    for i in range(9):
        row = i // 3
        col = i % 3

        x1 = col * 116 + 5
        y1 = row * 116 + 5
        x2 = x1 + 104
        y2 = y1 + 104

        color = EMPTY

        if board[i] == " " and not game_over and not thinking:
            color = HOVER if hovered == i else EMPTY

        # Cell Background
        canvas.create_rectangle(
            x1, y1, x2, y2,
            fill=color,
            outline=""
        )

        # Draw X
        if board[i] == HUMAN:
            canvas.create_line(
                x1 + 29, y1 + 29,
                x2 - 29, y2 - 29,
                fill=PINK,
                width=9,
                capstyle=tk.ROUND
            )

            canvas.create_line(
                x2 - 29, y1 + 29,
                x1 + 29, y2 - 29,
                fill=PINK,
                width=9,
                capstyle=tk.ROUND
            )

        # Draw O
        elif board[i] == COMPUTER:
            canvas.create_oval(
                x1 + 27, y1 + 27,
                x2 - 27, y2 - 27,
                outline=CYAN,
                width=9
            )


# Mouse Hover

hovered = None


def on_hover(event):
    global hovered

    col = int(event.x // 116)
    row = int(event.y // 116)

    if 0 <= row < 3 and 0 <= col < 3:
        hovered = row * 3 + col
    else:
        hovered = None

    draw_board()


def on_leave(event):
    global hovered

    hovered = None
    draw_board()


# Computer Move

def computer_move():
    global game_over, thinking, after_id
    after_id = None

    if game_over:
        thinking = False
        return

    _, move = dfs(board, COMPUTER)
    thinking = False

    if move is not None and board[move] == " ":
        board[move] = COMPUTER
        draw_board()
        check_game()


# Human Move

def human_move(event):
    global game_over, thinking, after_id

    if game_over or thinking:
        return

    col = int(event.x // 116)
    row = int(event.y // 116)

    if not (0 <= row < 3 and 0 <= col < 3):
        return

    index = row * 3 + col

    if board[index] != " ":
        return

    board[index] = HUMAN

    draw_board()
    check_game()

    if not game_over:
        thinking = True
        status_label.config(
            text="COMPUTER IS THINKING...",
            fg=CYAN
        )

        after_id = root.after(400, computer_move)


# Check Game Status

def check_game():
    global game_over

    winner = check_winner(board)

    if winner == HUMAN:
        game_over = True
        status_label.config(text="YOU WIN!", fg=PINK)
        messagebox.showinfo("Game Over", "Congratulations! You Win!")

    elif winner == COMPUTER:
        game_over = True
        status_label.config(text="COMPUTER WINS!", fg=CYAN)
        messagebox.showinfo("Game Over", "Computer Wins!")

    elif winner == "Draw":
        game_over = True
        status_label.config(text="IT'S A DRAW!", fg=WHITE)
        messagebox.showinfo("Game Over", "It's a Draw!")

    else:
        status_label.config(text="YOUR TURN", fg=WHITE)


# Reset Game

def reset_game():
    global board, game_over, thinking, hovered, after_id

    if after_id is not None:
        root.after_cancel(after_id)
        after_id = None

    board = [" "] * 9
    game_over = False
    thinking = False
    hovered = None

    draw_board()

    status_label.config(
        text="YOUR TURN",
        fg=WHITE
    )


# GUI DESIGN
if __name__ == "__main__":
    root = tk.Tk()

    root.title("Tic Tac Toe | DFS AI")
    root.geometry("430x730")
    root.resizable(False, False)
    root.configure(bg=BG)

    title = tk.Label(
        root,
        text="TIC TAC TOE",
        font=("Arial", 27, "bold"),
        bg=BG,
        fg=WHITE
    )
    title.pack(pady=(15, 3))

    subtitle = tk.Label(
        root,
        text="CHALLENGE THE AI",
        font=("Arial", 10, "bold"),
        bg=BG,
        fg=CYAN
    )
    subtitle.pack(pady=3)

    algorithm_frame = tk.Frame(root, bg=CARD, padx=18, pady=10)
    algorithm_frame.pack(pady=10)

    algorithm_label = tk.Label(
        algorithm_frame,
        text="AI ALGORITHM  |  DEPTH FIRST SEARCH",
        font=("Arial", 10, "bold"),
        bg=CARD,
        fg=MUTED
    )
    algorithm_label.pack()

    players_frame = tk.Frame(root, bg=BG)
    players_frame.pack(pady=7)

    tk.Label(
        players_frame,
        text="  X  YOU  ",
        font=("Arial", 13, "bold"),
        bg=BG,
        fg=PINK
    ).pack(side="left", padx=25)

    tk.Label(
        players_frame,
        text="  O  AI  ",
        font=("Arial", 13, "bold"),
        bg=BG,
        fg=CYAN
    ).pack(side="left", padx=25)

    status_label = tk.Label(
        root,
        text="YOUR TURN",
        font=("Arial", 14, "bold"),
        bg=BG,
        fg=WHITE
    )
    status_label.pack(pady=7)

    canvas = tk.Canvas(
        root,
        width=354,
        height=354,
        bg=BG,
        highlightthickness=0
    )
    canvas.pack(pady=5)

    canvas.bind("<Button-1>", human_move)
    canvas.bind("<Motion>", on_hover)
    canvas.bind("<Leave>", on_leave)

    draw_board()

    reset_button = tk.Button(
        root,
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
        command=reset_game
    )
    reset_button.pack(pady=8)

    footer = tk.Label(
        root,
        text="POWERED BY DFS ALGORITHM",
        font=("Arial", 8, "bold"),
        bg=BG,
        fg=MUTED
    )
    footer.pack(pady=3)

    root.mainloop()