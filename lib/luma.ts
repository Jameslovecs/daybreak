// Luma's free MCP uses OAuth Client ID Metadata Documents + PKCE, not a Plus API key.
const MCP = "https://mcp.luma.com";
const ISSUER = "https://api.luma.com";
const TOKEN = `${ISSUER}/oauth/token`;
export class IntegrationError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status=status; }
}
const encode = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/=/g, "").replace(/\+/g,"-").replace(/\//g,"_");
const decode = (s: string) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), c=>c.charCodeAt(0));
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s: string) => encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
type Tokens = { access_token: string; refresh_token?: string; expires_at: number; origin: string };
export function lumaClient(origin: string) {
  return { client_id: `${origin}/api/luma/client.json`, client_name: "Daybreak", client_uri: origin,
    redirect_uris: [`${origin}/api/luma/callback`], grant_types: ["authorization_code","refresh_token"],
    response_types: ["code"], token_endpoint_auth_method: "none" };
}
export function readableTool(tool: { name: string; annotations?: { readOnlyHint?: boolean } }) {
  return tool.annotations?.readOnlyHint === true && !/(^|_)(create|update|delete|remove|invite|send|register|approve|decline|cancel|tag|set|add|report)(_|$)/i.test(tool.name)
    && !/guest|contact|audience|payment|revenue|coupon|membership|admin/i.test(tool.name);
}
export function lumaBridge(db: D1Database, secret: string | undefined) {
  const key = async () => {
    if (!secret || decode(secret).length !== 32) throw new IntegrationError(503,"Luma connection is not configured on this deployment.");
    return crypto.subtle.importKey("raw",decode(secret), "AES-GCM",false,["encrypt","decrypt"]);
  };
  const seal = async (owner: string, value: unknown) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(owner)}, await key(), new TextEncoder().encode(JSON.stringify(value)));
    return `${encode(iv)}.${encode(new Uint8Array(bytes))}`;
  };
  const unseal = async (owner: string, value: string): Promise<Tokens> => {
    const [iv,cipher] = value.split(".");
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(iv),additionalData:new TextEncoder().encode(owner)},await key(),decode(cipher))));
  };
  const save = async (owner: string, tokens: Tokens) => db.prepare("INSERT INTO oauth_connections VALUES (?,?,?,?) ON CONFLICT(owner,provider) DO UPDATE SET encrypted=excluded.encrypted,updated_at=excluded.updated_at").bind(owner,"luma",await seal(owner,tokens),new Date().toISOString()).run();
  const exchange = async (params: URLSearchParams) => {
    const r = await fetch(TOKEN,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:params,signal:AbortSignal.timeout(20000)});
    if (!r.ok) throw new IntegrationError(401,"Luma authorization expired or was declined. Reconnect your Luma account.");
    const data = await r.json() as any;
    if (typeof data.access_token !== "string") throw new IntegrationError(502,"Luma did not return a valid connection.");
    return data;
  };
  const getTokens = async (owner: string) => {
    const row = await db.prepare("SELECT encrypted FROM oauth_connections WHERE owner=? AND provider='luma'").bind(owner).first<{encrypted:string}>();
    if (!row) throw new IntegrationError(409,"Connect your Luma account in Daybreak → Connections first.");
    let t = await unseal(owner,row.encrypted);
    if (t.expires_at < Date.now()+60000) {
      if (!t.refresh_token) throw new IntegrationError(401,"Reconnect Luma to renew access.");
      const r = await exchange(new URLSearchParams({grant_type:"refresh_token",refresh_token:t.refresh_token,client_id:lumaClient(t.origin).client_id,resource:MCP}));
      t={...t,access_token:r.access_token,refresh_token:r.refresh_token||t.refresh_token,expires_at:Date.now()+(Number(r.expires_in)||3600)*1000};
      await save(owner,t);
    }
    return t;
  };
  async function rpc(owner: string, method: string, params: unknown, session?: string) {
    const t = await getTokens(owner);
    const r = await fetch(MCP,{method:"POST",headers:{Authorization:`Bearer ${t.access_token}`,"Content-Type":"application/json",Accept:"application/json, text/event-stream","MCP-Protocol-Version":"2025-03-26",...(session?{"Mcp-Session-Id":session}:{})},body:JSON.stringify({jsonrpc:"2.0",id:crypto.randomUUID(),method,params}),signal:AbortSignal.timeout(25000)});
    if (!r.ok) throw new IntegrationError(r.status===401?401:502, r.status===401?"Luma access expired. Reconnect Luma.":`Luma could not complete this read (${r.status}).`);
    if(r.status===202)return {result:{},session:r.headers.get("Mcp-Session-Id")||session};
    const raw=await r.text();
    if (raw.length>2000000) throw new IntegrationError(502,"Luma result too large. Use a smaller page size.");
    let result:any;
    if(r.headers.get("content-type")?.includes("text/event-stream")) {
      for(const block of raw.split(/\r?\n\r?\n/)) {
        const lines=block.split(/\r?\n/).filter(x=>x.startsWith("data:")).map(x=>x.slice(5).trim()).join("\n");
        if(lines) {try {const message=JSON.parse(lines);if(message.result||message.error)result=message;}catch{}}
      }
    } else {try{result=JSON.parse(raw);}catch{}}
    if(!result || result.error) throw new IntegrationError(502,"Luma returned an unreadable result. Retry the connection.");
    return {result:result.result,session:r.headers.get("Mcp-Session-Id")||session};
  }
  const discover = async (owner:string) => {
    const init = await rpc(owner,"initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"daybreak",version:"1.1.0"}});
    const t=await getTokens(owner);
    await fetch(MCP,{method:"POST",headers:{Authorization:`Bearer ${t.access_token}`,"Content-Type":"application/json",Accept:"application/json, text/event-stream","MCP-Protocol-Version":"2025-03-26",...(init.session?{"Mcp-Session-Id":init.session}:{})},body:JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"}),signal:AbortSignal.timeout(10000)});
    const list=await rpc(owner,"tools/list",{},init.session);
    return {tools:(list.result?.tools||[]).filter(readableTool),session:init.session};
  };
  return {
    async start(owner: string, origin: string) {
      await key();
      const state=random(),verifier=random(),nonce=random();
      await db.prepare("DELETE FROM oauth_states WHERE expires_at<?").bind(new Date().toISOString()).run();
      await db.prepare("INSERT INTO oauth_states VALUES (?,?,?,?,?,?)").bind(await digest(state),owner,verifier,await digest(nonce),origin,new Date(Date.now()+15*60000).toISOString()).run();
      const u=new URL("https://luma.com/oauth/consent?credential_type=personal");
      for(const [k,v] of Object.entries({client_id:lumaClient(origin).client_id,redirect_uri:lumaClient(origin).redirect_uris[0],response_type:"code",state,code_challenge:await digest(verifier),code_challenge_method:"S256",resource:MCP}))u.searchParams.set(k,v);
      return {url:u.href,cookie:`daybreak_luma_nonce=${nonce}; Path=/api/luma; HttpOnly; Secure; SameSite=Lax; Max-Age=900`};
    },
    async callback(req: Request, owner: string | null) {
      const u=new URL(req.url),state=u.searchParams.get("state")||"";
      const nonce=req.headers.get("cookie")?.match(/(?:^|;\s*)daybreak_luma_nonce=([^;]+)/)?.[1]||"";
      const row=await db.prepare("DELETE FROM oauth_states WHERE state=? AND expires_at>? RETURNING *").bind(await digest(state),new Date().toISOString()).first<{owner:string;verifier:string;nonce_hash:string;origin:string}>();
      if(!row||!owner||owner!==row.owner||!nonce||await digest(nonce)!==row.nonce_hash) throw new IntegrationError(400,"This connection attempt expired. Return to Daybreak and connect Luma again.");
      if(u.searchParams.get("iss") && u.searchParams.get("iss")!==ISSUER) throw new IntegrationError(400,"Luma issuer did not match.");
      if(!u.searchParams.get("code")||u.searchParams.has("error"))throw new IntegrationError(400,"Luma connection was not authorized.");
      const r=await exchange(new URLSearchParams({grant_type:"authorization_code",code:u.searchParams.get("code")!,redirect_uri:lumaClient(row.origin).redirect_uris[0],client_id:lumaClient(row.origin).client_id,code_verifier:row.verifier,resource:MCP}));
      await save(owner,{access_token:r.access_token,refresh_token:r.refresh_token,expires_at:Date.now()+(Number(r.expires_in)||3600)*1000,origin:row.origin});
      return row.origin;
    },
    async tools(owner: string) {return (await discover(owner)).tools;},
    async read(owner: string, name: string, args: unknown) {
      const {tools,session}=await discover(owner);
      if(!tools.some((t:any)=>t.name===name))throw new IntegrationError(403,"Daybreak only allows Luma tools explicitly marked read-only. Registration and management actions are not enabled.");
      return (await rpc(owner,"tools/call",{name,arguments:args},session)).result;
    },
    async disconnect(owner: string) {
      const row=await db.prepare("SELECT encrypted FROM oauth_connections WHERE owner=? AND provider='luma'").bind(owner).first<{encrypted:string}>();
      let revoked=false;
      if(row) {try {
        const t=await unseal(owner,row.encrypted);
        const r=await fetch(`${ISSUER}/oauth/revoke`,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:t.refresh_token||t.access_token,client_id:lumaClient(t.origin).client_id}),signal:AbortSignal.timeout(10000)});
        revoked=r.ok;
      }catch{}}
      await db.prepare("DELETE FROM oauth_connections WHERE owner=? AND provider='luma'").bind(owner).run();
      return {disconnected:true,provider_revocation_confirmed:revoked};
    },
  };
}
