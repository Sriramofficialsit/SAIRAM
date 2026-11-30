import type { ReactNode } from "react";

// Just enough Markdown for challenge descriptions (backend/ctf/challenges/*/README.md):
// paragraphs, **bold**, *italic* and `code`. Builds React elements, never
// HTML, so a description can't inject markup.

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

export function Markdown({ text }: { text: string }) {
  const paragraphs = text.trim().split(/\n\s*\n/);
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} style={{ marginTop: i ? 8 : undefined }}>{inline(p.replace(/\s*\n\s*/g, " "))}</p>
      ))}
    </>
  );
}
