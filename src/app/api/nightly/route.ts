import { handleSchedule } from "@vercel/schedules";
import { runNightly } from "@/lib/nightly";
import { serviceClient } from "@/lib/supabase/service";

export const maxDuration = 300;

// Private on Vercel: only the schedule in vercel.json can call it.
export const POST = handleSchedule(async () => {
  await runNightly(serviceClient());
});
