import { makeLeadHandler } from "@/lib/handlers/lead";
import { runLead } from "@/lib/pipelines/lead";
import { getDb } from "@/lib/db";
import { getSessionId } from "@/lib/session";

export const maxDuration = 60;

export const POST = makeLeadHandler({ db: getDb, run: (i) => runLead(i), session: getSessionId });
