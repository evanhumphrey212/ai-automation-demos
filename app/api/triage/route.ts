import { makeTriageHandler } from "@/lib/handlers/triage";
import { runTriage } from "@/lib/pipelines/triage";
import { getDb } from "@/lib/db";
import { getSessionId } from "@/lib/session";

export const maxDuration = 60;

export const POST = makeTriageHandler({ db: getDb, run: (i) => runTriage(i), session: getSessionId });
