import { NextResponse, type NextRequest } from "next/server"

// The old admin pages only read the browser they are opened in and have no
// sign-in, so they are hidden on the live site: /admin shows "page not found".
// Set ENABLE_ADMIN=true to see them locally. A real, protected admin tool is
// planned once accounts are stored online.
export function middleware(request: NextRequest) {
  if (process.env.ENABLE_ADMIN === "true") return NextResponse.next()
  return NextResponse.rewrite(new URL("/_admin-hidden", request.url))
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
}
