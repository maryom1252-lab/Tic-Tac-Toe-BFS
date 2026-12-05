"""Hardened Vercel Python Serverless entrypoint wrapping main.GameHandler."""

import sys
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import main  # noqa: E402


class handler(main.GameHandler):
    def _restore_rewritten_path(self):
        parsed = urlsplit(self.path)
        qs = parse_qs(parsed.query)
        if "__path" in qs and qs["__path"]:
            real_path = unquote(qs["__path"][0])
            if "\x00" in real_path or ".." in real_path or "\\" in real_path:
                self.path = "/__forbidden__"
                return
            if not real_path.startswith("/"):
                real_path = "/" + real_path
            self.path = real_path
        elif parsed.path in ("/api/index", "/api/index.py"):
            self.path = "/__not_found__"

    def do_GET(self):
        self._restore_rewritten_path()
        return super().do_GET()

    def do_POST(self):
        self._restore_rewritten_path()
        return super().do_POST()
