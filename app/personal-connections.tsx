"use client";
import { useState } from "react";
import type { EventHistory, LearnedProfile } from "@/lib/personal";

type Personal = { profile?: LearnedProfile; event_history?: EventHistory[]; connections?: any[]; agent_reads?: any[]; user?: unknown };
const cityNames: Record<string,string> = { sf:"San Francisco", seattle:"Seattle", nyc:"New York", london:"London" };
const cityNamesZh: Record<string,string> = { sf:"旧金山湾区", seattle:"西雅图", nyc:"纽约", london:"伦敦" };
const topicNamesZh: Record<string,string> = { "AI agents":"AI 智能体", "Developer tools":"开发工具", Design:"设计", "Open source":"开源", Research:"研究", Startups:"创业" };
const statusNamesZh: Record<EventHistory["status"],string> = { confirmed:"已确认", pending:"待审核", waitlisted:"候补", cancelled:"已取消", invited:"被邀请", unknown:"未知" };
export function PersonalConnections({data,zh,timezone,onReload,onError}:{data:Personal|null;zh:boolean;timezone:string;onReload:()=>Promise<void>;onError:(s:string)=>void}) {
  const [busy,setBusy]=useState("");
  const t=(en:string,cn:string)=>zh?cn:en;
  const state=(provider:string)=>data?.connections?.find(c=>c.provider===provider);
  const fmt=(s:string)=>new Intl.DateTimeFormat(zh?"zh-CN":"en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:timezone,timeZoneName:"short"}).format(new Date(s));
  async function action(path:string) {
    setBusy(path);onError("");
    try{
      const r=await fetch(`/api/${path}`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      const value=await r.json() as {url?:string;error?:string};if(!r.ok)throw new Error(value.error);
      if(value.url)window.location.assign(value.url);else await onReload();
    }catch(e){onError((e as Error).message);}finally{setBusy("");}
  }
  const luma=state("luma"),gmail=state("gmail"),grok=state("grok"),read=data?.agent_reads?.[0];
  return <div className="personal-connections">
    <section className="integration-card">
      <div className="integration-header"><div><h2>Luma</h2><p>{t("Your account and registrations","你的账号与报名记录")}</p></div><span className="tag">{luma?.authorized?t("Authorized","已授权"):t("Not connected","尚未连接")}</span></div>
      <p>{t("Connect your Luma account so your agent can read past and upcoming events, then find relevant events for your brief. Free, with no Luma Plus required.","连接 Luma 后，智能体可读取过去和未来的活动，再推荐与你相关的活动。免费，无需 Luma Plus。")}</p>
      <p className="small muted">{t("Luma grants account access through its official consent screen. Daybreak only exposes read-only tools. It does not register, send invitations, or make purchases.","授权范围由 Luma 官方页面说明。Daybreak 仅开放只读工具，不会自行报名、发邀请或付款。")}</p>
      <div className="button-row"><button className="button primary" disabled={!data?.user||!!busy} onClick={()=>action("luma/connect")}>{busy==="luma/connect"?t("Opening Luma…","正在打开 Luma…"):luma?.authorized?t("Reconnect Luma","重新连接 Luma"):t("Connect Luma","连接 Luma")}</button>{luma?.authorized&&<button className="button" disabled={!!busy} onClick={()=>action("luma/disconnect")}>{t("Disconnect","断开连接")}</button>}<a href="https://help.luma.com/p/mcp" target="_blank" rel="noreferrer">{t("Luma access details","Luma 接入说明")}</a></div>
      <p className="small muted">{t("Interested in an event? Open its original page to review the ticket and registration questions. Self-registration through Luma MCP has not been verified.","有兴趣的活动可打开原始页面查看票种与报名问题。Luma MCP 代用户报名的能力尚未验证。")}</p>
    </section>
    <section className="integration-card">
      <div className="integration-header"><div><h2>{t("Collection & delivery","采集与回报")}</h2><p>{t("What has actually reached your private brief","实际进入私人简报的数据")}</p></div></div>
      <div className="connection-status-row"><strong>Gmail</strong><span>{gmail?.last_success?`${t("Imported","已导入")} ${fmt(gmail.last_success)} · ${data?.profile?.events||0} ${t("events","场活动")}`:t("No activity history imported yet","尚未导入活动记录")}</span></div>
      <div className="connection-status-row"><strong>Grok / X</strong><span>{grok?.last_success?`${t("Received","已接收")} ${fmt(grok.last_success)} · ${grok.count} ${t("findings","条结果")}`:t("Waiting for the first Grok collection","等待 Grok 首次采集投递")}</span></div>
      {grok&&<p className="small muted">{grok.details?.coverage} · {t("Reported by the submitting agent; not an X account verification.","由投递方报告，不代表 X 账号已验证。")}</p>}
      <div className="connection-status-row"><strong>Dot / ChatGPT</strong><span>{read?`${t("Read via","读取方式")} ${read.channel.toUpperCase()} · ${fmt(read.read_at)}`:t("No agent read recorded yet","尚无智能体读取记录")}</span></div>
      <p className="small muted">{t("A read receipt confirms the agent consumed the brief. Notification delivery is confirmed separately in ChatGPT Scheduled tasks.","读取回执表示智能体已获取简报。通知是否送达，需在 ChatGPT 定时任务中单独确认。")}</p>
      <details className="connection-guide"><summary>{t("Set up automatic Gmail collection","设置 Gmail 自动采集")}</summary><p>{t("In ChatGPT, connect Gmail and Daybreak, then request a daily brief. Ask the agent to read only Luma activity emails from your selected account, import the latest registration status with import_daybreak_event_history, and return get_daybreak_brief directly in chat. This website does not independently access your Gmail.","在 ChatGPT 连接 Gmail 与 Daybreak，然后设置每日简报。让智能体只读取指定账号的 Luma 活动邮件，通过 import_daybreak_event_history 导入最新报名状态，再直接在聊天中返回 get_daybreak_brief。本站不会独立访问你的 Gmail。")}</p></details>
    </section>
    {!!data?.profile?.events&&<section className="integration-card"><h2>{t("Learned from your registrations","从你的报名记录中学习")}</h2><p>{data.profile.topics.slice(0,4).map(x=>zh?(topicNamesZh[x.name]||x.name):x.name).join(" · ")}</p><p className="small muted">{data.profile.cities.map(c=>(zh?cityNamesZh:cityNames)[c.name]||c.name).join(" · ")}</p><p className="small muted">{t("Invitations and cancellations add no preference weight. A registration does not prove attendance. You can turn off learning in Preferences.","邀请和取消不会增加偏好权重；报名不等于实际出席。可在偏好中关闭学习。")}</p><details className="connection-guide"><summary>{t(`Review ${data.profile.events} events`, `查看 ${data.profile.events} 场活动`)}</summary><div className="personal-event-list">{data.event_history?.map(e=><div key={e.event_key} className="personal-event"><div>{e.url?<a href={e.url} target="_blank" rel="noreferrer">{e.title}</a>:<strong>{e.title}</strong>}<p className="small muted">{e.start_at?fmt(e.start_at):t("Date not recorded","未记录日期")} · {e.location} · {t(e.status,statusNamesZh[e.status])}</p><p className="small muted">{e.evidence_note}</p></div>{e.evidence_url&&<a className="text-button" href={e.evidence_url} target="_blank" rel="noreferrer">{t("Evidence","依据")}</a>}</div>)}</div></details><button className="text-button" disabled={!!busy} onClick={()=>{if(window.confirm(t("Clear your imported event history and learned preferences?","清除导入的活动历史和学习到的偏好？")))action("event-history/clear");}}>{t("Clear activity history","清除活动历史")}</button></section>}
  </div>;
}
export function RegisteredEvents({events,zh,timezone}:{events:EventHistory[];zh:boolean;timezone:string}) {
  const upcoming=events.filter(e=>e.start_at&&Date.parse(e.start_at)>Date.now()&&["confirmed","pending","waitlisted"].includes(e.status)).sort((a,b)=>Date.parse(a.start_at!)-Date.parse(b.start_at!)).slice(0,5);
  if(!upcoming.length)return null;
  return <section className="registered-events"><h3>{zh?"你的报名":"Your registrations"}</h3>{upcoming.map(e=><div key={e.event_key}><span>{e.url?<a href={e.url} target="_blank" rel="noreferrer">{e.title}</a>:e.title}</span><span className="small muted">{new Date(e.start_at!).toLocaleString(zh?"zh-CN":"en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:timezone,timeZoneName:"short"})} · {zh?statusNamesZh[e.status]:e.status}</span></div>)}</section>;
}
