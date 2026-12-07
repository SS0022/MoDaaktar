import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';

interface OrgSettings {
  org_name: string;
  address: string;
  support_number: string;
  email: string;
  website: string;
  admin_logo: string;
  login_logo: string;
  login_logo_or?: string;
  mobile_logo: string;
  mobile_logo_or?: string;
  splash_asset: string;
  test_mode: number;
  enable_smart_ai: number;
  brand_color: string;
  accent_color: string;
  success_color: string;
  error_color: string;
  warning_color: string;
  info_color: string;
  heading_text_color: string;
  body_text_color: string;
  heading_font: string;
  body_font: string;
  preloader_icon: string;
}

interface OrgContextType {
  settings: OrgSettings | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
}

const OrgContext = createContext<OrgContextType | undefined>(undefined);

export function OrgProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  const fetchSettings = async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const res = await fetch('/api/org-settings');
      const data = await res.json();
      if (requestId !== requestIdRef.current) return; // a newer fetch superseded this one
      if (data.status === 'success') {
        setSettings(data.data);
        setError('');
      } else {
        setError('Failed to load organization settings.');
      }
    } catch (err) {
      console.error('Failed to fetch org settings:', err);
      if (requestId !== requestIdRef.current) return;
      setError('Failed to load organization settings.');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    const headingFont = settings?.heading_font || 'Ubuntu';
    const bodyFont = settings?.body_font || 'Inter';
    document.documentElement.style.setProperty('--font-heading', `"${headingFont}", ui-sans-serif, system-ui, sans-serif`);
    document.documentElement.style.setProperty('--font-sans', `"${bodyFont}", ui-sans-serif, system-ui, sans-serif`);
  }, [settings?.heading_font, settings?.body_font]);

  return (
    <OrgContext.Provider value={{ settings, loading, error, refresh: fetchSettings }}>
      {children}
    </OrgContext.Provider>
  );
}

export function useOrg() {
  const context = useContext(OrgContext);
  if (context === undefined) {
    throw new Error('useOrg must be used within an OrgProvider');
  }
  return context;
}
