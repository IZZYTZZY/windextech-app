// pages/index.js
import { useState, useRef } from 'react'
import Head from 'next/head'

// ── HELPERS ──────────────────────────────────────────────────────────────────

function scoreColor(s) {
  if (s >= 80) return '#00C6A2'
  if (s >= 60) return '#00C6A2'
  if (s >= 40) return '#F0A23D'
  return '#F0594A'
}

function tierInfo(s) {
  if (s >= 80) return { label: 'ACTIVATE', cls: 'activate', desc: 'Strong data foundation. AI tools across Sales, Marketing, and Service Hub will produce reliable outputs.' }
  if (s >= 60) return { label: 'OPTIMIZE', cls: 'optimize', desc: 'Good foundation with correctable gaps. Close before activating AI personalisation and agents.' }
  if (s >= 40) return { label: 'STABILIZE', cls: 'stabilize', desc: 'Critical data gaps exist. AI tools will amplify these issues at machine speed — remediate first.' }
  return { label: 'FOUNDATION GAP', cls: 'foundation', desc: 'Fundamental data quality issues must be resolved. AI operating on this data will produce unreliable outputs.' }
}

function statusCls(s) {
  if (!s) return 'manual'
  const u = s.toUpperCase()
  if (u.includes('CRITICAL')) return 'critical'
  if (u.includes('RISK')) return 'risk'
  if (u.includes('TRACK')) return 'ontrack'
  return 'manual'
}

function pct(total, missing) {
  if (!total) return '—'
  return Math.round(((total - missing) / total) * 100) + '%'
}

// ── PDF GENERATION ───────────────────────────────────────────────────────────

