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
import { Button } from '@/src/components/atoms/Components';
import PreloaderScreen from '@/src/components/atoms/Preloader';

class ErrorBoundary extends React.Component<{ children: ReactNode }, { hasError: boolean }> {
  declare props: { children: ReactNode };
  declare state: { hasError: boolean };

  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Unhandled UI error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-5 p-8 text-center">
          <div className="w-16 h-16 bg-emergency/10 rounded-2xl flex items-center justify-center">
            <span className="text-2xl">⚠️</span>
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-slate-900">Something went wrong</h1>
            <p className="text-xs text-slate-500 mt-1">An unexpected error occurred. Please try reloading the page.</p>
          </div>
          <Button onClick={() => window.location.reload()} className="h-11 px-6 rounded-xl text-xs font-bold">
            Reload
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-5xl font-black text-slate-200 tracking-tighter">404</p>
      <h1 className="font-heading text-xl font-bold text-slate-900">Page not found</h1>
      <p className="text-xs text-slate-500">The page you are looking for doesn't exist or was moved.</p>
      <Button onClick={() => (window.location.href = '/home')} className="h-11 px-6 rounded-xl text-xs font-bold">
        Go to Home
      </Button>
    </div>
  );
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
  return (
    <Router>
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
                <Route path="*" element={<NotFound />} />
              </Routes>
            </AppLayout>
          </ErrorBoundary>
          </OrgSettingsGate>
        </LangProvider>
      </OrgProvider>
    </Router>
  );
}
