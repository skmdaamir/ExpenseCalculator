import React from 'react';
import {
  Users,
  Plus,
  ShieldCheck,
  PieChart,
  GitFork,
  CheckCircle2,
  Tag,
  FileText,
  Table
} from 'lucide-react';
import { Button } from './UI/Button';
import { Badge } from './UI/Badge';

export const EventHeader = ({
  event,
  participants = [],
  activeTab,
  onTabChange,
  onOpenAddTransaction,
  onOpenParticipants,
  onOpenReport,
  settlementCount = 0
}) => {
  if (!event) return null;

  const managers = participants.filter(p => p.is_manager);
  const managerNames = managers.map(m => m.name.split(' ')[0]).join(', ') || 'None';

  const tabs = [
    { id: 'sheet', label: 'Expense Sheet', icon: Table },
    { id: 'settle', label: 'Settle & Share', icon: CheckCircle2, count: settlementCount },
    { id: 'charts', label: 'Charts', icon: PieChart },
    { id: 'flow', label: 'Money Flow', icon: GitFork, isSpecial: true },
  ];

  return (
    <div className="bg-gradient-to-b from-brand-50/50 via-slate-50 to-slate-50 dark:from-slate-900/60 dark:via-slate-950 dark:to-slate-950 pt-3 sm:pt-4 pb-1 border-b border-slate-200/60 dark:border-slate-800/60 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Compact Header Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                {event.title}
              </h1>

              <Badge variant={event.category === 'wedding_gift' ? 'purple' : 'brand'} size="sm">
                <Tag className="w-3 h-3 mr-1" />
                {event.category === 'wedding_gift' ? 'Wedding Gift' : event.category === 'trip' ? 'Trip Pool' : 'Event'}
              </Badge>

              {event.status === 'archived' && (
                <Badge variant="warning" size="sm">Archived</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-900/60 text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                Manager: {managerNames}
              </span>

              <button
                onClick={onOpenParticipants}
                className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 font-medium"
              >
                <Users className="w-3 h-3" />
                <span>{participants.length} Friends</span>
                <span className="underline text-brand-600 dark:text-brand-400 ml-0.5">Edit</span>
              </button>

              {event.description && (
                <span className="hidden lg:inline text-[11px] text-slate-400 truncate max-w-md">
                  • {event.description}
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="outline"
              size="sm"
              icon={FileText}
              onClick={onOpenReport}
              className="text-xs"
            >
              PDF Report
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Users}
              onClick={onOpenParticipants}
              className="text-xs hidden sm:inline-flex"
            >
              Friends ({participants.length})
            </Button>

            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={onOpenAddTransaction}
              className="text-xs hidden sm:inline-flex"
              title="Open detailed transaction form"
            >
              Detailed Form
            </Button>
          </div>
        </div>

        {/* Desktop Tab Navigation */}
        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-xl transition-all border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-brand-600 text-brand-600 dark:text-brand-400 dark:border-brand-400 bg-white dark:bg-slate-900 shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-900/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                    {tab.count}
                  </span>
                )}
                {tab.isSpecial && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300">
                    Visual
                  </span>
                )}
              </button>
            );
          })}
        </div>

      </div>
    </div>
  );
};
