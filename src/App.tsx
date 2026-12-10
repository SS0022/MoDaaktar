/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { ReactNode } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '@/src/components/templates/AppLayout';
import HomeScreen from '@/src/components/organisms/HomeScreen';
import NearByScreen from '@/src/components/organisms/NearByScreen';
import ListingScreen from '@/src/components/organisms/ListingScreen';
import ProfileScreen from '@/src/components/organisms/ProfileScreen';
import MyBookings from '@/src/components/organisms/MyBookings';
import CaregiverRegistration from '@/src/components/organisms/CaregiverRegistration';
import BeneficiaryRegistration from '@/src/components/organisms/BeneficiaryRegistration';
import AdminPanel from '@/src/components/organisms/AdminPanel';
import AdminLogin from '@/src/components/organisms/AdminLogin';
import LoginScreen from '@/src/components/organisms/LoginScreen';
import SplashScreen from '@/src/components/organisms/SplashScreen';
import BeneficiaryProfile from '@/src/components/organisms/BeneficiaryProfile';
import CaregiverProfile from '@/src/components/organisms/CaregiverProfile';
import { OrgProvider, useOrg } from '@/src/contexts/OrgContext';
import { LangProvider } from '@/src/i18n';
import BiometricGate from '@/src/components/atoms/BiometricGate';
import { useLiveLocationPrompt } from '@/src/hooks/useLiveLocationPrompt';
import PreloaderScreen from '@/src/components/atoms/Preloader';
import { NotFoundPage, ServerErrorPage } from '@/src/components/organisms/ErrorPages';

class ErrorBoundary extends React.Component<{ children: ReactNode }, { hasError: boolean; error?: Error }> {
  declare props: { children: ReactNode };
  declare state: { hasError: boolean; error?: Error };

  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Unhandled UI error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return <ServerErrorPage error={this.state.error} />;
    }
    return this.props.children;
  }
}

function RequireProfile({ role, children }: { role: 'BENEFICIARY' | 'CAREGIVER', children: ReactNode }) {
  const storageKey = role === 'BENEFICIARY' ? 'beneficiary_id' : 'caregiver_id';
  if (!localStorage.getItem(storageKey)) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

// Site-wide first-paint gate: shows the branded preloader (Org Settings →
// Pre-Loader asset) while organization settings load, on every route.
function OrgSettingsGate({ children }: { children: ReactNode }) {
  const { loading } = useOrg();
  if (loading) return <PreloaderScreen />;
  return <>{children}</>;
}

export default function App() {
  // Ask for live location on every access, before any screen mounts.
  useLiveLocationPrompt();

  return (
    <Router>
      <BiometricGate>
      <OrgProvider>
        <LangProvider>
          <OrgSettingsGate>
          <ErrorBoundary>
            <AppLayout>
              <Routes>
                <Route path="/" element={<SplashScreen />} />
                <Route path="/home" element={<HomeScreen />} />
                <Route path="/nearby" element={<NearByScreen />} />
                <Route path="/listing" element={<ListingScreen />} />
                <Route path="/listing/:categoryId" element={<ListingScreen />} />
                <Route path="/category/:categoryId" element={<ListingScreen />} />
                <Route path="/profile/:id" element={<ProfileScreen />} />
                <Route path="/my-bookings" element={<MyBookings />} />
                <Route path="/beneficiary/profile" element={<RequireProfile role="BENEFICIARY"><BeneficiaryProfile /></RequireProfile>} />
                <Route path="/caregiver/profile" element={<RequireProfile role="CAREGIVER"><CaregiverProfile /></RequireProfile>} />
                <Route path="/caregiver/join" element={<CaregiverRegistration />} />
                <Route path="/beneficiary/register" element={<BeneficiaryRegistration />} />
                <Route path="/admin" element={<AdminLogin />} />
                <Route path="/admin/verify" element={<AdminPanel />} />
                <Route path="/login" element={<LoginScreen />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppLayout>
          </ErrorBoundary>
          </OrgSettingsGate>
        </LangProvider>
      </OrgProvider>
      </BiometricGate>
    </Router>
  );
}
