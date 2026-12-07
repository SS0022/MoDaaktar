import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { UserCircle, Hospital, Pill, Truck, Microscope, Stethoscope, Building2, Activity, Droplets, ShieldCheck, Users, HeartPulse, Syringe, Skull, LayoutGrid } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'N/A';
  try {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return String(dateInput);
    
    const day = String(date.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    
    return `${day} ${month}, ${year}`;
  } catch (e) {
    return typeof dateInput === 'string' ? dateInput : 'N/A';
  }
}

/**
 * Safe percentage: returns Math.round(part / total * 100), guarding against
 * zero/negative/NaN totals. Used for verification rates, category breakdowns,
 * and rating distribution bars.
 */
export function percent(part: number, total: number): number {
  if (!total || total <= 0 || !isFinite(part) || isNaN(part)) return 0;
  return Math.round((part / total) * 100);
}

/**
 * Date + time formatting that matches formatDate's "06 Dec, 2026" style:
 * "06 Dec, 2026, 3:45 pm".
 */
export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'N/A';
  try {
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return String(dateInput);

    const day = String(date.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    return `${day} ${month}, ${year}, ${time}`;
  } catch (e) {
    return typeof dateInput === 'string' ? dateInput : 'N/A';
  }
}

/** Default email used when no admin session email exists (e.g. pre-login sidebar state). */
export const DEFAULT_ADMIN_EMAIL = 'admin@modaaktar.com';

/** Placeholder photo shown when a caregiver has no image. */
export const CAREGIVER_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=200';

/**
 * Maps an API caregiver row to the shape used by the admin UI
 * (dashboard verification queue, CaregiverManager cards/tables).
 * Used everywhere caregiver data is fetched or refreshed.
 */
export function mapCaregiverData(c: any) {
  return {
    id: String(c.id),
    name: c.display_name,
    email: c.display_email,
    mobile: c.mobile || '',
    profession: c.type_name,
    image: c.display_image || CAREGIVER_FALLBACK_IMAGE,
    isVerified: !!c.is_verified,
    is_verified: !!c.is_verified,
    is_deleted: !!c.is_deleted,
    type: c.business_name ? 'Business' : 'Individual',
  };
}

/**
 * The exact icon palette the admin panel offers for caregiver types
 * (admin/EntityManager.tsx AVAILABLE_ICONS). Both admin and website resolve
 * the DB `icon` column (a name from this list) through this map so they can
 * never drift apart.
 */
export const ADMIN_TYPE_ICON_MAP: Record<string, any> = {
  Stethoscope,
  Hospital,
  Truck,
  UserCircle,
  Building2,
  Activity,
  Droplets,
  ShieldCheck,
  Users,
  HeartPulse,
  Syringe,
  Pill,
  Microscope,
  Skull,
  LayoutGrid
};

/**
 * Resolve a caregiver-type/category record to an icon the same way the admin
 * EntityManager renders it: a custom uploaded `icon_image` wins (caller must
 * render the <img> itself — this returns null), then the stored Lucide icon
 * name from the admin palette, then a keyword fallback from the type name.
 */
export function resolveTypeIcon(type: { icon?: string | null; icon_image?: string | null; name?: string | null } | null | undefined): any {
  if (!type) return UserCircle;
  if (type.icon_image) return null; // caller renders the uploaded image
  if (type.icon && ADMIN_TYPE_ICON_MAP[type.icon]) return ADMIN_TYPE_ICON_MAP[type.icon];
  return caregiverTypeIcon(type.name);
}

/**
 * Keyword fallback for caregiver-type icons — matches the icons the admin
 * palette actually assigns (Ambulance and Mortuary Van are both Truck there;
 * the palette has no dedicated ambulance glyph).
 */
export function caregiverTypeIcon(typeName: string | null | undefined) {
  const n = (typeName || '').toLowerCase();
  if (n.includes('diagnostic')) return Microscope;
  if (n.includes('hospital') || n.includes('clinic') || n.includes('nursing')) return Hospital;
  if (n.includes('drug') || n.includes('pharmacy')) return Pill;
  if (n.includes('ambulance') || n.includes('mortuary')) return Truck;
  return UserCircle;
}

/**
 * Business (facility) caregiver types — keyword-based for the same reason
 * as caregiverTypeIcon. Individual caregivers are everything else.
 */
export function isBusinessCaregiverType(typeName: string | null | undefined) {
  const n = (typeName || '').toLowerCase();
  return n.includes('diagnostic')
    || n.includes('hospital') || n.includes('clinic') || n.includes('nursing')
    || n.includes('drug') || n.includes('pharmacy')
    || n.includes('ambulance') || n.includes('mortuary');
}