async function generatePDF(report, metrics) {
  // Dynamic import so jsPDF only loads when needed
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const W = 210, H = 297, ML = 14, MR = 14, TW = W - ML - MR

  const C = {
    bg: [11, 22, 40], navy: [20, 34, 64], card: [15, 30, 56],
    blue: [0, 198, 162], white: [255, 255, 255], off: [228, 232, 237],
    muted: [145, 150, 158], red: [240, 89, 74], amber: [240, 162, 61],
    green: [0, 198, 162], dim: [58, 70, 95],
  }

  const composite = report.composite || 0
  const dims = report.dimensions || []
  const plan = report.plan || { p30: [], p60: [], p90: [] }
  const checklist = report.manualChecklist || []

  const t = tierInfo(composite)
  const tc = t.label === 'ACTIVATE' ? C.green : t.label === 'OPTIMIZE' ? C.blue : t.label === 'STABILIZE' ? C.amber : C.red

  function rgb(a) { doc.setTextColor(a[0], a[1], a[2]) }
  function fill(a) { doc.setFillColor(a[0], a[1], a[2]) }
  function draw(a) { doc.setDrawColor(a[0], a[1], a[2]) }
  function safe(text, x, y, opts) {
    if (!text || (Array.isArray(text) && text.length === 0)) return
    try { doc.text(Array.isArray(text) ? text : String(text), x, y, opts || {}) } catch (e) { }
  }
  function wrap(text, x, y, maxW, size, lh, color) {
    if (!text) return y
    doc.setFontSize(size || 8.5)
    rgb(color || C.off)
    const lines = doc.splitTextToSize(String(text), maxW)
    safe(lines, x, y)
    return y + lines.length * (lh || 4.8)
  }

  function newPage(isFirst) {
    if (!isFirst) doc.addPage()
    fill(C.bg); doc.rect(0, 0, W, H, 'F')
    if (!isFirst) {
      fill(C.navy); doc.rect(0, 0, W, 11, 'F')
      doc.setFontSize(7); doc.setFont('helvetica', 'bold'); rgb(C.white)
      safe('WINDEXTECH', ML, 7.5)
      doc.setFont('helvetica', 'normal'); rgb(C.muted)
      safe('CRM AI READINESS AUDIT', ML + 24, 7.5)
      rgb(C.dim); safe('windextech.co.uk', W - MR, 7.5, { align: 'right' })
      fill(C.navy); doc.rect(0, H - 9, W, 9, 'F')
    }
    return isFirst ? 0 : 17
  }

  function chk(y, need) {
    if (y + need > H - 14) return newPage(false)
    return y
  }

  function secHead(y, n, title) {
    y = chk(y, 14)
    doc.setFontSize(7); doc.setFont('helvetica', 'bold'); rgb(C.blue)
    safe(n + ' · ' + title.toUpperCase(), ML, y)
    fill(C.dim); doc.rect(ML, y + 2, TW, 0.3, 'F')
    return y + 10
  }

  function scoreCol(s) {
    if (s >= 80) return C.green
    if (s >= 60) return C.blue
    if (s >= 40) return C.amber
    return C.red
  }

  function stCol(s) {
    const u = (s || '').toUpperCase()
    if (u.includes('CRITICAL')) return C.red
    if (u.includes('RISK')) return C.amber
    if (u.includes('TRACK')) return C.green
    return C.muted
  }

  // COVER PAGE
  newPage(true)
  fill(C.blue); doc.rect(0, 0, 3, H, 'F')
  fill(C.navy); doc.rect(3, 0, W - 3, 20, 'F')
  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); rgb(C.white)
  safe('WINDEXTECH', 10, 12)
  doc.setFontSize(7); doc.setFont('helvetica', 'normal'); rgb(C.blue)
  safe('C R M  ·  A I  ·  C O N S U L T I N G', 10, 18)
  fill(C.dim); doc.rect(3, 20, W - 3, 0.4, 'F')
  doc.setFontSize(7); rgb(C.muted)
  safe('P O R T A L  D I A G N O S T I C  R E P O R T', 10, 34)
  doc.setFontSize(34); doc.setFont('helvetica', 'bold'); rgb(C.white); safe('CRM AI', 10, 54)
  rgb(C.blue); safe('Readiness', 10, 68)
  rgb(C.white); doc.setFontSize(26); safe('Audit', 10, 80)
  fill(C.dim); doc.rect(10, 85, 60, 0.4, 'F')
  fill(C.card); doc.roundedRect(10, 92, W - 20, 38, 2, 2, 'F')
  fill(C.blue); doc.rect(10, 92, 3, 38, 'F')
  const rows = [
    ['COMPANY', metrics.portalName || ('Portal ' + (metrics.portalId || '—'))],
    ['PORTAL ID', String(metrics.portalId || '—')],
    ['AUDITED', new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
    ['PREPARED BY', 'WindexTech Consulting'],
  ]
  rows.forEach(([lbl, val], i) => {
    const dy = 101 + i * 8
    doc.setFontSize(6); doc.setFont('helvetica', 'bold'); rgb(C.blue); safe(lbl, 18, dy)
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); rgb(C.off); safe(val, 65, dy)
  })
  doc.setFontSize(7); doc.setFont('helvetica', 'bold'); rgb(C.muted); safe('COMPOSITE READINESS SCORE', 10, 145)
  doc.setFontSize(64); doc.setFont('helvetica', 'bold'); rgb(tc); safe(String(composite), 10, 170)
  doc.setFontSize(14); rgb(C.muted); safe('/ 100', 10 + 46, 170)
  fill(tc); doc.roundedRect(10, 175, 62, 9, 2, 2, 'F')
  doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); rgb(C.bg); safe(t.label, 41, 181, { align: 'center' })
  doc.setFontSize(8.5); doc.setFont('helvetica', 'italic'); rgb(C.off)
  const dl = doc.splitTextToSize(t.desc, W - 20); safe(dl, 10, 191)
  const crits = dims.filter(d => d.status === 'CRITICAL').length
  const risks = dims.filter(d => d.status === 'AT RISK').length
  const oks = dims.filter(d => d.status === 'ON TRACK').length
  ;[[crits, 'CRITICAL', C.red], [risks, 'AT RISK', C.amber], [oks, 'ON TRACK', C.green]].forEach(([n, lbl, c], i) => {
    const cx = 10 + i * 62
    fill(C.card); doc.roundedRect(cx, 205, 58, 20, 2, 2, 'F')
    fill(c); doc.rect(cx, 205, 3, 20, 'F')
    doc.setFontSize(22); doc.setFont('helvetica', 'bold'); rgb(c); safe(String(n), cx + 31, 218, { align: 'center' })
    doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); rgb(C.muted); safe(lbl, cx + 31, 222, { align: 'center' })
  })
  fill(C.navy); doc.rect(0, H - 9, W, 9, 'F')
  doc.setFontSize(6.5); rgb(C.dim); safe('windextech.co.uk  ·  kauser@windextech.co.uk', W / 2, H - 4, { align: 'center' })

  // EXEC SUMMARY
  let y = newPage(false)
  y = secHead(y, '01', 'Executive Summary')
  fill(C.card); draw(C.blue); doc.setLineWidth(0.3); doc.roundedRect(ML, y, TW, 20, 2, 2, 'FD')
  fill(C.blue); doc.rect(ML, y, 2.5, 20, 'F')
  doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); rgb(C.blue); safe('GOVERNING THESIS', ML + 5, y + 7)
  doc.setFontSize(8.5); doc.setFont('helvetica', 'italic'); rgb(C.off)
  const th = doc.splitTextToSize('AI does not remediate underlying CRM problems. It amplifies them. Every AI feature you activate inherits the quality of the data and governance beneath it.', TW - 10)
  safe(th, ML + 5, y + 13); y += 26
  const narr = {
    'ACTIVATE': 'This portal has a strong data foundation and is positioned to activate AI features across Sales, Marketing, and Service Hub.',
    'OPTIMIZE': 'This portal has a workable foundation with correctable gaps. A focused remediation sprint of 30-60 days will move this portal into the Activate tier.',
    'STABILIZE': 'This portal has foundational data gaps that will be amplified by AI activation. A sequenced remediation programme will correct the foundation and enable deliberate AI activation.',
    'FOUNDATION GAP': 'Critical failures in data quality make AI activation a liability at this stage. Every issue identified is correctable with focused effort.',
  }
  y = wrap('This portal scored ' + composite + ' / 100, placing it in the ' + t.label + ' tier. ' + (narr[t.label] || ''), ML, y, TW, 8.5, 5, C.off)
  y += 8

  // SCORE OVERVIEW
  y = chk(y, 20); y = secHead(y, '02', 'Score Overview')
  fill(C.card); doc.rect(ML, y, TW, 8, 'F')
  doc.setFontSize(7); doc.setFont('helvetica', 'bold'); rgb(C.blue)
  safe('#', ML + 2, y + 5.5); safe('DIMENSION', ML + 10, y + 5.5)
  safe('SCORE', ML + TW - 50, y + 5.5); safe('STATUS', ML + TW - 26, y + 5.5); y += 8
  dims.forEach((d, i) => {
    y = chk(y, 9)
    fill(i % 2 === 0 ? C.card : [20, 32, 56]); doc.rect(ML, y, TW, 8.5, 'F')
    const sc = scoreCol(d.score || 0)
    doc.setFontSize(7); doc.setFont('helvetica', 'normal'); rgb(C.muted); safe(d.num, ML + 2, y + 6)
    doc.setFont('helvetica', 'bold'); rgb(C.off); safe(d.name, ML + 10, y + 6)
    fill([30, 48, 80]); doc.rect(ML + TW - 56, y + 3, 22, 3, 'F')
    fill(sc); doc.rect(ML + TW - 56, y + 3, Math.max(1, ((d.score || 0) / 100) * 22), 3, 'F')
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); rgb(sc); safe(String(d.score || 0), ML + TW - 31, y + 6.5, { align: 'right' })
    fill(stCol(d.status)); doc.roundedRect(ML + TW - 29, y + 1.5, 28, 5.5, 1, 1, 'F')
    doc.setFontSize(6); doc.setFont('helvetica', 'bold'); rgb(C.bg); safe((d.status || '').toUpperCase(), ML + TW - 15, y + 5.5, { align: 'center' })
    y += 8.5
  })
  y = chk(y, 10); fill(C.navy); doc.rect(ML, y, TW, 10, 'F')
  fill(tc); doc.rect(ML, y, 3, 10, 'F')
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); rgb(C.white); safe('COMPOSITE SCORE', ML + 6, y + 7)
  rgb(tc); doc.setFontSize(11); safe(composite + ' / 100', ML + TW - 31, y + 7, { align: 'right' })
  fill(tc); doc.roundedRect(ML + TW - 29, y + 2, 28, 6, 1, 1, 'F')
  doc.setFontSize(6.5); rgb(C.bg); safe(t.label, ML + TW - 15, y + 6, { align: 'center' }); y += 16

  // DIMENSION DETAILS
  y = secHead(y, '03', 'Dimension Detail')
  dims.forEach(d => {
    const sc = scoreCol(d.score || 0)
    y = chk(y, 28)
    fill(C.navy); doc.rect(ML, y, TW, 12, 'F')
    fill(sc); doc.rect(ML, y, 3.5, 12, 'F')
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); rgb(C.muted); safe('D' + d.num, ML + 6, y + 8.5)
    doc.setFontSize(10); rgb(C.white); safe(d.name, ML + 17, y + 8.5)
    doc.setFontSize(14); rgb(sc); safe(String(d.score || 0), W - MR - 22, y + 9, { align: 'right' })
    doc.setFontSize(7); rgb(C.muted); safe('/100', W - MR - 8, y + 9, { align: 'right' })
    fill(stCol(d.status)); doc.roundedRect(W - MR - 62, y + 3.5, 32, 6, 1.5, 1.5, 'F')
    doc.setFontSize(6); doc.setFont('helvetica', 'bold'); rgb(C.bg); safe((d.status || '').toUpperCase(), W - MR - 46, y + 7.5, { align: 'center' })
    y += 15
    if (d.finding) {
      y = chk(y, 8); doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); rgb(C.blue); safe('FINDING', ML + 2, y); y += 4.5
      y = wrap(d.finding, ML + 2, y, TW - 4, 8.5, 5, C.off); y += 4
    }
    if (d.recommendation) {
      doc.setFontSize(8.5)
      const rl = doc.splitTextToSize(d.recommendation, TW - 14)
      const rh = rl.length * 5 + 14
      y = chk(y, rh)
      fill(C.card); draw(C.dim); doc.setLineWidth(0.3); doc.roundedRect(ML, y, TW, rh, 2, 2, 'FD')
      fill(C.blue); doc.rect(ML, y, 2.5, rh, 'F')
      doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); rgb(C.blue); safe('RECOMMENDATION', ML + 6, y + 7)
      doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); rgb(C.off); safe(rl, ML + 6, y + 13)
      y += rh + 8
    }
    y += 4
  })

  // CRITICAL FINDINGS
  y = chk(y, 30); y = secHead(y, '04', 'Critical Findings')
  const critsArr = dims.filter(d => d.status === 'CRITICAL')
  if (!critsArr.length) {
    doc.setFontSize(9); rgb(C.green); safe('No critical findings.', ML, y); y += 12
  } else {
    critsArr.forEach((d, i) => {
      doc.setFontSize(8.5)
      const fl = doc.splitTextToSize(d.finding || '', TW - 22)
      const rl = d.recommendation ? doc.splitTextToSize(d.recommendation, TW - 22) : []
      const bh = 14 + fl.length * 5 + (rl.length ? rl.length * 5 + 8 : 0)
      y = chk(y, bh + 6)
      fill(C.card); draw(C.red); doc.setLineWidth(0.3); doc.roundedRect(ML, y, TW, bh, 2, 2, 'FD')
      fill(C.red); doc.rect(ML, y, 3.5, bh, 'F')
      fill(C.red); doc.circle(ML + 10, y + 8, 5, 'F')
      doc.setFontSize(9); doc.setFont('helvetica', 'bold'); rgb(C.white); safe(String(i + 1), ML + 10, y + 10.5, { align: 'center' })
      doc.setFontSize(10); rgb(C.red); safe(d.name, ML + 19, y + 9)
      doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); rgb(C.off); safe(fl, ML + 19, y + 16)
      if (rl.length) { doc.setFontSize(8.5); rgb(C.blue); doc.setFont('helvetica', 'italic'); safe(rl, ML + 19, y + 16 + fl.length * 5 + 6) }
      y += bh + 8
    })
  }

  // ROADMAP
  y = chk(y, 40); y = secHead(y, '05', 'Priority Remediation Roadmap')
  ;[
    { key: 'p30', label: 'PHASE 1 · DAYS 1-30', title: 'Stabilise the Foundation', c: C.red },
    { key: 'p60', label: 'PHASE 2 · DAYS 30-60', title: 'Govern and Document', c: C.amber },
    { key: 'p90', label: 'PHASE 3 · DAYS 60-90', title: 'Activate AI Deliberately', c: C.green },
  ].forEach(ph => {
    const tasks = plan[ph.key] || []
    y = chk(y, 16)
    fill(ph.c); doc.roundedRect(ML, y, TW, 9, 1.5, 1.5, 'F')
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); rgb(C.bg)
    safe(ph.label + '  ·  ' + ph.title, ML + 5, y + 6.5); y += 13
    tasks.forEach(task => {
      doc.setFontSize(8.5)
      const tl = doc.splitTextToSize(task.text || '', TW - 16)
      const th = tl.length * 5 + (task.owner ? 11 : 8)
      y = chk(y, th)
      fill(ph.c); doc.circle(ML + 4.5, y + 4, 2, 'F')
      doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); rgb(C.off); safe(tl, ML + 10, y + 5.5)
      if (task.owner) { doc.setFontSize(6.5); rgb(C.muted); safe(task.owner + '  ·  ' + (task.effort || 'Medium') + ' effort', ML + 10, y + 5.5 + tl.length * 5) }
      y += th + 2
    })
    y += 5
  })

  // CHECKLIST
  y = chk(y, 30); y = secHead(y, '06', 'Manual Review Checklist')
  doc.setFontSize(8); rgb(C.muted); safe('Items requiring manual review inside HubSpot — cannot be measured via API.', ML, y); y += 9
  checklist.forEach((item, i) => {
    doc.setFontSize(8.5)
    const tl = doc.splitTextToSize(item.item || '', TW - 20)
    doc.setFontSize(7.5)
    const al = doc.splitTextToSize(item.action || '', TW - 20)
    const ih = tl.length * 5 + al.length * 4.5 + 10
    y = chk(y, ih)
    if (i % 2 === 0) { fill(C.card); doc.rect(ML, y - 1, TW, ih, 'F') }
    const pc = item.priority === 'critical' ? C.red : item.priority === 'high' ? C.amber : C.blue
    fill(pc); doc.circle(ML + 4, y + 5, 3, 'F')
    doc.setFontSize(7); doc.setFont('helvetica', 'bold'); rgb(C.bg); safe(String(i + 1).padStart(2, '0'), ML + 4, y + 6.5, { align: 'center' })
    doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); rgb(C.off); safe(tl, ML + 11, y + 6)
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); rgb(C.muted); safe(al, ML + 11, y + 6 + tl.length * 5 + 1)
    y += ih + 2
  })

  // METHODOLOGY & ABOUT
  y = chk(y, 50); y = secHead(y, '07', 'Methodology')
  ;[
    { t: '10 dimensions, verified benchmarks.', d: 'Each metric is measured against a benchmark sourced from HubSpot official documentation, Simple Machines Marketing 2026, The Smarketers 2026, or BakedWith 2026.' },
    { t: 'Weighted composite score.', d: 'Foundational dimensions (Contact Data, Company Data) carry 1.5x weight because every downstream AI capability inherits their integrity.' },
    { t: 'Four readiness tiers.', d: 'Foundation Gap (0-39), Stabilize (40-59), Optimize (60-79), Activate (80-100). Each tier has a defined remediation profile and engagement path.' },
    { t: 'Audit, not activation.', d: 'This report measures AI readiness, not AI capability. The question it answers: can the data and governance beneath your AI features support reliable outputs?' },
  ].forEach(mp => {
    doc.setFontSize(8)
    const dl = doc.splitTextToSize(mp.d, TW - 8)
    const mh = dl.length * 4.8 + 13
    y = chk(y, mh)
    fill(C.blue); doc.rect(ML, y, 2.5, mh - 2, 'F')
    doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); rgb(C.off); safe(mp.t, ML + 6, y + 6)
    doc.setFont('helvetica', 'normal'); rgb(C.muted); doc.setFontSize(8); safe(dl, ML + 6, y + 12)
    y += mh + 3
  })
  y += 4; y = chk(y, 28)
  fill(C.card); draw(C.dim); doc.setLineWidth(0.3); doc.roundedRect(ML, y, TW, 26, 2, 2, 'FD')
  fill(C.blue); doc.rect(ML, y, 3, 26, 'F')
  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); rgb(C.white); safe('WindexTech Consulting', ML + 7, y + 10)
  doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); rgb(C.muted); safe('CRM and AI Automation Consultancy  ·  UK-based, global clients', ML + 7, y + 16)
  doc.setFontSize(8); rgb(C.blue); safe('windextech.co.uk  ·  kauser@windextech.co.uk', ML + 7, y + 22)

  // Page numbers
  const total = doc.internal.getNumberOfPages()
  for (let p = 2; p <= total; p++) {
    doc.setPage(p)
    doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); rgb(C.dim)
    doc.text('Page ' + p + ' of ' + total, W - MR, H - 4, { align: 'right' })
  }

  doc.save(`WindexTech_AI_Audit_${metrics.portalId || 'report'}_${new Date().toISOString().slice(0, 10)}.pdf`)
}

