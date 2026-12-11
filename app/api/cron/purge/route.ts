import { makeCronHandler } from "@/lib/handlers/review";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return makeCronHandler({ db: getDb, secret: process.env.CRON_SECRET })(req);
}
