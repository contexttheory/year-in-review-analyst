/**
 * Hand-verified, offline-safe pre-computed outputs for Solo Year and Team Retro
 * sample datasets. Every citation quote matches the exact text in src/samples.js.
 */

export const DEMO_RESULTS = {
  solo: {
    analysis: {
      overallSummary:
        "Your 2026 shows a clear energy-and-focus cycle: when you protect workouts and narrow scope (April, May, November), both revenue and energy climb; when you overcommit (March, October), deep-work hours spike while workouts collapse and takeout spending surges. Evidence for June–August is very thin.",
      evidenceGaps: [
        "June, July, and August have no expense/habit CSV rows and only a single 1-line journal note, so summer patterns cannot be reliably analyzed.",
        "Day-job workload is mentioned in January but never tracked across the rest of the year, leaving a gap around external stressors.",
      ],
      patterns: [
        {
          id: "p1",
          title: "Overwork Triggers Health & Spend Collapse",
          insight:
            "Months with the highest deep-work hours (March: 64h, October: 58h) coincide with the lowest workout counts (2 and 4) and sharp spikes in takeout spending ($420 and $390).",
          confidence: "high",
          evidence: [
            {
              source: "expenses-and-habits.csv",
              quote: "2026-03,Takeout & Delivery,420,2,64",
            },
            {
              source: "expenses-and-habits.csv",
              quote: "2026-10,Takeout & Delivery,390,4,58",
            },
          ],
        },
        {
          id: "p2",
          title: "Accountability & Recovery Drive Steady Output",
          insight:
            "In May and November, returning to 14–16 workouts/month and ~40 deep-work hours restored energy without burnout.",
          confidence: "high",
          evidence: [
            {
              source: "expenses-and-habits.csv",
              quote: "2026-05,Gym & Coaching,140,16,40",
            },
            {
              source: "2026-journal-highlights.md",
              quote: "Nov 19: Dropped one freelance contract, automated onboarding emails, slept 7.5h/night again.",
            },
          ],
        },
      ],
      turningPoints: [
        {
          id: "t1",
          title: "April Scope Cut & First Paying Customer",
          insight:
            "Shifting from isolated building to talking with 5 real users unlocked your first $49/mo customer and lifted energy from 3/10 back to 8/10.",
          confidence: "high",
          evidence: [
            {
              source: "2026-journal-highlights.md",
              quote: "Apr 09: Cut scope in half and talked to 5 real users. First $49/mo paying customer! Energy: 8/10.",
            },
          ],
        },
        {
          id: "t2",
          title: "Summer Pause (Thinly Documented)",
          insight:
            "You paused the side project over June–August for travel and family, returning with renewed momentum in September—though details are sparse.",
          confidence: "thin",
          evidence: [
            {
              source: "2026-journal-highlights.md",
              quote: 'Jun-Aug: (Only 1 brief note: "Summer travel and family visits, paused side project.")',
            },
          ],
        },
      ],
      blindSpots: [
        {
          id: "b1",
          title: "Financial Anxiety Drives Overbooking",
          insight:
            "You treat extra freelance contracts as a safety net, but they immediately erode your sleep, workouts, and SaaS focus.",
          confidence: "medium",
          evidence: [
            {
              source: "2026-journal-highlights.md",
              quote: "Oct 28: Took on two freelance contracts at once to pad savings—immediately missed two gym weeks and felt scattered.",
            },
            {
              source: "private-therapy-and-salary-notes.txt",
              quote: "Oct 30: Panic about credit card bill ($4,200) drove me to overbook freelance work.",
            },
          ],
        },
        {
          id: "b2",
          title: "Persistent Marketing Avoidance",
          insight:
            "Even after reaching $1,100 MRR, you still default to building features or taking contracts rather than consistent distribution.",
          confidence: "medium",
          evidence: [
            {
              source: "2026-journal-highlights.md",
              quote: "Dec 10: Ended year at $1,100 MRR. Proud of persistence, worried I still avoid marketing.",
            },
          ],
        },
      ],
    },
    qaFallback: {
      drained:
        "March and October drained you most:\n\n• **March** (`2026-journal-highlights.md`): \"Exhausted. Worked 3 weekends straight fixing auth bugs. Dropped gym completely. Energy: 3/10.\" In `expenses-and-habits.csv`, workouts dropped to `2` while deep-work hours hit `64` and takeout jumped to `$420`.\n• **October** (`2026-journal-highlights.md`): \"Took on two freelance contracts at once to pad savings—immediately missed two gym weeks and felt scattered.\" Workouts fell to `4` and takeout hit `$390`.\n\n*Note:* June–August data is too thin (1 brief note, no CSV rows) to assess energy levels there.",
      default:
        "Based on your loaded sources, your strongest months combined ~40 deep-work hours with 14–16 workouts (May, September, November). Your main energy drains were March (weekend auth bug crunch) and October (double freelance overbooking). Data for June–August is thin (only 1 note and no CSV rows).",
    },
    plan: {
      theme: "Sustainable Distribution Over Heroic Sprints",
      keep: [
        "Cap deep work around 40 hrs/month alongside 14+ workouts (worked in May and November).",
        "Talk to real users before expanding scope (April turning point).",
        "Automate repetitive onboarding steps (November energy recovery).",
      ],
      stop: [
        "Multi-weekend bug crunches without cutting scope (March burnout).",
        "Taking two concurrent freelance contracts out of short-term cash panic (October).",
      ],
      start: [
        "Dedicate 2 protected hours every Tuesday to marketing/distribution instead of extra feature work.",
        "Run a 5-minute monthly check-in during summer months so Q3 doesn't go undocumented.",
      ],
      guardrails: [
        "Hard rule: never accept a second freelance contract unless workouts stayed ≥12/month for 60 days.",
        "Set a $150/month takeout alert as an early burnout warning signal.",
      ],
      q1Milestones: [
        "January: Establish 1x/week marketing cadence (4 user interviews + 4 distribution posts).",
        "February: Maintain ≥12 workouts and ≤45 deep-work hours while growing MRR from $1,100 to $1,400.",
        "March: Conduct Q1 energy + finance audit before taking on any new commitments.",
      ],
    },
    stories: {
      candid: `# 2026 in Review: Learning to Trade Heroic Sprints for Steady Craft

2026 started with late-night optimism and a classic builder trap: shipping features in isolation until March hit a wall of three straight weekends fixing auth bugs. Cutting scope in half in April and talking to five real users changed everything—unlocking my first $49/month paying customer and proving that small, user-grounded steps beat solitary marathons.

By December, the project reached $1,100 MRR. Just as important as the revenue was noticing my own patterns: whenever I protected my workouts and kept deep work steady (like in May and November), both energy and output thrived. Whenever I overbooked myself (like in October), focus scattered fast.

## Highlights
- **April Turning Point:** Cut scope in half, interviewed 5 users, and landed the first $49/mo customer.
- **September Momentum:** Launched v2 onboarding and added 12 new paying users in two weeks.
- **November Reset:** Automated onboarding emails and reclaimed 7.5 hours of sleep per night.
- **Year-End Milestone:** Closed 2026 at $1,100 MRR.

## Looking Ahead to 2027
Next year's theme is **Sustainable Distribution Over Heroic Sprints**—keeping the steady rhythm that works while finally giving marketing the consistent weekly time it deserves.`,
      team: `# 2026 Year-in-Review Summary

This year was defined by learning how scope discipline and user feedback directly drive sustainable progress. After an overextended Q1 crunch in March, cutting scope in April and speaking with five users led to our first $49/month customer and a clear inflection point.

Following a quiet summer pause, September's v2 onboarding launch brought 12 new paying users in two weeks, and November's onboarding automation stabilized weekly execution—ending the year at $1,100 MRR.

## Key Milestones
- First paying customer ($49/mo) in April after 5 user interviews.
- 12 new paying users in September following v2 onboarding.
- $1,100 MRR by December 10.

## Focus for 2027
Prioritize consistent distribution and protected weekly focus without sacrificing recovery.`,
      celebratory: `# 2026: Small Steps, Real Users, and $1,100 MRR

What a year of honest lessons and real momentum! From the first $49/mo customer in April to 12 new users in September and $1,100 MRR in December, 2026 proved that steady, user-centered progress wins.

## Moments to Celebrate
- **April:** Stepping out of isolation to talk to 5 users—and earning the very first customer.
- **May & November:** Reclaiming consistent workouts, accountability, and 7.5h sleep.
- **September:** Launching v2 onboarding to 12 new paying users in two weeks.

Here's to carrying that calm, sustainable energy into 2027!`,
    },
  },
  team: {
    analysis: {
      overallSummary:
        "The team's 2026 story shows a dramatic operational turnaround in Q2: cutting work-in-progress and introducing 2-week cooldowns eliminated production outages and lifted morale from 6/10 to 8.5/10. However, Q3 lacks formal retro records, and Q4 revealed a documentation gap during the AI search launch.",
      evidenceGaps: [
        "Q3 has no formal retrospective—only a single Slack mention about onboarding taking longer than expected.",
        "No quantitative support-ticket or latency metrics exist for Q1–Q3 to compare against Q4's 35% ticket increase.",
      ],
      patterns: [
        {
          id: "p1",
          title: "WIP Limits Directly Eliminate Outages",
          insight:
            "When parallel priorities were cut in Q2 (WIP limit of 2 epics + 2-week cooldowns), production outages dropped from 3 to 0 and morale rose from 6/10 to 8.5/10.",
          confidence: "high",
          evidence: [
            {
              source: "q1-q4-team-retro.md",
              quote: "Q1 Retro: Shipped 14 features, 3 production outages. Team morale: 6/10. Too many parallel priorities.",
            },
            {
              source: "q1-q4-team-retro.md",
              quote: "Q2 Retro: Adopted 2-week cooldowns and cut WIP limit to 2 epics. Outages dropped to 0. Morale: 8.5/10.",
            },
          ],
        },
      ],
      turningPoints: [
        {
          id: "t1",
          title: "February Scope Reset & Protected Maker Time",
          insight:
            "Cutting 4 stalled initiatives in February and launching No-Meeting Wednesdays in May created the space needed for Q2's reliability turnaround.",
          confidence: "high",
          evidence: [
            {
              source: "team-calendar-sample.ics",
              quote: "[20260210T100000Z] All-Hands Scope Reset — Cut 4 stalled initiatives",
            },
            {
              source: "team-calendar-sample.ics",
              quote: "[20260504T140000Z] No-Meeting Wednesdays Kickoff — Protected maker time",
            },
          ],
        },
      ],
      blindSpots: [
        {
          id: "b1",
          title: "Shipping Beta Features Ahead of Documentation",
          insight:
            "The team launched AI search beta to 40% of users while docs were still pending, causing support tickets to jump 35%.",
          confidence: "high",
          evidence: [
            {
              source: "q1-q4-team-retro.md",
              quote: "Q4 Retro: Launched AI search beta to 40% of users. Support tickets rose 35% because docs were outdated.",
            },
          ],
        },
      ],
    },
    qaFallback: {
      drained:
        "Q1 was the most draining quarter: shipping 14 features across too many parallel priorities led to 3 production outages and 6/10 team morale (`q1-q4-team-retro.md`). Adopting a 2-epic WIP limit and 2-week cooldowns in Q2 reversed this completely (0 outages, 8.5/10 morale).",
      default:
        "The team's biggest lever in 2026 was reducing WIP to 2 epics and adding 2-week cooldowns in Q2, which cut outages from 3 to 0. The main gap to address in 2027 is updating documentation before beta launches (Q4 tickets rose 35%) and capturing Q3-style onboarding retros.",
    },
    plan: {
      theme: "Focused Execution with Docs-First Launches",
      keep: [
        "2-epic WIP limit and 2-week cooldowns (eliminated outages in Q2).",
        "No-Meeting Wednesdays for protected maker time.",
      ],
      stop: [
        "Shipping user-facing betas while documentation is still pending.",
        "Skipping formal retrospectives during busy onboarding quarters.",
      ],
      start: [
        "Add a mandatory 'Docs Updated' gate to every beta launch checklist.",
        "Create a lightweight 30-minute onboarding retro template for new hires.",
      ],
      guardrails: [
        "Pause new feature starts if support ticket volume rises >15% week-over-week.",
      ],
      q1Milestones: [
        "January: Refresh AI search docs and bring support tickets back to baseline.",
        "February: Document new-engineer onboarding playbook based on Q3 lessons.",
        "March: Complete Q1 retro with 100% attendance and 0 unplanned WIP additions.",
      ],
    },
    stories: {
      candid: `# 2026 Team Year in Review: Focus Beats Volume

In Q1, we learned the hard way that shipping 14 features across too many parallel priorities came at the cost of three production outages and 6/10 morale. Our February scope reset—cutting four stalled initiatives—set the stage for a decisive Q2 shift: a strict 2-epic WIP limit, two-week cooldowns, and No-Meeting Wednesdays.

The result was immediate: zero outages in Q2 and morale climbing to 8.5/10. In Q4, launching our AI search beta to 40% of users reminded us of our next growth edge—keeping documentation in lockstep with product launches so support isn't left catching up.

## Highlights
- **Zero Outages in Q2** after adopting WIP limits and cooldowns.
- **No-Meeting Wednesdays** launched in May to protect deep engineering work.
- **AI Search Beta** shipped to 40% of users in Q4.

## Looking Ahead
In 2027, we're keeping our WIP discipline while making docs-first launches our standard.`,
      team: `# 2026 Engineering & Product Retrospective

2026 was a year of operational maturation. Moving from 3 outages in Q1 to 0 outages in Q2 proved that limiting WIP to 2 epics and protecting maker time directly improves both reliability and team morale (6/10 → 8.5/10).

In Q4, we shipped AI search beta to 40% of users and identified documentation readiness as our top operational priority for Q1 2027.`,
      celebratory: `# Celebrating 2026: From Overload to 0 Outages

We turned a stressful Q1 into an inspiring Q2 turnaround—cutting outages to zero, lifting morale to 8.5/10, protecting No-Meeting Wednesdays, and launching AI search beta to 40% of users in Q4. Proud of how this team learned and adapted together!`,
    },
  },
};

