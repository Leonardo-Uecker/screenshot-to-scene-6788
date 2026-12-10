import Image from "@tiptap/extension-image";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { safeUrl } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { uploadImage } from "@/lib/upload";
import { cn } from "@/lib/utils";
import type { RichNode } from "@/lib/wiki-select";

export function RichEditor({ initial, onChange, userId }: { initial: RichNode; onChange: (doc: RichNode) => void; userId: string }) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, protocols: ["http", "https"] } }),
      Image,
    ],
    content: initial,
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": t("editor.content"), role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as unknown as RichNode),
  });

  if (!editor) return <div className="min-h-72 rounded-xl border bg-card" />;

  const addLink = () => {
    const input = window.prompt(t("editor.linkPrompt"), editor.getAttributes("link")["href"] ?? "https://");
    if (input === null) return;
    const href = safeUrl(input);
    if (!href || !/^https?:/i.test(href)) return void editor.chain().focus().unsetLink().run();
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const addImage = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const src = await uploadImage(file, userId);
      editor.chain().focus().setImage({ src }).run();
    } catch {
      toast.error(t("editor.uploadError"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const tools = [
    { label: "Negrito / Bold", Icon: Bold, on: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { label: "Itálico / Italic", Icon: Italic, on: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { label: "Título / Heading", Icon: Heading2, on: editor.isActive("heading", { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "Subtítulo / Subheading", Icon: Heading3, on: editor.isActive("heading", { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: "Lista / List", Icon: List, on: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "Lista numerada / Numbered list", Icon: ListOrdered, on: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
    { label: "Citação / Quote", Icon: Quote, on: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: "Link", Icon: Link2, on: editor.isActive("link"), run: addLink },
    { label: t("editor.upload"), Icon: ImagePlus, on: false, run: () => fileRef.current?.click() },
    { label: "Desfazer / Undo", Icon: Undo2, on: false, run: () => editor.chain().focus().undo().run() },
    { label: "Refazer / Redo", Icon: Redo2, on: false, run: () => editor.chain().focus().redo().run() },
  ];

  return (
    <div className="overflow-hidden rounded-xl border bg-card focus-within:border-primary">
      <div role="toolbar" aria-label={t("editor.content")} className="flex flex-wrap gap-1 border-b bg-surface p-2">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            title={tool.label}
            aria-label={tool.label}
            aria-pressed={tool.on}
            onClick={tool.run}
            className={cn("inline-flex size-9 items-center justify-center rounded-md transition hover:bg-accent", tool.on && "bg-primary text-primary-foreground hover:bg-primary")}
          >
            <tool.Icon className="size-4" aria-hidden="true" />
          </button>
        ))}
        {uploading ? <span className="self-center px-2 text-xs text-muted-foreground">{t("editor.uploading")}</span> : null}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void addImage(e.target.files?.[0])} />
      </div>
      <EditorContent editor={editor} className="wiki-prose px-5 py-4" />
    </div>
  );
}
