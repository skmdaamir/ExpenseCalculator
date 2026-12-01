import React from 'react';
import { motion } from 'framer-motion';
import { PiggyBank, Receipt, Wallet, Users } from 'lucide-react';
import { Card } from './UI/Card';
import { formatCurrency } from '../utils/formatters';

export const AnalyticsCards = ({ finances, currency = 'INR' }) => {
  const {
    totalPoolCollected = 0,
    totalSpent = 0,
    totalPoolSpent = 0,
    totalDirectSpent = 0,
    remainingPoolCash = 0,
    perPersonAverage = 0,
  } = finances || {};

  const cards = [
    {
      id: 'pool-collected',
      title: 'Pool Collected',
      amount: totalPoolCollected,
      subtitle: 'Cash/UPI pooled',
      icon: PiggyBank,
      bgGlow: 'from-emerald-500/10 to-teal-500/5',
      border: 'border-emerald-500/20',
      textColor: 'text-emerald-700 dark:text-emerald-400'
    },
    {
      id: 'total-spent',
      title: 'Total Spent',
      amount: totalSpent,
      subtitle: `Pool ${formatCurrency(totalPoolSpent, currency)} • Direct ${formatCurrency(totalDirectSpent, currency)}`,
      icon: Receipt,
      bgGlow: 'from-blue-500/10 to-indigo-500/5',
      border: 'border-blue-500/20',
      textColor: 'text-blue-700 dark:text-blue-400'
    },
    {
      id: 'remaining-cash',
      title: remainingPoolCash >= 0 ? 'Cash w/ Manager' : 'Manager Due',
      amount: remainingPoolCash,
      subtitle: remainingPoolCash >= 0 ? 'Unspent pool balance' : 'Overspent by manager',
      icon: Wallet,
      bgGlow: remainingPoolCash >= 0 ? 'from-amber-500/10 to-yellow-500/5' : 'from-rose-500/10 to-red-500/5',
      border: remainingPoolCash >= 0 ? 'border-amber-500/20' : 'border-rose-500/20',
      textColor: remainingPoolCash >= 0 ? 'text-amber-700 dark:text-amber-400' : 'text-rose-700 dark:text-rose-400'
    },
    {
      id: 'per-person',
      title: 'Per Person Share',
      amount: perPersonAverage,
      subtitle: 'Average cost / friend',
      icon: Users,
      bgGlow: 'from-purple-500/10 to-violet-500/5',
      border: 'border-purple-500/20',
      textColor: 'text-purple-700 dark:text-purple-400'
    }
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mb-4">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.03 }}
          >
            <Card className={`relative overflow-hidden border p-2.5 sm:p-3.5 bg-gradient-to-br ${card.bgGlow} ${card.border} h-full`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400 block truncate">
                    {card.title}
                  </span>
                  <div className={`text-base sm:text-xl font-black font-mono mt-0.5 tracking-tight truncate ${card.textColor}`}>
                    {formatCurrency(card.amount, currency)}
                  </div>
                  <span className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {card.subtitle}
                  </span>
                </div>
                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-slate-800 shadow-xs flex items-center justify-center text-slate-700 dark:text-slate-200 flex-shrink-0">
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
};
