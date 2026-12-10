import assert from "node:assert/strict";
const origin = process.env.DAYBREAK_TEST_ORIGIN || "http://127.0.0.1:5173";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw new Error(
    "This destructive integration test only runs on local preview.",
  );
let count = 0;
async function req(
  path,
  { method = "GET", value, auth = false, token, headers = {} } = {},
) {
  const r = await fetch(origin + "/api/" + path, {
    method,
    headers: {
      ...(method === "POST"
        ? { "Content-Type": "application/json", Origin: origin }
        : {}),
      ...(auth ? { Cookie: "__sites_local_auth=1" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
    },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error: text };
  }
  return { status: r.status, data };
}
const check = (actual, expected, label) => {
  assert.deepEqual(actual, expected, label);
  console.log("PASS", label);
  count++;
};
await req("delete-data", {
  method: "POST",
  auth: true,
  value: { confirm: "DELETE" },
});
check((await req("health")).status, 200, "database health");
check((await req("workspace")).data.user, null, "guest workspace");
check(
  (
    await req("workspace", {
      headers: { "oai-authenticated-user-id": "attacker" },
    })
  ).data.user,
  null,
  "spoofed identity stripped",
);
check(
  (await req("brief")).status,
  401,
  "private brief requires authentication",
);
check((await req("tokens")).status, 401, "key listing requires authentication");
check(
  (await req("ingest", { method: "POST", value: {} })).status,
  401,
  "anonymous writes denied",
);
const user = (await req("workspace", { auth: true })).data.user;
check(user.id, "local_seedy", "local sign-in fixture works");
const read = await req("tokens", {
  method: "POST",
  auth: true,
  value: { name: "integration-read", scope: "read" },
});
check(read.status, 200, "read key creation");
const write = await req("tokens", {
  method: "POST",
  auth: true,
  value: { name: "integration-ingest", scope: "ingest" },
});
check(write.status, 200, "ingest key creation");
check(
  (await req("tokens", { auth: true })).data.tokens.some(
    (t) => "hash" in t || "token" in t,
  ),
  false,
  "stored keys not exposed",
);
check(
  (await req("brief", { token: write.data.token })).status,
  401,
  "ingest key cannot read",
);
const payload = {
  agent: "Integration test",
  items: [
    {
      title: "Private AI founders test",
      url: "https://example.com/daybreak-integration-test",
      summary: "Private fixture never published to public catalog",
      kind: "post",
    },
  ],
};
check(
  (
    await req("ingest", {
      method: "POST",
      token: read.data.token,
      value: payload,
    })
  ).status,
  401,
  "read key cannot ingest",
);
check(
  (
    await req("ingest", {
      method: "POST",
      token: write.data.token,
      value: payload,
    })
  ).data.accepted,
  1,
  "external agent ingestion",
);
check(
  (
    await req("ingest", {
      method: "POST",
      token: write.data.token,
      value: payload,
    })
  ).data.accepted,
  1,
  "duplicate import accepted idempotently",
);
const privateItems = (await req("workspace", { auth: true })).data.items.filter(
  (i) => i.url === payload.items[0].url,
);
const evidence={provider:"gmail",account_label:"Synthetic test",events:[{event_key:"synthetic-event",title:"Seattle AI agents meetup",url:"https://luma.com/test-event?pk=discard",status:"confirmed",observed_at:"2026-12-01T00:00:00Z",location:"Seattle"}]};
check((await req("event-history",{method:"POST",token:read.data.token,value:evidence})).status,401,"read key cannot alter learned preferences");
check((await req("event-history",{method:"POST",token:write.data.token,value:evidence})).data.distinct_events,1,"event evidence imported privately");
check((await req("event-history",{token:read.data.token})).data.profile.signals,1,"registration creates a preference signal");
check((await req("event-history",{token:read.data.token})).data.event_history[0].url,"https://luma.com/test-event","ticket tracking parameter removed");
await req("event-history",{method:"POST",token:write.data.token,value:{...evidence,events:[{...evidence.events[0],status:"cancelled",observed_at:"2026-12-05T00:00:00Z"}]}});
await req("event-history",{method:"POST",token:write.data.token,value:evidence});
const personal=(await req("event-history",{token:read.data.token})).data;
check(personal.event_history.length,1,"event status updates are deduplicated");
check(personal.event_history[0].status,"cancelled","older confirmation cannot overwrite cancellation");
check(personal.profile.signals,0,"cancelled registration removes preference weight");
await req("event-history",{method:"POST",token:write.data.token,value:{...evidence,events:[{...evidence.events[0],observed_at:"2026-12-04T18:00:00-08:00"}]}});
check((await req("event-history",{token:read.data.token})).data.event_history[0].status,"confirmed","latest evidence wins across timezone offsets");
check((await req("workspace")).data.event_history.length,0,"anonymous workspace cannot read event history");
check((await req("event-history")).status,401,"event evidence endpoint requires authentication");
check((await req("luma/connect",{method:"POST",value:{}})).status,401,"Luma authorization requires signed-in identity");
check((await req("luma/tools",{auth:true})).status,409,"disconnected Luma reports missing connection");
check((await req("luma/tools",{token:read.data.token})).status,401,"brief-read key cannot access the Luma account");
const batch={...payload,run_id:"synthetic-retry",coverage:"Synthetic integration fixture"};
await req("ingest",{method:"POST",token:write.data.token,value:batch});
check((await req("ingest",{method:"POST",token:write.data.token,value:batch})).data.replayed,true,"collection retry returns original receipt");
const consumed=await req("brief",{token:read.data.token});
check(consumed.data.receipt.status,"consumed","brief consumption records an agent receipt");
check(consumed.data.receipt.delivery_status,"unverified","consumption is not claimed as notification delivery");
const rpc=await req("agent-mcp",{method:"POST",token:write.data.token,value:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"submit_daybreak_findings",arguments:{...payload,run_id:"mcp-transport-test"}}}});
check(JSON.parse(rpc.data.result.content[0].text).accepted,1,"generic MCP client can submit using an ingest key");
const forbiddenKey=await req("agent-mcp",{method:"POST",token:read.data.token,value:{jsonrpc:"2.0",id:2,method:"tools/call",params:{name:"create_daybreak_ingest_key",arguments:{name:"escalation"}}}});
check(forbiddenKey.data.result.isError,true,"read-key MCP client cannot create new integration keys");
const scopedList=await req("agent-mcp",{method:"POST",token:write.data.token,value:{jsonrpc:"2.0",id:3,method:"tools/list"}});
check(scopedList.data.result.tools.map(t=>t.name).sort(),["import_daybreak_event_history","submit_daybreak_findings"],"ingest MCP connection only advertises submission tools");
const forbiddenLuma=await req("agent-mcp",{method:"POST",token:read.data.token,value:{jsonrpc:"2.0",id:4,method:"tools/call",params:{name:"get_daybreak_luma_tools",arguments:{}}}});
check(forbiddenLuma.data.result.isError,true,"brief-read MCP key cannot expand into provider account access");
check(privateItems.length, 1, "duplicate URLs stored once");
check(
  (await req("workspace")).data.items.some(
    (i) => i.url === payload.items[0].url,
  ),
  false,
  "private findings absent for anonymous visitor",
);
check(
  (await req("brief", { token: read.data.token })).data.items.some(
    (i) => i.url === payload.items[0].url,
  ),
  true,
  "read key receives private brief",
);
check(
  (
    await req("ingest", {
      method: "POST",
      token: write.data.token,
      value: {
        agent: "bad",
        items: [{ title: "bad", url: "javascript:alert(1)" }],
      },
    })
  ).status,
  400,
  "unsafe source link rejected",
);
check(
  (
    await req("ingest", {
      method: "POST",
      token: write.data.token,
      value: {
        agent: "bad",
        items: [
          { title: "event", url: "https://example.com/event", kind: "event" },
        ],
      },
    })
  ).status,
  400,
  "event date required",
);
check(
  (
    await req("feedback", {
      method: "POST",
      auth: true,
      value: { id: privateItems[0].id, action: "saved", active: true },
    })
  ).status,
  200,
  "save persists",
);
check(
  (await req("workspace", { auth: true })).data.saved.length,
  1,
  "saved item readback",
);
check(
  (
    await req("tokens", {
      method: "POST",
      auth: true,
      value: { name: "csrf", scope: "read" },
      headers: { Origin: "https://evil.example" },
    })
  ).status,
  403,
  "cross-origin settings writes rejected",
);
check(
  (await req("history", { method: "POST", auth: true, value: {} })).status,
  200,
  "snapshot saved",
);
check(
  (await req("history", { auth: true })).data.briefs.length,
  1,
  "snapshot readback",
);
check(
  (
    await req("tokens/revoke", {
      method: "POST",
      auth: true,
      value: { id: write.data.id },
    })
  ).status,
  200,
  "key revocation",
);
check(
  (
    await req("ingest", {
      method: "POST",
      token: write.data.token,
      value: payload,
    })
  ).status,
  401,
  "revoked key denied",
);
check((await req("export", { auth: true })).status, 200, "workspace export");
check(
  (
    await req("delete-data", {
      method: "POST",
      auth: true,
      value: { confirm: "DELETE" },
    })
  ).status,
  200,
  "workspace deletion",
);
check(
  (await req("brief", { token: read.data.token })).status,
  401,
  "deletion revokes remaining keys",
);
check(
  (await req("workspace", { auth: true })).data.items.some(
    (i) => i.owner !== "public",
  ),
  false,
  "private data removed",
);
console.log(`${count} integration checks passed.`);
