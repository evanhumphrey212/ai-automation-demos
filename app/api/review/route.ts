import { makeReviewHandler } from "@/lib/handlers/review";
import { getDb } from "@/lib/db";
import { getSessionId } from "@/lib/session";

export const POST = makeReviewHandler({ db: getDb, session: getSessionId });
