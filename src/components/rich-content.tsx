import { createElement, type ReactNode } from "react";

import { imageSrc, safeUrl, slugify } from "@/lib/format";
import type { RichNode } from "@/lib/wiki-select";

// Article bodies are stored as a structured document and rendered node by node,
// so nothing a member writes is ever injected as raw HTML.

export type Heading = { id: string; text: string; level: number };

function textOf(node: RichNode): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(textOf).join("");
}

export function extractHeadings(doc: RichNode | null | undefined): Heading[] {
  const out: Heading[] = [];
  for (const node of doc?.content ?? []) {
    if (node.type !== "heading") continue;
    const text = textOf(node).trim();
    if (!text) continue;
    out.push({ id: `${slugify(text) || "secao"}-${out.length + 1}`, text, level: Number(node.attrs?.["level"]) === 3 ? 3 : 2 });
  }
  return out;
}

function renderText(node: RichNode, key: number): ReactNode {
  let el: ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") el = <strong>{el}</strong>;
    else if (mark.type === "italic") el = <em>{el}</em>;
    else if (mark.type === "strike") el = <s>{el}</s>;
    else if (mark.type === "underline") el = <u>{el}</u>;
    else if (mark.type === "code") el = <code>{el}</code>;
    else if (mark.type === "link") {
      const href = safeUrl(mark.attrs?.["href"]);
      if (href) {
        el = (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
            {el}
          </a>
        );
      }
    }
  }
  return <span key={key}>{el}</span>;
}

export function RichContent({ doc }: { doc: RichNode | null | undefined }) {
  let headingIndex = 0;
  const headings = extractHeadings(doc);

  const render = (node: RichNode, key: number): ReactNode => {
    const kids = () => (node.content ?? []).map(render);
    switch (node.type) {
      case "text":
        return renderText(node, key);
      case "paragraph":
        return <p key={key}>{kids()}</p>;
      case "heading": {
        const text = textOf(node).trim();
        if (!text) return null;
        const h = headings[headingIndex++];
        return createElement(h?.level === 3 ? "h3" : "h2", { key, id: h?.id }, kids());
      }
      case "bulletList":
        return <ul key={key}>{kids()}</ul>;
      case "orderedList":
        return <ol key={key}>{kids()}</ol>;
      case "listItem":
        return <li key={key}>{kids()}</li>;
      case "blockquote":
        return <blockquote key={key}>{kids()}</blockquote>;
      case "codeBlock":
        return (
          <pre key={key} className="overflow-x-auto rounded-lg bg-muted p-4 text-sm">
            <code>{textOf(node)}</code>
          </pre>
        );
      case "horizontalRule":
        return <hr key={key} />;
      case "hardBreak":
        return <br key={key} />;
      case "image": {
        const src = imageSrc(node.attrs?.["src"]);
        if (!src) return null;
        const alt = typeof node.attrs?.["alt"] === "string" ? (node.attrs["alt"] as string) : "";
        return <img key={key} src={src} alt={alt} loading="lazy" decoding="async" />;
      }
      default:
        return null;
    }
  };

  return <div className="wiki-prose">{(doc?.content ?? []).map(render)}</div>;
}
