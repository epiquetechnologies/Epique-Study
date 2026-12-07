import React, { useMemo, useState } from 'react';
import { Award, Flame } from 'lucide-react';
import type { LeaderboardEntry } from '../types/study';
import { rankLeaderboard } from '../utils/analytics';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  currentUid: string;
}

const LEADERBOARD_ART = '/src/assets/images/leaderboard_podium_minimal_1796665373827.jpg';

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  entries,
  currentUid,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [imgError, setImgError] = useState(false);

  const subjects = useMemo(() => {
    const s = new Set(entries.map((e) => e.topSubject));
    return ['All', ...Array.from(s)];
  }, [entries]);

  const ranked = useMemo(() => {
    const filtered =
      subjectFilter === 'All'
        ? entries
        : entries.filter((e) => e.topSubject === subjectFilter);
    return rankLeaderboard(filtered);
  }, [entries, subjectFilter]);

  const topThree = ranked.slice(0, 3);

  return (
    <div className="space-y-5 pb-24 md:pb-12 overflow-x-hidden">
      {/* Minimalist Editorial Spotlight + Podium Illustration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center rounded-[28px] bg-white dark:bg-[#16161A] p-4 sm:p-6 shadow-[0_2px_18px_rgba(0,0,0,0.045)]">
        <div className="lg:col-span-7 space-y-3">
          <div>
            <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Peer Standings
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white mt-0.5">
              Scholar Leaderboard
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Minimalist rankings across study consistency, active streaks, and diagram mastery.
            </p>
          </div>

          {/* Top 3 Compact Podium Cards */}
          {topThree.length > 0 && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              {topThree.map((entry, idx) => {
                const isFirst = idx === 0;
                const isMe = entry.uid === currentUid;
                return (
                  <div
                    key={entry.uid}
                    className={`rounded-[18px] p-2.5 sm:p-3 transition-colors ${
                      isFirst
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'bg-[#F4F4F6] text-neutral-950 dark:bg-[#202026] dark:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-tabular font-bold">
                      <span>#{idx + 1}</span>
                      {isFirst && <Award className="w-3.5 h-3.5" />}
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-bold truncate">
                      {entry.displayName}
                      {isMe ? ' (You)' : ''}
                    </p>
                    <p className="text-[11px] opacity-75 truncate">{entry.topSubject}</p>
                    <p className="mt-1 text-xs font-bold font-tabular">
                      {entry.xp.toLocaleString()} XP
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Margined, Rounded Minimalist Studio Illustration */}
        <div className="lg:col-span-5">
          <div className="rounded-[22px] bg-[#F4F4F6] dark:bg-[#202026] p-2">
            <div className="aspect-[16/9] w-full rounded-[16px] overflow-hidden bg-[#ECECEF] dark:bg-[#141418] relative">
              {!imgError ? (
                <img
                  src={LEADERBOARD_ART}
                  alt="Minimalist stepped scholar podium with geometric laurel"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover rounded-[16px]"
                />
              ) : (
                <svg viewBox="0 0 320 180" className="w-full h-full">
                  <rect x="0" y="0" width="320" height="180" className="fill-[#F4F4F6] dark:fill-[#1A1A20]" />
                  <rect x="52" y="106" width="60" height="44" rx="8" className="fill-neutral-300 dark:fill-neutral-700" />
                  <rect x="130" y="72" width="60" height="78" rx="8" className="fill-neutral-900 dark:fill-white" />
                  <rect x="208" y="116" width="60" height="34" rx="8" className="fill-neutral-300 dark:fill-neutral-700" />
                  <circle cx="160" cy="48" r="14" className="stroke-neutral-700 dark:stroke-neutral-300 fill-none" strokeWidth="2.5" />
                </svg>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Scroll Subject Filters with Fady Fog Ends */}
      <div
        data-testid="leaderboard-filter-scroll"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x-fog px-5 -mx-2 py-0.5"
      >
        {subjects.map((subj) => (
          <button
            key={subj}
            type="button"
            onClick={() => setSubjectFilter(subj)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subjectFilter === subj
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                : 'bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-300 shadow-[0_1px_6px_rgba(0,0,0,0.03)] hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            {subj}
          </button>
        ))}
      </div>

      {/* Zero-Scrollbar Minimalist Standings List */}
      <section className="rounded-[26px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.045)] p-2 sm:p-3 space-y-1">
        {ranked.map((entry, idx) => {
          const isMe = entry.uid === currentUid;
          return (
            <div
              key={entry.uid}
              className={`flex items-center justify-between gap-3 rounded-[18px] px-3.5 py-3 transition-colors ${
                isMe
                  ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                  : 'hover:bg-[#F6F6F8] dark:hover:bg-[#202026] text-neutral-900 dark:text-neutral-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 text-xs font-bold font-tabular shrink-0 opacity-80">
                  #{idx + 1}
                </span>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    isMe
                      ? 'bg-white/15 text-white dark:bg-[#141416]/10 dark:text-[#0B0B0D]'
                      : 'bg-[#F0F0F3] text-neutral-800 dark:bg-[#25252C] dark:text-neutral-100'
                  }`}
                >
                  {entry.displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {entry.displayName} {isMe ? '(You)' : ''}
                  </p>
                  <p className="text-[11px] opacity-70 truncate">
                    {entry.topSubject} · <span className="font-tabular">{entry.masteryAvg}%</span> mastery
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1 text-xs font-tabular opacity-80">
                  <Flame className="w-3 h-3" />
                  {entry.streakDays}d
                </span>
                <span className="text-sm font-bold font-tabular min-w-[54px] text-right">
                  {entry.xp.toLocaleString()} XP
                </span>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
