import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/internal/auth';
import { hasPermission } from '@/lib/internal/users';
import { openCustomerDocument } from '@/lib/internal/service';

// Protected document download (Phase 8.5). Serves only a NON-deleted document
// that belongs to the customer in the URL — anything else is a 404 — and always
// as an attachment: the bytes are never rendered by the browser.

type AdminApiCustomerDocumentRouteContext = {
  params: Promise<{ locale: string; id: string; documentId: string }>;
};

/** RFC 6266: an ASCII fallback plus the UTF-8 encoded real name. */
function contentDisposition(fileName: string): string {
  const fallback =
    fileName
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_')
      .trim() || 'document';
  // encodeURIComponent leaves a few characters that are not allowed here.
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export async function GET(
  _request: Request,
  context: AdminApiCustomerDocumentRouteContext,
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasPermission(session.role, 'customers.documents')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id, documentId } = await context.params;
  const opened = await openCustomerDocument(id, documentId);
  if (!opened) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return new Response(opened.stream, {
    headers: {
      'Content-Type': opened.document.mimeType,
      'Content-Length': String(opened.size),
      'Content-Disposition': contentDisposition(opened.document.originalName),
      // The type comes from a verified extension — never let the browser sniff.
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
