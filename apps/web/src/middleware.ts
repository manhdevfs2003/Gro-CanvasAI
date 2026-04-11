import { type NextRequest, NextResponse } from "next/server";
import { isAuthBypassed } from "./lib/dev-auth";
import { updateSession } from "./lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  if (isAuthBypassed()) {
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
