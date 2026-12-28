import { useEffect, useState, type SyntheticEvent } from "react";
import { directReadingUrl, fetchCommentaryHtml } from "../lib/commentary";

/** Never render the previous reading under a new tablet heading. */
export function useCommentaryHtml(url?: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    url: string;
    attempt: number;
    html: string | null;
  }>();
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetchCommentaryHtml(url).then((html) => {
      if (!cancelled) setResult({ url, attempt, html });
    });
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);
  return {
    html: result && result.url === url && result.attempt === attempt ? result.html : undefined,
    retry: () => setAttempt((n) => n + 1),
  };
}

// Inline vessel drawings in the sanitized archive are native DOM children.
export function retryInlineImage(event: SyntheticEvent) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.src) return;
  const direct = directReadingUrl(image.src);
  if (direct !== image.src) image.src = direct;
}
