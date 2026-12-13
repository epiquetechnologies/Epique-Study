import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Award, Crown, Flame, Globe, LogIn, Medal, User } from 'lucide-react';
import type { LeaderboardEntry, ScholarDirectoryEntry } from '../types/study';
import { generateScholarAccountId } from '../firebase';
import { rankLeaderboard } from '../utils/analytics';
import { useCachedAsset } from '../utils/offlineAssets';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  currentUid: string;
  isGuest: boolean;
  onOpenAuth: () => void;
  onSelectScholar?: (scholar: ScholarDirectoryEntry) => void;
  hasRemoteEntries: boolean;
}

const LEADERBOARD_ART = '/assets/images/leaderboard_podium_minimal_1796665373827.jpg';

const PODIUM_POSITIONS = [
  {
    rank: 1,
    Icon: Crown,
    wrapperClass: 'left-1/2 -translate-x-1/2 top-[11%] sm:top-[13%]',
    badgeClass:
      'bg-[#141416]/92 text-white dark:bg-white/95 dark:text-[#0B0B0D] shadow-[0_10px_28px_rgba(0,0,0,0.28)] ring-1 ring-white/20 dark:ring-black/10',
    iconBgClass: 'bg-amber-400 text-[#141416]',
    tetherClass: 'h-3 sm:h-4 bg-white/80 dark:bg-neutral-900/70',
    dotClass: 'bg-amber-400 ring-2 ring-white/80',
  },
  {
    rank: 2,
    Icon: Medal,
    wrapperClass: 'left-[7%] sm:left-[12%] top-[38%] sm:top-[40%]',
    badgeClass:
      'bg-white/90 text-neutral-950 dark:bg-[#18181D]/92 dark:text-white shadow-[0_8px_22px_rgba(0,0,0,0.16)] ring-1 ring-black/5 dark:ring-white/15',
    iconBgClass: 'bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-100',
    tetherClass: 'h-2.5 sm:h-3 bg-white/75 dark:bg-neutral-300/60',
    dotClass: 'bg-neutral-200 ring-2 ring-white/80',
  },
  {
    rank: 3,
    Icon: Award,
    wrapperClass: 'right-[6%] sm:right-[11%] top-[44%] sm:top-[46%]',
    badgeClass:
      'bg-white/90 text-neutral-950 dark:bg-[#18181D]/92 dark:text-white shadow-[0_8px_22px_rgba(0,0,0,0.16)] ring-1 ring-black/5 dark:ring-white/15',
    iconBgClass: 'bg-amber-700/20 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200',
    tetherClass: 'h-2.5 sm:h-3 bg-white/75 dark:bg-neutral-300/60',
    dotClass: 'bg-amber-600 ring-2 ring-white/80',
  },
] as const;

function compactScholarName(name: string, isMe: boolean): string {
  const parts = name.trim().split(/\s+/);
  const short = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
  return isMe ? `${short} (You)` : short;
}

