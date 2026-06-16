// pages/api/debug.js
// Temporary debug route — call this to see exactly what HubSpot returns
// for each API call. Remove before going live with clients.
// Usage: POST /api/debug with body { "hubspot_token": "pat-..." }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  const { hubspot_token } = req.body || {}
  if (!hubspot_token) return res.status(400).json({ error: 'hubspot_token required' })

  async function hs(path, method = 'GET', body = null) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      const res = await fetch(`https://api.hubapi.com${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${hubspot_token}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : null,
        signal: controller.signal,
      })
      const text = await res.text()
      let json
      try { json = JSON.parse(text) } catch { json = text }
      return { status: res.status, ok: res.ok, data: json }
    } catch (e) {
      return { status: 0, ok: false, error: e.message }
    } finally {
      clearTimeout(timeout)
    }
  }

  const results = {}

  results.accountInfo        = await hs('/account-info/v3/details')
  results.totalContacts      = await hs('/crm/v3/objects/contacts/search', 'POST', { filterGroups: [], limit: 1 })
  results.totalCompanies     = await hs('/crm/v3/objects/companies/search', 'POST', { filterGroups: [], limit: 1 })
  results.totalDeals         = await hs('/crm/v3/objects/deals/search', 'POST', { filterGroups: [], limit: 1 })
  results.totalTickets       = await hs('/crm/v3/objects/tickets/search', 'POST', { filterGroups: [], limit: 1 })
  results.pipelines          = await hs('/crm/v3/pipelines/deals')
  results.workflowsV3        = await hs('/automation/v3/workflows')
  results.workflowsV4        = await hs('/automation/v4/flows?limit=1')
  results.users              = await hs('/settings/v3/users/?limit=5')
  results.missingEmail       = await hs('/crm/v3/objects/contacts/search', 'POST', {
    filterGroups: [{ filters: [{ propertyName: 'email', operator: 'NOT_HAS_PROPERTY' }] }], limit: 1,
  })
  results.missingAttribution = await hs('/crm/v3/objects/contacts/search', 'POST', {
    filterGroups: [{ filters: [{ propertyName: 'hs_analytics_source', operator: 'NOT_HAS_PROPERTY' }] }], limit: 1,
  })

  // Summary of just the key counts
  const summary = {
    portalId:       results.accountInfo?.data?.portalId,
    portalName:     results.accountInfo?.data?.companyName,
    totalContacts:  results.totalContacts?.data?.total,
    totalCompanies: results.totalCompanies?.data?.total,
    totalDeals:     results.totalDeals?.data?.total,
    totalTickets:   results.totalTickets?.data?.total,
    pipelineCount:  results.pipelines?.data?.results?.length,
    workflowsV3:    results.workflowsV3?.data?.workflows?.length ?? results.workflowsV3?.status,
    workflowsV4:    results.workflowsV4?.data?.total ?? results.workflowsV4?.status,
    users:          results.users?.data?.results?.length ?? results.users?.status,
    missingEmail:   results.missingEmail?.data?.total,
  }

  return res.status(200).json({ summary, rawResponses: results })
}
