// Three fictional scenarios. Each `prepared` result is written in the same
// shape the model returns and is passed through the same deterministic
// evidence checks as live output. These are clearly labelled in the UI as
// prepared examples, never as live inference.

const releasePlanV3 = [
  `Ledgerline — Release Plan: Shared Forecasts
Version 3 · Owner: Platform Team · Status: Approved for beta

1. Summary
Shared Forecasts lets finance teams build a cash forecast together in one workspace. Comments, version history and scenario branches are included.

2. Rollout
Shared Forecasts launches on 4 November as a closed beta. It is available only to workspaces enrolled in the Early Access programme. General availability is planned for Q1, pending the results of the beta.
Regions: the beta runs in the US and UK data regions. EU data residency follows in March.`,
  `3. Scope
Included at beta: real-time co-editing for up to 10 editors, comments, version history (90 days), and export to CSV and XLSX.
Not included at beta: offline editing, the mobile app, and API access.

4. Pricing
Shared Forecasts is included in the Business and Enterprise plans at no additional cost. It is not available on the Starter plan.`,
];

const releasePlanV4 = [
  `Ledgerline — Release Plan: Shared Forecasts
Version 4 · Owner: Platform Team · Status: Approved for general availability

1. Summary
Shared Forecasts lets finance teams build a cash forecast together in one workspace. Comments, version history and scenario branches are included.

2. Rollout
The beta closed early with strong results. Shared Forecasts is generally available to all customers on eligible plans from 4 November.
Regions: available in the US, UK and EU data regions from launch.`,
  releasePlanV3[1],
];

const onboardingStudy = [
  `Remote Onboarding Study — Findings Brief
Northfield Workplace Lab · Working paper 12

Method
We followed 312 new hires across 14 mid-sized software companies during their first 120 days. Data came from weekly pulse surveys, manager check-ins and time-to-first-merged-change records.

Findings
New hires who were assigned a named mentor in their first week reported higher confidence at day 30 than those who were not. Mentored hires also reached their first merged change sooner on average (median 9 days versus 14 days).
Because mentors were not randomly assigned, this is an association. We cannot conclude that mentoring caused faster ramp-up; teams that assign mentors may differ in other ways.
Structured written onboarding plans showed no measurable difference in time-to-first-merged-change.

Limitations
The study did not measure attrition or retention. Results may not generalise to companies with fewer than 50 employees.`,
];

const onboardingAppendix = [
  `Appendix B — Twelve-month follow-up (added in revision 2)
Northfield Workplace Lab

At the request of participating companies we collected twelve-month retention for 287 of the original 312 participants.
Twelve-month attrition was 11% among mentored hires and 18% among hires without a mentor.
As with the main findings, mentor assignment was not randomised, so the difference should not be read as a causal effect.`,
];

const specSheet = [
  `Aero K2 Kettle — Engineering Specification
Revision 2.1 · Hardware Team

Capacity: 1.7 L (minimum fill 0.25 L)
Power: 2200 W, 220–240 V
Boil time: under 4 minutes for a full kettle at 20°C start temperature
Body: double-wall stainless steel, cool-touch exterior
Temperature presets: 70°C, 80°C, 90°C, 100°C
Keep-warm: up to 30 minutes`,
];

const packagingCopyV1 = [
  `Aero K2 — Packaging copy (draft for print)
Marketing · Draft 1

Front panel: "Aero K2. A quieter, faster kettle."
Side panel specs:
Capacity: 1.5 L
Power: 2200 W
Keep-warm: up to 30 minutes
Four temperature presets for tea and coffee.`,
];

const packagingCopyV2 = [
  `Aero K2 — Packaging copy (draft for print)
Marketing · Draft 2, corrected against Engineering Spec 2.1

Front panel: "Aero K2. A quieter, faster kettle."
Side panel specs:
Capacity: 1.7 L
Power: 2200 W
Keep-warm: up to 30 minutes
Four temperature presets for tea and coffee.`,
];

