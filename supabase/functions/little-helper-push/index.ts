// Your Little Helper: phone notifications.
// Runs every minute (pg_cron calls it with the secret from push_config) and sends:
//   - task reminders (each task stores remindAt, worked out in the person's own time zone),
//   - a morning "first tiny step" nudge and an evening journal nudge (from each person's settings).
// GET returns the public key that phones need to subscribe. POST {test:true} with a signed-in
// user's token sends that person a test notification.
// The notification keys are generated here on first run and kept in push_config, which only the server can read.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://alyisworking.github.io/your-little-helper/";
// Cheeky, attention-grabbing copy. {t} = task title. One is picked per reminder so they don't repeat.
const TASK_TITLES = [
  "Stop doom scrolling. {t} is calling.", "Phone down. {t} time.", "Plot twist: you do {t} now.",
  "Psst. {t} won't do itself.", "Your future self is begging: {t}", "This is your sign: {t}",
  "Hey you. Yes, you. {t}", "Close the app you're scrolling. {t} is up.", "Tiny step alert \u{1F6A8} {t}",
  "You vs. {t}. Round 1. Fight!", "Breaking news: {t} is due soon", "{t} is waiting. It's getting awkward.",
  "Quick, before your brain wanders off: {t}", "Don't make {t} send a second notification.",
  "Main character energy: {t}", "Reminder from your more organized self: {t}",
  "One more video? No. {t}.", "Deadline's sneaking up \u{1F440} {t}", "Let's get this over with: {t}",
  "5 minutes. That's all {t} needs."
];
const TASK_ENDS = [
  "Then you can scroll guilt-free.", "Tiny step, big win.", "Go go go!", "You've got this.",
  "Done is better than perfect.", "Future you says thanks.", "Start the timer, feel smug later.",
  "Your to-do list will never see it coming.", "Just the first step. That's it.", "Dopamine is on the other side."
];
const MORNING = [
  ["Rise and grind (gently) ☀️", "Before you open social media:"], ["Good morning, legend", "Today's main quest:"],
  ["Coffee first. Then this. ☕", "Your first tiny step:"], ["Today's quest has arrived \u{1F5FA}️", "Level 1:"],
  ["Don't open Instagram yet \u{1F645}", "Do this first:"], ["Wakey wakey, tasks are waiting", "Start small:"],
  ["New day, who dis?", "First up:"]
];
const EVENING = [
  ["Before you doom scroll in bed… \u{1F4D3}", "Two minutes in your journal: what went well today?"],
  ["Journal o'clock \u{1F570}️", "Name one good thing from today. Little joys count."],
  ["Your journal misses you", "Quick check-in: what went well, what got in the way?"],
  ["Brain dump time \u{1F9E0}", "Empty your head onto the page so it can rest tonight."],
  ["Plot twist: you did stuff today", "Write it down before you forget. Two minutes, tops."]
];
const pick = (arr: any[], seed: string) => { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return arr[h % arr.length]; };


