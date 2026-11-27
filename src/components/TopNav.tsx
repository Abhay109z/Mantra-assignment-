import { Download, Layers } from 'lucide-react';

export type AppView = 'review' | 'prep' | 'grants' | 'actions';

interface TopNavProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'review', label: 'Program Review' },
  { id: 'prep', label: 'Review Prep' },
  { id: 'grants', label: 'Grant Reporting' },
  { id: 'actions', label: 'Action Plan' },
];

export function TopNav({ activeView, onSelectView, onOpenExport }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-stone-200 no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-8 h-8 rounded-md bg-brand-yellow border border-brand-yellow-hover/50 text-stone-950 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="font-display font-bold text-stone-950 text-[15px] tracking-tight">
              Mantra4Change
            </span>
            <span className="hidden sm:inline text-stone-300">/</span>
            <span className="hidden sm:inline text-xs font-medium text-stone-500">
              PBL Program Intelligence
            </span>
          </div>
        </div>

        {/* Zone 2: Primary Navigation (4 concise links) */}
        <nav
          aria-label="Primary Workspace Navigation"
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow ${
                  isActive
                    ? 'text-stone-950 font-semibold'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-2 -bottom-[13px] h-[3px] bg-brand-yellow" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
          >
            <Download className="w-4 h-4" />
            <span>Export Brief</span>
          </button>
        </div>
      </div>
    </header>
  );
}
