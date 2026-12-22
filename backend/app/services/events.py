"""Eventos enviados em tempo real à conversa aberta no frontend."""
from app.models.message import Message
from app.websocket.manager import manager


def message_dict(m: Message) -> dict:
    return {
        "id": m.id,
        "wa_message_id": m.wa_message_id,
        "direction": m.direction.value,
        "type": m.type.value,
        "content": m.content,
        "media_path": m.media_path,
        "status": m.status.value,
        "created_at": m.created_at.isoformat(),
    }


async def push_message(m: Message) -> None:
    await manager.broadcast(m.conversation_id, message_dict(m))
