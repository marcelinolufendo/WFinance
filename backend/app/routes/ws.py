from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.auth import decode_token
from app.websocket.manager import manager

router = APIRouter(tags=["websocket"])


async def _authorized(ws: WebSocket) -> bool:
    """O browser envia o token como subprotocolo: new WebSocket(url, ["bearer", token])."""
    protocols = ws.scope.get("subprotocols", [])
    if len(protocols) == 2 and protocols[0] == "bearer" and decode_token(protocols[1]):
        return True
    await ws.close(code=1008)
    return False


@router.websocket("/ws/global")
async def websocket_global(ws: WebSocket):
    if not await _authorized(ws):
        return
    await manager.connect_global(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_global(ws)


@router.websocket("/ws/{conversation_id}")
async def websocket_endpoint(ws: WebSocket, conversation_id: int):
    if not await _authorized(ws):
        return
    await manager.connect(ws, conversation_id)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws, conversation_id)
