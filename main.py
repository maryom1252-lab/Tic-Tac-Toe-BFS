import tkinter as tk
from tkinter import messagebox

# استيراد الخوارزميات الجاهزة بأمان (لو ملف مش موجود البرنامج ميقعش)
try:
    from BFS import bfs_move
except ImportError:
    bfs_move = None

try:
    from DFS import dfs
except ImportError:
    dfs = None

try:
    from IDS import ids_move
except ImportError:
    ids_move = None

# قريباً: أول ما صحابك يخلصوا DLS.py و Greedy.py فك الكومنت عنهم هنا
# try:
#     from DLS import dls_move
# except ImportError:
#     dls_move = None
dls_move = None

# try:
#     from Greedy import greedy_move
# except ImportError:
#     greedy_move = None
greedy_move = None


# ألوان التصميم
BG = "#101426"
CARD = "#1B223A"
EMPTY = "#252E4B"
HOVER = "#343F65"
ACTIVE_BTN = "#7657E8"
DISABLED_BTN = "#181E33"
PINK = "#FF5C93"
CYAN = "#42D9E8"
WHITE = "#F4F5FF"
MUTED = "#929BB8"

HUMAN = "X"
COMPUTER = "O"

ALGO_FULL_NAMES = {
    "BFS": "BREADTH FIRST SEARCH",
    "DFS": "DEPTH FIRST SEARCH",
    "DLS": "DEPTH LIMITED SEARCH",
    "IDS": "ITERATIVE DEEPENING SEARCH",
    "Greedy": "GREEDY BEST FIRST SEARCH",
}


def check_winner(board):
    wins = [
        (0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6),
    ]
    for a, b, c in wins:
        if board[a] == board[b] == board[c] and board[a] != "":
            return board[a]
    if "" not in board:
        return "Draw"
    return None


def is_algo_ready(algo_name):
    mapping = {
        "BFS": bfs_move,
        "DFS": dfs,
        "DLS": dls_move,
        "IDS": ids_move,
        "Greedy": greedy_move,
    }
    return mapping.get(algo_name) is not None


# Adapter: بيوحّد طريقة استدعاء كل خوارزمية من غير ما نغير في كود صحابك
def get_ai_move(algo_name, board):
    if algo_name == "BFS" and bfs_move is not None:
        move = bfs_move(board.copy())
        # لو مفيش طريق مكسب لـ O (تعادل)، اختار أول خانة فاضية عشان ميفوتش دوره
        if move is None:
            for i in range(9):
                if board[i] == "":
                    return i
        return move

    elif algo_name == "DFS" and dfs is not None:
        # كود DFS شغال بمسافة " " مش "" فبنحوّل اللوحة ليه أوتوماتيك
        space_board = [" " if cell == "" else cell for cell in board]
        _, move = dfs(space_board, COMPUTER)
        return move

    elif algo_name == "IDS" and ids_move is not None:
        return ids_move(board.copy())

    elif algo_name == "DLS" and dls_move is not None:
        return dls_move(board.copy())

    elif algo_name == "Greedy" and greedy_move is not None:
        return greedy_move(board.copy())

    return None


