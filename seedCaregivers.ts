import http from 'http';

const BASE_URL = 'http://localhost:3000/api';

async function fetchAPI(path: string, options?: any) {
  const url = new URL(BASE_URL + path);
  const reqOptions = {
    hostname: url.hostname,
    port: url.port,
    path: url.pathname + url.search,
    method: options?.method || 'GET',
    headers: {
      ...options?.headers,
    }
  };

  if (options?.body) {
    reqOptions.headers['Content-Type'] = 'application/json';
    reqOptions.headers['Content-Length'] = Buffer.byteLength(options.body);
  }

  return new Promise((resolve, reject) => {
    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { resolve(data); }
      });
    });
    req.on('error', reject);
    if (options?.body) req.write(options.body);
    req.end();
  });
}

async function run() {
  console.log("Fetching caregiver types...");
  const typesRes: any = await fetchAPI('/caregiver-types');
  const types = typesRes.data;

  const hospitalType = types.find((t: any) => t.name.includes('Hospital'))?.id;
  const diagType = types.find((t: any) => t.name.includes('Diagnostic'))?.id;
  const ambulanceType = types.find((t: any) => t.name.includes('Ambulance'))?.id;
  const mortuaryType = types.find((t: any) => t.name.includes('Mortuary'))?.id;
  const drugStoreType = types.find((t: any) => t.name.includes('Drug'))?.id;
  const individualType = types.find((t: any) => t.name.includes('Individual'))?.id;

  console.log("Fetching salutations...");
  const salutationsRes: any = await fetchAPI('/salutations');
  const salId = salutationsRes.data?.[0]?.id || 1;

  console.log("Fetching existing caregivers...");
  const caregiversRes: any = await fetchAPI('/caregivers');
  if (caregiversRes.data) {
    console.log(`Found ${caregiversRes.data.length} caregivers. Truncating...`);
    for (const c of caregiversRes.data) {
      await fetchAPI(`/caregivers/${c.id}`, { method: 'DELETE' });
    }
    console.log("Truncation complete.");
  }

  const realisticCaregivers = [
    {
      mobile: '9988776655',
      caregiver_type_id: hospitalType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Apollo',
        last_name: 'Hospitals',
        email: 'info.bbsr@apollohospitals.com',
        whatsapp: '9988776655',
        business_name: 'Apollo Hospitals, Bhubaneswar',
        gst_number: '21AABCA1234D1Z5',
        registration_number: 'MKT/BBS/090/2010',
        registering_authority: 'CDMO Khordha',
        national_accreditation: 'NABH Accredited',
        banner_photo: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=1200&q=80',
        profile_photo: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=500&q=80',
        address: 'Plot No. 251, Sainik School Rd, Unit 15',
        pincode: '751005',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
        time_slots: [{day: 'Monday', slots: ['00:00-23:59']}],
        is_24_7: 1,
        address: 'Plot No. 251, Sainik School Rd',
        pincode: '751005',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      }]
    },
    {
      mobile: '8899776655',
      caregiver_type_id: hospitalType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'KIMS',
        last_name: 'Hospital',
        email: 'helpdesk@kims.ac.in',
        whatsapp: '8899776655',
        business_name: 'KIMS Hospital',
        gst_number: '21AABCK1234D1Z5',
        registration_number: 'KIMS/BBS/080/2005',
        registering_authority: 'CDMO Khordha',
        national_accreditation: 'NABH Accredited',
        banner_photo: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?w=1200&q=80',
        address: 'Patia',
        pincode: '751024',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
        time_slots: [{day: 'Monday', slots: ['00:00-23:59']}],
        is_24_7: 1,
        address: 'Patia',
        pincode: '751024',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      }]
    },
    {
      mobile: '9439999999',
      caregiver_type_id: hospitalType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'SCB',
        last_name: 'Medical College',
        email: 'scbsuperintendent@yahoo.com',
        whatsapp: '9439999999',
        business_name: 'SCB Medical College & Hospital',
        registration_number: 'GOVT/SCB/001',
        registering_authority: 'Govt of Odisha',
        banner_photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/SCB_Medical_College_and_Hospital%2C_Cuttack.jpg/1200px-SCB_Medical_College_and_Hospital%2C_Cuttack.jpg',
        address: 'Manglabag',
        pincode: '753007',
        city: 'Cuttack',
        district: 'Cuttack',
        state: 'Odisha'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
        time_slots: [{day: 'Monday', slots: ['00:00-23:59']}],
        is_24_7: 1,
        address: 'Manglabag',
        pincode: '753007',
        city: 'Cuttack',
        district: 'Cuttack',
        state: 'Odisha'
      }]
    },
    {
      mobile: '9937123456',
      caregiver_type_id: diagType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Nidan',
        last_name: 'Diagnostic',
        email: 'nidan@gmail.com',
        business_name: 'Nidan Diagnostic Center',
        registration_number: 'NID/BBS/112',
        registering_authority: 'CDMO Khordha',
        banner_photo: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1200&q=80',
        address: 'Bapuji Nagar',
        pincode: '751009',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday',
        time_slots: [{day: 'Monday', slots: ['08:00-20:00']}],
        is_24_7: 0,
        address: 'Bapuji Nagar',
        pincode: '751009',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      }]
    },
    {
      mobile: '8888888888',
      caregiver_type_id: ambulanceType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Sum',
        last_name: 'Ambulance',
        email: 'ambulance@sumhospital.com',
        business_name: 'Sum Hospital Ambulance Services',
        banner_photo: 'https://images.unsplash.com/photo-1587556942436-1e6d8a39a738?w=1200&q=80',
        address: 'Kalinga Nagar',
        pincode: '751003',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      },
      vehicles: [
        { registration_number: 'OD-02-AB-1234', contact_number: '9876543210', city: 'Bhubaneswar', type: 'Advanced Life Support', model: 'Force Traveller' },
        { registration_number: 'OD-02-CD-5678', contact_number: '9876543210', city: 'Bhubaneswar', type: 'Basic Life Support', model: 'Maruti Omni' }
      ]
    },
    {
      mobile: '7766554433',
      caregiver_type_id: drugStoreType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Apollo',
        last_name: 'Pharmacy',
        email: 'cutack.pharmacy@apollo.com',
        business_name: 'Apollo Pharmacy Cuttack',
        registration_number: 'PH-CTK-001',
        registering_authority: 'Drug Controller',
        banner_photo: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=1200&q=80',
        address: 'Buxi Bazar',
        pincode: '753001',
        city: 'Cuttack',
        district: 'Cuttack',
        state: 'Odisha'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
        time_slots: [{day: 'Monday', slots: ['08:00-22:00']}],
        is_24_7: 0,
        address: 'Buxi Bazar',
        pincode: '753001',
        city: 'Cuttack',
        district: 'Cuttack',
        state: 'Odisha'
      }]
    },
    {
      mobile: '6677889900',
      caregiver_type_id: individualType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Ramesh',
        last_name: 'Sahoo',
        email: 'ramesh.nurse@gmail.com',
        business_name: 'Ramesh Nursing Care',
        profile_photo: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=500&q=80',
        address: 'Saheed Nagar',
        pincode: '751007',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha',
        gender: 'Male',
        experience_years: '5+ years'
      },
      availability: [{
        weekdays: 'Monday,Tuesday,Wednesday,Thursday,Friday',
        time_slots: [{day: 'Monday', slots: ['09:00-18:00']}],
        is_24_7: 0,
        address: 'Saheed Nagar',
        pincode: '751007',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      }]
    },
    {
      mobile: '7777777777',
      caregiver_type_id: mortuaryType,
      is_active: 1,
      profile: {
        salutation_id: salId,
        first_name: 'Swarga',
        last_name: 'Rath',
        email: 'swargarath@gmail.com',
        business_name: 'Swarga Rath Mortuary Services',
        banner_photo: 'https://images.unsplash.com/photo-1544253335-e115faaa22c0?w=1200&q=80',
        address: 'Satya Nagar',
        pincode: '751007',
        city: 'Bhubaneswar',
        district: 'Khordha',
        state: 'Odisha'
      },
      vehicles: [
        { registration_number: 'OD-02-ZZ-9999', contact_number: '7777777777', city: 'Bhubaneswar', type: 'Mortuary Van', model: 'Tata Winger' }
      ]
    }
  ];

  console.log("Creating realistic caregivers...");
  for (const caregiver of realisticCaregivers) {
    if (!caregiver.caregiver_type_id) continue;
    const res: any = await fetchAPI('/caregivers', {
      method: 'POST',
      body: JSON.stringify(caregiver)
    });
    console.log(`Created: ${caregiver.profile.business_name} -> ID: ${res?.id || res?.message}`);
    
    // Verify it
    if (res?.id) {
       await fetchAPI(`/caregivers/${res.id}/verify`, { method: 'PUT', body: JSON.stringify({ is_verified: 1 }) });
    }
  }

  console.log("Done.");
}

run();
