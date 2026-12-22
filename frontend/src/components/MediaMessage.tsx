import { useEffect, useState } from "react";
import { fetchMediaUrl } from "../api";

interface Props {
  type: "audio" | "image" | "video" | "document";
  mediaPath: string | null;
  content: string | null;
}

const NAMES = { audio: "o áudio", image: "a imagem", video: "o vídeo", document: "o documento" };

export function MediaMessage({ type, mediaPath, content }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!mediaPath) return;
    let url: string | null = null;
    let cancelled = false;
    setFailed(false);
    fetchMediaUrl(mediaPath)
      .then((u) => {
        if (cancelled) return URL.revokeObjectURL(u);
        url = u;
        setSrc(u);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setSrc(null);
    };
  }, [mediaPath]);

  if (failed) return <em>Não foi possível carregar o ficheiro</em>;
  if (!src) return <em>A transferir {NAMES[type]}…</em>;

  if (type === "audio") {
    const hasTranscription = content && !content.trim().match(/^\d+$/);
    return (
      <div className="menu">
        <audio controls style={{ maxWidth: 240 }} preload="metadata">
          <source src={src} />
          Áudio não suportado neste browser.
        </audio>
        {hasTranscription && <em style={{ fontSize: 12 }}>{content}</em>}
      </div>
    );
  }
  if (type === "image") {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} alt="Imagem recebida" className="media" loading="lazy" />
      </a>
    );
  }
  if (type === "video") {
    return (
      <video controls className="media" preload="metadata">
        <source src={src} />
      </video>
    );
  }
  return <a href={src} target="_blank" rel="noreferrer">{content ?? "Documento"}</a>;
}
