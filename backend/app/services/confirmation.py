"""Decide se uma mensagem do cliente confirma a recepção de uma encomenda."""
import re
import unicodedata

# Pelo menos uma destas palavras tem de estar presente
_STRONG = {"recebi", "recebido", "recebida", "recebemos", "confirmo", "confirmado", "confirmada", "confirmei", "chegou", "entregue"}
# Palavras que podem acompanhar; qualquer outra (ex.: "nao", "quando", "mas") invalida
_FILLER = {
    "sim", "ok", "ja", "tudo", "bem", "bom", "ta", "esta", "estava", "perfeito", "otimo", "obrigado", "obrigada",
    "muito", "a", "o", "minha", "meu", "encomenda", "pedido", "aqui", "certo", "tranquilo",
}


def confirms_delivery(text: str) -> bool:
    if "?" in text:
        return False
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    words = set(re.findall(r"[a-z]+", plain))
    return bool(words & _STRONG) and words <= (_STRONG | _FILLER)
