import { NextResponse } from 'next/server';
import { openSiteAsset } from '@/lib/internal/settings-service';
import { SITE_ASSET_KINDS, type SiteAssetKind } from '@/lib/settings';

// Public brand asset route (Phase 10). Uploaded logos / icons / letterheads are
// public by definition, so this route needs no session. Bytes live privately in
// INTERNAL_UPLOAD_DIR and are streamed through here instead of public/.

export const dynamic = 'force-dynamic';

type SiteAssetRouteContext = {
  params: Promise<{ kind: string }>;
};

export async function GET(_request: Request, context: SiteAssetRouteContext) {
  const { kind } = await context.params;
  if (!SITE_ASSET_KINDS.includes(kind as SiteAssetKind)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const opened = await openSiteAsset(kind as SiteAssetKind);
  if (!opened) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return new Response(opened.stream, {
    headers: {
      'Content-Type': opened.asset.mimeType,
      'Content-Length': String(opened.size),
      'X-Content-Type-Options': 'nosniff',
      // Public branding: cacheable, but the URL carries a version query.
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
