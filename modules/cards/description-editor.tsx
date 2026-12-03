"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import {
  BoldIcon,
  CodeIcon,
  Heading2Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  StrikethroughIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TiptapDoc } from "@/types/domain";

const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    codeBlock: false,
    horizontalRule: false,
    link: false,
  }),
  Link.configure({
    openOnClick: true,
    autolink: true,
    protocols: ["http", "https", "mailto"],
    HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
  }),
];

function isEmptyDoc(doc: TiptapDoc | null | undefined) {
  if (!doc?.content?.length) return true;
  return JSON.stringify(doc.content) === '[{"type":"paragraph"}]';
}

/** Read-only rendering of a description (viewers, and admins when not editing). */
export function DescriptionView({ doc }: { doc: TiptapDoc | null }) {
  const editor = useEditor({ extensions, content: (doc as JSONContent | null) ?? undefined, editable: false, immediatelyRender: false }, [
    JSON.stringify(doc),
  ]);
  if (isEmptyDoc(doc)) return null;
  return <EditorContent editor={editor} className="prose-card" />;
}

function ToolbarButton({
  editor,
  active,
  onClick,
  label,
  children,
}: {
  editor: Editor;
  active?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={!editor.isEditable}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function DescriptionEditor({
  doc,
  onSave,
  onCancel,
  saving,
}: {
  doc: TiptapDoc | null;
  onSave: (doc: TiptapDoc | null) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [, force] = useState(0);
  const editor = useEditor({
    extensions,
    content: (doc as JSONContent | null) ?? undefined,
    autofocus: "end",
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Card description", class: "focus:outline-none" } },
  });

  // Re-render the toolbar when the selection or formatting changes.
  useEffect(() => {
    if (!editor) return;
    const update = () => force((n) => n + 1);
    editor.on("transaction", update);
    return () => {
      editor.off("transaction", update);
    };
  }, [editor]);

  if (!editor) return null;

  function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", previous ?? "https://");
    if (url === null) return;
    if (url === "" || url === "https://") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^(https?:\/\/|mailto:)/i.test(url)) return;
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  return (
    <div className="grid gap-2">
      <div className="rounded-lg border focus-within:ring-2 focus-within:ring-ring/30">
        <div className="flex flex-wrap gap-0.5 border-b p-1">
          <ToolbarButton
            editor={editor}
            label="Bold"
            active={editor.isActive("bold")}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <BoldIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Italic"
            active={editor.isActive("italic")}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <ItalicIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Strikethrough"
            active={editor.isActive("strike")}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <StrikethroughIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Heading"
            active={editor.isActive("heading", { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2Icon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Bulleted list"
            active={editor.isActive("bulletList")}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <ListIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Numbered list"
            active={editor.isActive("orderedList")}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrderedIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Quote"
            active={editor.isActive("blockquote")}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <QuoteIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            editor={editor}
            label="Inline code"
            active={editor.isActive("code")}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <CodeIcon className="size-4" />
          </ToolbarButton>
          <ToolbarButton editor={editor} label="Link" active={editor.isActive("link")} onClick={setLink}>
            <LinkIcon className="size-4" />
          </ToolbarButton>
        </div>
        <EditorContent editor={editor} className="prose-card max-h-[50vh] overflow-y-auto px-3 py-2" />
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={saving}
          onClick={() => {
            const json = editor.getJSON() as TiptapDoc;
            onSave(isEmptyDoc(json) ? null : json);
          }}
        >
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
