/**
 * Admin sidebar navigation: menu item model, path helpers, and the recursive
 * SidebarMenuItem renderer (desktop flyouts + mobile drawer support).
 */
import { FC, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Tooltip } from '@/src/components/atoms/Tooltip';

export interface MenuItem {
  id: string;
  label: string;
  icon: any;
  subItems?: MenuItem[];
}

export interface SidebarMenuItemProps {
  item: MenuItem;
  activeMenu: string;
  setActiveMenu: (id: string) => void;
  expandedMenus: string[];
  toggleMenu: (id: string) => void;
  sidebarOpen: boolean;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen?: (val: boolean) => void;
  openFlyout?: { id: string; top: number; left: number } | null;
  setOpenFlyout?: (val: { id: string; top: number; left: number } | null) => void;
  level?: number;
}

export const hasActiveDescendant = (item: MenuItem, activeMenu: string): boolean => {
  if (item.id === activeMenu) return true;
  return item.subItems ? item.subItems.some((sub) => hasActiveDescendant(sub, activeMenu)) : false;
};

export const findMenuPath = (items: MenuItem[], target: string, trail: MenuItem[] = []): MenuItem[] | null => {
  for (const item of items) {
    if (item.id === target) return [...trail, item];
    if (item.subItems) {
      const found = findMenuPath(item.subItems, target, [...trail, item]);
      if (found) return found;
    }
  }
  return null;
};

const SidebarMenuItem: FC<SidebarMenuItemProps & { isDarkTheme?: boolean; onSelectLeaf?: () => void }> = ({
  item, activeMenu, setActiveMenu, expandedMenus, toggleMenu, sidebarOpen, mobileSidebarOpen, setMobileSidebarOpen, openFlyout, setOpenFlyout, level = 0, isDarkTheme = false, onSelectLeaf
}) => {
  const isExpanded = expandedMenus.includes(item.id);
  const isActive = activeMenu === item.id;
  const isCollapsed = !sidebarOpen && !mobileSidebarOpen && level === 0;
  const isChildActive = !isActive && hasActiveDescendant(item, activeMenu);
  const flyoutOpen = Boolean(isCollapsed && openFlyout?.id === item.id);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  const getFlyoutPosition = () => {
    if (!buttonRef.current) return { top: 16, left: 96 };
    const rect = buttonRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(420, (item.subItems?.length || 1) * 44 + 120);
    const maxTop = Math.max(12, window.innerHeight - estimatedHeight - 12);
    return {
      top: Math.min(rect.top, maxTop),
      left: rect.right + 12,
    };
  };

  useEffect(() => {
    if (!flyoutOpen || !setOpenFlyout) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current && !buttonRef.current.contains(target) &&
        flyoutRef.current && !flyoutRef.current.contains(target)
      ) {
        setOpenFlyout(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFlyout(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [flyoutOpen, setOpenFlyout]);

  const buttonEl = (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => {
        if (isCollapsed && item.subItems && setOpenFlyout) {
          if (flyoutOpen) {
            setOpenFlyout(null);
          } else {
            const pos = getFlyoutPosition();
            setOpenFlyout({ id: item.id, ...pos });
          }
          return;
        }
        if (item.subItems) {
          toggleMenu(item.id);
        } else {
          setActiveMenu(item.id);
          if (setMobileSidebarOpen) setMobileSidebarOpen(false);
          if (onSelectLeaf) onSelectLeaf();
        }
      }}
      aria-label={isCollapsed ? item.label : undefined}
      aria-expanded={item.subItems ? (isCollapsed ? flyoutOpen : isExpanded) : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        "w-full flex items-center rounded-2xl transition-all duration-300 group relative",
        isCollapsed ? "justify-center px-0 py-3.5" : "gap-4 px-4 py-3.5",
        isActive
          ? "bg-white text-primary shadow-lg shadow-black/10"
          : isChildActive || (isCollapsed && flyoutOpen)
            ? "bg-white/15 text-white"
            : "text-white/60 hover:bg-white/5 hover:text-white",
        level > 0 && "py-2.5 px-4"
      )}
    >
      {item.icon && (
        <item.icon className={cn(
          "w-5 h-5 shrink-0 transition-transform",
          isActive ? "scale-110" : "group-hover:scale-110"
        )} />
      )}
      {!isCollapsed && (
        <span className={cn(
          "text-[13px] font-bold uppercase tracking-widest flex-1 text-left whitespace-nowrap overflow-hidden transition-opacity",
          level > 0 && "text-[12px]"
        )}>
          {item.label}
        </span>
      )}
      {item.subItems && !isCollapsed && (
        <div className="shrink-0 flex items-center gap-2">
          {isChildActive && (
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          )}
          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </div>
      )}
    </button>
  );

  return (
    <div className="space-y-1">
      {isCollapsed && !item.subItems ? (
        <Tooltip content={item.label} side="right" className="w-full block">
          {buttonEl}
        </Tooltip>
      ) : (
        buttonEl
      )}

      {item.subItems && isExpanded && !isCollapsed && (
        <div className={cn(
          "space-y-1 py-1 mt-1",
          level === 0 ? "ml-4" : "ml-4"
        )}>
          {item.subItems.map((sub) => (
            <SidebarMenuItem
              key={sub.id}
              item={sub}
              activeMenu={activeMenu}
              setActiveMenu={setActiveMenu}
              expandedMenus={expandedMenus}
              toggleMenu={toggleMenu}
              sidebarOpen={sidebarOpen}
              mobileSidebarOpen={mobileSidebarOpen}
              setMobileSidebarOpen={setMobileSidebarOpen}
              level={level + 1}
              isDarkTheme={isDarkTheme}
              onSelectLeaf={onSelectLeaf}
            />
          ))}
        </div>
      )}

      {isCollapsed && item.subItems && flyoutOpen && openFlyout && createPortal(
        <div
          ref={flyoutRef}
          style={{ top: openFlyout.top, left: openFlyout.left }}
          className="fixed z-[120] min-w-[240px] max-w-[280px] max-h-[calc(100vh-24px)] overflow-y-auto custom-scrollbar bg-primary border border-white/15 rounded-2xl shadow-2xl shadow-black/30 p-2 text-white"
        >
          <div className="px-3 py-1.5 mb-1 border-b border-white/10">
            <p className="text-2xs font-bold uppercase tracking-widest text-white/60">{item.label}</p>
          </div>
          <div className="space-y-1">
            {item.subItems.map((sub) => (
              <SidebarMenuItem
                key={sub.id}
                item={sub}
                activeMenu={activeMenu}
                setActiveMenu={setActiveMenu}
                expandedMenus={expandedMenus}
                toggleMenu={toggleMenu}
                sidebarOpen={true}
                mobileSidebarOpen={mobileSidebarOpen}
                setMobileSidebarOpen={setMobileSidebarOpen}
                level={level + 1}
                isDarkTheme={isDarkTheme}
                onSelectLeaf={() => setOpenFlyout?.(null)}
              />
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export { SidebarMenuItem };
