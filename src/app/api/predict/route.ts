/**
 * Claude as the Butterfly prediction engine: given an action or a real-world event, Claude deduces the world it
 * directly impacts and the consequences it may cause in each of the ten worlds (layers), as structured JSON.
 * Uses the visitor's OWN Claude API key (sent from their browser, never stored or logged here).
 */

import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { isAdmin, logHistory } from "@/lib/admin/auth";
import { cliEnabled, runClaudeCli } from "@/lib/admin/claude-cli";

export const dynamic = "force-dynamic";

const WORLD_IDS = ["earth", "government", "society", "business", "media", "network", "digital", "behaviour", "perception", "physical"] as const;
const MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "direct", "consequences"],
  properties: {
    summary: { type: "string", description: "One sentence: what the action or event is." },
    direct: {
      type: "array",
      description: "Step 1: the layers the action DIRECTLY affects (usually 1, at most 3), most affected first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["world", "change", "why"],
        properties: {
          world: { type: "string", enum: [...WORLD_IDS] },
          change: { type: "string", description: "What directly changes in this layer, e.g. 'the site transformer is damaged'." },
          why: { type: "string", description: "Why this layer is hit directly." },
        },
      },
    },
    consequences: {
      type: "array",
      description: "Step 2: each affected layer's reaction, decomposed into orders of cascaded effects.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["order", "world", "entity", "change", "from", "likelihood", "horizon", "why", "assumptions"],
        properties: {
          order: { type: "integer", enum: [1, 2, 3], description: "1 = reaction of a directly affected layer, 2 = reaction to a 1st-order effect, 3 = reaction to a 2nd-order effect." },
          world: { type: "string", enum: [...WORLD_IDS] },
          entity: { type: "string", description: "Who or what changes (short noun phrase)." },
          change: { type: "string", description: "How it changes (short verb phrase)." },
          from: { type: "string", enum: [...WORLD_IDS], description: "The layer whose change causes this one (for order 1: a directly affected layer)." },
          likelihood: { type: "string", enum: ["likely", "possible", "unlikely", "unknown"] },
          horizon: { type: "string", enum: ["hours", "days", "months", "years"] },
          why: { type: "string", description: "The causal mechanism in one sentence." },
          assumptions: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

const SYSTEM = `You are the prediction engine of "Butterfly Effect Prediction": language models predict the next word,
this engine predicts the next state of the world after one action or event.

The ten worlds (layers):
earth = Earth & Ecosystems (climate, ecology, water, land, biodiversity)
government = Government, Politics & Military (policy, laws, defence, regulators)
society = Society & Economy (markets, prices, jobs, households, public services, trust)
business = Business & Institutions (companies, sectors, supply chains, investors)
media = Social Media & News (coverage, narratives, misinformation)
network = Network & Communications (internet, telecom, cables, satellites)
digital = Digital & IT Systems (software, cloud, data, AI systems, cyber)
behaviour = Human & Animal Behaviour (decisions, migration, consumption, habits)
perception = Perception (what people and sensors notice, sentiment, fear, confidence)
physical = Physical World (objects, energy, infrastructure, materials, physics)

Work in two steps.
Step 1 - inference: which layers does the action DIRECTLY affect? Usually one, at most three. Say what changes in each and why.
Step 2 - reactions: for each directly affected layer, analyse how the other layers react, decomposed into orders of
cascaded effects: order 1 = reactions to the direct change, order 2 = reactions to order-1 effects, order 3 = reactions
to order-2 effects. "from" names the layer whose change causes each effect, so every chain is traceable to the action.
- Give the effects the action plausibly causes (typically 6 to 15 in total); skip a layer rather than invent a link.
- Be concrete and causal. State assumptions. Use "unknown" likelihood when it depends on facts not given.
- If the input is a prediction-market question, treat it as "this event happens" unless it says it does not.
- Never invent numbers, prices or probabilities.`;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { text?: string; context?: string[]; model?: string; apiKey?: string };
  const owner = isAdmin(req);
  const apiKey = (b.apiKey ?? "").trim() || (owner ? process.env.ANTHROPIC_API_KEY ?? "" : "");
  const text = (b.text ?? "").trim().slice(0, 2000);
  if (!text) return Response.json({ ok: false, error: "Empty action." }, { status: 400 });
  const model = MODELS.includes(b.model ?? "") ? b.model! : "claude-opus-5-5";
  const ctx = (b.context ?? []).slice(0, 10).map((c) => `- ${c.slice(0, 300)}`).join("\n");
  if (!apiKey && owner && cliEnabled()) {
    // owner without an API key: predict with the owner's Claude subscription (Claude Code CLI on the server)
    const r = await runClaudeCli(`ACTION OR EVENT: ${text}${ctx ? `\nCONTEXT:\n${ctx}` : ""}\n\nReply with the JSON object only.`, SYSTEM, SCHEMA);
    const p = r.ok ? (r.json as { summary?: string; direct?: { world: string }[]; consequences?: { order: number }[] } | undefined) : undefined;
    const valid = !!p && Array.isArray(p.direct) && p.direct.length > 0 && Array.isArray(p.consequences);
    const summary = valid ? `${p!.summary} · direct: ${p!.direct!.map((d) => d.world).join(", ")} · ${p!.consequences!.length} effects` : r.ok ? "unreadable" : r.error;
    await logHistory({ ts: Date.now(), kind: "predict", model: "claude subscription (Claude Code)", who: "owner", input: text, output: summary, ok: valid });
    if (!r.ok) return Response.json({ ok: false, error: r.error });
    if (!valid) return Response.json({ ok: false, error: "Claude's answer could not be read." });
    return Response.json({ ok: true, prediction: p, model: "your Claude subscription" });
  }
  if (!apiKey) return Response.json({ ok: false, error: "No Claude API key: add yours in ⚙ Settings." }, { status: 400 });

  const client = new Anthropic({ apiKey, maxRetries: 1 });
  try {
    const res = await client.messages.parse({
      model,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: "user", content: `ACTION OR EVENT: ${text}${ctx ? `\nCONTEXT:\n${ctx}` : ""}` }],
      output_config: { effort: "medium", format: jsonSchemaOutputFormat(SCHEMA) },
    });
    const p = res.stop_reason === "refusal" ? null : res.parsed_output;
    const summary = p ? `${p.summary} · direct: ${p.direct.map((d) => d.world).join(", ")} · ${p.consequences.length} effects (${[1, 2, 3].map((o) => p.consequences.filter((c) => c.order === o).length).join("/")} by order)` : res.stop_reason === "refusal" ? "declined" : "unreadable";
    await logHistory({ ts: Date.now(), kind: "predict", model: res.model, who: owner ? "owner" : "visitor", input: text, output: summary, ok: !!p });
    if (res.stop_reason === "refusal") return Response.json({ ok: false, error: "Claude declined to predict this." });
    if (!p) return Response.json({ ok: false, error: "Claude's answer could not be read." });
    return Response.json({ ok: true, prediction: p, model: res.model });
  } catch (e) {
    const msg = e instanceof Anthropic.AuthenticationError ? "Claude rejected this API key: check it in ⚙ Settings."
      : e instanceof Anthropic.PermissionDeniedError ? "This API key has no access to that model."
        : e instanceof Anthropic.RateLimitError ? "Rate limited by Claude: try again in a minute."
          : e instanceof Anthropic.BadRequestError ? `Claude refused the request: ${e.message}`
            : e instanceof Anthropic.APIConnectionError ? "Could not reach Claude from the server."
              : e instanceof Anthropic.APIError ? `Claude error ${e.status}: ${e.message}` : "Unexpected error calling Claude.";
    return Response.json({ ok: false, error: msg });
  }
}
