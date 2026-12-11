import { cookies } from "next/headers";
import { SESSION_COOKIE, isSessionId, newSessionId } from "@/lib/session-id";

/**
 * The visitor's session id. proxy.ts sets the cookie on first visit; route handlers
 * also set it if it's somehow missing. Everything a visitor types is tied to this id.
 */
export async function getSessionId(): Promise<string> {
  const jar = await cookies();
  const current = jar.get(SESSION_COOKIE)?.value;
  if (isSessionId(current)) return current;
  const id = newSessionId();
  try {
    jar.set(SESSION_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 });
  } catch {
    // Server components can't set cookies; proxy.ts covers page loads.
  }
  return id;
}
