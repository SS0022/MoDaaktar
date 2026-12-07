/**
 * OrgSettingsManager — org settings tabs: identity, branding/theme with live preview, AI & developer.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { useOrg } from '@/src/contexts/OrgContext';
import { SmartAIAssistant } from '@/src/components/molecules/SmartAIAssistant';
import { Building2, Eye, EyeOff, FileText, Plus, RotateCcw, Save, Sparkles, Trash2, Upload, X } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

function OrgSettingsManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const { refresh: refreshOrgSettings } = useOrg();
  const [data, setData] = useState<any>({
    org_name: 'Mo Daaktar',
    address: '',
    support_number: '',
    email: '',
    website: '',
    admin_logo: '',
    login_logo: '',
    login_logo_or: '',
    mobile_logo: '',
    mobile_logo_or: '',
    splash_asset: '',
    test_mode: 0,
    enable_smart_ai: 0,
    gemini_api_keys: '[]',
    ...DEFAULT_THEME_COLORS,
    preloader_icon: ''
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'identity' | 'branding' | 'developer'>('identity');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<number, boolean>>({});
  const [removedKeyBackup, setRemovedKeyBackup] = useState<{ index: number; item: any } | null>(null);
  const [assetDimensions, setAssetDimensions] = useState<Record<string, { width: number; height: number } | null>>({});

  useEffect(() => {
    fetch('/api/org-settings')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success' && json.data.id) {
          const hydrated = { ...json.data };
          (Object.keys(DEFAULT_THEME_COLORS) as (keyof typeof DEFAULT_THEME_COLORS)[]).forEach((key) => {
            if (!hydrated[key]) hydrated[key] = DEFAULT_THEME_COLORS[key];
          });
          setData(hydrated);
          setSavedSnapshot(JSON.stringify(hydrated));
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  const isDirty = savedSnapshot !== '' && JSON.stringify(data) !== savedSnapshot;

  const getFieldError = (field: string): string | null => {
    if (!touched[field]) return null;
    if (field === 'org_name' && !String(data.org_name || '').trim()) return 'Organization name is required.';
    if (field === 'address' && !String(data.address || '').trim()) return 'Physical address is required.';
    if (field === 'support_number' && data.support_number && !/^\d{10}$/.test(String(data.support_number))) {
      return 'Enter a valid 10-digit phone number.';
    }
    if (field === 'email' && data.email && !/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(String(data.email))) {
      return 'Enter a valid email address.';
    }
    if (field === 'website' && data.website && !/^https?:\/\/.+\..+/.test(String(data.website))) {
      return 'Enter a valid URL starting with http:// or https://.';
    }
    return null;
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAssetDimensions(prev => ({ ...prev, [field]: null }));
    const isJson = file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';
    const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml';
    const reader = new FileReader();
    reader.onloadend = () => {
      let result = reader.result as string;
      if (isSvg && typeof result === 'string' && result.startsWith('data:') && !result.startsWith('data:image/svg+xml')) {
        const commaIdx = result.indexOf(',');
        if (commaIdx !== -1) {
          result = `data:image/svg+xml;base64,${result.slice(commaIdx + 1)}`;
        }
      }
      setData((prev: any) => ({ ...prev, [field]: result }));
    };
    if (isJson) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextTouched = { org_name: true, address: true, support_number: true, email: true, website: true };
    setTouched(prev => ({ ...prev, ...nextTouched }));

    const hasIdentityErrors =
      !String(data.org_name || '').trim() ||
      !String(data.address || '').trim() ||
      (data.support_number && !/^\d{10}$/.test(String(data.support_number))) ||
      (data.email && !/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(String(data.email))) ||
      (data.website && !/^https?:\/\/.+\..+/.test(String(data.website)));

    if (hasIdentityErrors) {
      setActiveTab('identity');
      showAlert('Validation Error', 'Please fix the highlighted fields in Identity.', 'danger');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/org-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const json = await res.json();
      if (json.status === 'success') {
        setSavedSnapshot(JSON.stringify(data));
        await refreshOrgSettings();
        showAlert('Saved', 'Organization settings updated.', 'success');
      } else {
        showAlert('Error', json.message || 'Failed to save organization settings.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to save organization settings.', 'danger');
    }
    setSaving(false);
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
    <div className="h-8 bg-slate-200 rounded w-1/4"></div>
    <div className="h-4 bg-slate-200 rounded w-1/3"></div>
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
      <div className="space-y-4">
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
      </div>
    </div>
  </div>);

  let parsedKeys: any[] = [];
  try {
    const raw = JSON.parse(data.gemini_api_keys || '[]');
    if (Array.isArray(raw)) parsedKeys = raw;
  } catch (e) { }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      {/* Header + Sticky Save */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Organization Settings</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Manage organization details, branding, theme, and AI settings.</p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          {isDirty && (
            <Badge variant="warning">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Unsaved changes
            </Badge>
          )}
          <Button
            type="submit"
            disabled={saving}
            variant="primary" className="px-5 h-9 text-xs shadow-xs hover:brightness-110 flex items-center gap-2"
          >
            {saving ? (
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </div>

      {/* Minimal Tab Navigation */}
      <div className="inline-flex p-1 bg-white border border-slate-200/80 rounded-xl shadow-xs">
        {[
          { id: 'identity', label: 'Identity & Contact', icon: Building2 },
          { id: 'branding', label: 'Branding & Theme', icon: Icons.Palette },
          { id: 'developer', label: 'AI & Developer', icon: Sparkles }
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-bold transition-all",
                active ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: IDENTITY & CONTACT */}
      {activeTab === 'identity' && (
        <div className="space-y-5 max-w-3xl">
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900">Core Identity</h3>
              <p className="text-2xs text-slate-500 mt-0.5">Public details shown across headers, invoices, and support channels.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-2xs font-bold text-slate-600">
                  Organization Name <span className="text-emergency">*</span>
                </label>
                <input
                  type="text"
                  value={data.org_name || ''}
                  onBlur={() => setTouched(prev => ({ ...prev, org_name: true }))}
                  onChange={e => setData({ ...data, org_name: e.target.value })}
                  placeholder="e.g. Mo Daaktar Healthcare"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    getFieldError('org_name') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {getFieldError('org_name') && <p className="text-2xs font-medium text-emergency">{getFieldError('org_name')}</p>}
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-2xs font-bold text-slate-600">
                    Physical Address <span className="text-emergency">*</span>
                  </label>
                  <SmartAIAssistant
                    currentText={data.address || ''}
                    onApply={(text) => setData({ ...data, address: text })}
                    contextPrompt="Formalize this business address"
                  />
                </div>
                <textarea
                  rows={2}
                  value={data.address || ''}
                  onBlur={() => setTouched(prev => ({ ...prev, address: true }))}
                  onChange={e => setData({ ...data, address: e.target.value })}
                  placeholder="Street, City, State, Pincode"
                  className={cn(
                    "w-full bg-slate-50 border rounded-xl p-3 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors resize-none",
                    getFieldError('address') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {getFieldError('address') && <p className="text-2xs font-medium text-emergency">{getFieldError('address')}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="text-2xs font-bold text-slate-600">Support Hotline</label>
                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 bg-slate-100 border-r border-slate-200 rounded-l-xl flex items-center justify-center w-12">
                    <span className="text-xs font-bold text-slate-500">+91</span>
                  </div>
                  <input
                    type="tel"
                    value={data.support_number || ''}
                    maxLength={10}
                    onBlur={() => setTouched(prev => ({ ...prev, support_number: true }))}
                    onChange={e => setData({ ...data, support_number: e.target.value.replace(/\D/g, '').substring(0, 10) })}
                    placeholder="10-digit number"
                    className={cn(
                      "w-full h-10 bg-slate-50 border rounded-xl pl-14 pr-3 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                      getFieldError('support_number') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                    )}
                  />
                </div>
                {getFieldError('support_number') && <p className="text-2xs font-medium text-emergency">{getFieldError('support_number')}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="text-2xs font-bold text-slate-600">Support Email</label>
                <input
                  type="email"
                  value={data.email || ''}
                  onBlur={() => setTouched(prev => ({ ...prev, email: true }))}
                  onChange={e => setData({ ...data, email: e.target.value })}
                  placeholder="support@example.com"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    getFieldError('email') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {getFieldError('email') && <p className="text-2xs font-medium text-emergency">{getFieldError('email')}</p>}
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-2xs font-bold text-slate-600">Website</label>
                <input
                  type="url"
                  value={data.website || ''}
                  onBlur={() => setTouched(prev => ({ ...prev, website: true }))}
                  onChange={e => setData({ ...data, website: e.target.value })}
                  placeholder="https://modaaktar.com"
                  className={cn(
                    "w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white transition-colors",
                    getFieldError('website') ? "border-emergency/60 focus:border-emergency" : "border-slate-200 focus:border-primary"
                  )}
                />
                {getFieldError('website') && <p className="text-2xs font-medium text-emergency">{getFieldError('website')}</p>}
              </div>
            </div>
          </section>

          {/* Developer Test Mode */}
          <section className={cn(
            "p-5 rounded-2xl border shadow-xs flex items-center justify-between gap-4 transition-colors",
            data.test_mode ? "bg-amber-50/70 border-amber-200" : "bg-white border-slate-200/70"
          )}>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900">Developer Test Mode</h3>
                {!!data.test_mode && (
                  <Badge variant="warning">
                    OTP Bypass: 111111
                  </Badge>
                )}
              </div>
              <p className="text-2xs text-slate-500">Bypass real SMS OTP verification with static code <code className="font-mono font-bold text-slate-700">111111</code> for testing.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!data.test_mode}
              aria-label="Toggle developer test mode"
              onClick={() => setData({ ...data, test_mode: data.test_mode ? 0 : 1 })}
              className={cn(
                "w-11 h-6 rounded-full p-1 transition-all duration-200 shrink-0",
                data.test_mode ? "bg-amber-500" : "bg-slate-200"
              )}
            >
              <div className={cn(
                "w-4 h-4 bg-white rounded-full transition-all shadow-xs",
                data.test_mode ? "translate-x-5" : "translate-x-0"
              )} />
            </button>
          </section>
        </div>
      )}

      {/* TAB 2: BRANDING & THEME */}
      {activeTab === 'branding' && (
        <div className="space-y-5">
          {/* Brand Assets */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900">Brand Assets</h3>
              <p className="text-2xs text-slate-500 mt-0.5">Upload logos and loading animations used across web and mobile.</p>
            </div>

            <div className="space-y-5">
              {[
                {
                  heading: 'English Logos',
                  cols: 'grid-cols-1 sm:grid-cols-3',
                  items: [
                    { label: 'Admin Logo', field: 'admin_logo', size: '80 × 80 px (Sidebar 40 × 40)', hint: 'PNG / Animated SVG' },
                    { label: 'Login Logo (English)', field: 'login_logo', size: '240 × 96 px', hint: 'PNG / Animated SVG' },
                    { label: 'Website Logo (English)', field: 'mobile_logo', size: '80 × 80 px (Header 40 × 40)', hint: 'Square PNG / Animated SVG' },
                  ],
                },
                {
                  heading: 'Odia Logos',
                  cols: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
                  items: [
                    { label: 'Login Logo (Odia)', field: 'login_logo_or', size: '240 × 96 px', hint: 'PNG / Animated SVG (Optional)' },
                    { label: 'Website Logo (Odia)', field: 'mobile_logo_or', size: '80 × 80 px (Header 40 × 40)', hint: 'Square PNG / Animated SVG (Optional)' },
                  ],
                },
                {
                  heading: 'Splash & Pre-Loader',
                  cols: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
                  items: [
                    { label: 'Splash Asset', field: 'splash_asset', size: '320 × 320 px', hint: 'Image, Animated SVG, or Lottie' },
                    { label: 'Pre-Loader', field: 'preloader_icon', size: '64 × 64 px', hint: 'Image, Animated SVG, or Lottie' },
                  ],
                },
              ].map((group) => (
                <div key={group.heading} className="space-y-2.5">
                  <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{group.heading}</p>
                  <div className={`grid ${group.cols} gap-3.5`}>
                    {group.items.map((item) => {
                      const actualDims = assetDimensions[item.field];
                      return (
                        <div key={item.field} className="p-3 border border-slate-200/70 rounded-xl bg-slate-50/50 flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-1">
                            <div className="min-w-0">
                              <span className="text-2xs font-bold text-slate-700 block truncate">{item.label}</span>
                              <span className="text-2xs font-semibold text-primary/80 block mt-0.5">{item.size}</span>
                            </div>
                            {data[item.field] && (
                              <button
                                type="button"
                                onClick={() => {
                                  setData((prev: any) => ({ ...prev, [item.field]: '' }));
                                  setAssetDimensions(prev => ({ ...prev, [item.field]: null }));
                                }}
                                aria-label={`Remove ${item.label}`}
                                className="p-1 text-slate-400 hover:text-emergency rounded-md transition-colors shrink-0"
                                title="Remove asset"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="h-16 bg-white border border-slate-200 rounded-xl overflow-hidden flex items-center justify-center text-2xs font-semibold text-slate-300 px-2 relative">
                            {data[item.field] ? (
                              (item.field === 'splash_asset' || item.field === 'preloader_icon') && String(data[item.field]).includes('{') ? (
                                <div className="flex flex-col items-center text-primary">
                                  <FileText className="w-4 h-4" />
                                  <span className="text-3xs font-bold mt-0.5">Lottie JSON</span>
                                </div>
                              ) : (
                                <BrandAssetImage
                                  src={data[item.field]}
                                  alt={item.label}
                                  className="max-h-12 max-w-full object-contain"
                                  onLoadDimensions={(dims) => setAssetDimensions(prev => ({ ...prev, [item.field]: dims }))}
                                />
                              )
                            ) : (
                              <span>No asset</span>
                            )}
                            {data[item.field] && actualDims && (
                              <span className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-3xs font-bold leading-none">
                                {actualDims.width} × {actualDims.height} px
                              </span>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label className="w-full h-8 bg-white border border-slate-200 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 transition-colors">
                              <Upload className="w-3 h-3 text-slate-400" />
                              <span className="text-2xs font-bold text-slate-600">{data[item.field] ? 'Replace' : 'Upload'}</span>
                              <input
                                type="file"
                                accept={item.field === 'splash_asset' || item.field === 'preloader_icon' ? "image/*,.svg,image/svg+xml,.json" : "image/*,.svg,image/svg+xml"}
                                className="hidden"
                                onChange={e => {
                                  handleFileChange(e, item.field);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                            <p className="text-2xs text-slate-400 text-center">{item.hint}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Theme Colors, Typography & Live Preview */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">Theme Colors & Typography</h3>
                <p className="text-2xs text-slate-500 mt-0.5">Customize semantic colors and font pairings applied across the interface.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setData((prev: any) => ({ ...prev, ...DEFAULT_THEME_COLORS }));
                  showAlert('Theme Reset', 'Default MoDaaktar theme restored. Click Save Settings to persist.', 'info');
                }}
                className="self-start sm:self-auto px-3 h-8 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-2xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to Default Theme
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Brand Primary', field: 'brand_color' },
                    { label: 'Brand Accent', field: 'accent_color' },
                    { label: 'Success', field: 'success_color' },
                    { label: 'Emergency', field: 'error_color' },
                    { label: 'Warning', field: 'warning_color' },
                    { label: 'Info', field: 'info_color' },
                    { label: 'Heading Text', field: 'heading_text_color' },
                    { label: 'Body Text', field: 'body_text_color' }
                  ].map((color) => {
                    const resolvedColor = data[color.field] || (DEFAULT_THEME_COLORS as any)[color.field];
                    return (
                      <div key={color.field} className="space-y-1.5">
                        <label className="text-2xs font-bold text-slate-600 block">{color.label}</label>
                        <div className="flex items-center gap-2 bg-slate-50 px-2.5 h-10 rounded-xl border border-slate-200">
                          <input
                            type="color"
                            value={resolvedColor}
                            onChange={e => setData({ ...data, [color.field]: e.target.value })}
                            className="w-6 h-6 rounded-md cursor-pointer border-0 bg-transparent p-0 shrink-0"
                          />
                          <input
                            type="text"
                            value={resolvedColor}
                            onChange={e => setData({ ...data, [color.field]: e.target.value })}
                            className="w-full bg-transparent border-none text-2xs font-mono font-bold text-slate-700 focus:outline-none p-0 uppercase"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <label className="text-2xs font-bold text-slate-600">Heading Font</label>
                    <select
                      value={data.heading_font || 'Ubuntu'}
                      onChange={e => setData({ ...data, heading_font: e.target.value })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      {['Inter', 'Ubuntu', 'Roboto', 'Poppins', 'Montserrat', 'Playfair Display', 'Merriweather'].map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-2xs font-bold text-slate-600">Body Font</label>
                    <select
                      value={data.body_font || 'Inter'}
                      onChange={e => setData({ ...data, body_font: e.target.value })}
                      className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      {['Inter', 'Ubuntu', 'Roboto', 'Open Sans', 'Lato', 'Raleway'].map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Compact Theme Live Preview */}
              <div className="lg:col-span-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-2xs font-bold text-slate-600 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  Theme Preview
                </span>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div>
                    <h4
                      className="text-sm font-bold leading-snug"
                      style={{ color: data.heading_text_color || '#0F172A', fontFamily: data.heading_font || 'Ubuntu' }}
                    >
                      {data.org_name || 'Mo Daaktar'}
                    </h4>
                    <p
                      className="text-2xs mt-1 leading-relaxed"
                      style={{ color: data.body_text_color || '#475569', fontFamily: data.body_font || 'Inter' }}
                    >
                      Sample card showing your heading, body font, and semantic color tokens.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg text-2xs font-bold text-white" style={{ backgroundColor: data.brand_color || DEFAULT_THEME_COLORS.brand_color }}>
                      Primary
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-2xs font-bold text-slate-900" style={{ backgroundColor: data.accent_color || DEFAULT_THEME_COLORS.accent_color }}>
                      Accent
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-2xs font-bold text-white" style={{ backgroundColor: data.success_color || DEFAULT_THEME_COLORS.success_color }}>
                      Success
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-2xs font-bold text-white" style={{ backgroundColor: data.error_color || DEFAULT_THEME_COLORS.error_color }}>
                      Alert
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AI & DEVELOPER */}
      {activeTab === 'developer' && (
        <div className="space-y-5 max-w-3xl">
          {/* Smart AI Engine */}
          <section className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Smart AI Engine</h3>
                  <p className="text-2xs text-slate-500">Enable AI writing assistants across forms and broadcast messages.</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.enable_smart_ai === 1}
                aria-label="Toggle Smart AI Engine"
                onClick={() => setData({ ...data, enable_smart_ai: data.enable_smart_ai ? 0 : 1 })}
                className={cn(
                  "w-11 h-6 rounded-full p-1 transition-all duration-200 shrink-0",
                  data.enable_smart_ai ? "bg-primary" : "bg-slate-200"
                )}
              >
                <div className={cn(
                  "w-4 h-4 bg-white rounded-full transition-all shadow-xs",
                  data.enable_smart_ai ? "translate-x-5" : "translate-x-0"
                )} />
              </button>
            </div>

            {data.enable_smart_ai === 1 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-2xs font-bold text-slate-600">Gemini API Keys ({parsedKeys.length})</label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...parsedKeys, { key: '', active: true, balance: 100 }];
                      setData({ ...data, gemini_api_keys: JSON.stringify(next) });
                    }}
                    className="h-8 px-3 rounded-lg bg-primary/10 text-primary text-2xs font-bold flex items-center gap-1.5 hover:bg-primary/20 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Key
                  </button>
                </div>

                {removedKeyBackup && (
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs">
                    <span>API key removed.</span>
                    <button
                      type="button"
                      onClick={() => {
                        const restored = [...parsedKeys];
                        restored.splice(removedKeyBackup.index, 0, removedKeyBackup.item);
                        setData({ ...data, gemini_api_keys: JSON.stringify(restored) });
                        setRemovedKeyBackup(null);
                      }}
                      className="font-bold text-accent hover:underline"
                    >
                      Undo
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  {parsedKeys.length === 0 ? (
                    <div className="p-5 border border-dashed border-slate-200 rounded-xl text-center">
                      <p className="text-xs font-medium text-slate-400">No API keys configured. Add a key to enable AI features.</p>
                    </div>
                  ) : (
                    parsedKeys.map((k, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/70">
                        <div className="relative flex-1 w-full">
                          <input
                            type={revealedKeys[idx] ? 'text' : 'password'}
                            value={k.key}
                            onChange={(e) => {
                              const newKeys = [...parsedKeys];
                              newKeys[idx].key = e.target.value;
                              setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                            }}
                            placeholder="AIzaSy..."
                            className="w-full h-9 bg-white border border-slate-200 rounded-lg pl-3 pr-9 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            aria-label={revealedKeys[idx] ? 'Hide key' : 'Show key'}
                            onClick={() => setRevealedKeys(prev => ({ ...prev, [idx]: !prev[idx] }))}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            {revealedKeys[idx] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 bg-white h-9 px-3 rounded-lg border border-slate-200 text-2xs font-semibold text-slate-600">
                          <span className="flex items-center gap-1.5">
                            <span className={cn("w-1.5 h-1.5 rounded-full", k.active ? "bg-success" : "bg-emergency")} />
                            {k.active ? 'Active' : 'Offline'}
                          </span>
                          <span className="text-slate-300">|</span>
                          <span>{k.balance}%</span>
                        </div>

                        <button
                          type="button"
                          aria-label="Remove API key"
                          onClick={() => {
                            const newKeys = [...parsedKeys];
                            const [removed] = newKeys.splice(idx, 1);
                            setData({ ...data, gemini_api_keys: JSON.stringify(newKeys) });
                            setRemovedKeyBackup({ index: idx, item: removed });
                          }}
                          className="w-9 h-9 flex items-center justify-center shrink-0 bg-white border border-slate-200 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </form>
  );
}

export { OrgSettingsManager };

export const DEFAULT_THEME_COLORS = {
  brand_color: '#0B4D8F',
  accent_color: '#2DD4BF',
  success_color: '#7AAF34',
  error_color: '#F43F5E',
  warning_color: '#F59E0B',
  info_color: '#3B82F6',
  heading_text_color: '#0F172A',
  body_text_color: '#64748B',
  heading_font: 'Ubuntu',
  body_font: 'Inter'
};
