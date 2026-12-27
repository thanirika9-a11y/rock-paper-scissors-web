"""Rock Paper Scissors Web Application (Python Standard Library).

Provides user authentication (login/register/logout with session cookies),
a player dashboard, Start/Stop game session control, and Rock Paper Scissors gameplay.
"""

from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import random
import secrets
import sys
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
TEMPLATES_DIR = BASE_DIR / "templates"
STATIC_DIR = BASE_DIR / "static"

CHOICES = ("rock", "paper", "scissors")

RULE_DESCRIPTIONS = {
    ("rock", "scissors"): "Rock crushes Scissors",
    ("paper", "rock"): "Paper covers Rock",
    ("scissors", "paper"): "Scissors cuts Paper",
}


class GameState:
    """Maintains per-user scoreboard, active status, and round history."""

    def __init__(self) -> None:
        self.is_running = False
        self.reset()

    def reset(self) -> None:
        self.player_score = 0
        self.computer_score = 0
        self.ties = 0
        self.round_number = 0
        self.streak = 0
        self.history: list[dict] = []

    def to_dict(self) -> dict:
        total_decided = self.player_score + self.computer_score
        win_rate = round((self.player_score / total_decided) * 100) if total_decided > 0 else 0
        return {
            "is_running": self.is_running,
            "player_score": self.player_score,
            "computer_score": self.computer_score,
            "ties": self.ties,
            "round_number": self.round_number,
            "streak": self.streak,
            "win_rate": win_rate,
            "history": self.history[:10],
        }
USERS: dict[str, dict] = {}
SESSIONS: dict[str, str] = {}


def determine_winner(player_choice: str, computer_choice: str) -> tuple[str, str]:
    """Compare player and computer choices."""
    if player_choice == computer_choice:
        return "tie", f"Both chose {player_choice.capitalize()} — It's a Tie!"
    elif (
        (player_choice == "rock" and computer_choice == "scissors")
        or (player_choice == "paper" and computer_choice == "rock")
        or (player_choice == "scissors" and computer_choice == "paper")
    ):
        reason = RULE_DESCRIPTIONS[(player_choice, computer_choice)]
        return "win", f"{reason} — You Win!"
    else:
        reason = RULE_DESCRIPTIONS[(computer_choice, player_choice)]
        return "lose", f"{reason} — Computer Wins!"


def play_round(state: GameState, raw_choice: str) -> dict:
    """Validate input, run a round if game is started, and update user state."""
    if not state.is_running:
        raise RuntimeError("Game is stopped. Click Start to play.")

    player_choice = raw_choice.strip().lower()
    if player_choice not in CHOICES:
        raise ValueError(f"Invalid choice '{raw_choice}'. Choose rock, paper, or scissors.")

    computer_choice = random.choice(CHOICES)
    outcome, message = determine_winner(player_choice, computer_choice)

    state.round_number += 1
    if outcome == "win":
        state.player_score += 1
        state.streak += 1
    elif outcome == "lose":
        state.computer_score += 1
        state.streak = 0
    else:
        state.ties += 1

    round_record = {
        "round": state.round_number,
        "player": player_choice,
        "computer": computer_choice,
        "outcome": outcome,
        "message": message,
    }
    state.history.insert(0, round_record)
    state.history = state.history[:20]

    return {
        "round": round_record,
        "state": state.to_dict(),
    }


