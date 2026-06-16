// pages/api/audit.js
// Server-side only. Anthropic key and Claude prompt never reach the browser.

// Allow up to 180s for this route (15 parallel HubSpot calls + a long Claude
// generation for a 10-dimension report can take 60-120s+).
// IMPORTANT for Vercel deployment: on the Hobby plan, function execution is
// hard-capped at 60s UNLESS Fluid Compute is enabled (free toggle in
// Project Settings > Functions), which raises the cap to 300s. Without
// Fluid Compute, maxDuration values above 60 are ignored/capped by Vercel.
// Locally (npm run dev) this config has no effect — only the abort timeout
// in callClaude() below matters.
export const config = {
  maxDuration: 180,
}

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY
const { DEMO_METRICS, DEMO_REPORT } = require('../../lib/demo-data')

// ── HUBSPOT API CALLS ────────────────────────────────────────────────────────

async function hs(token, path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  }
  if (body) opts.body = JSON.stringify(body)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  opts.signal = controller.signal

  try {
    const res = await fetch(`https://api.hubapi.com${path}`, opts)
    if (!res.ok) {
      // Log the failure reason so it shows in server console / Vercel function logs
      let detail = ''
      try { detail = await res.text() } catch {}
      console.warn(`[hs] ${method} ${path} → ${res.status}: ${detail.substring(0, 200)}`)
      return null
    }
    return await res.json()
  } catch (e) {
    if (e.name === 'AbortError') {
      console.warn(`[hs] ${method} ${path} → timeout after 15s`)
    } else {
      console.warn(`[hs] ${method} ${path} → fetch error: ${e.message}`)
    }
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function collectMetrics(token) {

  // Helper: use simple v1 count endpoint which is more reliable than search for totals
  async function hsCount(path) {
    const r = await hs(token, path)
    // v1 endpoints return { total: N } or { count: N } depending on version
    return r?.total ?? r?.count ?? 0
  }

  // Helper: CRM search returning just the total count
  async function hsSearch(objectType, filters = []) {
    const body = { filterGroups: filters.length ? [{ filters }] : [], limit: 1, properties: ['hs_object_id'] }
    const r = await hs(token, `/crm/v3/objects/${objectType}/search`, 'POST', body)
    return r?.total ?? 0
  }

  // Helper: get all results from a paginated endpoint (up to 250)
  async function hsList(path, resultsKey = 'results') {
    const r = await hs(token, path)
    return r?.[resultsKey] || []
  }

  // Run in parallel batches — contacts first since we need totalContacts for pct calcs
  const [
    accountInfo,
    totalContacts,
    totalCompanies,
    totalDeals,
    totalTickets,
    pipelines,
    workflows,
    users,
  ] = await Promise.all([
    hs(token, '/account-info/v3/details'),
    // Use simple count endpoints — more reliable than search for large portals
    hs(token, '/crm/v3/objects/contacts?limit=1&properties=hs_object_id'),
    hs(token, '/crm/v3/objects/companies?limit=1&properties=hs_object_id'),
    hs(token, '/crm/v3/objects/deals?limit=1&properties=hs_object_id'),
    hs(token, '/crm/v3/objects/tickets?limit=1&properties=hs_object_id'),
    hs(token, '/crm/v3/pipelines/deals'),
    hs(token, '/automation/v3/workflows'),
    hs(token, '/settings/v3/users/?limit=100'),
  ])

  const total = totalContacts?.total ?? 0
  const totalCo = totalCompanies?.total ?? 0
  const totalDe = totalDeals?.total ?? 0

  // Second batch — property completeness checks via search
  // Note: for large portals (>100k contacts) NOT_HAS_PROPERTY can be slow/unreliable.
  // We use EQ '' (empty string) as a fallback combined with NOT_HAS_PROPERTY via OR filter groups.
  const missingFilter = (prop) => [
    { filters: [{ propertyName: prop, operator: 'NOT_HAS_PROPERTY' }] },
    { filters: [{ propertyName: prop, operator: 'EQ', value: '' }] },
  ]

  const [
    missingEmail,
    missingPhone,
    missingJobTitle,
    missingAttribution,
    missingLifecycle,
    staleContacts,
    contactsMissingCompany,
    // Deal breakdown — open deals, deals with no activity, open deals in late stages
    openDeals,
    dealsNoCloseDate,
    dealsStale30d,
    // ICP property coverage on contacts
    missingIndustry,
    missingCountry,
    missingRevenue,
    // Company ICP fields
    missingCompanyIndustry,
    missingCompanySize,
    // Pipeline deal stage distribution (first pipeline)
    dealsByStage,
  ] = await Promise.all([
    // Contact completeness — using separate filter groups (OR logic)
    (async () => {
      const body = { filterGroups: missingFilter('email'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('phone'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('jobtitle'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('hs_analytics_source'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('lifecyclestage'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Stale contacts — not modified in 18 months
    (async () => {
      const cutoff = String(Date.now() - 47304000000)
      const body = {
        filterGroups: [{ filters: [{ propertyName: 'lastmodifieddate', operator: 'LT', value: cutoff }] }],
        limit: 1, properties: ['hs_object_id'],
      }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Contacts missing company association
    (async () => {
      const body = {
        filterGroups: [{ filters: [{ propertyName: 'associatedcompanyid', operator: 'NOT_HAS_PROPERTY' }] }],
        limit: 1, properties: ['hs_object_id'],
      }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Open deals (not closed won/lost)
    (async () => {
      const body = {
        filterGroups: [{ filters: [{ propertyName: 'hs_is_closed', operator: 'EQ', value: 'false' }] }],
        limit: 1, properties: ['hs_object_id'],
      }
      const r = await hs(token, '/crm/v3/objects/deals/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Deals with no close date
    (async () => {
      const body = {
        filterGroups: [{ filters: [{ propertyName: 'closedate', operator: 'NOT_HAS_PROPERTY' }] }],
        limit: 1, properties: ['hs_object_id'],
      }
      const r = await hs(token, '/crm/v3/objects/deals/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Stale open deals — no activity in 30 days
    (async () => {
      const cutoff30 = String(Date.now() - 2592000000)
      const body = {
        filterGroups: [{ filters: [
          { propertyName: 'hs_is_closed', operator: 'EQ', value: 'false' },
          { propertyName: 'notes_last_updated', operator: 'LT', value: cutoff30 },
        ] }],
        limit: 1, properties: ['hs_object_id'],
      }
      const r = await hs(token, '/crm/v3/objects/deals/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // ICP fields — contacts
    (async () => {
      const body = { filterGroups: missingFilter('industry'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('country'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('annualrevenue'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/contacts/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // ICP fields — companies
    (async () => {
      const body = { filterGroups: missingFilter('industry'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/companies/search', 'POST', body)
      return r?.total ?? 0
    })(),
    (async () => {
      const body = { filterGroups: missingFilter('numberofemployees'), limit: 1, properties: ['hs_object_id'] }
      const r = await hs(token, '/crm/v3/objects/companies/search', 'POST', body)
      return r?.total ?? 0
    })(),
    // Deal stage distribution — get up to 10 deals per stage from first pipeline
    hs(token, '/crm/v3/objects/deals?limit=1&properties=dealstage,pipeline,amount,closedate'),
  ])

  // Pipeline stage names from pipeline definitions
  const pipelineList = pipelines?.results || []
  const pipelineStages = {}
  pipelineList.forEach(pl => {
    pipelineStages[pl.id] = {
      label: pl.label,
      stages: (pl.stages || []).map(s => ({ id: s.id, label: s.label, probability: s.metadata?.probability }))
    }
  })

  // Log what we got for debugging
  console.log('[hs] raw totals:', { total, totalCo, totalDe, missingEmail, missingPhone, missingJobTitle })

  return {
    portalId: accountInfo?.portalId || '',
    portalName: accountInfo?.companyName || '',
    totalContacts: total,
    missingEmail,
    missingPhone,
    missingJobTitle,
    noSourceAttribution: missingAttribution,
    missingLifecycle,
    staleContacts,
    totalCompanies: totalCo,
    contactsMissingCompany,
    totalDeals: totalDe,
    openDeals,
    dealsNoCloseDate,
    dealsStale30d,
    pipelineCount: pipelineList.length,
    pipelineStages: JSON.stringify(pipelineStages),
    totalWorkflows: workflows?.workflows?.length ?? workflows?.flows?.length ?? 0,
    totalUsers: users?.results?.length ?? 0,
    totalTickets: totalTickets?.total ?? 0,
    // ICP property coverage
    missingIndustry,
    missingCountry,
    missingRevenue,
    missingCompanyIndustry,
    missingCompanySize,
  }
}

// ── CLAUDE PROMPT ────────────────────────────────────────────────────────────
// Server-side only — never sent to browser

function buildPrompt(m) {
  const total = m.totalContacts || 1
  const totalCo = m.totalCompanies || 1
  const pct = (missing, base) => base ? Math.round(((base - missing) / base) * 100) : 0

  const emailPct   = pct(m.missingEmail, total)
  const phonePct   = pct(m.missingPhone, total)
  const titlePct   = pct(m.missingJobTitle, total)
  const attrPct    = pct(m.noSourceAttribution, total)
  const lcPct      = pct(m.missingLifecycle, total)
  const stalePct   = total > 0 ? Math.round((m.staleContacts / total) * 100) : 0
  const assocPct   = pct(m.contactsMissingCompany, total)
  const industryPct = pct(m.missingIndustry, total)
  const countryPct  = pct(m.missingCountry, total)
  const revenuePct  = pct(m.missingRevenue, total)
  const coIndustryPct = pct(m.missingCompanyIndustry, totalCo)
  const coSizePct     = pct(m.missingCompanySize, totalCo)

  // Parse pipeline stages for the prompt
  let pipelineDesc = 'No pipeline data available'
  try {
    const stages = JSON.parse(m.pipelineStages || '{}')
    const pipelineLines = Object.values(stages).map(pl =>
      `  Pipeline "${pl.label}": ${(pl.stages || []).map(s => s.label).join(' → ')}`
    )
    if (pipelineLines.length) pipelineDesc = pipelineLines.join('\n')
  } catch {}

  return `You are a senior RevOps consultant with 20 years of experience auditing HubSpot portals. You write like a trusted advisor, not a support agent. Your findings lead with the business consequence, not the data fact. Your recommendations lead with what outcome this unlocks or what risk it prevents — not with menu paths. Menu paths go in parentheses as secondary reference. Write for a RevOps lead or Head of Marketing, not an admin.

PORTAL DATA:
Portal: ${m.portalName || 'Portal ' + m.portalId} (ID: ${m.portalId})

CONTACT DATA (${m.totalContacts?.toLocaleString()} contacts):
- Email completeness: ${emailPct}% (${m.missingEmail?.toLocaleString()} missing)
- Phone completeness: ${phonePct}% (${m.missingPhone?.toLocaleString()} missing)
- Job title completeness: ${titlePct}% (${m.missingJobTitle?.toLocaleString()} missing)
- Source attribution coverage: ${attrPct}% (${m.noSourceAttribution?.toLocaleString()} missing)
- Lifecycle stage coverage: ${lcPct}% (${m.missingLifecycle?.toLocaleString()} missing)
- Stale contacts (18mo+ no update): ${stalePct}% (${m.staleContacts?.toLocaleString()} contacts)

ICP PROPERTY COVERAGE — CONTACTS:
- Industry coverage: ${industryPct}% (${m.missingIndustry?.toLocaleString()} missing)
- Country coverage: ${countryPct}% (${m.missingCountry?.toLocaleString()} missing)
- Annual revenue coverage: ${revenuePct}% (${m.missingRevenue?.toLocaleString()} missing)

COMPANY DATA (${m.totalCompanies?.toLocaleString()} companies):
- Contact-to-company association rate: ${assocPct}% (${m.contactsMissingCompany?.toLocaleString()} contacts unassociated)
- Company industry coverage: ${coIndustryPct}% (${m.missingCompanyIndustry?.toLocaleString()} missing)
- Company size (employees) coverage: ${coSizePct}% (${m.missingCompanySize?.toLocaleString()} missing)

DEAL & PIPELINE DATA:
- Total deals: ${m.totalDeals?.toLocaleString()}
- Open deals: ${m.openDeals?.toLocaleString()}
- Deals with no close date: ${m.dealsNoCloseDate?.toLocaleString()}
- Stale open deals (no activity 30d+): ${m.dealsStale30d?.toLocaleString()}
- Total pipelines: ${m.pipelineCount}
- Pipeline stages:
${pipelineDesc}

OPERATIONS:
- Total workflows: ${m.totalWorkflows}
- Total users: ${m.totalUsers}
- Total tickets (Service): ${m.totalTickets}

VERIFIED BENCHMARKS (cite these only — never invent thresholds):
- Email completeness target >=90% [Simple Machines Marketing 2026]
- Do not deploy AI until overall data quality exceeds 85% [The Smarketers 2026]
- >15% contacts missing company association is critical [Simple Machines Marketing 2026]
- AI enrichment cannot run without company association [HubSpot official]
- AI email personalisation requires lifecycle stage, firmographic data, engagement history [HubSpot official 2026]
- Segmented emails: 30% more opens, 50% more clicks [HubSpot 2026 State of Marketing]
- Marketing/Sales AI features require Professional or Enterprise subscription [HubSpot official]
- Predictive lead scoring requires 1000+ contacts with clean conversion data [HubSpot official March 2026]
- Legacy Score properties sunset August 31 2025 — workflows referencing them are broken [HubSpot official]
- Prospecting Agent requires clean company data and contact association [HubSpot official]
- Customer Agent requires Service Hub Pro/Enterprise and HubSpot-hosted Knowledge Base [HubSpot official]
- 65%+ conversations resolved automatically with properly configured Customer Agent [HubSpot official]
- All AI features share one credit pool [HubSpot official]
- AI activation sequence: Data Agent > Smart Properties > Assistant > Agents [HubSpot official]
- Open deals in active stages must have a valid future close date [HubSpot pipeline guidance]
- Deals in advanced stages with no activity 30+ days = pipeline hygiene failure [Simple Machines Marketing 2026]
- ICP fields (industry, company size, country, revenue) required for account-based AI scoring [HubSpot official 2026]

HUB DETECTION RULES:
- If totalTickets=0: score D5 as 20, status MANUAL REVIEW, do not recommend Service Hub AI features
- If totalDeals=0 AND pipelineCount=0: note limited Sales Hub signals in D4 and D8
- Never recommend a Hub feature when the portal shows no usage signals for that Hub
- If ICP fields (industry, country, revenue) are below 50% coverage, flag this as a blocker for AI lead scoring and Prospecting Agent

SCORING — compute all scores exactly, do not estimate:
D1 Contact Data Foundation (weight 1.5):
  Email >=90%=25pts, >=75%=18, >=60%=12, <60%=4
  Phone >=80%=15, >=60%=10, >=40%=6, <40%=2
  JobTitle >=80%=10, >=60%=7, <60%=3
  Staleness <15%=20, <25%=14, <35%=8, >=35%=2
  Contacts>=1000: +10. Lifecycle>=80%: +5
  Add all components, scale result to /100

D2 Company Data & Enrichment (weight 1.5):
  Association >=85%=40pts, >=70%=28, >=50%=16, <50%=4
  Companies>0: +30. Add, scale to /100
  Deduct 10pts if company industry coverage <50%
  Deduct 10pts if company size coverage <50%

D3 Marketing Hub AI (weight 1):
  Attribution >=80%=30, >=60%=22, >=40%=14, <40%=4
  Lifecycle >=85%=25, >=70%=18, >=50%=10, <50%=3
  Workflows>10:+20, >5:+12, <=5:+5. Add, scale to /100

D4 Sales Hub AI (weight 1):
  Deals>500 AND pipelines>=2: 55. Deals>100 AND pipelines>=1: 40. Else: 25
  Deduct 10pts if >20% open deals have no close date
  Deduct 10pts if >30% open deals are stale (no activity 30d+)

D5 Service Hub AI (weight 1):
  Tickets>100: 55. Tickets>0: 40. Tickets=0: 20, status=MANUAL REVIEW

D6 Workflow Governance (weight 1):
  Workflows>20: 60. >10: 50. >5: 38. <=5: 22

D7 CRM AI Activation Readiness (weight 0.5):
  Start at 80. Deductions: Companies=0:-25, Email<60%:-20, Attribution<40%:-18,
  Association<50%:-15, Lifecycle<50%:-12, Contacts<1000:-10, Workflows<=5:-8
  ICP fields (industry, country)<50% coverage: -8 each
  Floor=15, ceiling=80. CRITICAL if <=35, AT RISK if <=55

D8 Pipeline & Deal Hygiene (weight 1):
  Deals>500 AND pipelines>=2: 55. Deals>100: 42. Else: 25
  Reference stale deals and missing close dates specifically in the finding.
  Name the actual pipeline stages from the pipeline data above.

D9 Reporting & Forecasting (weight 1):
  Users>10 AND deals>100: 52. Users>0 AND deals>0: 40. Else: 25

D10 Governance & Security (weight 1):
  Users>0: 60, status=MANUAL REVIEW. Users=0: 35, status=MANUAL REVIEW

COMPOSITE = (D1*1.5 + D2*1.5 + D3 + D4 + D5 + D6 + D7*0.5 + D8 + D9 + D10) / 10.5
Round to nearest integer. TIERS: <40=Foundation Gap, 40-59=Stabilize, 60-79=Optimize, >=80=Activate

WRITING RULES:
Findings (2-4 sentences): Lead with revenue/AI consequence. Name the specific AI capability blocked and WHY. Use real numbers from the portal data above. Never start with a status word.
Recommendations (3-5 sentences): Lead with outcome unlocked or risk prevented. Strategic priority first, then operational steps. Cite benchmark naturally. Menu paths in parentheses. Never open with a command verb.
Roadmap tasks: Lead with what AI capability this unblocks, then how.
Checklist items: Lead with business risk of NOT doing this, then the action.
For D8, reference the actual pipeline stage names from the pipeline data above in your finding.
For D2, reference ICP field gaps (industry, size, country) specifically.

RESPOND WITH ONLY VALID JSON — no markdown, no backticks, no explanation before or after:
{
  "composite": 42,
  "tier": "Stabilize",
  "portalName": "${m.portalName || 'Portal ' + m.portalId}",
  "portalId": "${m.portalId}",
  "dimensions": [
    {
      "num": "01",
      "name": "Contact Data Foundation",
      "score": 28,
      "status": "CRITICAL",
      "finding": "Consequence-led finding with real numbers from the portal data above.",
      "recommendation": "Outcome-led recommendation with benchmark cited naturally."
    },
    {"num":"02","name":"Company Data and Enrichment Readiness","score":4,"status":"CRITICAL","finding":"finding","recommendation":"recommendation"},
    {"num":"03","name":"Marketing Hub AI Readiness","score":52,"status":"AT RISK","finding":"finding","recommendation":"recommendation"},
    {"num":"04","name":"Sales Hub AI Readiness","score":40,"status":"AT RISK","finding":"finding","recommendation":"recommendation"},
    {"num":"05","name":"Service Hub AI Readiness","score":20,"status":"CRITICAL","finding":"finding","recommendation":"recommendation"},
    {"num":"06","name":"Workflow and Automation Governance","score":60,"status":"AT RISK","finding":"finding","recommendation":"recommendation"},
    {"num":"07","name":"CRM AI Activation Readiness","score":15,"status":"CRITICAL","finding":"State calculated score with each deduction and each blocked AI capability named.","recommendation":"Sequence the remediation path with compounding logic."},
    {"num":"08","name":"Pipeline and Deal Data Hygiene","score":55,"status":"AT RISK","finding":"finding","recommendation":"recommendation"},
    {"num":"09","name":"Reporting and Forecasting Foundation","score":52,"status":"AT RISK","finding":"finding","recommendation":"recommendation"},
    {"num":"10","name":"Governance, Permissions and Security","score":60,"status":"MANUAL REVIEW","finding":"finding","recommendation":"recommendation"}
  ],
  "plan": {
    "p30": [
      {"text": "Outcome-led task — name the AI capability this unblocks first, then the action", "owner": "RevOps", "effort": "High"},
      {"text": "Second critical path task with outcome", "owner": "CRM Admin", "effort": "High"}
    ],
    "p60": [
      {"text": "AT RISK remediation task with outcome", "owner": "RevOps", "effort": "Medium"}
    ],
    "p90": [
      {"text": "Data Agent activation — foundation for all downstream AI per HubSpot official activation sequence", "owner": "RevOps", "effort": "Low"},
      {"text": "Smart Properties auto-fill — resolves firmographic gaps blocking Sales AI. Free with Starter+ per HubSpot official 2026", "owner": "CRM Admin", "effort": "Low"},
      {"text": "Marketing Hub AI Assistant — first AI feature to activate once data quality reaches 85%", "owner": "Marketing Ops", "effort": "Medium"},
      {"text": "Sales Prospecting Agent then Service Customer Agent — both require data foundation from prior phases. Weekly Audit Card review from day one", "owner": "RevOps", "effort": "Medium"}
    ]
  },
  "manualChecklist": [
    {"item": "Duplicate density", "action": "Business risk of duplicates for AI, then action at Contacts > Actions > Manage Duplicates. Target <2% per The Smarketers 2026.", "priority": "critical"},
    {"item": "Email bounce rate", "action": "Business risk of high bounce rate for AI outreach, then check at Marketing > Email > Deliverability. Target <2% per Simple Machines Marketing 2026.", "priority": "critical"},
    {"item": "AI data settings", "action": "Without CRM data, conversation data, and Files data enabled, AI features operate blind. Super Admin enables all three at Settings > AI and Automation per HubSpot official.", "priority": "high"},
    {"item": "Open deal close-date validity", "action": "Invalid close dates corrupt AI forecasting signals. Review a sample at Reports > Deals filtering by active stage per HubSpot pipeline guidance.", "priority": "high"},
    {"item": "Legacy lead scoring migration", "action": "Legacy Score properties sunset August 31 2025 — any workflow referencing them is silently broken. Check Marketing > Lead Scoring and audit workflow conditions per HubSpot official.", "priority": "high"},
    {"item": "Knowledge base for Customer Agent", "action": "Customer Agent quality is bounded entirely by the content it trains on. Build at Service > Knowledge Base with product docs, FAQ, troubleshooting guides. PDFs and DOCX up to 50MB per HubSpot official.", "priority": "high"},
    {"item": "Service Hub plan verification", "action": "Customer Agent requires Service Hub Professional or Enterprise — Starter only gets basic AI Copilot. Verify at Settings > Account and Billing before investing in Customer Agent configuration per HubSpot official.", "priority": "high"},
    {"item": "Marketing Hub plan verification", "action": "AI email personalisation requires Marketing Hub Professional or Enterprise. Starter cannot access these features regardless of data quality. Verify at Settings > Account and Billing per HubSpot official.", "priority": "high"},
    {"item": "AI credit pool monitoring", "action": "All AI features share one credit pool — a single bulk enrichment run can exhaust credits and disable other features without warning. Monitor weekly at Settings > Account and Billing > AI and Automation per HubSpot official.", "priority": "medium"},
    {"item": "Audit card review", "action": "Every AI action generates a timestamped Audit Card — the mechanism for catching unintended enrichments and permission misuse before they compound. Review weekly at Breeze > Dashboard per HubSpot official.", "priority": "medium"},
    {"item": "Permission model review", "action": "AI inherits the full CRM permission model — non-admin users can inadvertently trigger data enrichment at scale. Review and confirm role-based access at Settings > Users and Teams before any AI activation per HubSpot official.", "priority": "critical"},
    {"item": "GDPR consent compliance", "action": "AI-powered outreach and contact enrichment carry consent obligations under GDPR. Activating agents before consent settings are configured exposes the organisation to regulatory risk. Verify at Settings > Privacy and Consent.", "priority": "medium"}
  ]
}`
}

// ── JSON REPAIR ──────────────────────────────────────────────────────────────
// LLMs almost always produce valid JSON when told to, but the most common
// real-world failure is a literal newline/tab/CR inside a string value
// (multi-paragraph prose) which the JSON spec requires to be escaped as
// \n \t \r. This walks the string and escapes control characters that
// appear *inside* string literals only, leaving structure untouched.
function escapeControlCharsInStrings(str) {
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    if (escaped) {
      out += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      out += ch
      escaped = true
      continue
    }
    if (ch === '"') {
      inString = !inString
      out += ch
      continue
    }
    if (inString) {
      if (ch === '\n') { out += '\\n'; continue }
      if (ch === '\r') { out += '\\r'; continue }
      if (ch === '\t') { out += '\\t'; continue }
    }
    out += ch
  }
  return out
}

function stripTrailingCommas(str) {
  return str.replace(/,(\s*[}\]])/g, '$1')
}

// Sanity-check the shape Claude is instructed to return. If this throws, the
// handler returns a clear 500 instead of the frontend silently rendering an
// empty/broken report (dims.map([]) etc.).
function validateReport(report) {
  if (!report || typeof report !== 'object') {
    throw new Error('Claude response was not a JSON object')
  }
  if (typeof report.composite !== 'number') {
    throw new Error('Report is missing a numeric "composite" score')
  }
  if (!Array.isArray(report.dimensions) || report.dimensions.length === 0) {
    throw new Error('Report is missing the "dimensions" array')
  }
  if (!report.plan || typeof report.plan !== 'object') {
    throw new Error('Report is missing the "plan" object')
  }
  if (!Array.isArray(report.manualChecklist)) {
    throw new Error('Report is missing the "manualChecklist" array')
  }
  return report
}

// Try increasingly aggressive repairs until one parses cleanly.
function parseJsonLoose(jsonStr) {
  const attempts = [
    (s) => s,
    (s) => stripTrailingCommas(s),
    (s) => escapeControlCharsInStrings(s),
    (s) => stripTrailingCommas(escapeControlCharsInStrings(s)),
  ]
  let lastErr
  for (const fix of attempts) {
    try {
      return JSON.parse(fix(jsonStr))
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

// ── CALL CLAUDE ──────────────────────────────────────────────────────────────

async function callClaude(prompt) {
  const controller = new AbortController()
  // A full 10-dimension report with findings, recommendations, a 30/60/90
  // plan, and a 12-item checklist routinely takes 60-120s for Sonnet to
  // generate. 170s gives headroom under the 180s maxDuration above.
  const timeout = setTimeout(() => controller.abort(), 170000)

  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 8000,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    })
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new Error('Claude took too long to respond (>170s). Please try again — if this keeps happening, the report scope may need to be reduced.')
    }
    throw new Error(`Could not reach Anthropic API: ${e.message}`)
  } finally {
    clearTimeout(timeout)
  }

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Anthropic API error ${res.status}: ${err.substring(0, 200)}`)
  }

  const data = await res.json()

  // If Claude was cut off mid-response, the JSON will be incomplete and any
  // brace-matching below is meaningless — fail with a clear message instead
  // of a confusing parse error.
  if (data.stop_reason === 'max_tokens') {
    throw new Error('Claude response was truncated (hit max_tokens). Increase max_tokens in callClaude().')
  }

  // Extract text from response
  const text = data.content?.find(b => b.type === 'text')?.text || ''
  if (!text) throw new Error('Claude returned an empty response')

  // Strip any accidental markdown fences
  const clean = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/g, '')
    .trim()

  // Find JSON boundaries
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start === -1 || end === -1) {
    throw new Error(`Claude response did not contain JSON. Started with: ${clean.substring(0, 100)}`)
  }

  const jsonStr = clean.slice(start, end + 1)

  let parsed
  try {
    parsed = parseJsonLoose(jsonStr)
  } catch (e) {
    throw new Error(`JSON parse failed: ${e.message}. JSON started with: ${jsonStr.substring(0, 150)}`)
  }

  return validateReport(parsed)
}

// ── MAIN HANDLER ─────────────────────────────────────────────────────────────

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // ── DEMO MODE ────────────────────────────────────────────────────────────
  // Set DEMO_MODE=true in .env.local for instant local UI/PDF testing —
  // no HubSpot token, no ANTHROPIC_API_KEY, no network calls. Returns
  // realistic sample data so you can check the free view, full view, all
  // tabs, and PDF download without burning API credits or deploying.
  // NEVER set this on a deployed/production environment.
  if (process.env.DEMO_MODE === 'true') {
    const metrics = { ...DEMO_METRICS }
    const { client_name } = req.body || {}
    if (client_name && client_name.trim()) metrics.portalName = client_name.trim()
    return res.status(200).json({ metrics, report: DEMO_REPORT })
  }

  const { hubspot_token, client_name } = req.body

  if (!hubspot_token) {
    return res.status(400).json({ error: 'HubSpot token is required' })
  }

  if (!ANTHROPIC_KEY) {
    return res.status(500).json({ error: 'Anthropic API key not configured on server' })
  }

  try {
    // Step 1: Collect HubSpot metrics
    const metrics = await collectMetrics(hubspot_token)

    // Override portal name with manually entered client name if provided
    if (client_name && client_name.trim()) {
      metrics.portalName = client_name.trim()
    }

    // Log what we collected — visible in npm run dev terminal and Vercel function logs
    console.log('[audit] metrics collected:', JSON.stringify({
      portalId: metrics.portalId,
      portalName: metrics.portalName,
      totalContacts: metrics.totalContacts,
      totalCompanies: metrics.totalCompanies,
      totalDeals: metrics.totalDeals,
      totalWorkflows: metrics.totalWorkflows,
      totalUsers: metrics.totalUsers,
      totalTickets: metrics.totalTickets,
    }))

    // Verify we got at least some real data (contacts OR users OR workflows)
    // A portal can legitimately have 0 contacts if it's brand new, but
    // it will always have at least 1 user.
    if (!metrics.totalContacts && !metrics.totalDeals && !metrics.totalUsers && !metrics.totalWorkflows) {
      return res.status(400).json({
        error: 'No data returned from HubSpot. This usually means the token is missing required scopes. Check the server console for [hs] warning lines showing which endpoints returned 401/403.',
      })
    }

    // Step 2: Build prompt and call Claude
    console.log('[audit] calling Claude...')
    const prompt = buildPrompt(metrics)
    const report = await callClaude(prompt)
    console.log('[audit] Claude responded, composite score:', report?.composite)

    // Step 3: Return metrics + report as one clean object
    return res.status(200).json({
      metrics,
      report,
    })
  } catch (err) {
    // Log full error server-side (visible in terminal / Vercel function logs)
    console.error('[audit] ERROR:', err.message)
    if (err.stack) console.error(err.stack)
    // Return the message to the client so the UI can display it
    return res.status(500).json({ error: err.message })
  }
}