function toDirectoryCandidate(entry: LeaderboardEntry): ScholarDirectoryEntry {
  return {
    uid: entry.uid,
    accountId: generateScholarAccountId(entry.uid),
    displayName: entry.displayName,
    xp: entry.xp,
    streakDays: entry.streakDays,
    updatedAt: entry.updatedAt,
  };
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  entries,
  currentUid,
  isGuest,
  onOpenAuth,
  onSelectScholar,
  hasRemoteEntries,
}) => {
  const [imgError, setImgError] = useState(false);
  const cachedLeaderboardArt = useCachedAsset(LEADERBOARD_ART);

  const ranked = useMemo(() => rankLeaderboard(entries), [entries]);
  const topThree = ranked.slice(0, 3);

  return (
    <div className="space-y-4 pb-24 md:pb-12 overflow-x-hidden">
      {/* Minimalist Editorial Spotlight with Spatial Top-3 Podium Overlay */}
      <section className="rounded-[26px] bg-white dark:bg-[#16161A] p-3.5 sm:p-5 shadow-[0_2px_18px_rgba(0,0,0,0.045)] space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              <Globe className="w-3.5 h-3.5" />
              <span>{hasRemoteEntries ? 'Live World Standings' : 'Global Standings'}</span>
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 dark:text-white mt-0.5">
              Scholar Leaderboard
            </h1>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in to Join World Rank</span>
            </button>
          ) : (
            <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400">
              Tap any scholar to view profile or add friends
            </p>
          )}
        </div>

        {/* Margined, All-Corner Rounded Podium Stage with Spatial Top-3 Anchors */}
        <div className="rounded-[22px] bg-[#F4F4F6] dark:bg-[#202026] p-2">
          <div className="relative aspect-[16/10] sm:aspect-[16/8.2] w-full rounded-[16px] overflow-hidden bg-[#ECECEF] dark:bg-[#141418]">
            {!imgError ? (
              <img
                src={cachedLeaderboardArt}
                alt="Minimalist stepped scholar podium"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover rounded-[16px]"
              />
            ) : (
              <svg viewBox="0 0 320 180" className="w-full h-full">
                <rect x="0" y="0" width="320" height="180" className="fill-[#ECECEF] dark:fill-[#1A1A20]" />
                <rect x="34" y="106" width="74" height="54" rx="10" className="fill-neutral-400 dark:fill-neutral-700" />
                <rect x="123" y="68" width="74" height="92" rx="10" className="fill-neutral-900 dark:fill-neutral-200" />
                <rect x="212" y="114" width="74" height="46" rx="10" className="fill-neutral-300 dark:fill-neutral-600" />
              </svg>
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/10"
            />

            {PODIUM_POSITIONS.map((slot, idx) => {
              const entry = topThree[idx];
              if (!entry) return null;
              const isMe = entry.uid === currentUid;
              const SlotIcon = slot.Icon;
              return (
                <motion.div
                  key={entry.uid}
                  initial={{ opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.28, delay: idx * 0.07 }}
                  className={`absolute ${slot.wrapperClass} flex flex-col items-center z-10 pointer-events-none`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectScholar?.(toDirectoryCandidate(entry))}
                    className={`pointer-events-auto text-left backdrop-blur-md rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2 ${slot.badgeClass}`}
                  >
                    <span
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full inline-flex items-center justify-center shrink-0 ${slot.iconBgClass}`}
                    >
                      <SlotIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-bold font-tabular opacity-75">
                          #{slot.rank}
                        </span>
                        <span className="text-[11px] sm:text-xs font-bold truncate max-w-[78px] sm:max-w-[130px]">
                          {compactScholarName(entry.displayName, isMe)}
                        </span>
                      </div>
                      <p className="text-[10px] sm:text-[11px] font-bold font-tabular opacity-85">
                        {entry.xp.toLocaleString()} XP
                      </p>
                    </div>
                  </button>
                  <span className={`w-px ${slot.tetherClass}`} />
                  <span className={`w-2 h-2 rounded-full ${slot.dotClass}`} />
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Minimalist World Standings List */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.045)] p-2 sm:p-3 space-y-1">
        {ranked.length === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Sign in to record your XP and appear on the live world leaderboard.
          </div>
        ) : (
          ranked.map((entry, idx) => {
            const isMe = entry.uid === currentUid;
            const RankIcon = idx === 0 ? Crown : idx === 1 ? Medal : idx === 2 ? Award : null;
            return (
              <button
                key={entry.uid}
                type="button"
                onClick={() => onSelectScholar?.(toDirectoryCandidate(entry))}
                className={`w-full text-left flex items-center justify-between gap-3 rounded-[16px] px-3 sm:px-4 py-2.5 sm:py-3 transition-colors ${
                  isMe
                    ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                    : 'hover:bg-[#F6F6F8] dark:hover:bg-[#202026] text-neutral-900 dark:text-neutral-100'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="w-7 inline-flex items-center gap-1 text-xs font-bold font-tabular shrink-0 opacity-85">
                    {RankIcon ? <RankIcon className="w-3.5 h-3.5 shrink-0" /> : null}
                    <span>#{idx + 1}</span>
                  </span>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isMe
                        ? 'bg-white/15 text-white dark:bg-[#141416]/10 dark:text-[#0B0B0D]'
                        : 'bg-[#F0F0F3] text-neutral-800 dark:bg-[#25252C] dark:text-neutral-100'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold truncate">
                      {entry.displayName} {isMe ? '(You)' : ''}
                    </p>
                    <p className="text-[11px] opacity-70 truncate font-tabular">
                      {entry.coursesCompleted} sessions completed
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-tabular opacity-80">
                    <Flame className="w-3 h-3" />
                    {entry.streakDays}d
                  </span>
                  <span className="text-xs sm:text-sm font-bold font-tabular min-w-[54px] text-right">
                    {entry.xp.toLocaleString()} XP
                  </span>
                </div>
              </button>
            );
          })
        )}
      </section>
    </div>
  );
};
