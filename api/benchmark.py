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

        winner, _ = main.check_winner(board)
        if winner is not None:
            send_json(self, {"error": "Round is already over. Click Undo or New Round to benchmark."}, status=400)
            return

        results = main.benchmark_board(board, dls_limit=dls_limit, player=player)
        send_json(self, {
            "player": player,
            "empty_cells": board.count(""),
            "dls_limit": dls_limit,
            "results": results,
        })