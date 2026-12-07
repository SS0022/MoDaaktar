# MoDaaktar front-end UX/theme conventions (for responsive + theme alignment work)

Project: React 19 + Vite + TS + Tailwind v4. Working dir: D:\xampp\htdocs\clients\MoDaaktar\modaaktar
Verify with `npx tsc --noEmit` after each file. Dev server hot-reloads; do NOT restart it, do NOT commit.

## Theme tokens (src/index.css @theme)
- primary #0B4D8F (brand blue), success #7AAF34, emergency #F43F5E
- font-heading = Ubuntu (headings), font-sans = Inter (body)
- radius: rounded-xl (12), rounded-2xl (16), rounded-3xl (24). NEVER rounded-[40px]/[32px]/[24px] arbitrary — use rounded-2xl/3xl.
- Type scale: text-3xs (9px), text-2xs (11px), text-xs, text-sm, text-base. NEVER text-[8px]/[9px]/[10px] arbitrary — use text-3xs/text-2xs.
- Weight hierarchy: headings font-heading font-bold (page titles) / font-black only for hero numerals; labels font-semibold text-2xs text-slate-500; body text-sm text-slate-600; captions text-2xs text-slate-400. Do NOT use `italic uppercase tracking-widest` walls of black text — that is the old style being removed.
- Focus: focus:ring-2 focus:ring-primary/15 focus:border-primary on inputs.
- Buttons: use Button atom from '@/src/components/atoms/Components' (variant primary/outline/ghost/success/emergency, size, fullWidth, loading) when possible; custom buttons follow: primary = bg-primary hover:bg-primary/90 text-white rounded-xl font-bold.
- Badge atom for status chips. EmptyState atom for empty lists (icon/title/description/tone/size).
- NO bg-slate-900 hero cards / selected states — selection = bg-primary/5 border-2 border-primary text-primary; hero/section banners = gradient from-primary to-[#2DD4BF] text-white rounded-2xl, or bg-primary/5 border border-primary/10 for soft banners.

## Responsive convention (the shell is already done — AppLayout)
- Shell: mobile = max-w-md column (unchanged); lg+ = max-w-6xl rounded card, header has inline nav, bottom dock hidden on lg.
- Content paddings: p-4 md:p-6 lg:p-8 for page containers.
- Grids: form fields `grid grid-cols-1 sm:grid-cols-2` (pairs like first/last name, city/pincode). Card lists `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (or lg:grid-cols-4 for compact category tiles: `grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`).
- Mobile-first: keep every existing mobile class/behavior; only ADD sm:/lg: variants. Do not change data logic, API calls, validation, or state.
- Hero/profile headers: lg: two-column (banner/meta left, actions right) using flex-col lg:flex-row.
- Long detail pages (profile view): lg: two-column layout — sticky summary card (w-80) + scrolling detail sections (flex-1), i.e. `flex flex-col lg:flex-row gap-6` with `lg:sticky lg:top-24 self-start` on the summary.
- Sticky action bars: keep, but on lg allow inline right-aligned actions instead of full-width button.
- Modals/sheets stay max-w-md/sm centered — fine as-is.
- Keep all `t(...)` i18n calls, aria-labels, and existing animation classes (animate-in fade-in etc.).
