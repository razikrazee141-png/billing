import { NextRequest, NextResponse } from 'next/server';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

const BUCKET = 'organization-logos';
const MAX_LOGO_SIZE = 2 * 1024 * 1024;

function logoType(bytes: Uint8Array): { mimeType: string; extension: string } | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return null;
}

function getLogoObjectPath(url: string | null | undefined, organizationId: string): string | null {
  if (!url) return null;
  try {
    const pathname = new URL(url).pathname;
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const markerIndex = pathname.indexOf(marker);
    if (markerIndex < 0) return null;
    const objectPath = decodeURIComponent(pathname.slice(markerIndex + marker.length));
    return objectPath.startsWith(`${organizationId}/`) ? objectPath : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('business:manage');
    const formData = await request.formData();
    const file = formData.get('logo');
    if (!(file instanceof File)) return apiError('Choose a logo image to upload.', 400);
    if (file.size === 0 || file.size > MAX_LOGO_SIZE) {
      return apiError('Logo must be a non-empty image under 2 MB.', 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detectedType = logoType(bytes);
    if (!detectedType) {
      return apiError('Use a PNG, JPG, or WebP image for the company logo.', 400);
    }

    const previousLogo = ctx.organization.logo_url;
    let logoUrl: string;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const encoded = Buffer.from(bytes).toString('base64');
      logoUrl = `data:${detectedType.mimeType};base64,${encoded}`;
      const store = readLocalStore();
      const organization = store.organizations.find((item) => item.id === ctx.organization.id);
      if (!organization) return apiError('Business not found.', 404);
      organization.logo_url = logoUrl;
      writeLocalStore(store);
      return NextResponse.json({ logoUrl });
    }

    const objectPath = `${ctx.organization.id}/company-logo.${detectedType.extension}`;
    const { error: uploadError } = await ctx.supabase.storage.from(BUCKET).upload(objectPath, bytes, {
      contentType: detectedType.mimeType,
      cacheControl: '3600',
      upsert: true,
    });
    if (uploadError) return apiError(uploadError.message, 400);

    const { data } = ctx.supabase.storage.from(BUCKET).getPublicUrl(objectPath);
    logoUrl = `${data.publicUrl}?v=${Date.now()}`;
    const { error: updateError } = await ctx.supabase
      .from('organizations')
      .update({ logo_url: logoUrl, updated_at: new Date().toISOString() })
      .eq('id', ctx.organization.id);
    if (updateError) return apiError(updateError.message, 400);

    const previousPath = getLogoObjectPath(previousLogo, ctx.organization.id);
    if (previousPath && previousPath !== objectPath) {
      await ctx.supabase.storage.from(BUCKET).remove([previousPath]);
    }

    return NextResponse.json({ logoUrl });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to upload the company logo.', 500);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireTenantContext('business:manage');

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const organization = store.organizations.find((item) => item.id === ctx.organization.id);
      if (!organization) return apiError('Business not found.', 404);
      organization.logo_url = null;
      writeLocalStore(store);
      return NextResponse.json({ logoUrl: null });
    }

    const { error } = await ctx.supabase
      .from('organizations')
      .update({ logo_url: null, updated_at: new Date().toISOString() })
      .eq('id', ctx.organization.id);
    if (error) return apiError(error.message, 400);

    const objectPath = getLogoObjectPath(ctx.organization.logo_url, ctx.organization.id);
    if (objectPath) await ctx.supabase.storage.from(BUCKET).remove([objectPath]);

    return NextResponse.json({ logoUrl: null });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to remove the company logo.', 500);
  }
}