class UnifiedTicTacToe:
    def __init__(self, root):
        self.root = root
        self.root.title("Tic Tac Toe | AI Team Project")
        self.root.resizable(False, False)
        self.root.configure(bg=BG)

        self.board = [""] * 9
        self.game_over = False
        self.thinking = False
        self.hovered = None
        self.after_id = None

        # اختار أول خوارزمية جاهزة كافتراضي
        self.current_algo = "IDS"
        for name in ["BFS", "DFS", "IDS", "DLS", "Greedy"]:
            if is_algo_ready(name):
                self.current_algo = name
                break

        container = tk.Frame(root, bg=BG, padx=22, pady=14)
        container.pack()

        # العنوان
        tk.Label(
            container, text="TIC TAC TOE", font=("Arial", 24, "bold"),
            bg=BG, fg=WHITE
        ).pack()

        tk.Label(
            container, text="CHOOSE AN AI ALGORITHM & PLAY",
            font=("Arial", 9, "bold"), bg=BG, fg=CYAN
        ).pack(pady=(2, 10))

        # شريط اختيار الخوارزميات الـ 5
        selector_frame = tk.Frame(container, bg=BG)
        selector_frame.pack(pady=(0, 10))

        self.algo_buttons = {}
        for name in ["BFS", "DFS", "DLS", "IDS", "Greedy"]:
            btn = tk.Button(
                selector_frame,
                text=name,
                font=("Arial", 10, "bold"),
                relief="flat",
                bd=0,
                padx=12,
                pady=7,
                cursor="hand2",
                command=lambda n=name: self.select_algorithm(n),
            )
            btn.pack(side="left", padx=4)
            self.algo_buttons[name] = btn

        # كارت اسم الخوارزمية الحالية
        algo_card = tk.Frame(container, bg=CARD, padx=16, pady=8)
        algo_card.pack(pady=(0, 8), fill="x")

        self.algo_label = tk.Label(
            algo_card, text="", font=("Arial", 10, "bold"), bg=CARD, fg=MUTED
        )
        self.algo_label.pack()

        # اللاعبين
        players_frame = tk.Frame(container, bg=BG)
        players_frame.pack(pady=4)

        tk.Label(
            players_frame, text="  X  YOU  ", font=("Arial", 12, "bold"),
            bg=BG, fg=PINK
        ).pack(side="left", padx=25)

        tk.Label(
            players_frame, text="  O  AI  ", font=("Arial", 12, "bold"),
            bg=BG, fg=CYAN
        ).pack(side="left", padx=25)

        # حالة الدور
        self.status_label = tk.Label(
            container, text="YOUR TURN", font=("Arial", 13, "bold"),
            bg=BG, fg=WHITE
        )
        self.status_label.pack(pady=(4, 6))

        # لوحة اللعب
        self.cell_size = 110
        self.canvas = tk.Canvas(
            container, width=330, height=330, bg=BG, highlightthickness=0
        )
        self.canvas.pack(pady=4)
        self.canvas.bind("<Button-1>", self.human_move)
        self.canvas.bind("<Motion>", self.on_hover)
        self.canvas.bind("<Leave>", self.on_leave)

        # زرار لعبة جديدة
        tk.Button(
            container,
            text="NEW GAME",
            font=("Arial", 11, "bold"),
            bg=ACTIVE_BTN,
            fg=WHITE,
            activebackground="#9277F5",
            activeforeground=WHITE,
            relief="flat",
            bd=0,
            padx=32,
            pady=10,
            cursor="hand2",
            command=self.reset_game,
        ).pack(pady=(10, 6))

        # الفوتر
        self.footer_label = tk.Label(
            container, text="", font=("Arial", 8, "bold"), bg=BG, fg=MUTED
        )
        self.footer_label.pack()

        self.update_algo_ui()
        self.draw_board()

    def update_algo_ui(self):
        for name, btn in self.algo_buttons.items():
            if not is_algo_ready(name):
                btn.config(bg=DISABLED_BTN, fg="#565F7E")
            elif name == self.current_algo:
                btn.config(bg=ACTIVE_BTN, fg=WHITE)
            else:
                btn.config(bg=CARD, fg=WHITE)

        full_name = ALGO_FULL_NAMES[self.current_algo]
        self.algo_label.config(text=f"AI ALGORITHM  |  {full_name}")
        self.footer_label.config(text=f"POWERED BY {self.current_algo.upper()} ALGORITHM")

    def select_algorithm(self, name):
        if not is_algo_ready(name):
            messagebox.showinfo(
                "Coming Soon",
                f"خوارزمية {name} لسه متضافتش في المشروع.\n"
                f"أول ما ملف {name}.py يجهز هنفعلها هنا على طول!"
            )
            return

        self.current_algo = name
        self.update_algo_ui()
        self.reset_game()

    def draw_board(self):
        self.canvas.delete("all")
        for i in range(9):
            row = i // 3
            col = i % 3
            x1 = col * self.cell_size + 5
            y1 = row * self.cell_size + 5
            x2 = x1 + self.cell_size - 10
            y2 = y1 + self.cell_size - 10

            color = EMPTY
            if self.board[i] == "" and not self.game_over and not self.thinking:
                color = HOVER if self.hovered == i else EMPTY

            self.canvas.create_rectangle(x1, y1, x2, y2, fill=color, outline="")

            if self.board[i] == HUMAN:
                self.canvas.create_line(
                    x1 + 26, y1 + 26, x2 - 26, y2 - 26,
                    fill=PINK, width=8, capstyle=tk.ROUND
                )
                self.canvas.create_line(
                    x2 - 26, y1 + 26, x1 + 26, y2 - 26,
                    fill=PINK, width=8, capstyle=tk.ROUND
                )
            elif self.board[i] == COMPUTER:
                self.canvas.create_oval(
                    x1 + 24, y1 + 24, x2 - 24, y2 - 24,
                    outline=CYAN, width=8
                )

    def on_hover(self, event):
        col = int(event.x // self.cell_size)
        row = int(event.y // self.cell_size)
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

        col = int(event.x // self.cell_size)
        row = int(event.y // self.cell_size)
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
            self.status_label.config(
                text=f"{self.current_algo} IS THINKING...", fg=CYAN
            )
            self.after_id = self.root.after(350, self.computer_move)

    def computer_move(self):
        self.after_id = None
        if self.game_over:
            self.thinking = False
            return

        move = get_ai_move(self.current_algo, self.board)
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
            self.status_label.config(text=f"AI ({self.current_algo}) WINS!", fg=CYAN)
            messagebox.showinfo("Game Over", f"Computer Wins using {self.current_algo}!")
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
    app = UnifiedTicTacToe(root)
    root.mainloop()