async function config() {
  const { data } = await sb.from("push_config").select("*").eq("id", 1).single();
  if (data && data.public_key && data.private_key) return data;
  const k = webpush.generateVAPIDKeys();
  await sb.from("push_config").update({ public_key: k.publicKey, private_key: k.privateKey }).eq("id", 1).is("public_key", null);
  const again = await sb.from("push_config").select("*").eq("id", 1).single();
  return again.data;
}
function local(tz: string, ms: number) {
  let f: Intl.DateTimeFormat;
  try { f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
  catch { f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
  const p: Record<string, string> = {}; for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const fmtTime = (hm: string) => { const [h, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
function dueText(t: any, tz: string, now: number) {
  if (!t.due) return "";
  const today = local(tz, now).date, tomorrow = local(tz, now + 864e5).date;
  const day = t.due === today ? "today" : t.due === tomorrow ? "tomorrow" : new Date(t.due + "T12:00:00Z").toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  return `Due ${day}${t.time ? " at " + fmtTime(t.time) : ""}.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const cfg = await config();
  if (!cfg) return json({ error: "not set up" }, 500);
  if (req.method === "GET") return json({ publicKey: cfg.public_key });
  webpush.setVapidDetails(SITE, cfg.public_key, cfg.private_key);
  const now = Date.now();
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }

  const sendTo = async (subs: any[], payload: unknown) => {
    let n = 0;
    for (const s of subs) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 3600 }); n++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); }
    }
    return n;
  };

  // A signed-in person asking for a test notification on their own devices.
  if (body.test) {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(token);
    if (!u?.user) return json({ error: "sign in first" }, 401);
    const { data: subs } = await sb.from("push_subs").select("endpoint,keys").eq("user_id", u.user.id);
    const n = await sendTo(subs || [], { title: "Testing, testing \u{1F3A4}", body: "If you can read this, notifications work. Now go do one tiny thing.", tag: "test", url: "./#today" });
    return json({ sent: n });
  }

  if (req.headers.get("x-cron-secret") !== cfg.cron_secret) return json({ error: "unauthorized" }, 401);

  const { data: subs } = await sb.from("push_subs").select("user_id,endpoint,keys,tz");
  if (!subs?.length) return json({ sent: 0 });
  const byUser = new Map<string, any[]>();
  for (const s of subs) { if (!byUser.has(s.user_id)) byUser.set(s.user_id, []); byUser.get(s.user_id)!.push(s); }
  const users = [...byUser.keys()];
  let sent = 0;
  // Send once per key: the push_log insert only succeeds the first time.
  const once = async (uid: string, key: string, payload: unknown) => {
    const { data: ins } = await sb.from("push_log").upsert({ user_id: uid, key }, { onConflict: "user_id,key", ignoreDuplicates: true }).select("key");
    if (ins?.length) sent += await sendTo(byUser.get(uid)!, payload);
  };

  // 1) Task reminders that came due in the last 3 hours.
  const { data: due } = await sb.from("tasks").select("user_id,id,data").in("user_id", users)
    .lte("data->>remindAt", String(now)).gte("data->>remindAt", String(now - 3 * 3600e3));
  for (const r of due || []) {
    const t = r.data; if (!t || t.done) continue;
    const tz = byUser.get(r.user_id)![0].tz || "America/Vancouver";
    const next = (t.steps || []).find((s: any) => !s.done);
    const key = `t:${r.id}:${t.remindAt}`;
    await once(r.user_id, key, { title: pick(TASK_TITLES, key).replace("{t}", t.title), body: [dueText(t, tz, now), next ? `Tiny step: ${next.t} (${next.m || 5} min).` : "Just start for five minutes.", pick(TASK_ENDS, key + "e")].filter(Boolean).join(" "), tag: "task-" + r.id, url: "./#today" });
  }

  // 2) Morning and evening nudges, in each person's own time zone.
  const { data: sets } = await sb.from("settings").select("user_id,data").in("user_id", users);
  for (const s of sets || []) {
    const st = s.data || {}; if (st.nudges === false) continue;
    const tz = st.tz || byUser.get(s.user_id)![0].tz || "America/Vancouver";
    const L = local(tz, now);
    const inWindow = (hm: string) => { const [h, m] = (hm || "").split(":").map(Number); if (isNaN(h)) return false; const d = L.min - (h * 60 + (m || 0)); return d >= 0 && d < 90; };
    if (inWindow(st.morning || "09:00")) {
      const { data: ts } = await sb.from("tasks").select("data").eq("user_id", s.user_id).lte("data->>due", L.date).neq("data->>due", "");
      const open = (ts || []).map((x: any) => x.data).filter((t: any) => t && !t.done && t.due).sort((a: any, b: any) => a.due.localeCompare(b.due) || (b.imp || 2) - (a.imp || 2));
      const first = open[0], step = first && (first.steps || []).find((x: any) => !x.done);
      const [mt, lead] = pick(MORNING, L.date);
      await once(s.user_id, "morning:" + L.date, { title: mt, body: open.length ? `${lead} ${step ? step.t : first.title}. (${open.length} thing${open.length > 1 ? "s" : ""} due today.)` : "Nothing due today! Brain-dump what's on your mind and pick one small thing.", tag: "morning", url: "./#today" });
    }
    if (inWindow(st.evening || "20:30")) { const [et, eb] = pick(EVENING, L.date); await once(s.user_id, "evening:" + L.date, { title: et, body: eb, tag: "evening", url: "./#journal" }); }
  }

  if (Math.random() < 0.02) await sb.from("push_log").delete().lt("sent_at", new Date(now - 30 * 864e5).toISOString());
  return json({ sent });
});
