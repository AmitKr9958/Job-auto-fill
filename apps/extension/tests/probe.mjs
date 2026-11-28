
import { CDP } from "./cdp-client.mjs";
const c = await CDP.connect(9224);
const ts = await c.targets();
for (const t of ts) console.log(t.type, "|", t.title, "|", t.url.slice(0,120));
c.close();
