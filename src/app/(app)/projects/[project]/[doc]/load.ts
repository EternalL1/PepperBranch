import { notFound } from 'next/navigation';
import { getLiveDocument } from '@/lib/data';
import { getDocument, listProjects, hasContent } from '@/lib/demo';
import { isSample } from '@/lib/sample';

export type DocParams = { params: Promise<{ project: string; doc: string }> };

/** Every demo document that has a draft is prerendered; any other address is a 404. */
export function documentParams() {
  return listProjects().flatMap((p) => p.documents.filter((d) => hasContent(p.id, d.id)).map((d) => ({ project: p.id, doc: d.id })));
}

/** The document at this address. Await it only inside <Suspense>: it reads the URL. */
export async function loadDocument(params: DocParams['params']) {
  const { project: projectId, doc } = await params;
  const found = getDocument(projectId, doc);
  if (!found) notFound();
  return { ...found, base: `/projects/${projectId}/${doc}` };
}

/**
 * The document page's own load: a sample document (the demo editor) or a real
 * one from the database (read-only for now). The other document screens
 * (history, review, submit) still show samples only, so use loadDocument there.
 */
export async function loadAnyDocument(params: DocParams['params']) {
  const { project: projectId, doc } = await params;
  const base = `/projects/${projectId}/${doc}`;
  if (isSample(projectId)) {
    const found = getDocument(projectId, doc);
    if (!found) notFound();
    return { ...found, base, live: null };
  }
  const found = await getLiveDocument(projectId, doc);
  if (!found) notFound();
  return { project: found.project, document: found.document, base, live: found.main };
}
