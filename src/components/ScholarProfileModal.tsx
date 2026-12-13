import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Clock,
  Flame,
  GraduationCap,
  MessageSquare,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  FriendEntry,
  FriendRequest,
  ScholarDirectoryEntry,
  UserProfile,
} from '../types/study';
import { generateScholarAccountId, searchScholarByUid, sendFriendRequest } from '../firebase';
import { isImageAvatar } from '../utils/avatar';

interface ScholarProfileModalProps {
  scholar: ScholarDirectoryEntry | null;
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  friends?: FriendEntry[];
  incomingRequests?: FriendRequest[];
  outgoingRequests?: FriendRequest[];
  onRespondRequest?: (req: FriendRequest, accept: boolean) => Promise<void>;
  onOpenAuth?: () => void;
  onStartChat?: (scholar: ScholarDirectoryEntry) => void;
}

export const ScholarProfileModal: React.FC<ScholarProfileModalProps> = ({
  scholar,
  isOpen,
  onClose,
  currentUser,
  friends = [],
  incomingRequests = [],
  outgoingRequests = [],
  onRespondRequest,
  onOpenAuth,
  onStartChat,
}) => {
  const [hydrated, setHydrated] = useState<ScholarDirectoryEntry | null>(scholar);
  const [sending, setSending] = useState(false);
  const [responding, setResponding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [locallySent, setLocallySent] = useState(false);

  useEffect(() => {
    setHydrated(scholar);
    setFeedback(null);
    setLocallySent(false);
    if (!isOpen || !scholar?.uid || scholar.uid.startsWith('scholar_') || scholar.uid === 'epique_ai_tutor') {
      return;
    }
    let active = true;
    searchScholarByUid(scholar.uid)
      .then((fresh) => {
        if (active && fresh) {
          setHydrated((prev) => ({ ...prev, ...fresh }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, scholar]);

  if (!isOpen || !hydrated) return null;

  const targetAccountId = hydrated.accountId || generateScholarAccountId(hydrated.uid);
  const isSelf = hydrated.uid === currentUser.uid;
  const isAiTutor = hydrated.uid === 'epique_ai_tutor';
  const isGuestTarget = hydrated.uid === 'guest_scholar' || hydrated.uid.startsWith('scholar_');
  const isFriend = friends.some((f) => f.friendUid === hydrated.uid);
  const incomingReq = incomingRequests.find(
    (r) => r.senderUid === hydrated.uid && r.status === 'pending',
  );
  const outgoingReq = outgoingRequests.find(
    (r) => r.receiverUid === hydrated.uid && r.status === 'pending',
  );

  const handleSendFriendRequest = async () => {
    if (currentUser.isGuest) {
      onClose();
      onOpenAuth?.();
      return;
    }
    if (isGuestTarget || isAiTutor || isSelf || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await sendFriendRequest(currentUser, targetAccountId);
      setLocallySent(true);
      setFeedback(res.message);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send friend request.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${hydrated.displayName} Scholar Profile`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[28px] bg-white dark:bg-[#16161A] p-6 shadow-2xl text-neutral-950 dark:text-neutral-100 space-y-4 max-h-[88dvh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center overflow-hidden shrink-0">
              {isImageAvatar(hydrated.avatarUrl) ? (
                <img
                  src={hydrated.avatarUrl}
                  alt={hydrated.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-6 h-6" />
              )}
              {hydrated.isOnline && (
                <span className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#16161A]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight truncate">
                {hydrated.displayName}
              </h2>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-2.5 py-0.5 text-[11px] font-digits font-semibold text-neutral-700 dark:text-neutral-200">
                  {targetAccountId}
                </span>
                {hydrated.isOnline && (
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Online
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close scholar profile"
            className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-500 hover:text-neutral-950 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(hydrated.gradeLevel || hydrated.targetExam) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {hydrated.gradeLevel && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 font-semibold text-neutral-800 dark:text-neutral-200">
                <GraduationCap className="w-3.5 h-3.5" />
                {hydrated.gradeLevel}
              </span>
            )}
            {hydrated.targetExam && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 font-semibold text-neutral-700 dark:text-neutral-300">
                {hydrated.targetExam}
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Total XP
            </p>
            <p className="mt-0.5 text-base font-bold font-digits text-neutral-950 dark:text-white">
              {hydrated.xp.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Study Streak
            </p>
            <p className="mt-0.5 text-base font-bold font-digits text-neutral-950 dark:text-white inline-flex items-center gap-1 justify-center">
              <Flame className="w-3.5 h-3.5" />
              {hydrated.streakDays}d
            </p>
          </div>
        </div>

        {hydrated.bio && (
          <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-4 py-3 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed italic">
            "{hydrated.bio}"
          </div>
        )}

        {Array.isArray(hydrated.interests) && hydrated.interests.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Focus Subjects
            </p>
            <div className="flex flex-wrap gap-1.5">
              {hydrated.interests.slice(0, 8).map((interest) => (
                <span
                  key={interest}
                  className="px-2.5 py-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-[11px] font-medium text-neutral-700 dark:text-neutral-200"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>
        )}

        {feedback && (
          <div className="rounded-2xl bg-neutral-100 dark:bg-[#222227] px-3.5 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100">
            {feedback}
          </div>
        )}

        {!isSelf && !isAiTutor && (
          <div className="pt-1 flex flex-wrap items-center gap-2">
            {isFriend ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-3.5 py-2 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Study Partners
                </span>
                {onStartChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartChat(hydrated);
                      onClose();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2.5 text-xs font-semibold hover:opacity-90"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Message
                  </button>
                )}
              </>
            ) : incomingReq && onRespondRequest ? (
              <>
                <button
                  type="button"
                  disabled={responding}
                  onClick={async () => {
                    setResponding(true);
                    try {
                      await onRespondRequest(incomingReq, true);
                      setFeedback(`You are now study partners with ${hydrated.displayName}.`);
                    } finally {
                      setResponding(false);
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Accept Friend Request
                </button>
                <button
                  type="button"
                  disabled={responding}
                  onClick={async () => {
                    setResponding(true);
                    try {
                      await onRespondRequest(incomingReq, false);
                      setFeedback('Request declined.');
                    } finally {
                      setResponding(false);
                    }
                  }}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                >
                  Decline
                </button>
              </>
            ) : outgoingReq || locallySent ? (
              <div className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 px-4 py-2.5 text-xs font-semibold">
                <Clock className="w-3.5 h-3.5" />
                Friend Request Pending
              </div>
            ) : isGuestTarget ? (
              <div className="w-full text-center text-[11px] text-neutral-500 dark:text-neutral-400 py-1">
                Sample showcase scholar · Search or click signed-in scholars to connect!
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSendFriendRequest}
                disabled={sending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  {currentUser.isGuest
                    ? 'Sign in to Send Friend Request'
                    : sending
                      ? 'Sending Request...'
                      : 'Send Friend Request'}
                </span>
              </button>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