// ── COMPONENTS ───────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 90 }) {
  const col = scoreColor(score)
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', border: `3px solid ${col}`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      <span style={{ fontSize: size * 0.35, fontWeight: 700, color: col, lineHeight: 1 }}>{score}</span>
      <span style={{ fontSize: 11, color: 'var(--muted)' }}>/100</span>
    </div>
  )
}

function TierPill({ score }) {
  const t = tierInfo(score)
  const colors = { activate: '#00C6A2', optimize: '#00C6A2', stabilize: '#F0A23D', foundation: '#F0594A' }
  const col = colors[t.cls]
  return (
    <span style={{
      display: 'inline-block', padding: '4px 14px', borderRadius: 20,
      fontSize: 11, fontWeight: 700, fontFamily: 'monospace',
      background: col + '22', color: col, border: `1px solid ${col}44`,
    }}>{t.label}</span>
  )
}

function StatusPill({ status }) {
  const cls = statusCls(status)
  const map = { critical: '#F0594A', risk: '#F0A23D', ontrack: '#00C6A2', manual: '#91969E' }
  const col = map[cls] || '#91969E'
  return (
    <span style={{
      padding: '2px 10px', borderRadius: 20, fontSize: 10, fontWeight: 700,
      fontFamily: 'monospace', whiteSpace: 'nowrap',
      background: col + '22', color: col,
    }}>{status}</span>
  )
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────

export default function Home() {
  const [view, setView] = useState('input') // input | running | free | full
  const [clientName, setClientName] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [logs, setLogs] = useState([])
  const [report, setReport] = useState(null)
  const [metrics, setMetrics] = useState(null)
  const [activeTab, setActiveTab] = useState('scores')
  const [pdfLoading, setPdfLoading] = useState(false)
  const stepTimer = useRef(null)

  const STEPS = [
    'Connecting to HubSpot portal…', 'Pulling contact records…', 'Checking email completeness…',
    'Checking phone and job title data…', 'Checking source attribution…', 'Scanning stale records…',
    'Analysing deals and pipelines…', 'Auditing object architecture…', 'Scanning workflows…',
    'Checking user permissions…', 'Scanning ticket history…', 'Analysing AI readiness across 10 dimensions…',
    'Building findings and remediation plan…',
  ]

  function addLog(msg, type) {
    setLogs(prev => [...prev, { msg, type, id: Date.now() + Math.random() }])
  }

  function tickSteps(idx) {
    if (idx < STEPS.length) {
      addLog(STEPS[idx], 'run')
      stepTimer.current = setTimeout(() => tickSteps(idx + 1), Math.random() * 2200 + 1600)
    }
  }

  async function startAudit() {
    if (!token.trim()) { setError('Please enter your HubSpot Private App token.'); return }
    setError('')
    setView('running')
    setLogs([])
    tickSteps(0)

    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hubspot_token: token.trim(), client_name: clientName.trim() }),
      })

      clearTimeout(stepTimer.current)

      const data = await res.json()

      if (!res.ok) {
        setLogs(prev => prev.map(l => ({ ...l, type: 'err' })))
        addLog('Error: ' + (data.error || 'Unknown error'), 'err')
        setTimeout(() => setView('input'), 2000)
        return
      }

      setReport(data.report)
      setMetrics(data.metrics)
      setLogs(prev => prev.map(l => ({ ...l, type: 'ok' })))
      addLog('Report ready.', 'ok')
      const skipGate = process.env.NEXT_PUBLIC_SKIP_GATE === 'true'
      setTimeout(() => { setView(skipGate ? 'full' : 'free'); window.scrollTo({ top: 0, behavior: 'smooth' }) }, 600)
    } catch (err) {
      clearTimeout(stepTimer.current)
      setLogs(prev => prev.map(l => ({ ...l, type: 'err' })))
      addLog('Failed: ' + err.message, 'err')
      setTimeout(() => setView('input'), 2000)
    }
  }

  function reset() {
    setView('input'); setReport(null); setMetrics(null); setLogs([])
    setToken(''); setActiveTab('scores')
  }

  async function handleDownloadPDF() {
    if (!report || !metrics) return
    setPdfLoading(true)
    try { await generatePDF(report, metrics) } catch (e) { alert('PDF error: ' + e.message) }
    setPdfLoading(false)
  }

  const dims = report?.dimensions || []
  const composite = report?.composite || 0
  const t = tierInfo(composite)
  const total = metrics?.totalContacts || 0

  // ── RENDER ─────────────────────────────────────────────────────────────────

  return (
    <>
      <Head>
        <title>HubSpot AI Readiness Audit — WindexTech</title>
        <meta name="description" content="Get your HubSpot CRM AI readiness score in 60 seconds. 10 dimensions. Verified benchmarks. Instant findings and 30/60/90 day plan." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <style>{`
        *{box-sizing:border-box;margin:0;padding:0}
        :root{
          --bg:#0B1628;--surface:#0F1E38;--surface2:#142240;
          --border:#212B3B;--border2:#151F31;
          --text:#FFFFFF;--muted:#91969E;
          --accent:#00C6A2;--accent2:#00A688;
          --green:#00C6A2;--amber:#F0A23D;--red:#F0594A;
        }
        body{background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;min-height:100vh}
        header{border-bottom:1px solid var(--border2);padding:14px 28px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;background:var(--bg);z-index:50}
        .logo{font-size:13px;font-weight:700;letter-spacing:.08em}
        .logo span{color:var(--accent)}
        .badge{font-size:11px;font-family:monospace;padding:3px 10px;border-radius:20px;border:1px solid var(--border);color:var(--muted)}
        main{max-width:900px;margin:0 auto;padding:40px 20px 80px}
        .hero{margin-bottom:32px}
        .hero h1{font-size:26px;font-weight:700;line-height:1.3;margin-bottom:8px}
        .hero h1 span{color:var(--accent)}
        .hero p{color:#AAADB4;font-size:14px;max-width:540px;line-height:1.6;margin-bottom:14px}
        .trust-bar{display:flex;gap:18px;flex-wrap:wrap;margin-bottom:0}
        .trust-item{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px}
        .trust-dot{width:5px;height:5px;border-radius:50%;background:var(--accent)}
        .card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:22px;margin-bottom:12px}
        .field{margin-bottom:14px}
        .field label{display:block;font-size:11px;font-weight:700;margin-bottom:6px;color:#FFF;letter-spacing:.06em;text-transform:uppercase}
        .field input{width:100%;background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:11px 14px;font-family:monospace;font-size:13px;color:var(--text);outline:none}
        .field input:focus{border-color:var(--accent)}
        .field input::placeholder{color:#6D737E}
        .hint{background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 16px;font-size:12px;color:#AAADB4;line-height:1.75;margin-bottom:16px}
        .hint strong{color:#FFF}
        .scope-btn{background:rgba(116,200,225,.15);border:1px solid rgba(116,200,225,.4);color:var(--accent);padding:6px 14px;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;margin-top:8px}
        .btn{width:100%;padding:13px;border:none;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer}
        .btn:disabled{opacity:.35;cursor:not-allowed}
        .btn-primary{background:var(--accent);color:#142240}
        .btn-ghost{background:transparent;border:1px solid var(--border);color:var(--muted);margin-top:8px;width:auto;padding:9px 18px}
        .err{background:rgba(248,81,73,.1);border:1px solid rgba(248,81,73,.3);border-radius:8px;padding:10px 14px;font-size:13px;color:var(--red);margin-top:10px}
        .log-line{font-family:monospace;font-size:12px;padding:5px 0;color:var(--muted);display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--border2)}
        .log-line:last-child{border-bottom:none}
        .log-ok{color:var(--green)}
        .log-err{color:var(--red)}
        .dot-spin{width:8px;height:8px;border-radius:50%;border:2px solid var(--border);border-top-color:var(--accent);animation:spin .7s linear infinite;flex-shrink:0}
        .dot-ok{width:8px;height:8px;border-radius:50%;background:var(--green);flex-shrink:0}
        .dot-err{width:8px;height:8px;border-radius:50%;background:var(--red);flex-shrink:0}
        @keyframes spin{to{transform:rotate(360deg)}}
        .summary-3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px}
        .sum-card{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px;text-align:center}
        .sum-num{font-size:26px;font-weight:700;font-family:monospace;line-height:1.1}
        .sum-lbl{font-size:11px;color:var(--muted);margin-top:3px}
        .metrics-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px}
        .metric-card{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:12px 14px}
        .metric-val{font-size:19px;font-weight:700;font-family:monospace;line-height:1.2}
        .metric-lbl{font-size:11px;color:var(--muted);margin-top:3px}
        .tabs{display:flex;border-bottom:1px solid var(--border2);margin-bottom:16px;overflow-x:auto}
        .tab{padding:9px 16px;font-size:13px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--muted);background:none;border-left:none;border-right:none;border-top:none;font-family:inherit;font-weight:500;white-space:nowrap}
        .tab.active{color:var(--text);border-bottom-color:var(--accent);font-weight:700}
        .dim-row{padding:11px 0;border-bottom:1px solid var(--border2);display:grid;grid-template-columns:24px 1fr 140px 90px 70px;gap:10px;align-items:center}
        .dim-row:last-child{border-bottom:none}
        .dim-num{font-family:monospace;font-size:11px;color:var(--muted)}
        .dim-bar-bg{height:5px;background:var(--border);border-radius:3px}
        .dim-bar-fill{height:100%;border-radius:3px}
        .dim-score{font-family:monospace;font-size:14px;font-weight:700;text-align:right}
        .spill{font-size:12px;color:var(--muted);padding:6px 0 6px 34px;line-height:1.5;overflow-wrap:break-word}
        .finding-block{border-left:2px solid var(--border);padding:10px 0 10px 16px;margin-bottom:14px;overflow-wrap:break-word}
        .finding-title{font-size:14px;font-weight:600;margin-bottom:5px}
        .finding-body{font-size:13px;color:var(--muted);line-height:1.65}
        .rec{font-size:13px;color:var(--accent);margin-top:7px;line-height:1.55}
        .plan-phase{border:1px solid var(--border);border-radius:10px;padding:16px;margin-bottom:12px}
        .phase-hdr{display:flex;align-items:flex-start;gap:12px;margin-bottom:14px}
        .phase-badge{padding:4px 12px;border-radius:20px;font-size:11px;font-weight:700;font-family:monospace;flex-shrink:0;margin-top:2px}
        .ph30{background:rgba(248,81,73,.12);color:var(--red)}
        .ph60{background:rgba(210,153,34,.12);color:var(--amber)}
        .ph90{background:rgba(63,185,80,.12);color:var(--green)}
        .phase-title{font-size:15px;font-weight:700}
        .task-item{display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--border2);align-items:flex-start}
        .task-item:last-child{border-bottom:none}
        .task-dot{width:7px;height:7px;border-radius:50%;margin-top:6px;flex-shrink:0}
        .task-text{font-size:13px;line-height:1.5;flex:1}
        .task-meta{font-size:11px;color:var(--muted);margin-top:4px;display:flex;gap:8px}
        .effort{padding:1px 7px;border-radius:4px;font-size:10px;font-family:monospace;font-weight:600}
        .e-high{background:rgba(248,81,73,.1);color:var(--red)}
        .e-medium{background:rgba(210,153,34,.1);color:var(--amber)}
        .e-low{background:rgba(63,185,80,.1);color:var(--green)}
        .checklist-item{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--border2);align-items:flex-start}
        .checklist-item:last-child{border-bottom:none}
        .cl-num{font-size:12px;font-family:monospace;color:var(--muted);flex-shrink:0;margin-top:1px;width:20px}
        .cl-content{flex:1;overflow-wrap:break-word}
        .cl-title{font-size:13px;font-weight:600;margin-bottom:4px}
        .cl-action{font-size:12px;color:var(--muted);line-height:1.55}
        .upsell{background:rgba(116,200,225,.05);border:1px solid rgba(116,200,225,.2);border-radius:12px;padding:26px;margin-bottom:12px;text-align:center}
        .upsell h3{font-size:18px;font-weight:700;margin-bottom:8px}
        .upsell p{font-size:13px;color:var(--muted);margin-bottom:18px;line-height:1.6;max-width:460px;margin-left:auto;margin-right:auto}
        .price-row{display:flex;align-items:baseline;justify-content:center;gap:8px;margin-bottom:6px}
        .price-big{font-size:40px;font-weight:700;color:var(--accent)}
        .price-orig{font-size:16px;color:var(--muted);text-decoration:line-through}
        .feature-list{display:flex;flex-direction:column;gap:6px;margin-bottom:22px;text-align:left;max-width:340px;margin-left:auto;margin-right:auto}
        .feature-item{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
        .feature-item span{color:var(--accent)}
        .btn-unlock{background:linear-gradient(135deg,#00C6A2,#00A688);color:#142240;padding:13px;font-size:15px;border-radius:10px;border:none;cursor:pointer;width:100%;font-weight:700}
        .locked{position:relative;margin-bottom:12px}
        .locked-overlay{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;background:rgba(13,17,23,.85);backdrop-filter:blur(8px);padding:28px;text-align:center}
        .locked-content{filter:blur(4px);pointer-events:none;user-select:none}
        .success-bar{background:rgba(63,185,80,.08);border:1px solid rgba(63,185,80,.3);border-radius:10px;padding:12px 18px;font-size:13px;color:var(--green);margin-bottom:12px;display:flex;align-items:center;gap:10px}
        .pdf-btn{display:flex;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--accent);color:var(--accent);padding:10px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit}
        .pdf-btn:disabled{opacity:.4;cursor:not-allowed}
        .cta-box{background:rgba(116,200,225,.05);border:1px solid rgba(116,200,225,.2);border-radius:12px;padding:24px;margin-bottom:12px}
        .cta-box h3{font-size:17px;font-weight:700;margin-bottom:6px}
        .cta-box p{font-size:13px;color:var(--muted);margin-bottom:18px;line-height:1.6}
        .cta-btns{display:flex;gap:10px;flex-wrap:wrap}
        .cta-btn-primary{padding:11px 22px;background:var(--accent);color:#142240;border-radius:8px;font-weight:700;font-size:14px;text-decoration:none;display:inline-block}
        .cta-btn-ghost{padding:11px 22px;border:1px solid var(--border);color:var(--muted);border-radius:8px;font-size:14px;text-decoration:none;display:inline-block}
        .powered{text-align:center;font-size:12px;color:var(--muted);margin-top:48px;padding-top:20px;border-top:1px solid var(--border2)}
        .powered a{color:var(--accent);text-decoration:none}
        .modal-overlay{display:none;position:fixed;inset:0;z-index:100;align-items:center;justify-content:center;background:rgba(0,0,0,.75);padding:20px}
        .modal-overlay.open{display:flex}
        .modal-box{background:#0F1E38;border:1px solid #212B3B;border-radius:14px;padding:26px;max-width:540px;width:100%;max-height:85vh;overflow-y:auto}
        .scope-row{display:flex;align-items:flex-start;gap:12px;padding:8px 12px;background:#0B1628;border-radius:6px;border:1px solid #151F31;margin-bottom:6px}
        .scope-code{font-size:11px;color:var(--accent);background:rgba(116,200,225,.1);padding:2px 7px;border-radius:4px;white-space:nowrap;font-family:monospace}
        .scope-grp{font-size:11px;font-weight:700;color:var(--accent);letter-spacing:.06em;text-transform:uppercase;margin:10px 0 4px}
        @media(max-width:600px){
          .dim-row{grid-template-columns:20px 1fr 60px 70px;}.dim-bar-bg{display:none}
          .summary-3{grid-template-columns:1fr 1fr 1fr}
        }
      `}</style>

      {/* HEADER */}
      <header>
        <span className="logo">WINDEXTECH <span>·</span> AI AUDIT</span>
        <span className="badge">10 dimensions · Sales · Marketing · Service</span>
      </header>

      <main>

        {/* INPUT VIEW */}
        {view === 'input' && (
          <>
            <div className="hero">
              <h1>Is your HubSpot portal<br /><span>ready for AI?</span></h1>
              <p>AI tools are only as good as the CRM data beneath them. We audit your HubSpot portal across 10 dimensions and tell you exactly what needs fixing before you activate AI.</p>
              <div className="trust-bar">
                {['Free score in 60 seconds', 'No HubSpot login required', 'Token never stored', 'HubSpot-verified recommendations'].map(t => (
                  <div key={t} className="trust-item"><div className="trust-dot" />{t}</div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="hint">
                <strong>How to get your token:</strong> HubSpot → Settings → Integrations → Private Apps → Create app → copy token<br />
                <button className="scope-btn" onClick={() => document.getElementById('scopeModal').classList.add('open')}>View all required scopes →</button>
              </div>

              <div className="field">
                <label>Client / Company Name <span style={{ color: 'var(--muted)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional — appears on report cover)</span></label>
                <input type="text" placeholder="e.g. Acme Corp" value={clientName} onChange={e => setClientName(e.target.value)} />
              </div>
              <div className="field">
                <label>HubSpot Private App Token</label>
                <input type="password" placeholder="pat-eu1-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={token} onChange={e => setToken(e.target.value)} />
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>Your token is sent securely to our server, used to run the audit, and is never stored or logged.</p>
              <button className="btn btn-primary" onClick={startAudit}>Get my free AI readiness score →</button>
              {error && <div className="err">{error}</div>}
            </div>
          </>
        )}

        {/* RUNNING VIEW */}
        {view === 'running' && (
          <div className="card">
            <p style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Scanning your portal…</p>
            {logs.map(l => (
              <div key={l.id} className={'log-line ' + (l.type === 'ok' ? 'log-ok' : l.type === 'err' ? 'log-err' : '')}>
                <div className={l.type === 'ok' ? 'dot-ok' : l.type === 'err' ? 'dot-err' : 'dot-spin'} />
                {l.msg}
              </div>
            ))}
          </div>
        )}

        {/* FREE VIEW */}
        {view === 'free' && report && metrics && (
          <>
            <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{metrics.portalName || ('Portal ' + metrics.portalId)}</h2>
                <p style={{ fontSize: 13, color: 'var(--muted)' }}>Portal ID: {metrics.portalId} · Audited {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                <div style={{ marginTop: 10 }}><TierPill score={composite} /></div>
                <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8, maxWidth: 380, lineHeight: 1.5 }}>{t.desc}</p>
              </div>
              <ScoreRing score={composite} />
            </div>

            <div className="summary-3">
              {[
                { n: dims.filter(d => d.status === 'CRITICAL').length, l: 'Critical findings', c: 'var(--red)' },
                { n: dims.filter(d => d.status === 'AT RISK').length, l: 'At risk', c: 'var(--amber)' },
                { n: dims.filter(d => d.status === 'ON TRACK').length, l: 'On track', c: 'var(--green)' },
              ].map(s => (
                <div key={s.l} className="sum-card">
                  <div className="sum-num" style={{ color: s.c }}>{s.n}</div>
                  <div className="sum-lbl">{s.l}</div>
                </div>
              ))}
            </div>

            <div className="metrics-grid">
              {[
                { v: (metrics.totalContacts || 0).toLocaleString(), l: 'Total contacts' },
                { v: (metrics.totalDeals || 0).toLocaleString(), l: 'Total deals' },
                { v: (metrics.totalCompanies || 0).toLocaleString(), l: 'Companies' },
                { v: total > 0 ? pct(total, metrics.missingEmail) : '—', l: 'Email completeness' },
                { v: total > 0 ? pct(total, metrics.contactsMissingCompany) : '—', l: 'Company association' },
                { v: total > 0 ? pct(total, metrics.noSourceAttribution) : '—', l: 'Attribution coverage' },
                { v: (metrics.totalWorkflows || 0).toString(), l: 'Workflows' },
                { v: (metrics.totalUsers || 0).toString(), l: 'Total users' },
                { v: (metrics.totalTickets || 0).toString(), l: 'Tickets (Service)' },
              ].map(m => (
                <div key={m.l} className="metric-card">
                  <div className="metric-val">{m.v}</div>
                  <div className="metric-lbl">{m.l}</div>
                </div>
              ))}
            </div>

            {/* Top finding teaser */}
            {(() => {
              const topCrit = dims.find(d => d.status === 'CRITICAL')
              if (!topCrit) return null
              return (
                <div style={{ background: 'rgba(248,81,73,.06)', border: '1px solid rgba(248,81,73,.2)', borderRadius: 10, padding: '14px 18px', marginBottom: 12, fontSize: 13 }}>
                  <span style={{ color: 'var(--red)', fontWeight: 700 }}>Top finding: </span>
                  <span style={{ color: 'var(--muted)' }}>{topCrit.finding?.substring(0, 180)}{topCrit.finding?.length > 180 ? '…' : ''}</span>
                </div>
              )
            })()}

            {/* Upsell */}
            <div className="upsell">
              <h3>Unlock your full AI readiness report</h3>
              <p>Your score tells you where you stand. The full report tells you exactly what is blocking AI across all 10 dimensions — with HubSpot-verified fixes and a 30/60/90 day plan.</p>
              <div className="price-row"><span className="price-big">£149</span><span className="price-orig">£497</span></div>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 18 }}>One-time · Instant delivery · PDF included</p>
              <div className="feature-list">
                {['Full 10-dimension breakdown with scores', 'HubSpot-verified fix for every critical finding', '30/60/90 day remediation plan with task owners', '12-item manual review checklist with menu paths', 'Downloadable professional PDF report'].map(f => (
                  <div key={f} className="feature-item"><span>✓</span>{f}</div>
                ))}
              </div>
              <button className="btn-unlock" onClick={() => { setView('full'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Unlock full report — £149 →</button>
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 10 }}>Or <a href="https://bookings.cloud.microsoft/bookwithme/user/28ae8cc6134d4f28996542321834fd8a@windextech.co.uk?anonymous&ismsaljsauthenabled&ep=bwmEmailSignature" style={{ color: 'var(--accent)' }}>book a free 30-min call</a> to discuss your results</p>
            </div>

            {/* Locked preview */}
            <div className="locked">
              <div className="locked-overlay">
                <div style={{ fontSize: 28, marginBottom: 10 }}>🔒</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Full report locked</div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 18, maxWidth: 360, lineHeight: 1.6 }}>Unlock all 10 dimension scores, findings, recommendations, and your 30/60/90 day plan.</div>
                <button className="btn-unlock" style={{ maxWidth: 260 }} onClick={() => { setView('full'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Unlock full report →</button>
              </div>
              <div className="locked-content card">
                <div className="tabs">
                  {['Dimension scores', 'Findings', '30/60/90 plan', 'Manual checklist'].map(t => (
                    <button key={t} className={'tab' + (t === 'Dimension scores' ? ' active' : '')}>{t}</button>
                  ))}
                </div>
                {dims.slice(0, 4).map((d, i) => (
                  <div key={i} className="dim-row">
                    <span className="dim-num">{d.num}</span>
                    <span>{d.name}</span>
                    <div className="dim-bar-bg"><div className="dim-bar-fill" style={{ width: (d.score || 0) + '%', background: scoreColor(d.score) }} /></div>
                    <span className="dim-score" style={{ color: scoreColor(d.score) }}>{d.score}</span>
                    <StatusPill status={d.status} />
                  </div>
                ))}
              </div>
            </div>

            <button className="btn btn-ghost" onClick={reset}>← Run another audit</button>
          </>
        )}

        {/* FULL REPORT VIEW */}
        {view === 'full' && report && metrics && (
          <>
            <div className="success-bar">✓ Full report unlocked</div>

            <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{metrics.portalName || ('Portal ' + metrics.portalId)}</h2>
                <p style={{ fontSize: 13, color: 'var(--muted)' }}>Portal ID: {metrics.portalId} · Audited {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                <div style={{ marginTop: 10 }}><TierPill score={composite} /></div>
                <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8, maxWidth: 380, lineHeight: 1.5 }}>{t.desc}</p>
              </div>
              <ScoreRing score={composite} />
            </div>

            <div className="summary-3">
              {[
                { n: dims.filter(d => d.status === 'CRITICAL').length, l: 'Critical findings', c: 'var(--red)' },
                { n: dims.filter(d => d.status === 'AT RISK').length, l: 'At risk', c: 'var(--amber)' },
                { n: dims.filter(d => d.status === 'ON TRACK').length, l: 'On track', c: 'var(--green)' },
              ].map(s => (
                <div key={s.l} className="sum-card">
                  <div className="sum-num" style={{ color: s.c }}>{s.n}</div>
                  <div className="sum-lbl">{s.l}</div>
                </div>
              ))}
            </div>

            <div className="metrics-grid">
              {[
                { v: (metrics.totalContacts || 0).toLocaleString(), l: 'Total contacts' },
                { v: (metrics.totalDeals || 0).toLocaleString(), l: 'Total deals' },
                { v: (metrics.totalCompanies || 0).toLocaleString(), l: 'Companies' },
                { v: total > 0 ? pct(total, metrics.missingEmail) : '—', l: 'Email completeness' },
                { v: total > 0 ? pct(total, metrics.contactsMissingCompany) : '—', l: 'Company association' },
                { v: total > 0 ? pct(total, metrics.noSourceAttribution) : '—', l: 'Attribution coverage' },
                { v: (metrics.totalWorkflows || 0).toString(), l: 'Workflows' },
                { v: (metrics.totalUsers || 0).toString(), l: 'Total users' },
                { v: (metrics.totalTickets || 0).toString(), l: 'Tickets (Service)' },
              ].map(m => (
                <div key={m.l} className="metric-card">
                  <div className="metric-val">{m.v}</div>
                  <div className="metric-lbl">{m.l}</div>
                </div>
              ))}
            </div>

            <div className="card">
              <div className="tabs">
                {[['scores', 'Dimension scores'], ['findings', 'Findings & recommendations'], ['plan', '30/60/90 day plan'], ['manual', 'Manual checklist']].map(([id, label]) => (
                  <button key={id} className={'tab' + (activeTab === id ? ' active' : '')} onClick={() => setActiveTab(id)}>{label}</button>
                ))}
              </div>

              {/* SCORES TAB */}
              {activeTab === 'scores' && (
                <div>
                  {dims.map((d, i) => (
                    <div key={i}>
                      <div className="dim-row">
                        <span className="dim-num">{d.num}</span>
                        <span style={{ fontWeight: 500 }}>{d.name}</span>
                        <div className="dim-bar-bg"><div className="dim-bar-fill" style={{ width: (d.score || 0) + '%', background: scoreColor(d.score) }} /></div>
                        <span className="dim-score" style={{ color: scoreColor(d.score) }}>{d.score}</span>
                        <StatusPill status={d.status} />
                      </div>
                      {d.finding && <div className="spill">{d.finding}</div>}
                    </div>
                  ))}
                </div>
              )}

              {/* FINDINGS TAB */}
              {activeTab === 'findings' && (
                <div style={{ overflow: 'wrap' }}>
                  {dims.map((d, i) => {
                    const cls = statusCls(d.status)
                    const borderCols = { critical: 'var(--red)', risk: 'var(--amber)', ontrack: 'var(--green)', manual: 'var(--border)' }
                    return (
                      <div key={i} className={'finding-block ' + cls} style={{ borderLeftColor: borderCols[cls] }}>
                        <div className="finding-title">{d.num} · {d.name}</div>
                        <div className="finding-body">{d.finding}</div>
                        {d.recommendation && <div className="rec">→ {d.recommendation}</div>}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* PLAN TAB */}
              {activeTab === 'plan' && (
                <div>
                  {[
                    { key: 'p30', label: 'DAYS 1–30', title: 'Stabilise the Foundation', cls: 'ph30', dotCls: 'critical' },
                    { key: 'p60', label: 'DAYS 30–60', title: 'Govern and Document', cls: 'ph60', dotCls: 'risk' },
                    { key: 'p90', label: 'DAYS 60–90', title: 'Activate AI Deliberately', cls: 'ph90', dotCls: 'action' },
                  ].map(ph => (
                    <div key={ph.key} className="plan-phase">
                      <div className="phase-hdr">
                        <span className={'phase-badge ' + ph.cls}>{ph.label}</span>
                        <div>
                          <div className="phase-title">{ph.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{(report.plan?.[ph.key] || []).length} task{(report.plan?.[ph.key] || []).length !== 1 ? 's' : ''}</div>
                        </div>
                      </div>
                      {(report.plan?.[ph.key] || []).map((task, i) => (
                        <div key={i} className="task-item">
                          <div className={'task-dot ' + ph.dotCls} />
                          <div>
                            <div className="task-text">{task.text}</div>
                            <div className="task-meta">
                              <span>{task.owner || 'RevOps'}</span>
                              <span className={'effort e-' + (task.effort || 'medium').toLowerCase()}>{task.effort || 'Medium'} effort</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                  <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: 16, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>CURRENT STATE</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: scoreColor(composite) }}>{composite} · {t.label}</div>
                    </div>
                    <div style={{ fontSize: 20, color: 'var(--accent)' }}>→</div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>TARGET AFTER ROADMAP</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--green)' }}>78+ · OPTIMIZE</div>
                    </div>
                  </div>
                </div>
              )}

              {/* MANUAL CHECKLIST TAB */}
              {activeTab === 'manual' && (
                <div>
                  <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16, lineHeight: 1.6 }}>These items require manual review inside HubSpot and cannot be measured via API.</p>
                  {(report.manualChecklist || []).map((item, i) => {
                    const pc = item.priority === 'critical' ? 'var(--red)' : item.priority === 'high' ? 'var(--amber)' : 'var(--accent)'
                    return (
                      <div key={i} className="checklist-item">
                        <div className="cl-num" style={{ color: pc }}>{'0' + (i + 1)}</div>
                        <div className="cl-content">
                          <div className="cl-title">{item.item}</div>
                          <div className="cl-action">{item.action}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
              <button className="pdf-btn" onClick={handleDownloadPDF} disabled={pdfLoading}>
                {pdfLoading ? 'Generating…' : '↓ Download PDF Report'}
              </button>
            </div>

            <div className="cta-box">
              <h3>Need help implementing these fixes?</h3>
              <p>WindexTech offers done-with-you remediation engagements. Most portals move from Stabilize to Optimize within 60 days.</p>
              <div className="cta-btns">
                <a href="https://bookings.cloud.microsoft/bookwithme/user/28ae8cc6134d4f28996542321834fd8a@windextech.co.uk?anonymous&ismsaljsauthenabled&ep=bwmEmailSignature" target="_blank" rel="noreferrer" className="cta-btn-primary">Book a meeting →</a>
                <a href="https://windextech.co.uk" target="_blank" rel="noreferrer" className="cta-btn-ghost">Learn more</a>
              </div>
            </div>

            <button className="btn btn-ghost" onClick={reset}>← Run another audit</button>
          </>
        )}

        <div className="powered">
          Built by <a href="https://windextech.co.uk" target="_blank" rel="noreferrer">WindexTech Consulting</a> · <a href="https://bookings.cloud.microsoft/bookwithme/user/28ae8cc6134d4f28996542321834fd8a@windextech.co.uk?anonymous&ismsaljsauthenabled&ep=bwmEmailSignature" target="_blank" rel="noreferrer">Book a meeting</a>
        </div>
      </main>

      {/* SCOPE MODAL */}
      <div className="modal-overlay" id="scopeModal" onClick={e => { if (e.target.id === 'scopeModal') e.target.classList.remove('open') }}>
        <div className="modal-box">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>Required Private App Scopes</h3>
            <button style={{ background: 'transparent', border: 'none', color: '#91969E', fontSize: 22, cursor: 'pointer' }} onClick={() => document.getElementById('scopeModal').classList.remove('open')}>×</button>
          </div>
          <div style={{ background: '#142240', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: '#91969E', lineHeight: 1.65 }}>
            <strong style={{ color: '#FFF' }}>In HubSpot:</strong> Settings → Integrations → Private Apps → Create/Edit app → Scopes tab
          </div>
          {[
            { grp: 'CRM Objects', items: [['crm.objects.contacts.read', 'Contact counts, completeness, lifecycle, attribution'], ['crm.objects.companies.read', 'Company record count — required for Breeze Intelligence'], ['crm.objects.deals.read', 'Deal count, pipeline data'], ['crm.objects.lists.read', 'Contact list count'], ['tickets', 'Service Hub ticket count']] },
            { grp: 'Schemas', items: [['crm.schemas.read', 'Contact property count'], ['crm.schemas.custom.read', 'Custom object utilisation']] },
            { grp: 'Automation & Users', items: [['automation', 'Workflow count'], ['settings.users.read', 'User count and permissions'], ['sales-email.read', 'Sequence count']] },
          ].map(g => (
            <div key={g.grp}>
              <div className="scope-grp">{g.grp}</div>
              {g.items.map(([code, desc]) => (
                <div key={code} className="scope-row">
                  <span className="scope-code">{code}</span>
                  <span style={{ fontSize: 12, color: '#91969E' }}>{desc}</span>
                </div>
              ))}
            </div>
          ))}
          <button onClick={() => document.getElementById('scopeModal').classList.remove('open')} style={{ width: '100%', marginTop: 16, padding: 11, background: 'var(--accent)', color: '#142240', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Got it — close</button>
        </div>
      </div>
    </>
  )
}
