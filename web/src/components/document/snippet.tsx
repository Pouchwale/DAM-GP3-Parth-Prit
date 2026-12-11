/**
 * Search snippet with the hit highlighted. The API wraps hits in <mark>…</mark> and escapes the
 * rest; this splits on those tags and renders text nodes only (no innerHTML).
 */
function unescape(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

export function Snippet({ html }: { html: string }) {
  const parts = html.split(/(<mark>[\s\S]*?<\/mark>)/g).filter(Boolean);
  return (
    <span className="text-sm font-medium text-fg2">
      {parts.map((p, i) => {
        const m = /^<mark>([\s\S]*)<\/mark>$/.exec(p);
        return m ? <mark key={i}>{unescape(m[1] ?? '')}</mark> : <span key={i}>{unescape(p)}</span>;
      })}
    </span>
  );
}
