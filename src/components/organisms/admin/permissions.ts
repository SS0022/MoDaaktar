/**
 * Permission catalog for the admin panel, mirrored from the server's
 * PERMISSION_CATALOG (server.ts). The live catalog is returned by the
 * staff/roles APIs; this fallback is used when the API has not loaded yet.
 */
export const PERMISSION_CATALOG_FALLBACK: Record<string, string[]> = {
  'Dashboard': ['dashboard.view'],
  'Beneficiaries': ['beneficiaries.view', 'beneficiaries.manage'],
  'Caregivers': ['caregivers.view', 'caregivers.verify', 'caregivers.manage'],
  'Notifications': ['notifications.view', 'notifications.manage'],
  'Contact Analytics': ['contact_analytics.view'],
  'Ratings': ['ratings.moderate'],
  'App Config': ['app_config.manage'],
  'Settings': ['settings.manage'],
  'Staff': ['staff.view', 'staff.manage'],
  'Staff Profile': ['staff_profile.view', 'staff_profile.manage'],
  'Roles & Permissions': ['roles.manage'],
};

export const PERMISSION_LABELS: Record<string, string> = {
  'dashboard.view': 'View dashboard',
  'beneficiaries.view': 'View beneficiaries',
  'beneficiaries.manage': 'Manage beneficiaries',
  'caregivers.view': 'View caregivers',
  'caregivers.verify': 'Verify caregivers',
  'caregivers.manage': 'Manage caregivers',
  'notifications.view': 'View notifications',
  'notifications.manage': 'Send notifications',
  'contact_analytics.view': 'View contact analytics',
  'ratings.moderate': 'Moderate ratings',
  'app_config.manage': 'Manage app config',
  'settings.manage': 'Manage settings',
  'staff.view': 'View staff',
  'staff.manage': 'Manage staff',
  'staff_profile.view': 'View staff profiles',
  'staff_profile.manage': 'Manage staff profiles',
  'roles.manage': 'Manage roles & permissions',
};

export const hasPermission = (permissions: string[] | '*' | null | undefined, perm: string): boolean => {
  if (!permissions) return false;
  if (permissions === '*') return true;
  return permissions.includes(perm) || permissions.includes('*');
};
