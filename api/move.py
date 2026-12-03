import json
from http.server import BaseHTTPRequestHandler
from api._bootstrap import main, parse_board_params, read_json_payload, send_json


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            payload = read_json_payload(self)
            board, player, dls_limit = parse_board_params(payload)
        except (ValueError, json.JSONDecodeError) as exc:
            send_json(self, {"error": str(exc)}, status=400)
            return

        algo_id = payload.get("algorithm", "IDS")
        if not main.is_algo_ready(algo_id):
            send_json(self, {"error": f"{algo_id}.py is not added yet"}, status=400)
            return

        winner, line = main.check_winner(board)
        if winner is not None:
            send_json(self, {
                "move": None,
                "player": player,
                "board": board,
                "winner": winner,
                "winning_line": line,
                "stats": {"time_ms": 0.0, "nodes": 0, "depth": 0, "memory_kb": 0.0},
            })
            return

        move, stats = main.run_algorithm(algo_id, board, dls_limit=dls_limit, player=player)
        if move is not None:
            board[move] = player

        winner, line = main.check_winner(board)
        send_json(self, {
            "move": move,
            "player": player,
            "board": board,
            "winner": winner,
            "winning_line": line,
            "stats": stats,
        })