require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const secret = process.env.ADMIN_SESSION_SECRET || 'mdaaktar-dev-secret-change-me';
const payload = Buffer.from(JSON.stringify({ role: 'admin', email: 'admin@modaaktar.in', exp: Date.now() + 3600000 })).toString('base64url');
const token = `${payload}.${crypto.createHmac('sha256', secret).update(payload).digest('base64url')}`;
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

(async () => {
  // 1. Guest fix: log event as logged-in beneficiary 1
  let r = await fetch('http://localhost:3000/api/caregivers/2/contact-event', { method: 'POST', headers: H, body: JSON.stringify({ event_type: 'page_view', beneficiary_id: 1 }) });
  console.log('log event:', (await r.json()).status);

  r = await fetch('http://localhost:3000/api/admin/contact-analytics', { headers: H });
  const j = await r.json();
  const ev = j.data.recent.find(e => e.event_type === 'page_view' && e.beneficiary_id === 1);
  console.log('recent event user:', ev ? `${ev.beneficiary_name} · ${ev.beneficiary_mobile}` : 'NOT FOUND');

  // 2. Cleanup: insert 3 test events, then delete only 2 of them by caregiver+range
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  for (const cg of [2, 2, 3]) {
    await fetch('http://localhost:3000/api/caregivers/' + cg + '/contact-event', { method: 'POST', headers: H, body: JSON.stringify({ event_type: 'impression' }) });
  }
  // preview: caregiver 2 only, all time
  r = await fetch('http://localhost:3000/api/admin/analytics?preview=1&caregiver_id=2', { headers: H });
  console.log('preview cg2:', (await r.json()).matched);
  // preview with bad date
  r = await fetch('http://localhost:3000/api/admin/analytics?preview=1&from=bad-date', { headers: H });
  console.log('bad date rejected:', r.status);
  // delete caregiver 2 events in a range that only covers older rows? Instead: global range = yesterday only -> should delete 0 (events are today)
  r = await fetch(`http://localhost:3000/api/admin/analytics?from=${yesterday}&to=${yesterday}`, { method: 'DELETE', headers: H });
  console.log('range-excluding-today deleted:', (await r.json()).deleted);
  // now global delete today
  r = await fetch(`http://localhost:3000/api/admin/analytics?from=${today}`, { method: 'DELETE', headers: H });
  console.log('delete today (all):', (await r.json()).deleted);
  // confirm none left
  r = await fetch('http://localhost:3000/api/admin/analytics', { headers: H });
  const j2 = await r.json();
  console.log('remaining events:', j2.data.summary.total_events);
  process.exit(0);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