class RPSRequestHandler(BaseHTTPRequestHandler):
    """HTTP handler serving the web UI, auth endpoints, and game API."""

    MIME_TYPES = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".svg": "image/svg+xml",
        ".json": "application/json; charset=utf-8",
    }

    def _read_json_body(self) -> dict:
        content_length = int(self.headers.get("Content-Length", "0"))
        if content_length == 0:
            return {}
        raw_body = self.rfile.read(content_length).decode("utf-8")
        return json.loads(raw_body) if raw_body else {}

    def _get_current_user(self) -> str | None:
        cookie_header = self.headers.get("Cookie")
        if not cookie_header:
            return None
        cookie = SimpleCookie()
        cookie.load(cookie_header)
        morsel = cookie.get("rps_session")
        if not morsel:
            return None
        return SESSIONS.get(morsel.value)

    def _send_json(self, status_code: int, payload: dict, extra_headers: list[tuple[str, str]] | None = None) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for key, val in extra_headers:
                self.send_header(key, val)
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, file_path: Path) -> None:
        if not file_path.exists() or not file_path.is_file():
            self.send_error(404, "File not found")
            return
        content = file_path.read_bytes()
        mime = self.MIME_TYPES.get(file_path.suffix.lower(), "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/":
            self._send_file(TEMPLATES_DIR / "index.html")
        elif parsed.path == "/api/me":
            username = self._get_current_user()
            if not username or username not in USERS:
                self._send_json(401, {"error": "Not logged in"})
                return
            self._send_json(200, {
                "username": username,
                "state": USERS[username]["state"].to_dict(),
            })
        elif parsed.path.startswith("/static/"):
            rel_path = parsed.path.removeprefix("/static/")
            safe_target = (STATIC_DIR / rel_path).resolve()
            if not str(safe_target).startswith(str(STATIC_DIR.resolve())):
                self.send_error(403, "Forbidden")
                return
            self._send_file(safe_target)
        else:
            self.send_error(404, "Not Found")

    def do_POST(self) -> None:
        parsed = urlparse(self.path)

        if parsed.path == "/api/login":
            try:
                data = self._read_json_body()
                username = str(data.get("username", "")).strip()
                password = str(data.get("password", ""))
                user = USERS.get(username)
                if not user or user["password"] != password:
                    self._send_json(401, {"error": "Invalid username or password."})
                    return
                token = secrets.token_hex(24)
                SESSIONS[token] = username
                self._send_json(
                    200,
                    {"username": username, "state": user["state"].to_dict()},
                    extra_headers=[("Set-Cookie", f"rps_session={token}; Path=/; HttpOnly; SameSite=Lax")],
                )
            except json.JSONDecodeError:
                self._send_json(400, {"error": "Invalid JSON body."})
            return

        if parsed.path == "/api/register":
            try:
                data = self._read_json_body()
                username = str(data.get("username", "")).strip()
                password = str(data.get("password", ""))
                if len(username) < 2 or len(password) < 3:
                    self._send_json(400, {"error": "Username (min 2 chars) and password (min 3 chars) required."})
                    return
                if username in USERS:
                    self._send_json(409, {"error": "Username already exists."})
                    return
                USERS[username] = {"password": password, "state": GameState()}
                token = secrets.token_hex(24)
                SESSIONS[token] = username
                self._send_json(
                    201,
                    {"username": username, "state": USERS[username]["state"].to_dict()},
                    extra_headers=[("Set-Cookie", f"rps_session={token}; Path=/; HttpOnly; SameSite=Lax")],
                )
            except json.JSONDecodeError:
                self._send_json(400, {"error": "Invalid JSON body."})
            return

        if parsed.path == "/api/logout":
            cookie_header = self.headers.get("Cookie", "")
            if cookie_header:
                cookie = SimpleCookie()
                cookie.load(cookie_header)
                morsel = cookie.get("rps_session")
                if morsel:
                    SESSIONS.pop(morsel.value, None)
            self._send_json(
                200,
                {"ok": True},
                extra_headers=[("Set-Cookie", "rps_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax")],
            )
            return

        # Authenticated game endpoints
        username = self._get_current_user()
        if not username or username not in USERS:
            self._send_json(401, {"error": "Please log in first."})
            return

        user_state: GameState = USERS[username]["state"]

        if parsed.path == "/api/game/start":
            user_state.is_running = True
            self._send_json(200, {"state": user_state.to_dict()})
        elif parsed.path == "/api/game/stop":
            user_state.is_running = False
            self._send_json(200, {"state": user_state.to_dict()})
        elif parsed.path == "/api/play":
            try:
                data = self._read_json_body()
                result = play_round(user_state, str(data.get("choice", "")))
                self._send_json(200, result)
            except (ValueError, RuntimeError, json.JSONDecodeError) as exc:
                self._send_json(400, {"error": str(exc)})
        elif parsed.path == "/api/reset":
            user_state.reset()
            self._send_json(200, {"state": user_state.to_dict()})
        else:
            self.send_error(404, "Not Found")

    def log_message(self, format: str, *args) -> None:
        sys.stdout.write(f"[RPS Server] {self.address_string()} - {format % args}\n")


class RPSHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    server = RPSHTTPServer((host, port), RPSRequestHandler)
    print(f"Rock Paper Scissors Web App running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    run_server()
