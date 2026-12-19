import { notFound } from 'next/navigation';
import { getDocument, listProjects, hasContent } from '@/lib/demo';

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
