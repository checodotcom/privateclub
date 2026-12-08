#!/usr/bin/env python3
"""Relay Icecast source lifecycle events to the Privateclub desktop."""

import json
import os
import socket
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen


MOUNT = os.environ.get("RADIO_MOUNT", "/privateclub.mp3")
HOOK_SOCKET = Path("/run/privateclub-radio/events.sock")
ICECAST_STATUS = "http://127.0.0.1:8000/status-json.xsl"


def current_station():
    try:
        with urlopen(ICECAST_STATUS, timeout=2) as response:
            sources = json.load(response)["icestats"].get("source") or []
        if isinstance(sources, dict):
            sources = [sources]
        live = any(
            (source.get("mount") or urlsplit(source.get("listenurl", "")).path) == MOUNT
            for source in sources
        )
        return "live" if live else "offline"
    except (OSError, ValueError, KeyError, TypeError):
        return "unknown"


class Station:
    def __init__(self):
        self.changed = threading.Condition()
        self.status = current_station()
        self.version = 0

    def update(self, status):
        with self.changed:
            if status != self.status:
                self.status = status
                self.version += 1
                self.changed.notify_all()


class EventsHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        if urlsplit(self.path).path not in ("/", "/radio-events"):
            self.send_error(404)
            return

        self.connection.settimeout(5)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Connection", "close")
        self.end_headers()

        version = -1
        station = self.server.station
        try:
            self.wfile.write(b"retry: 30000\n\n")
            while True:
                with station.changed:
                    updated = station.changed.wait_for(lambda: station.version != version, timeout=25)
                    version = station.version
                    status = station.status
                message = f"event: station\ndata: {status}\n\n" if updated else ": keepalive\n\n"
                self.wfile.write(message.encode("utf-8"))
        except OSError:
            return


def relay_hooks(listener, station):
    while True:
        data = listener.recv(1024)
        try:
            state, mount = data.decode("utf-8").split(" ", 1)
        except ValueError:
            continue
        if mount == MOUNT and state in ("live", "offline"):
            station.update(state)


def run():
    HOOK_SOCKET.unlink(missing_ok=True)
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as listener:
        listener.bind(str(HOOK_SOCKET))
        HOOK_SOCKET.chmod(0o600)
        with ThreadingHTTPServer(("127.0.0.1", 8090), EventsHandler) as server:
            server.station = Station()
            threading.Thread(target=relay_hooks, args=(listener, server.station), daemon=True).start()
            server.serve_forever()


def notify(state, mount):
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sender:
        sender.settimeout(1)
        sender.sendto(f"{state} {mount}".encode("utf-8"), str(HOOK_SOCKET))


if __name__ == "__main__":
    hook_state = {"source-start": "live", "source-end": "offline"}.get(Path(sys.argv[0]).name)
    if hook_state is not None:
        notify(hook_state, sys.argv[1])
    else:
        run()
