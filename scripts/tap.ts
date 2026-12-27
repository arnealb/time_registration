// Prints the link a real tag would give: npm run tap -- <uid> <counter>
import { appUrl } from "../src/lib/invites";
import { keysFromEnv, simulateTag } from "../src/lib/sdm";

const [uid = "", counter = ""] = process.argv.slice(2);
const keys = keysFromEnv();
if (!keys || !/^[0-9a-f]{14}$/i.test(uid) || !/^\d+$/.test(counter)) {
  console.error("Usage: npm run tap -- <14 hex digit uid> <counter>, with NTAG_META_KEY and NTAG_FILE_KEY set");
  process.exit(1);
}
const { e, c } = simulateTag(uid, Number(counter), keys);
console.log(`${appUrl()}/t?e=${e}&c=${c}`);
