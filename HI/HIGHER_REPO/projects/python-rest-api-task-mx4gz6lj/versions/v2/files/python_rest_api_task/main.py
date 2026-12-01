import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from .service import TaskRepositoryService

SERVICE = TaskRepositoryService()
SERVICE.create_task("Verify HI Higher Repository storage", priority="high")


class ApiHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: object) -> None:
        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._send_json(200, {"status": "ok", "count": len(SERVICE.list_tasks())})
            return
        if self.path == "/tasks":
            self._send_json(200, {"tasks": [t.to_dict() for t in SERVICE.list_tasks()]})
            return
        self._send_json(404, {"error": "Not found"})


def run_server(port: int = 8080) -> None:
    server = HTTPServer(("0.0.0.0", port), ApiHandler)
    print(f"Python Rest Api Task listening on port {port}")
    server.serve_forever()


if __name__ == "__main__":
    run_server()
