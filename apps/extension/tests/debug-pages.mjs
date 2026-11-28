import { CDP } from "./cdp-client.mjs";
const c = await CDP.connect(9224);
const logs = [];
c.on((m) => {
  if (m.method === "Runtime.exceptionThrown") logs.push("EXCEPTION " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  if (m.method === "Runtime.consoleAPICalled") logs.push("CONSOLE " + m.params.type + ": " + m.params.args.map(a => a.value || a.description).join(" "));
  if (m.method === "Log.entryAdded") logs.push("LOG " + m.params.entry.level + ": " + m.params.entry.text + " " + (m.params.entry.url || ""));
});
const id = "feglofhbklohjbijgknnjplmefndeapk";
for (const page of ["popup.html", "side_panel.html"]) {
  const t = await c.newPage("about:blank");
  const s = await c.attach(t);
  await c.send("Runtime.enable", {}, s);
  await c.send("Log.enable", {}, s);
  await c.send("Page.enable", {}, s);
  await c.send("Page.navigate", { url: `chrome-extension://${id}/${page}` }, s);
  await new Promise(r => setTimeout(r, 2000));
  const state = await c.evaluate(s, `(() => ({html: document.body.innerHTML.slice(0,300), root: document.querySelector('#root')?.outerHTML.slice(0,200), scripts: [...document.scripts].map(s=>s.src)}))()`);
  console.log("\n===", page, "===");
  console.log("STATE", JSON.stringify(state));
  console.log(logs.splice(0).join("\n"));
}
c.close();
