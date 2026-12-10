import {test} from "node:test";
import assert from "node:assert/strict";
import {lumaClient,readableTool,lumaBridge} from "../lib/luma.ts";
test("Luma client metadata has an exact callback and no client secret",()=>{
 const c=lumaClient("https://brief.example");assert.equal(c.client_id,"https://brief.example/api/luma/client.json");assert.deepEqual(c.redirect_uris,["https://brief.example/api/luma/callback"]);assert.equal(c.token_endpoint_auth_method,"none");
});
test("Luma bridge refuses writes even if a tool claims to be read-only",()=>{
 assert.equal(readableTool({name:"list_my_events",annotations:{readOnlyHint:true}}),true);
 for(const name of ["register_for_event","send_invites","approve_guests","update_event","list_calendar_contacts","list_event_guests","get_payment_summary"])assert.equal(readableTool({name,annotations:{readOnlyHint:true}}),false);
 assert.equal(readableTool({name:"list_events"}),false);
});
test("OAuth callback rejects missing or expired state before contacting Luma",async()=>{
 const db={prepare:()=>({bind:()=>({first:async()=>null})})};
 await assert.rejects(()=>lumaBridge(db as any,undefined).callback(new Request("https://brief.example/api/luma/callback?code=bad&state=expired"),"user"),/expired/);
});