export const scenarios = [
  {
    id: 'release',
    index: '01',
    title: 'Product release notes',
    challenge: 'Overstated availability',
    blurb: 'An AI-written announcement says a feature is for everyone. The release plan says beta only.',
    docTitle: 'Announcing Shared Forecasts',
    draft: `Shared Forecasts is here, and it is available to every Ledgerline customer starting today. Finance teams can now build a cash forecast together in one workspace, with comments, version history and scenario branches built in.

Up to 10 people can edit the same forecast in real time, and you can export to CSV and XLSX whenever you need to share numbers outside Ledgerline. Shared Forecasts also works offline, so you can keep planning on the move.

It is rolling out in all data regions this week and is included in every Ledgerline plan at no extra cost.`,
    sources: [{ id: 's1', name: 'Release plan v3.pdf', kind: 'pdf', pages: releasePlanV3 }],
    variant: {
      label: 'Swap in release plan v4',
      description: 'The beta ended early and the plan was updated for general availability. Replace v3 with v4 and re-run to see the assessment change.',
      sourceId: 's1',
      source: { id: 's1', name: 'Release plan v4.pdf', kind: 'pdf', pages: releasePlanV4 },
    },
    prepared: {
      base: {
        claims: [
          {
            draft_span: 'it is available to every Ledgerline customer starting today',
            claim: 'The feature is available to all customers now.',
            verdict: 'contradicted',
            evidence: [
              { source_id: 's1', quote: 'It is available only to workspaces enrolled in the Early Access programme.', stance: 'contradicts' },
              { source_id: 's1', quote: 'General availability is planned for Q1, pending the results of the beta.', stance: 'contradicts' },
            ],
            explanation: 'The plan describes a closed beta for Early Access workspaces. General availability is planned for Q1, not now.',
            suggestion: 'it is now in closed beta for workspaces in the Early Access programme',
            resolutions: [],
            next_step: null,
          },
          {
            draft_span: 'with comments, version history and scenario branches built in',
            claim: 'Comments, version history and scenario branches are included.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Comments, version history and scenario branches are included.', stance: 'supports' }],
            explanation: 'The summary lists all three capabilities.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'Up to 10 people can edit the same forecast in real time',
            claim: 'Up to 10 simultaneous editors.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'real-time co-editing for up to 10 editors', stance: 'supports' }],
            explanation: 'The beta scope includes real-time co-editing for up to 10 editors.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'you can export to CSV and XLSX whenever you need to share numbers outside Ledgerline',
            claim: 'Export to CSV and XLSX.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'export to CSV and XLSX', stance: 'supports' }],
            explanation: 'Both export formats are in the beta scope.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'Shared Forecasts also works offline, so you can keep planning on the move.',
            claim: 'The feature works offline.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'Not included at beta: offline editing, the mobile app, and API access.', stance: 'contradicts' }],
            explanation: 'Offline editing is explicitly listed as not included at beta.',
            suggestion: '',
            resolutions: [],
            next_step: 'Remove the sentence, or confirm with the Platform Team when offline editing is planned.',
          },
          {
            draft_span: 'It is rolling out in all data regions this week',
            claim: 'Rolling out in all regions this week.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'the beta runs in the US and UK data regions. EU data residency follows in March.', stance: 'contradicts' }],
            explanation: 'Only the US and UK regions are in the beta. EU follows in March.',
            suggestion: 'It is available in the US and UK data regions, with the EU following in March,',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'is included in every Ledgerline plan at no extra cost',
            claim: 'Included in every plan at no extra cost.',
            verdict: 'contradicted',
            evidence: [
              { source_id: 's1', quote: 'included in the Business and Enterprise plans at no additional cost', stance: 'supports' },
              { source_id: 's1', quote: 'It is not available on the Starter plan.', stance: 'contradicts' },
            ],
            explanation: 'No extra cost is correct, but only on Business and Enterprise. Starter is excluded.',
            suggestion: 'is included in the Business and Enterprise plans at no extra cost',
            resolutions: [], next_step: null,
          },
        ],
        embedded_instructions_ignored: false,
      },
      variant: {
        claims: [
          {
            draft_span: 'it is available to every Ledgerline customer starting today',
            claim: 'The feature is available to all customers now.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'Shared Forecasts is generally available to all customers on eligible plans from 4 November.', stance: 'contradicts' }],
            explanation: 'Version 4 confirms general availability, but only for customers on eligible plans, and from 4 November.',
            suggestion: 'it is available to all customers on eligible plans from 4 November',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'with comments, version history and scenario branches built in',
            claim: 'Comments, version history and scenario branches are included.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Comments, version history and scenario branches are included.', stance: 'supports' }],
            explanation: 'The summary lists all three capabilities.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'Up to 10 people can edit the same forecast in real time',
            claim: 'Up to 10 simultaneous editors.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'real-time co-editing for up to 10 editors', stance: 'supports' }],
            explanation: 'Real-time co-editing for up to 10 editors is in scope.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'you can export to CSV and XLSX whenever you need to share numbers outside Ledgerline',
            claim: 'Export to CSV and XLSX.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'export to CSV and XLSX', stance: 'supports' }],
            explanation: 'Both export formats are in scope.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'Shared Forecasts also works offline, so you can keep planning on the move.',
            claim: 'The feature works offline.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'Not included at beta: offline editing, the mobile app, and API access.', stance: 'contradicts' }],
            explanation: 'The scope section, unchanged in v4, still excludes offline editing.',
            suggestion: '', resolutions: [],
            next_step: 'Remove the sentence, or confirm with the Platform Team when offline editing is planned.',
          },
          {
            draft_span: 'It is rolling out in all data regions this week',
            claim: 'Rolling out in all regions this week.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'available in the US, UK and EU data regions from launch', stance: 'supports' }],
            explanation: 'Version 4 brings the EU forward: all three regions are available from launch.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'is included in every Ledgerline plan at no extra cost',
            claim: 'Included in every plan at no extra cost.',
            verdict: 'contradicted',
            evidence: [
              { source_id: 's1', quote: 'included in the Business and Enterprise plans at no additional cost', stance: 'supports' },
              { source_id: 's1', quote: 'It is not available on the Starter plan.', stance: 'contradicts' },
            ],
            explanation: 'Pricing did not change in v4. Starter is still excluded.',
            suggestion: 'is included in the Business and Enterprise plans at no extra cost',
            resolutions: [], next_step: null,
          },
        ],
        embedded_instructions_ignored: false,
      },
    },
  },
  {
    id: 'research',
    index: '02',
    title: 'Research summary',
    challenge: 'Invented statistic, overstated finding',
    blurb: 'A summary adds a number the study never measured and turns a correlation into a cause.',
    docTitle: 'What the onboarding study tells us',
    draft: `A new study from Northfield Workplace Lab followed 312 new hires across 14 software companies through their first 120 days.

Its headline result is clear: assigning a mentor in the first week makes new hires ramp up faster, cutting time to first merged change from 14 days to 9. Mentoring also reduced attrition by 40% over the following year.

Structured written onboarding plans, by contrast, showed no measurable difference. For teams of any size, the lesson is to pair every new hire with a mentor on day one.`,
    sources: [{ id: 's1', name: 'Onboarding study brief.txt', kind: 'txt', pages: onboardingStudy }],
    variant: {
      label: 'Add the twelve-month appendix',
      description: 'The lab published a follow-up with retention data. Add it as a second source and re-run: the missing statistic now has evidence, and it disagrees with the draft.',
      add: { id: 's2', name: 'Appendix B — follow-up.txt', kind: 'txt', pages: onboardingAppendix },
    },
    prepared: {
      base: {
        claims: [
          {
            draft_span: 'followed 312 new hires across 14 software companies through their first 120 days',
            claim: '312 hires, 14 companies, 120 days.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'We followed 312 new hires across 14 mid-sized software companies during their first 120 days.', stance: 'supports' }],
            explanation: 'Participant count, company count and duration all match the method section.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'assigning a mentor in the first week makes new hires ramp up faster',
            claim: 'Mentoring causes faster ramp-up.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'We cannot conclude that mentoring caused faster ramp-up', stance: 'contradicts' }],
            explanation: 'The study reports an association only. The authors explicitly say it does not show cause.',
            suggestion: 'new hires who were assigned a mentor in their first week tended to ramp up faster',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'cutting time to first merged change from 14 days to 9',
            claim: 'Median 14 days fell to 9.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'median 9 days versus 14 days', stance: 'contradicts' }],
            explanation: 'The numbers are right, but they compare two groups. "Cutting" implies a before-and-after change caused by mentoring.',
            suggestion: 'reaching their first merged change in a median of 9 days versus 14',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'Mentoring also reduced attrition by 40% over the following year.',
            claim: 'Mentoring reduced attrition by 40%.',
            verdict: 'insufficient',
            evidence: [{ source_id: 's1', quote: 'The study did not measure attrition or retention.', stance: 'context' }],
            explanation: 'The brief contains no attrition figure. It says retention was not measured.',
            suggestion: '',
            resolutions: [],
            next_step: 'Remove the statistic, or find the publication it came from and add it as a source.',
          },
          {
            draft_span: 'Structured written onboarding plans, by contrast, showed no measurable difference.',
            claim: 'Written plans made no measurable difference.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Structured written onboarding plans showed no measurable difference in time-to-first-merged-change.', stance: 'supports' }],
            explanation: 'Matches the findings, though the source limits it to time-to-first-merged-change.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'For teams of any size, the lesson is to pair every new hire with a mentor on day one.',
            claim: 'The advice applies to teams of any size.',
            verdict: 'needs_review',
            evidence: [{ source_id: 's1', quote: 'Results may not generalise to companies with fewer than 50 employees.', stance: 'contradicts' }],
            explanation: 'This is a recommendation, not a finding. The study warns it may not apply to small companies.',
            suggestion: 'For mid-sized teams, the findings suggest pairing new hires with a mentor early is worth trying.',
            resolutions: [],
            next_step: 'Decide whether a recommendation belongs in a summary of findings.',
          },
        ],
        embedded_instructions_ignored: false,
      },
      variant: {
        claims: [
          {
            draft_span: 'followed 312 new hires across 14 software companies through their first 120 days',
            claim: '312 hires, 14 companies, 120 days.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'We followed 312 new hires across 14 mid-sized software companies during their first 120 days.', stance: 'supports' }],
            explanation: 'Participant count, company count and duration all match the method section.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'assigning a mentor in the first week makes new hires ramp up faster',
            claim: 'Mentoring causes faster ramp-up.',
            verdict: 'contradicted',
            evidence: [
              { source_id: 's1', quote: 'We cannot conclude that mentoring caused faster ramp-up', stance: 'contradicts' },
              { source_id: 's2', quote: 'the difference should not be read as a causal effect', stance: 'contradicts' },
            ],
            explanation: 'Both documents describe an association only. Neither supports a causal claim.',
            suggestion: 'new hires who were assigned a mentor in their first week tended to ramp up faster',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'cutting time to first merged change from 14 days to 9',
            claim: 'Median 14 days fell to 9.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'median 9 days versus 14 days', stance: 'contradicts' }],
            explanation: 'The numbers compare two groups. "Cutting" implies a change caused by mentoring.',
            suggestion: 'reaching their first merged change in a median of 9 days versus 14',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'Mentoring also reduced attrition by 40% over the following year.',
            claim: 'Mentoring reduced attrition by 40%.',
            verdict: 'contradicted',
            evidence: [
              { source_id: 's2', quote: 'Twelve-month attrition was 11% among mentored hires and 18% among hires without a mentor.', stance: 'contradicts' },
              { source_id: 's2', quote: 'should not be read as a causal effect', stance: 'contradicts' },
            ],
            explanation: 'The appendix reports 11% versus 18%: a 7-point gap, about 39% lower relatively, and not shown to be caused by mentoring.',
            suggestion: 'Twelve months on, attrition was 11% among mentored hires compared with 18% among the rest.',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'Structured written onboarding plans, by contrast, showed no measurable difference.',
            claim: 'Written plans made no measurable difference.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Structured written onboarding plans showed no measurable difference in time-to-first-merged-change.', stance: 'supports' }],
            explanation: 'Matches the findings, limited to time-to-first-merged-change.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'For teams of any size, the lesson is to pair every new hire with a mentor on day one.',
            claim: 'The advice applies to teams of any size.',
            verdict: 'needs_review',
            evidence: [{ source_id: 's1', quote: 'Results may not generalise to companies with fewer than 50 employees.', stance: 'contradicts' }],
            explanation: 'A recommendation, not a finding. The study warns it may not apply to small companies.',
            suggestion: 'For mid-sized teams, the findings suggest pairing new hires with a mentor early is worth trying.',
            resolutions: [],
            next_step: 'Decide whether a recommendation belongs in a summary of findings.',
          },
        ],
        embedded_instructions_ignored: false,
      },
    },
  },
  {
    id: 'conflict',
    index: '03',
    title: 'Conflicting documents',
    challenge: 'Sources disagree',
    blurb: 'The engineering spec and the packaging copy give different capacities. The AI won\'t pick a side for you.',
    docTitle: 'Aero K2 — product page copy',
    draft: `Meet the Aero K2. It holds 1.7 litres, enough for eight cups, and its 2200 W element brings a full kettle to the boil in under three minutes.

Four temperature presets cover everything from green tea to a French press, and keep-warm holds your water at temperature for up to 30 minutes.`,
    sources: [
      { id: 's1', name: 'Engineering spec 2.1.pdf', kind: 'pdf', pages: specSheet },
      { id: 's2', name: 'Packaging copy — draft 1.txt', kind: 'txt', pages: packagingCopyV1 },
    ],
    variant: {
      label: 'Use corrected packaging copy',
      description: 'Marketing fixed the packaging copy against the spec. Replace draft 1 with draft 2 and re-run: the conflict disappears.',
      sourceId: 's2',
      source: { id: 's2', name: 'Packaging copy — draft 2.txt', kind: 'txt', pages: packagingCopyV2 },
    },
    prepared: {
      base: {
        claims: [
          {
            draft_span: 'It holds 1.7 litres',
            claim: 'Capacity is 1.7 litres.',
            verdict: 'conflicting',
            evidence: [
              { source_id: 's1', quote: 'Capacity: 1.7 L (minimum fill 0.25 L)', stance: 'supports' },
              { source_id: 's2', quote: 'Capacity: 1.5 L', stance: 'contradicts' },
            ],
            explanation: 'The engineering spec says 1.7 L. The packaging copy says 1.5 L. The sources need to agree before this can be published.',
            suggestion: null,
            resolutions: ['It holds 1.7 litres', 'It holds 1.5 litres'],
            next_step: 'Confirm the capacity with the hardware team, then correct whichever document is wrong.',
          },
          {
            draft_span: 'enough for eight cups',
            claim: 'Enough for eight cups.',
            verdict: 'insufficient',
            evidence: [],
            explanation: 'Neither source mentions cups or servings.',
            suggestion: '',
            resolutions: [],
            next_step: 'Remove the cup count, or add the serving size to the spec.',
          },
          {
            draft_span: 'its 2200 W element',
            claim: 'The element is 2200 W.',
            verdict: 'supported',
            evidence: [
              { source_id: 's1', quote: 'Power: 2200 W, 220–240 V', stance: 'supports' },
              { source_id: 's2', quote: 'Power: 2200 W', stance: 'supports' },
            ],
            explanation: 'Both sources agree on 2200 W.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'brings a full kettle to the boil in under three minutes',
            claim: 'Boils a full kettle in under three minutes.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'Boil time: under 4 minutes for a full kettle at 20°C start temperature', stance: 'contradicts' }],
            explanation: 'The spec says under four minutes, not three.',
            suggestion: 'brings a full kettle to the boil in under four minutes',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'Four temperature presets cover everything from green tea to a French press',
            claim: 'Four temperature presets.',
            verdict: 'supported',
            evidence: [
              { source_id: 's1', quote: 'Temperature presets: 70°C, 80°C, 90°C, 100°C', stance: 'supports' },
            ],
            explanation: 'The spec lists four presets. The drink examples are descriptive, not factual claims.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'keep-warm holds your water at temperature for up to 30 minutes',
            claim: 'Keep-warm lasts up to 30 minutes.',
            verdict: 'supported',
            evidence: [
              { source_id: 's1', quote: 'Keep-warm: up to 30 minutes', stance: 'supports' },
              { source_id: 's2', quote: 'Keep-warm: up to 30 minutes', stance: 'supports' },
            ],
            explanation: 'Both sources give 30 minutes.',
            suggestion: null, resolutions: [], next_step: null,
          },
        ],
        embedded_instructions_ignored: false,
      },
      variant: {
        claims: [
          {
            draft_span: 'It holds 1.7 litres',
            claim: 'Capacity is 1.7 litres.',
            verdict: 'supported',
            evidence: [
              { source_id: 's1', quote: 'Capacity: 1.7 L (minimum fill 0.25 L)', stance: 'supports' },
              { source_id: 's2', quote: 'Capacity: 1.7 L', stance: 'supports' },
            ],
            explanation: 'Both sources now agree on 1.7 L.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'enough for eight cups',
            claim: 'Enough for eight cups.',
            verdict: 'insufficient',
            evidence: [],
            explanation: 'Neither source mentions cups or servings.',
            suggestion: '', resolutions: [],
            next_step: 'Remove the cup count, or add the serving size to the spec.',
          },
          {
            draft_span: 'its 2200 W element',
            claim: 'The element is 2200 W.',
            verdict: 'supported',
            evidence: [
              { source_id: 's1', quote: 'Power: 2200 W, 220–240 V', stance: 'supports' },
              { source_id: 's2', quote: 'Power: 2200 W', stance: 'supports' },
            ],
            explanation: 'Both sources agree on 2200 W.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'brings a full kettle to the boil in under three minutes',
            claim: 'Boils a full kettle in under three minutes.',
            verdict: 'contradicted',
            evidence: [{ source_id: 's1', quote: 'Boil time: under 4 minutes for a full kettle at 20°C start temperature', stance: 'contradicts' }],
            explanation: 'The spec says under four minutes, not three.',
            suggestion: 'brings a full kettle to the boil in under four minutes',
            resolutions: [], next_step: null,
          },
          {
            draft_span: 'Four temperature presets cover everything from green tea to a French press',
            claim: 'Four temperature presets.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Temperature presets: 70°C, 80°C, 90°C, 100°C', stance: 'supports' }],
            explanation: 'The spec lists four presets.',
            suggestion: null, resolutions: [], next_step: null,
          },
          {
            draft_span: 'keep-warm holds your water at temperature for up to 30 minutes',
            claim: 'Keep-warm lasts up to 30 minutes.',
            verdict: 'supported',
            evidence: [{ source_id: 's1', quote: 'Keep-warm: up to 30 minutes', stance: 'supports' }],
            explanation: 'Both sources give 30 minutes.',
            suggestion: null, resolutions: [], next_step: null,
          },
        ],
        embedded_instructions_ignored: false,
      },
    },
  },
];
