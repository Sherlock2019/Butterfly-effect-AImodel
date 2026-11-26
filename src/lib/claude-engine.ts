/**
 * Claude as the prediction engine: turn its structured prediction (/api/predict) into the console's graph nodes.
 * Step 1 = the layers the action directly affects; step 2 = each layer's reactions by order (1st, 2nd, 3rd).
 */

import { ACTION_ID, type GNode } from "./graph";
import type { TopWorldId } from "./worlds";

export interface ClaudeDirect { world: TopWorldId; change: string; why: string }
export interface ClaudeConsequence {
  order: 1 | 2 | 3; world: TopWorldId; entity: string; change: string; from: TopWorldId;
  likelihood: "likely" | "possible" | "unlikely" | "unknown"; horizon: string; why: string; assumptions: string[];
}
export interface ClaudePrediction { summary: string; direct: ClaudeDirect[]; consequences: ClaudeConsequence[] }

export const primaryWorld = (p: ClaudePrediction): TopWorldId | null => p.direct[0]?.world ?? null;

export function claudeNodes(p: ClaudePrediction): GNode[] {
  const out: GNode[] = [];
  // latest node per (layer, order), so each effect hangs off the layer it reacts to at the order below
  const at = new Map<string, GNode>();
  p.direct.forEach((d, i) => {
    const n: GNode = {
      id: `cl-d${i}`, world: d.world, entity: "", change: d.change, kind: "direct", provenance: "external",
      parents: [ACTION_ID], depth: 0, ruleId: "Claude · direct impact", mechanism: d.why, assumptions: [], unknowns: [], source: "Claude prediction",
    };
    out.push(n);
    if (!at.has(`${d.world}:0`)) at.set(`${d.world}:0`, n);
  });
  [...p.consequences].sort((a, b) => a.order - b.order).forEach((c, i) => {
    let parent: GNode | undefined;
    for (let o = c.order - 1; o >= 0 && !parent; o--) parent = at.get(`${c.from}:${o}`);
    parent ??= out[0];
    const n: GNode = {
      id: `cl-${i}`, world: c.world, entity: c.entity, change: c.change, kind: "possible", provenance: "external",
      parents: [parent ? parent.id : ACTION_ID], depth: c.order,
      ruleId: `Claude · order ${c.order} · ${c.likelihood} · ${c.horizon}`, mechanism: c.why, assumptions: c.assumptions,
      unknowns: c.likelihood === "unknown" ? ["depends on facts not given"] : [], source: "Claude prediction",
    };
    out.push(n);
    at.set(`${c.world}:${c.order}`, n);
  });
  return out;
}
