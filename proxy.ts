import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isSessionId, newSessionId } from "@/lib/session-id";

export function proxy(req: NextRequest) {
  if (isSessionId(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  const id = newSessionId();
  // Make the id visible to this same request's server components.
  req.cookies.set(SESSION_COOKIE, id);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(SESSION_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 });
  return res;
}

export const config = { matcher: ["/((?!_next/|favicon|samples/).*)"] };
