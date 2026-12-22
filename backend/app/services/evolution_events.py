"""Converte eventos da Evolution API para o formato do webhook da Meta.

Assim o resto do processamento (conversas, bot, média, confirmações) é o mesmo
para os dois fornecedores.
"""
import logging
import time
from typing import Any

logger = logging.getLogger(__name__)

_MEDIA = {"imageMessage": "image", "audioMessage": "audio", "videoMessage": "video", "documentMessage": "document"}
_UNSUPPORTED = {"stickerMessage", "contactMessage", "contactsArrayMessage", "pollCreationMessage", "pollCreationMessageV3"}
_STATUS = {"SERVER_ACK": "sent", "DELIVERY_ACK": "delivered", "READ": "read", "PLAYED": "read", "ERROR": "failed"}
# mensagens mais antigas chegam ao religar o telemóvel: não se responde a elas
_MAX_AGE_SECONDS = 24 * 60 * 60


def to_cloud_payload(payload: dict[str, Any]) -> dict[str, Any]:
    event = payload.get("event")
    data = payload.get("data")
    items = data if isinstance(data, list) else [data] if isinstance(data, dict) else []

    value: dict[str, list] = {"messages": [], "contacts": [], "statuses": []}
    for item in items:
        if event == "messages.upsert":
            converted = _message(item)
            if converted:
                message, contact = converted
                value["messages"].append(message)
                value["contacts"].append(contact)
        elif event == "messages.update":
            status = _STATUS.get(item.get("status"))
            if status and item.get("fromMe") and item.get("keyId"):
                value["statuses"].append({"id": item["keyId"], "status": status})
    return {"entry": [{"changes": [{"value": value}]}]}


def _message(data: dict) -> tuple[dict, dict] | None:
    key = data.get("key") or {}
    message_id = key.get("id")
    if not message_id or key.get("fromMe"):
        return None

    jid = key.get("remoteJid") or ""
    if jid.endswith("@lid"):
        jid = key.get("remoteJidAlt") or jid
    # grupos, estados e canais ficam de fora: só conversas individuais
    if not jid.endswith("@s.whatsapp.net"):
        if jid.endswith("@lid"):
            logger.warning("Mensagem %s ignorada: o WhatsApp não indicou o número do remetente", message_id)
        return None
    phone = jid.split("@")[0].split(":")[0]

    timestamp = data.get("messageTimestamp")
    if timestamp and time.time() - int(timestamp) > _MAX_AGE_SECONDS:
        return None

    content = data.get("message") or {}
    kind = data.get("messageType")
    message: dict[str, Any] = {"from": phone, "id": message_id}
    if kind in ("conversation", "extendedTextMessage"):
        text = content.get("conversation") or (content.get("extendedTextMessage") or {}).get("text")
        if not text:
            return None
        message.update(type="text", text={"body": text})
    elif kind in _MEDIA:
        media = _MEDIA[kind]
        mime = (content.get(kind) or {}).get("mimetype") or "application/octet-stream"
        message.update({"type": media, media: {"id": message_id, "mime_type": mime}})
    elif kind == "locationMessage":
        place = content.get(kind) or {}
        url = f"https://maps.google.com/?q={place.get('degreesLatitude')},{place.get('degreesLongitude')}"
        message.update(type="text", text={"body": f"📍 Localização: {url}"})
    elif kind in _UNSUPPORTED:
        message.update(type="text", text={"body": "[Mensagem que o WFinance não mostra: veja no telemóvel]"})
    else:
        # reações, apagadas, mensagens de protocolo
        return None

    return message, {"wa_id": phone, "profile": {"name": data.get("pushName")}}
