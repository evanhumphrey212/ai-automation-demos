export const SESSION_COOKIE = "dc_session";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSessionId(v: string | undefined | null): v is string {
  return !!v && UUID_V4.test(v);
}

export function newSessionId(): string {
  return crypto.randomUUID();
}
