// Which build is live. Baked in at build time and served as a static file, so
// checking it costs no database request. An open tab compares this with the
// build it was loaded from (src/app/components/app-updater.js).
export const dynamic = 'force-static'

export function GET() {
  return Response.json({ id: process.env.NEXT_PUBLIC_BUILD_ID || '' })
}
