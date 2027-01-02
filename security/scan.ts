// Hook for an external antivirus / content scanner. Off unless UPLOAD_SCAN_URL is set.
// The service receives the raw bytes (POST, application/octet-stream, X-File-Type, optional Bearer
// UPLOAD_SCAN_TOKEN) and answers JSON {"ok": true} or {"ok": false}. With UPLOAD_SCAN_REQUIRED=1 an
// unreachable scanner rejects the upload; otherwise the upload goes through and the failure is audited.
import { AppError, audit } from './guard';

export async function scanUpload(bytes: Uint8Array, mime: string, userId: string) {
  const url = process.env.UPLOAD_SCAN_URL;
  if (!url) return;
  let ok: unknown;
  try {
    const res = await fetch(url, {
      method: 'POST', body: Buffer.from(bytes), signal: AbortSignal.timeout(30_000),
      headers: { 'content-type': 'application/octet-stream', 'x-file-type': mime, ...(process.env.UPLOAD_SCAN_TOKEN ? { authorization: `Bearer ${process.env.UPLOAD_SCAN_TOKEN}` } : {}) },
    });
    if (!res.ok) throw new Error(`scanner answered ${res.status}`);
    ok = (await res.json() as { ok?: unknown }).ok;
    if (typeof ok !== 'boolean') throw new Error('scanner answered without "ok"');
  } catch (e) {
    await audit('upload.scan_failed', { userId, severity: 'warning', detail: { error: String(e).slice(0, 200) } });
    if (process.env.UPLOAD_SCAN_REQUIRED === '1') throw new AppError(503, 'scan_unavailable');
    return;
  }
  if (!ok) {
    await audit('upload.rejected', { userId, severity: 'critical', detail: { mime, bytes: bytes.length } });
    throw new AppError(422, 'file_rejected');
  }
}
