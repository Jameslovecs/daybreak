import {test} from "node:test";
import assert from "node:assert/strict";
import {learnProfile,cleanEvent,historySchema,type EventHistory} from "../lib/personal.ts";
import {rank} from "../lib/engine.ts";
import {DEFAULTS,type Item} from "../lib/types.ts";
const at=Date.parse("2026-12-10T16:00:00Z");
const event=(extra:Partial<EventHistory>={}):EventHistory=>({event_key:"one",title:"AI coding agents meetup",url:"https://luma.com/fixture",status:"confirmed",attendance:"unknown",start_at:"2026-11-01T02:00:00Z",location:"Seattle",description:"",observed_at:"2026-11-01T00:00:00Z",evidence_url:"",evidence_note:"",...extra});
test("invitations and cancellations do not teach false positive interests",()=>{
 const p=learnProfile([event({status:"invited"}),event({status:"cancelled"})],at);
 assert.equal(p.signals,0);assert.deepEqual(p.topics,[]);assert.deepEqual(p.cities,[]);
});
test("confirmed registrations outweigh pending and waitlisted applications",()=>{
 const confirmed=learnProfile([event()],at),pending=learnProfile([event({status:"pending"})],at),waitlist=learnProfile([event({status:"waitlisted"})],at);
 assert.ok(confirmed.topics[0].weight>pending.topics[0].weight);assert.ok(pending.topics[0].weight>waitlist.topics[0].weight);
 assert.equal(confirmed.cities[0].name,"seattle");assert.equal(event().attendance,"unknown");
});
test("event history strips tracking and rejects ticket and invite links",()=>{
 assert.equal(cleanEvent(event({url:"https://luma.com/fixture?pk=private#ticket"})).url,"https://luma.com/fixture");
 for(const url of ["https://luma.com/e/ticket/secret","https://luma.com/i/private","https://luma.com/join/private","https://example.com/not-luma"])assert.equal(cleanEvent(event({url})).url,"");
 assert.equal(historySchema.safeParse({provider:"gmail",events:[event({url:"javascript:alert(1)"})]}).success,false);
});
test("history boosts relevant city events and respects learning opt-out",()=>{
 const p=learnProfile([event(),event({event_key:"two"})],at);
 const item={id:"candidate",owner:"public",source_id:"luma-seattle",kind:"event",title:"AI coding meetup",url:"https://luma.com/new",summary:"Developer tools and agents",author:"Community",published_at:"2026-12-09T00:00:00Z",start_at:"2026-12-15T02:00:00Z",end_at:null,location:"Seattle",fetched_at:"2026-12-09T00:00:00Z",image:"",extra:"{}"} as Item;
 assert.equal(rank([item],DEFAULTS,new Set(),at,p).length,1);
 assert.equal(rank([item],{...DEFAULTS,learn_from_history:false},new Set(),at,p).length,0);
 assert.equal(rank([item],DEFAULTS,new Set(),at,p,[event({url:item.url})]).length,0);
});
test("evidence is normalized to UTC before database ordering",()=>{
 const e=cleanEvent(event({observed_at:"2026-12-04T18:00:00-08:00",start_at:"2026-12-05T11:00:00+01:00"}));
 assert.equal(e.observed_at,"2026-12-05T02:00:00.000Z");assert.equal(e.start_at,"2026-12-05T10:00:00.000Z");
});
