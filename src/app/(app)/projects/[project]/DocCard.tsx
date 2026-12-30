'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { DocumentPreview } from '@/lib/data';
import type { DocumentSummary } from '@/lib/demo';
import { FILES, type FileKind } from '@/lib/files';
import type { Block } from '@/lib/versioning/types';
import { type State, WordRender } from './[doc]/WordPages';
import { RenameDialog } from '@/components/app/RenameDialog';
import { renameDocument } from '../actions';
import { DeleteDocument } from './DeleteDocument';

/**
 * A document as a card: a picture of its first page, then its name, what
 * kind it is, who it's shared with, when it last changed, and a menu.
 */
export function DocCard({
  doc,
  href,
  preview,
  members,
  colourClass,
  ownedIn,
}: {
  doc: DocumentSummary;
  /** Null for sample documents with nothing to open. */
  href: string | null;
  preview: DocumentPreview | undefined;
  members: number;
  colourClass: string | undefined;
  /** The project's id, if you may rename and delete the document: you own the project, and it's a real one. */
  ownedIn?: string;
}) {
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const rename = useRef<HTMLDialogElement>(null);
  const text = (
    <div className={`doc-page${colourClass ? ` ${colourClass}` : ''}`}>
      {preview?.kind === 'sheet' ? (
        <MiniSheet blocks={preview.blocks} />
      ) : preview?.blocks.length ? (
        preview.blocks.map((b) => <MiniBlock key={b.id} block={b} />)
      ) : (
        <div className="sketch">
          <i className="h" />
          <i />
          <i className="mark" />
          <i />
          <i className="s" />
          <i />
          <i className="s" />
        </div>
      )}
    </div>
  );
  const page = href && preview?.file && preview.kind !== 'sheet' ? <FirstPage src={`${href}/download?version=${preview.file}`} fallback={text} /> : text;
  const shared = members === 1 ? 'Only you' : `Shared with the ${members} members`;
  return (
    <li className="doc-card">
      {href ? (
        <Link className="doc-thumb" href={href} tabIndex={-1} aria-hidden="true">
          {page}
        </Link>
      ) : (
        <div className="doc-thumb" aria-hidden="true">
          {page}
        </div>
      )}
      <div className="doc-foot">
        {href ? (
          <Link className="doc-name" href={href} title={doc.title}>
            {doc.title}
          </Link>
        ) : (
          <span className="doc-name" title={doc.title}>
            {doc.title}
          </span>
        )}
        <div className="doc-info">
          <KindIcon kind={preview?.file ? (preview.kind ?? 'word') : null} />
          <span className="doc-shared" title={shared}>
            <PeopleIcon />
            <span className="sr-only">{shared}</span>
          </span>
          <span className="meta doc-when" title={doc.lastChange}>
            {doc.when}
          </span>
          {!href && <span className="chip doc-example">Example</span>}
          {href && <DocMenu title={doc.title} href={href} kind={preview?.file ? (preview.kind ?? 'word') : null} onRename={ownedIn ? () => rename.current?.showModal() : undefined} onDelete={ownedIn ? () => confirmDelete.current?.showModal() : undefined} />}
        </div>
      </div>
      {ownedIn && <RenameDialog dialog={rename} what="document" name={doc.title} max={200} save={(title) => renameDocument(ownedIn, doc.id, title)} />}
      {ownedIn && <DeleteDocument dialog={confirmDelete} projectId={ownedIn} documentId={doc.id} title={doc.title} />}
    </li>
  );
}

/**
 * A Word file's first page as it really looks: letterhead, logos, layout. Loads
 * once the card is on screen, and fades in on its blank paper. If it can't be
 * shown, its opening text is.
 */
function FirstPage({ src, fallback }: { src: string; fallback: ReactNode }) {
  const paper = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [state, setState] = useState<State>('getting');
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '200px' });
    if (paper.current) io.observe(paper.current);
    return () => io.disconnect();
  }, []);
  if (state === 'failed') return fallback;
  return (
    // Inert: a link on the page mustn't open, only the card.
    <div ref={paper} className="doc-page real" data-ready={state === 'ready' || undefined} inert>
      {seen && <WordRender src={src} label="First page" hidden={false} onState={setState} firstPage />}
    </div>
  );
}

function MiniBlock({ block }: { block: Block }) {
  const text = block.runs.map((r, i) => (
    <span key={i} className={[r.bold && 'b', r.italic && 'i'].filter(Boolean).join(' ') || undefined}>
      {r.text}
    </span>
  ));
  if (block.type === 'heading') return <p className={`h${block.level ?? 1}`}>{text}</p>;
  return <p>{text}</p>;
}

/** The top corner of the first sheet. */
function MiniSheet({ blocks }: { blocks: Block[] }) {
  const next = blocks.findIndex((b, i) => i > 0 && !b.cells);
  const rows = blocks.slice(1, next === -1 ? undefined : next);
  return (
    <table className="mini-sheet">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            {[0, 1, 2, 3].map((c) => (
              <td key={c}>{r.cells!.find(([n]) => n === c)?.[1]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The ⋮ menu. It opens from its button, and closes on a pick, a click outside or Escape. */
function DocMenu({ title, href, kind, onRename, onDelete }: { title: string; href: string; kind: FileKind | null; onRename?: () => void; onDelete?: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    // Keyboard users land on the first item.
    root.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div className="doc-menu" ref={root}>
      <button ref={button} type="button" className="doc-more" aria-haspopup="menu" aria-expanded={open} aria-label={`More for ${title}`} onClick={() => setOpen((o) => !o)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div className="menu" role="menu" aria-label={title} onClick={() => setOpen(false)}>
          <Link role="menuitem" href={href}>
            Open
          </Link>
          <Link role="menuitem" href={`${href}/history`}>
            History
          </Link>
          {kind && (
            <a role="menuitem" href={`${href}/download`}>
              Download .{FILES[kind].ext}
            </a>
          )}
          {onRename && (
            <button type="button" role="menuitem" onClick={onRename}>
              Rename
            </button>
          )}
          {onDelete && (
            <button type="button" role="menuitem" className="danger" onClick={onDelete}>
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A Word file, an Excel file, or a document written here. */
function KindIcon({ kind }: { kind: FileKind | null }) {
  if (kind === 'sheet') {
    return (
      <svg className="doc-kind excel" width="18" height="18" viewBox="0 0 18 18" role="img" aria-label="Excel spreadsheet">
        <rect width="18" height="18" rx="4" />
        <path d="m6 5.5 6 7M12 5.5l-6 7" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return kind ? (
    <svg className="doc-kind word" width="18" height="18" viewBox="0 0 18 18" role="img" aria-label="Word document">
      <rect width="18" height="18" rx="4" />
      <path d="M4.2 5.5h1.5l1.2 5 1.4-5h1.4l1.4 5 1.2-5h1.5l-2 7h-1.4L9 7.7l-1.4 4.8H6.2z" fill="#fff" />
    </svg>
  ) : (
    <svg className="doc-kind" width="18" height="18" viewBox="0 0 18 18" role="img" aria-label="Document">
      <rect width="18" height="18" rx="4" />
      <path d="M5 6h8M5 9h8M5 12h5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.4c1.6.6 2.7 2.1 3 4.6" />
    </svg>
  );
}
