// Little Steps: optional Claude helper.
// Breaks a task into tiny steps, or re-ranks the open task list.
// Only signed-in users can call it (JWT verification is on), and it builds its own prompts,
// so it can't be used as a general-purpose chatbot on your API key.
// Needs one secret: ANTHROPIC_API_KEY (Supabase > Edge Functions > Secrets).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "ANTHROPIC_API_KEY is not set" }, 500);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  let prompt = "";
  if (b.mode === "breakdown") {
    const t = b.task ?? {};
    prompt = `You help someone with ADHD turn one task into tiny, concrete steps they can actually start.
Today is ${str(b.today, 40)}.
Task: ${JSON.stringify(str(t.title, 200))}
Notes: ${JSON.stringify(str(t.notes, 400))}
Due: ${str(t.due, 60) || "no due date"}
Rules: 3 to 8 steps. Step 1 takes 2 to 5 minutes and is almost too easy (like "open the doc"). No step over 15 minutes; split bigger ones. Start each step with a verb, under 12 words, plain and specific to this task.
Return JSON only, no other text: {"steps":[{"t":"step text","m":minutes}],"est":total minutes as a number,"imp":1|2|3 (how much it matters if left undone: 1 a little, 2 some, 3 a lot),"energy":"low"|"med"|"high","why":"one warm, plain sentence on how urgent this is"}`;
  } else if (b.mode === "prioritize") {
    const tasks = (Array.isArray(b.tasks) ? b.tasks : []).slice(0, 40).map((t: any) => ({
      id: str(t.id, 40), title: str(t.title, 200), due: t.due ? str(t.due, 40) : null, minutesLeft: Number(t.minutesLeft) || 30,
      matters: str(t.matters, 12), energy: str(t.energy, 6), project: str(t.project, 60), notes: str(t.notes, 120),
    }));
    if (!tasks.length) return json({ ranks: [] });
    prompt = `You are a kind, practical planning coach for someone with ADHD. Today is ${str(b.today, 40)}. Their energy today: ${str(b.energy, 20)}. Time available right now: ${str(b.avail, 20)}.
Open tasks (JSON): ${JSON.stringify(tasks)}
Judge what they should do first. Weigh real deadlines and consequences, quick wins that build momentum, tasks that unblock others, and their energy. The list is already in a simple deadline order; adjust it with a boost.
Return JSON only, no other text: {"ranks":[{"id":"task id","boost":integer from -20 to 20 (positive means do it sooner),"why":"8 to 14 warm, plain words"}]} with one entry for every task.`;
  } else return json({ error: "unknown mode" }, 400);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-haiku-5-5", max_tokens: 1500, messages: [{ role: "user", content: prompt }] }),
  });
  if (!r.ok) return json({ error: `Claude API ${r.status}` }, 502);
  const out = await r.json();
  const text = (out.content ?? []).map((c: any) => c.text ?? "").join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return json({ error: "no JSON in reply" }, 502);
  try { return json(JSON.parse(m[0])); } catch { return json({ error: "bad JSON in reply" }, 502); }
});
