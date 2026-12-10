import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/internal/auth';
import { hasPermission } from '@/lib/internal/users';
import { openServiceRequestFile } from '@/lib/internal/service';

// Protected download of a customer-uploaded service-request file (Phase 9).
// Serves only a NON-deleted file that belongs to the request in the URL —
// anything else is a 404 — and always as an attachment.

type AdminApiServiceRequestFileRouteContext = {
  params: Promise<{ locale: string; id: string; fileId: string }>;
};

/** RFC 6266: an ASCII fallback plus the UTF-8 encoded real name. */
function contentDisposition(fileName: string): string {
  const fallback =
    fileName
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_')
      .trim() || 'file';
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export async function GET(
  _request: Request,
  context: AdminApiServiceRequestFileRouteContext,
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasPermission(session.role, 'requests.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id, fileId } = await context.params;
  const opened = await openServiceRequestFile(id, fileId);
  if (!opened) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return new Response(opened.stream, {
    headers: {
      'Content-Type': opened.file.mimeType,
      'Content-Length': String(opened.size),
      'Content-Disposition': contentDisposition(opened.file.originalName),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
