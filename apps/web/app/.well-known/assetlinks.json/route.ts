// Digital Asset Links for Android (Trusted Web Activity / PWABuilder).
// Serves /.well-known/assetlinks.json so Google Play can verify the app
// belongs to this domain and run it full-screen without the URL bar.
//
// Set these env vars on the host (Render) once you have your signed app:
//   TWA_PACKAGE       e.g. app.nexusfera.twa   (the Android package name)
//   TWA_FINGERPRINTS  the SHA-256 signing fingerprint(s), comma-separated,
//                     e.g. "AB:CD:...:EF". Use the one Google Play App
//                     Signing shows (Setup > App integrity > App signing key),
//                     plus your upload key if you self-sign.
// Until TWA_FINGERPRINTS is set this returns an empty list (valid JSON), so
// the endpoint never 404s during setup.

export const dynamic = 'force-dynamic';

export function GET() {
  const pkg = process.env.TWA_PACKAGE || 'app.nexusfera.twa';
  const fingerprints = (process.env.TWA_FINGERPRINTS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const body = fingerprints.length
    ? [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: pkg,
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]
    : [];

  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=300',
    },
  });
}
