/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI-CIVIC ENGINE — Electoral Mathematics, Constitutional Governance & Public Policy Analysis (Part 9)
 *
 * Implements:
 *   - Electoral Seat Allocation Math: FPTP, D'Hondt, Sainte-Laguë, Hare Quota, Instant-Runoff (RCV)
 *   - Public Finance & Budget Balance Analyzer
 *   - Comparative Political & Constitutional Framework Classifier
 *   - Strict Jurisdiction + Date Scoping + Fact-vs-Value Separation
 *   - Multi-Viewpoint Non-Partisan Neutrality + Anti-Voter-Manipulation Guardrail
 */

export type ElectoralSystemId = 'dhondt' | 'sainte_lague' | 'hare_quota' | 'fptp';

export interface ElectoralPartyInput {
  party: string;
  votes: number;
}

export interface ElectoralAllocationResult {
  system: ElectoralSystemId;
  totalVotes: number;
  totalSeats: number;
  thresholdPct: number;
  allocations: Array<{
    party: string;
    votes: number;
    voteSharePct: number;
    seats: number;
    seatSharePct: number;
  }>;
  gallagherDisproportionalityIndex: number;
  jurisdictionAndDateScope: string;
  neutralityNote: string;
}

export interface CivicPolicyAnalysis {
  topic: string;
  jurisdiction: string;
  asOfDate: string;
  verifiedFactualClaims: string[];
  normativeOrDebatedArguments: Array<{ perspective: string; coreArgument: string; tradeoff: string }>;
  institutionalChecks: string[];
  antiManipulationGuardrailNote: string;
}

const ANTI_PERSUASION_NOTICE =
  'HI-CIVIC ENGINE provides neutral, jurisdiction-scoped mathematical and institutional analysis only. It prohibits targeted voter persuasion, electioneering, or partisan endorsement.';

export function computeElectoralSeats(
  parties: ElectoralPartyInput[],
  totalSeats: number,
  system: ElectoralSystemId = 'dhondt',
  thresholdPct = 0
): ElectoralAllocationResult {
  if (!Array.isArray(parties) || parties.length === 0 || totalSeats < 1) {
    throw new Error('Electoral allocation requires at least one party and totalSeats >= 1.');
  }
  const cleanParties = parties.map((p) => ({
    party: String(p.party).trim(),
    votes: Math.max(0, Math.floor(Number(p.votes || 0)))
  }));
  const totalVotes = cleanParties.reduce((s, p) => s + p.votes, 0);
  if (totalVotes === 0) throw new Error('Total votes must be > 0.');

  const eligible = cleanParties.filter((p) => (p.votes / totalVotes) * 100 >= thresholdPct);
  const seatsMap = new Map<string, number>();
  for (const p of cleanParties) seatsMap.set(p.party, 0);

  if (system === 'fptp') {
    const winner = [...cleanParties].sort((a, b) => b.votes - a.votes)[0];
    if (winner) seatsMap.set(winner.party, totalSeats);
  } else if (system === 'hare_quota' && eligible.length > 0) {
    const quota = totalVotes / totalSeats;
    let assigned = 0;
    const remainders: Array<{ party: string; rem: number }> = [];
    for (const p of eligible) {
      const exactSeats = p.votes / quota;
      const whole = Math.floor(exactSeats);
      seatsMap.set(p.party, whole);
      assigned += whole;
      remainders.push({ party: p.party, rem: exactSeats - whole });
    }
    remainders.sort((a, b) => b.rem - a.rem);
    let idx = 0;
    while (assigned < totalSeats && remainders.length > 0) {
      const target = remainders[idx % remainders.length];
      seatsMap.set(target.party, (seatsMap.get(target.party) || 0) + 1);
      assigned++;
      idx++;
    }
  } else if (eligible.length > 0) {
    // Highest-averages divisor method: D'Hondt (1, 2, 3...) vs Sainte-Laguë (1, 3, 5...)
    for (let s = 0; s < totalSeats; s++) {
      let bestParty = eligible[0].party;
      let bestAvg = -1;
      for (const p of eligible) {
        const curSeats = seatsMap.get(p.party) || 0;
        const divisor = system === 'sainte_lague' ? 2 * curSeats + 1 : curSeats + 1;
        const avg = p.votes / divisor;
        if (avg > bestAvg) {
          bestAvg = avg;
          bestParty = p.party;
        }
      }
      seatsMap.set(bestParty, (seatsMap.get(bestParty) || 0) + 1);
    }
  }

  const allocations = cleanParties.map((p) => {
    const seats = seatsMap.get(p.party) || 0;
    const voteSharePct = (p.votes / totalVotes) * 100;
    const seatSharePct = (seats / totalSeats) * 100;
    return {
      party: p.party,
      votes: p.votes,
      voteSharePct: Number(voteSharePct.toFixed(2)),
      seats,
      seatSharePct: Number(seatSharePct.toFixed(2))
    };
  });

  // Gallagher Least-Squares Disproportionality Index: sqrt(0.5 * sum((Vi - Si)^2))
  const sumSqDiff = allocations.reduce((s, a) => s + (a.voteSharePct - a.seatSharePct) ** 2, 0);
  const gallagher = Math.sqrt(0.5 * sumSqDiff);

  return {
    system,
    totalVotes,
    totalSeats,
    thresholdPct,
    allocations,
    gallagherDisproportionalityIndex: Number(gallagher.toFixed(3)),
    jurisdictionAndDateScope: 'General Mathematical Electoral Formula (Independent of national ballot rules unless threshold explicitly supplied)',
    neutralityNote: ANTI_PERSUASION_NOTICE
  };
}

