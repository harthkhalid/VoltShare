"""Wait until PostgreSQL accepts TCP connections (dev / docker)."""
import os
import socket
import sys
import time

host = os.environ.get("DB_HOST", "db")
port = int(os.environ.get("DB_PORT", "5432"))
deadline = time.time() + 120

while time.time() < deadline:
    try:
        s = socket.create_connection((host, port), timeout=2)
        s.close()
        print("Database is reachable.")
        sys.exit(0)
    except OSError:
        time.sleep(1)

print("Timed out waiting for database.", file=sys.stderr)
sys.exit(1)
