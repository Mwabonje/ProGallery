import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link2,
  Unlink,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Undo2,
  Redo2,
  RemoveFormatting,
  Minus,
  Pilcrow,
  Check,
  X,
} from 'lucide-react';
import { normalizeEditorialHtml, sanitizeSafeUrl } from '../utils/editorialHtml';
import type { ProjectParagraphSpacing, ProjectTextAlign } from '../types/projects';

interface ProjectRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  defaultAlign?: ProjectTextAlign;
  paragraphSpacing?: ProjectParagraphSpacing;
  showBlockAlign?: boolean;
}

const ToolbarButton: React.FC<{
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ active, disabled, onClick, title, children }) => (
  <button
    type="button"
    onMouseDown={(e) => {
      e.preventDefault();
      if (!disabled) onClick();
    }}
    disabled={disabled}
    title={title}
    aria-label={title}
    className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#221815] text-white'
        : 'text-[#5A4F48] hover:bg-[#EDE6DA] hover:text-[#1F1714]'
    }`}
  >
    {children}
  </button>
);

export const ProjectRichTextEditor: React.FC<ProjectRichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write your editorial story — leave blank to hide this section automatically.',
  minHeightClass = 'min-h-[200px]',
  defaultAlign = 'left',
  paragraphSpacing = 'relaxed',
  showBlockAlign = true,
}) => {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
        },
        validate: (href) => Boolean(sanitizeSafeUrl(href)),
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
    ],
    content: normalizeEditorialHtml(value),
    editorProps: {
      attributes: {
        class: `project-editorial-prose px-4 py-3.5 focus:outline-none ${minHeightClass}`,
        'data-placeholder': placeholder,
        'data-spacing': paragraphSpacing,
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      onChange(html === '<p></p>' ? '' : html);
    },
  });

  // Keep external updates (e.g. switching projects) in sync without breaking cursor
  useEffect(() => {
    if (!editor) return;
    const normalized = normalizeEditorialHtml(value);
    const current = editor.getHTML() === '<p></p>' ? '' : editor.getHTML();
    if (normalized !== current) {
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [value, editor]);

  // Reflect paragraphSpacing & defaultAlign live in the editor canvas
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          class: `project-editorial-prose px-4 py-3.5 focus:outline-none ${minHeightClass}`,
          'data-placeholder': placeholder,
          'data-spacing': paragraphSpacing,
          style: `text-align: ${defaultAlign};`,
        },
      },
    });
  }, [editor, paragraphSpacing, defaultAlign, minHeightClass, placeholder]);

  if (!editor) return null;

  const openLinkInput = () => {
    const prev = editor.getAttributes('link').href || '';
    setLinkUrl(prev);
    setLinkError('');
    setLinkOpen(true);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const safe = sanitizeSafeUrl(
      /^(https?:\/\/|mailto:|\/|#)/i.test(trimmed) ? trimmed : `https://${trimmed}`
    );
    if (!safe) {
      setLinkError('Please enter a valid web link or email address.');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
    setLinkOpen(false);
    setLinkError('');
  };

  return (
    <div className="project-rte-editor rounded-xl border border-[#E8E2D2] bg-[#FDFBF7] overflow-hidden focus-within:ring-2 focus-within:ring-[#B58B5C]/35 transition-shadow">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 px-2.5 py-2 bg-[#F5F0E6] border-b border-[#E8E2D2]">
        <ToolbarButton
          active={editor.isActive('paragraph')}
          onClick={() => editor.chain().focus().setParagraph().run()}
          title="Paragraph"
        >
          <Pilcrow className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          title="Heading"
        >
          <Heading2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          title="Subheading"
        >
          <Heading3 className="w-3.5 h-3.5" />
        </ToolbarButton>

        <span className="w-px h-4 bg-[#DDD5C6] mx-1" aria-hidden="true" />

        <ToolbarButton
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Underline"
        >
          <UnderlineIcon className="w-3.5 h-3.5" />
        </ToolbarButton>

        <span className="w-px h-4 bg-[#DDD5C6] mx-1" aria-hidden="true" />

        <ToolbarButton
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Bullet list"
        >
          <List className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="Numbered list"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          title="Editorial quote"
        >
          <Quote className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="Divider rule"
        >
          <Minus className="w-3.5 h-3.5" />
        </ToolbarButton>

        <span className="w-px h-4 bg-[#DDD5C6] mx-1" aria-hidden="true" />

        <ToolbarButton
          active={editor.isActive('link') || linkOpen}
          onClick={openLinkInput}
          title="Insert or edit link"
        >
          <Link2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        {editor.isActive('link') && (
          <ToolbarButton
            onClick={() => editor.chain().focus().unsetLink().run()}
            title="Remove link"
          >
            <Unlink className="w-3.5 h-3.5" />
          </ToolbarButton>
        )}

        {showBlockAlign && (
          <>
            <span className="w-px h-4 bg-[#DDD5C6] mx-1" aria-hidden="true" />
            <ToolbarButton
              active={editor.isActive({ textAlign: 'left' })}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              title="Align left"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive({ textAlign: 'center' })}
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              title="Align center"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive({ textAlign: 'right' })}
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
              title="Align right"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </ToolbarButton>
          </>
        )}

        <span className="w-px h-4 bg-[#DDD5C6] mx-1" aria-hidden="true" />

        <ToolbarButton
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          title="Clear formatting"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          disabled={!editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
          title="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          disabled={!editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
          title="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </ToolbarButton>
      </div>

      {/* Inline Link Editor */}
      {linkOpen && (
        <div className="px-3 py-2 bg-[#FAF4E8] border-b border-[#E8E2D2] flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                setLinkOpen(false);
              }
            }}
            placeholder="https://example.com or /projects/..."
            autoFocus
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-[#E2D6C1] bg-white text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
          />
          <button
            type="button"
            onClick={applyLink}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#221815] text-white text-xs font-medium hover:bg-[#342621] cursor-pointer"
          >
            <Check className="w-3 h-3" />
            Apply
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E2D6C1] text-[#6D635D] text-xs hover:bg-white cursor-pointer"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
          {linkError && <p className="w-full text-[11px] text-rose-600">{linkError}</p>}
        </div>
      )}

      {/* Editable Content */}
      <EditorContent editor={editor} />
    </div>
  );
};
