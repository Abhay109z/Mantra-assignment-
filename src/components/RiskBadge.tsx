import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { RiskLevel } from '../shared/types';

interface RiskBadgeProps {
  level: RiskLevel;
  compact?: boolean;
}

const RISK_STYLES: Record<
  RiskLevel,
  { text: string; bar: string; icon: typeof CheckCircle2 }
> = {
  'On Track': {
    text: 'text-emerald-700',
    bar: 'bg-emerald-600',
    icon: CheckCircle2,
  },
  Behind: {
    text: 'text-amber-700',
    bar: 'bg-amber-500',
    icon: AlertCircle,
  },
  'At Risk': {
    text: 'text-orange-700',
    bar: 'bg-orange-600',
    icon: AlertTriangle,
  },
  Critical: {
    text: 'text-red-700',
    bar: 'bg-red-600',
    icon: XCircle,
  },
};

export function getRiskBarClass(level: RiskLevel): string {
  return RISK_STYLES[level].bar;
}

export function RiskIndicator({ level, compact = false }: RiskBadgeProps) {
  const cfg = RISK_STYLES[level];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
        compact ? 'text-xs' : 'text-sm'
      } ${cfg.text}`}
    >
      <Icon className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
      <span>{level}</span>
    </span>
  );
}
