import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class SessionConnectionManager:
    """Fan-out live session updates to subscribed WebSocket clients."""

    def __init__(self) -> None:
        self._rooms: dict[int, list[WebSocket]] = {}

    async def connect(self, session_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self._rooms.setdefault(session_id, []).append(websocket)

    def disconnect(self, session_id: int, websocket: WebSocket) -> None:
        conns = self._rooms.get(session_id)
        if not conns:
            return
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self._rooms.pop(session_id, None)

    async def broadcast(self, session_id: int, message: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in self._rooms.get(session_id, []):
            try:
                await ws.send_json(message)
            except Exception as e:  # noqa: BLE001
                logger.debug("ws send failed: %s", e)
                dead.append(ws)
        for ws in dead:
            self.disconnect(session_id, ws)


session_ws_manager = SessionConnectionManager()