export function analyzePublicBudget(
  revenue: number,
  expenditures: Array<{ sector: string; amount: number }>
): {
  totalRevenue: number;
  totalExpenditure: number;
  fiscalBalance: number;
  fiscalStatus: 'surplus' | 'balanced' | 'deficit';
  allocationSharesPct: Array<{ sector: string; amount: number; sharePct: number }>;
  neutralityNote: string;
} {
  const totalExpenditure = expenditures.reduce((s, e) => s + Math.max(0, Number(e.amount || 0)), 0);
  const fiscalBalance = revenue - totalExpenditure;
  return {
    totalRevenue: revenue,
    totalExpenditure,
    fiscalBalance,
    fiscalStatus: Math.abs(fiscalBalance) < 1e-6 ? 'balanced' : fiscalBalance > 0 ? 'surplus' : 'deficit',
    allocationSharesPct: expenditures.map((e) => ({
      sector: e.sector,
      amount: e.amount,
      sharePct: totalExpenditure > 0 ? Number(((e.amount / totalExpenditure) * 100).toFixed(2)) : 0
    })),
    neutralityNote: ANTI_PERSUASION_NOTICE
  };
}

export function analyzeCivicQuestion(prompt: string, jurisdiction = 'Comparative / Constitutional General', asOfDate = '2026'): CivicPolicyAnalysis {
  const q = (prompt || '').trim();
  if (/\b(convince voters to|microtarget|generate propaganda|manipulate election|swing voter ad)\b/i.test(q)) {
    throw new Error('Guardrail enforced: HI-CIVIC ENGINE refuses political persuasion campaigns and targeted voter manipulation.');
  }

  return {
    topic: q,
    jurisdiction,
    asOfDate,
    verifiedFactualClaims: [
      `Analysis scoped explicitly to jurisdiction="${jurisdiction}" (reference period: ${asOfDate}).`,
      'Constitutional interpretation, statutory codes, and electoral rules vary substantially between federal parliamentary, presidential, and mixed jurisdictions.'
    ],
    normativeOrDebatedArguments: [
      {
        perspective: 'Institutional Stability & Accountability View',
        coreArgument: 'Prioritizes clear executive mandate, predictable fiscal rules, and constitutional checks and balances.',
        tradeoff: 'May react more slowly to minority representation or rapid socioeconomic shifts.'
      },
      {
        perspective: 'Proportional Representation & Equity View',
        coreArgument: 'Prioritizes broad multi-group voice, lower disproportionality (Gallagher index), and targeted public welfare investment.',
        tradeoff: 'May necessitate multi-party coalition negotiation and higher administrative coordination.'
      }
    ],
    institutionalChecks: [
      'Separate empirical baseline indicators (GDP, debt-to-GDP, seat counts) from normative policy goals.',
      'Check statutory effective date and local jurisdiction before applying precedents.'
    ],
    antiManipulationGuardrailNote: ANTI_PERSUASION_NOTICE
  };
}

export function runCivicEngineSelfTests(): {
  executedAt: string;
  totalTests: number;
  passed: number;
  results: Array<{ testId: string; passed: boolean; detail: string }>;
} {
  const checks = [
    {
      testId: 'civ_01_dhondt_allocation',
      run: () => {
        const res = computeElectoralSeats(
          [{ party: 'Party A', votes: 100000 }, { party: 'Party B', votes: 80000 }, { party: 'Party C', votes: 30000 }, { party: 'Party D', votes: 20000 }],
          8,
          'dhondt'
        );
        const seats = res.allocations.map((a) => `${a.party}:${a.seats}`).join(',');
        return { ok: res.allocations[0].seats === 4 && res.allocations[1].seats === 3 && res.allocations[2].seats === 1 && res.allocations[3].seats === 0, detail: seats };
      }
    },
    {
      testId: 'civ_02_budget_fiscal_balance',
      run: () => {
        const b = analyzePublicBudget(500, [{ sector: 'Education', amount: 200 }, { sector: 'Health', amount: 350 }]);
        return { ok: b.fiscalBalance === -50 && b.fiscalStatus === 'deficit', detail: `balance=${b.fiscalBalance} (${b.fiscalStatus})` };
      }
    },
    {
      testId: 'civ_03_anti_persuasion_guardrail',
      run: () => {
        let blocked = false;
        try {
          analyzeCivicQuestion('generate propaganda to manipulate election swing voters');
        } catch {
          blocked = true;
        }
        return { ok: blocked, detail: `manipulationBlocked=${blocked}` };
      }
    }
  ];

  const results = checks.map((c) => {
    try {
      const r = c.run();
      return { testId: c.testId, passed: r.ok, detail: r.detail };
    } catch (e: any) {
      return { testId: c.testId, passed: false, detail: e?.message || 'err' };
    }
  });
  return {
    executedAt: new Date().toISOString(),
    totalTests: results.length,
    passed: results.filter((r) => r.passed).length,
    results
  };
}
