const http = require('http');

const endpoints = [
  '/api/health',
  '/api/db-test',
  '/api/admin/dashboard-stats',
  '/api/notifications',
  '/api/admin/notifications',
  '/api/diagnostic-services',
  '/api/specialities',
  '/api/beneficiaries',
  '/api/hospital-facilities',
  '/api/associatable-doctors',
  '/api/caregivers',
  '/api/cities',
  '/api/org-settings',
  '/api/smtp-settings',
  '/api/admin/network-stats',
  '/api/backups',
  '/api/salutations',
  '/api/blood-groups',
  '/api/caregiver-types',
  '/api/qualifications',
  '/api/diagnostic-types',
  '/api/speciality-types'
];

async function test() {
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(`http://localhost:3000${endpoint}`);
      const text = await res.text();
      if (!res.ok || text.includes('"error"')) {
        console.error(`Failed ${endpoint}: ${res.status} ${text.substring(0, 100)}`);
      } else {
        console.log(`Success ${endpoint}`);
      }
    } catch(e) {
      console.error(`Error requesting ${endpoint}`, e.message);
    }
  }
}

test();
