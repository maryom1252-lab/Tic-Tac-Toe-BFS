"""
DLS Adapter
Owner: Mariam Zaki
Loads the original untouched 'Tic tac toe DLS' file and exposes dls_move()
for main.py, the web UI, and Benchmark without modifying the team file.
"""

from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
from pathlib import Path

_RAW_PATH = Path(__file__).resolve().parent / "Tic tac toe DLS"


def _load_team_module():
    loader = SourceFileLoader("team_dls_raw", str(_RAW_PATH))
    spec = spec_from_loader(loader.name, loader)
    mod = module_from_spec(spec)
    loader.exec_module(mod)
    return mod


_team_dls = _load_team_module()


def dls_move(board, limit=3, return_stats=False):
    """Run Mariam Zaki's depth-limited search up to `limit` and track expanded nodes."""
    adapted = [None if c in ("", " ") else c for c in board]
    if _team_dls.winner(adapted) is not None:
        return (None, {"nodes": 0, "depth": 0}) if return_stats else None

    legal_moves = [i for i, v in enumerate(adapted) if v is None]
    if not legal_moves:
        return (None, {"nodes": 0, "depth": 0}) if return_stats else None

    depth_limit = max(1, int(limit))
    nodes = 0
    orig_minimax = _team_dls.minimax

    def counted_minimax(b, d, maximizing, alpha, beta):
        nonlocal nodes
        nodes += 1
        return orig_minimax(b, d, maximizing, alpha, beta)

    best_move = None
    best_score = float("-inf")

    _team_dls.minimax = counted_minimax
    try:
        for i in legal_moves:
            adapted[i] = "O"
            score = counted_minimax(adapted, max(0, depth_limit - 1), False, -10_000, 10_000)
            adapted[i] = None
            if score > best_score:
                best_score = score
                best_move = i
    finally:
        _team_dls.minimax = orig_minimax

    if return_stats:
        return best_move, {"nodes": nodes, "depth": depth_limit}
    return best_move
