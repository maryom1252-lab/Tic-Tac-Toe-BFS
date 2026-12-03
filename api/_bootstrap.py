import json
import sys
import types
from pathlib import Path

ROOT = str(Path(__file__).resolve().parent.parent)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

# Vercel Linux runtime has no tkinter; stub it safely before importing algorithm files
if "tkinter" not in sys.modules:
    try:
        import tkinter  # noqa: F401
    except Exception:
        tk_stub = types.ModuleType("tkinter")
        tk_stub.ROUND = "round"
        mb_stub = types.ModuleType("tkinter.messagebox")
        tk_stub.messagebox = mb_stub
        sys.modules["tkinter"] = tk_stub
        sys.modules["tkinter.messagebox"] = mb_stub

import main  # noqa: E402


def send_json(handler, data, status=200):
    body = json.dumps(data).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(body)


def read_json_payload(handler):
    length = int(handler.headers.get("Content-Length", "0"))
    if length <= 0 or length > 16384:
        raise ValueError("Invalid body size")
    payload = json.loads(handler.rfile.read(length).decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("Payload must be a JSON object")
    return payload


def parse_board_params(payload):
    board = payload.get("board", [""] * 9)
    if not isinstance(board, list) or len(board) != 9:
        raise ValueError("Board must be a 9-element list")
    clean_board = [c if c in (main.HUMAN, main.COMPUTER) else "" for c in board]

    player = payload.get("player", main.COMPUTER)
    if player not in (main.HUMAN, main.COMPUTER):
        player = main.COMPUTER

    try:
        dls_limit = max(1, min(9, int(payload.get("dls_limit", 3))))
    except (TypeError, ValueError):
        dls_limit = 3

    return clean_board, player, dls_limit