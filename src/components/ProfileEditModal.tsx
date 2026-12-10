import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Copy,
  GraduationCap,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { SyllabusBoard, UserProfile } from '../types/study';
import { generateScholarAccountId, updateUserProfileFields } from '../firebase';

interface ProfileEditModalProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated: (updated: Partial<UserProfile>) => void;
}

const AVATAR_PRESETS = [
  '🎓',
  '🔬',
  '📐',
  '💻',
  '📚',
  '🏛️',
  '🧪',
  '🌍',
];

const AVAILABLE_INTERESTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Literature',
  'History',
  'Economics',
  'Geography',
  'Accounting',
];

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onProfileUpdated,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [targetExam, setTargetExam] = useState<SyllabusBoard>(
    currentUser.targetExam || 'ZIMSEC',
  );
  const [interests, setInterests] = useState<string[]>(currentUser.interests || ['Mathematics']);
  const [avatarEmoji, setAvatarEmoji] = useState(
    currentUser.avatarUrl && currentUser.avatarUrl.length <= 4 ? currentUser.avatarUrl : '🎓',
  );
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  if (!isOpen) return null;

  const accountId = currentUser.accountId || generateScholarAccountId(currentUser.uid);

  const handleCopyId = () => {
    navigator.clipboard.writeText(accountId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const toggleInterest = (subject: string) => {
    if (interests.includes(subject)) {
      setInterests((prev) => prev.filter((s) => s !== subject));
    } else {
      if (interests.length >= 6) return;
      setInterests((prev) => [...prev, subject]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || saving) return;

    setSaving(true);
    try {
      const updates: Partial<UserProfile> = {
        displayName: displayName.trim().slice(0, 80),
        bio: bio.trim().slice(0, 300),
        targetExam,
        interests,
        avatarUrl: avatarEmoji,
      };

      if (!currentUser.isGuest && currentUser.uid) {
        await updateUserProfileFields(currentUser.uid, updates);
      }

      onProfileUpdated(updates);
      onClose();
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        className="w-full max-w-lg bg-white dark:bg-[#16161A] rounded-[26px] shadow-2xl p-5 sm:p-6 text-neutral-950 dark:text-neutral-100 max-h-[90dvh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center">
              <User className="w-4 h-4 text-neutral-900 dark:text-white" />
            </span>
            <h3 className="font-bold text-base tracking-tight">Customize Scholar Profile</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sleek Scholar Account ID Pill */}
        <div className="p-3.5 rounded-[20px] bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Scholar ID
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
              Share to connect in study circles
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16161A] px-3 py-1.5 text-xs font-digits font-bold text-neutral-950 dark:text-white shadow-xs hover:opacity-85 transition-opacity shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>{accountId}</span>
            {copiedId ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-neutral-400" />
            )}
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar Presets */}
          <div>
            <label className="block text-xs font-bold mb-1.5">Scholar Badge</label>
            <div className="flex items-center gap-2 flex-wrap">
              {AVATAR_PRESETS.map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => setAvatarEmoji(emoji)}
                  className={`w-10 h-10 rounded-2xl text-lg flex items-center justify-center transition-all ${
                    avatarEmoji === emoji
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] scale-105 shadow-xs'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] hover:opacity-85'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Display Name */}
          <div>
            <label className="block text-xs font-bold mb-1">Scholar Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Tendai M., Alex Chen"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />
          </div>

          {/* Target Examination Syllabus */}
          <div>
            <label className="block text-xs font-bold mb-1">Target Examination Board</label>
            <select
              value={targetExam}
              onChange={(e) => setTargetExam(e.target.value as SyllabusBoard)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
            >
              <option value="ZIMSEC">ZIMSEC (Zimbabwe School Examinations Council)</option>
              <option value="Cambridge IGCSE">Cambridge International (IGCSE / A-Level)</option>
              <option value="IB Diploma">International Baccalaureate (IB)</option>
              <option value="General">General Academic / Independent Study</option>
            </select>
          </div>

          {/* Scholar Bio */}
          <div>
            <label className="block text-xs font-bold mb-1">Scholar Bio & Goals</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. A-Level pure mathematics and physical sciences candidate aiming for distinction."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />
          </div>

          {/* Subject Interests Tags */}
          <div>
            <label className="block text-xs font-bold mb-1.5">
              Subject Focus Areas (Pick up to 6)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_INTERESTS.map((sub) => {
                const isSelected = interests.includes(sub);
                return (
                  <button
                    type="button"
                    key={sub}
                    onClick={() => toggleInterest(sub)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 hover:opacity-85'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !displayName.trim()}
              className="px-5 py-2 text-xs font-semibold rounded-full bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