/**
 * Detect whether the current sources match the built-in solo or team sample.
 * @param {Array<{ title: string }>} sources
 * @returns {"solo" | "team" | null}
 */
export function detectSampleKey(sources) {
  const titles = new Set((sources || []).map((s) => s.title));
  if (titles.has("2026-journal-highlights.md") || titles.has("expenses-and-habits.csv")) {
    return "solo";
  }
  if (titles.has("q1-q4-team-retro.md") || titles.has("team-calendar-sample.ics")) {
    return "team";
  }
  return null;
}

/**
 * Build a safe Demo Mode fallback response for custom (non-sample) sources.
 * Never fabricates citations; uses actual source titles.
 */
export function buildGenericDemoAnalysis(sources) {
  const firstSource = sources[0]?.title || "Uploaded Source";
  return {
    overallSummary:
      "Demo Mode is active (live AI proxy is unavailable or unconfigured). Showing a structural preview grounded in your loaded sources.",
    evidenceGaps: [
      "Live Gemini analysis is not connected; connect /api/gemini or provide a Gemini API key to run full semantic synthesis on custom files.",
    ],
    patterns: [
      {
        id: "p1",
        title: "Loaded Source Ready for Live Analysis",
        insight: `Your source "${firstSource}" (${sources[0]?.charCount || 0} chars) is parsed and ready for full Gemini analysis once live mode is available.`,
        confidence: "thin",
        evidence: [
          {
            source: firstSource,
            quote: (sources[0]?.rawText || "").split(/\r?\n/)[0]?.slice(0, 100) || "",
          },
        ],
      },
    ],
    turningPoints: [],
    blindSpots: [],
  };
}
