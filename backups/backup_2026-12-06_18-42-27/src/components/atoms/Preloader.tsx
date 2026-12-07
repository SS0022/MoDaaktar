import { useOrg } from '@/src/contexts/OrgContext';
import { BrandAssetImage } from '@/src/components/atoms/Components';

/**
 * Full-screen branded preloader. Shows the uploaded "Pre-Loader" asset from
 * Org Settings (preloader_icon); falls back to a spinner when not set.
 * Used as the site-wide first-paint gate and for admin auth checks.
 */
export default function PreloaderScreen({ label }: { label?: string }) {
  const { settings } = useOrg();

  return (
    <div className="fixed inset-0 z-[200] bg-white flex flex-col items-center justify-center gap-5 select-none">
      {settings?.preloader_icon ? (
        <div className="relative w-20 h-20 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-primary/25 border-t-primary animate-spin" />
          <BrandAssetImage
            src={settings.preloader_icon}
            alt="Loading"
            className="w-14 h-14 object-contain animate-pulse relative"
          />
        </div>
      ) : (
        <div className="w-10 h-10 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
      )}
      {label && (
        <p className="font-black uppercase text-[10px] tracking-widest text-slate-400">{label}</p>
      )}
    </div>
  );
}
