from http.server import BaseHTTPRequestHandler
from api._bootstrap import main, send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        items = [dict(a, ready=main.is_algo_ready(a["id"])) for a in main.ALGORITHMS]
        send_json(self, {"algorithms": items})