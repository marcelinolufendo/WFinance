import { useEffect, useState } from "react";
import { fetchMediaUrl } from "../api";

interface Props {
  type: "audio" | "image" | "video" | "document";
  mediaPath: string | null;
  content: string | null;
}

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

  if (failed) {
    return <span className="italic opacity-60">Não foi possível carregar o ficheiro</span>;
  }

  if (!src) {
    return <span className="italic opacity-60">A transferir {type}…</span>;
  }

  if (type === "audio") {
    const hasTranscription = content && !content.trim().match(/^\d+$/);
    return (
      <div className="flex flex-col gap-1">
        <audio controls className="max-w-[220px]" preload="metadata">
          <source src={src} />
          Áudio não suportado neste browser.
        </audio>
        {hasTranscription && (
          <p className="text-xs italic text-gray-600 max-w-[220px] leading-relaxed">{content}</p>
        )}
      </div>
    );
  }

  if (type === "image") {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        <img
          src={src}
          alt="imagem"
          className="max-w-[220px] max-h-48 rounded-lg object-cover"
          loading="lazy"
        />
      </a>
    );
  }

  if (type === "video") {
    return (
      <video controls className="max-w-[220px] max-h-48 rounded-lg" preload="metadata">
        <source src={src} />
      </video>
    );
  }

  // document
  return (
    <a href={src} target="_blank" rel="noreferrer" className="underline text-blue-600 text-sm">
      {content ?? "Documento"}
    </a>
  );
}
