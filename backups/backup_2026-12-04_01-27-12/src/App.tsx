/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import AppLayout from '@/src/components/templates/AppLayout';
import HomeScreen from '@/src/components/organisms/HomeScreen';
import NearByScreen from '@/src/components/organisms/NearByScreen';
import ListingScreen from '@/src/components/organisms/ListingScreen';
import ProfileScreen from '@/src/components/organisms/ProfileScreen';
import CaregiverOnboarding from '@/src/components/organisms/CaregiverOnboarding';
import AdminPanel from '@/src/components/organisms/AdminPanel';
import AdminLogin from '@/src/components/organisms/AdminLogin';
import LoginScreen from '@/src/components/organisms/LoginScreen';
import SplashScreen from '@/src/components/organisms/SplashScreen';
import BeneficiaryProfile from '@/src/components/organisms/BeneficiaryProfile';
import CaregiverProfile from '@/src/components/organisms/CaregiverProfile';
import { OrgProvider } from '@/src/contexts/OrgContext';

export default function App() {
  return (
    <Router>
      <OrgProvider>
        <AppLayout>
          <Routes>
            <Route path="/" element={<SplashScreen />} />
          <Route path="/home" element={<HomeScreen />} />
          <Route path="/nearby" element={<NearByScreen />} />
          <Route path="/listing" element={<ListingScreen />} />
          <Route path="/category/:categoryId" element={<ListingScreen />} />
          <Route path="/profile/:id" element={<ProfileScreen />} />
          <Route path="/beneficiary/profile" element={<BeneficiaryProfile />} />
          <Route path="/caregiver/profile" element={<CaregiverProfile />} />
          <Route path="/caregiver/join" element={<CaregiverOnboarding />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/verify" element={<AdminPanel />} />
          <Route path="/login" element={<LoginScreen />} />
        </Routes>
        </AppLayout>
      </OrgProvider>
    </Router>
  );
}
