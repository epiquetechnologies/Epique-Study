import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  Check,
  Copy,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { SyllabusBoard, UserProfile } from '../types/study';
import { generateScholarAccountId, updateUserProfileFields } from '../firebase';
import { compressProfilePhoto, isImageAvatar } from '../utils/avatar';
import { GradeLevelSelector } from './GradeLevelSelector';

interface ProfileEditModalProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated: (updated: Partial<UserProfile>) => void;
}

const AVAILABLE_INTERESTS = [
  'Mathematics',
  'Further Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Geography',
  'History',
  'Economics',
  'Accounting',
  'Business Studies',
  'Literature in English',
  'English Language',
  'Combined Science',
  'Agriculture',
  'Design & Technology',
  'Sociology',
  'Psychology',
  'Law',
  'Government & Politics',
  'Philosophy',
  'Art & Design',
  'Music',
  'French',
  'Spanish',
  'Shona & Ndebele Studies',
];

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onProfileUpdated,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName || '');
  const [gradeLevel, setGradeLevel] = useState(currentUser.gradeLevel || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [targetExam, setTargetExam] = useState<SyllabusBoard>(
    currentUser.targetExam || 'ZIMSEC',
  );
  const [interests, setInterests] = useState<string[]>(currentUser.interests || []);
  const [avatarUrl, setAvatarUrl] = useState<string>(
    isImageAvatar(currentUser.avatarUrl) ? currentUser.avatarUrl! : '',
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(currentUser.displayName || '');
    setGradeLevel(currentUser.gradeLevel || '');
    setBio(currentUser.bio || '');
    setTargetExam(currentUser.targetExam || 'ZIMSEC');
    setInterests(Array.isArray(currentUser.interests) ? currentUser.interests : []);
    setAvatarUrl(isImageAvatar(currentUser.avatarUrl) ? currentUser.avatarUrl! : '');
    setPhotoError(null);
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const accountId = currentUser.accountId || generateScholarAccountId(currentUser.uid);

  const handleCopyId = () => {
    navigator.clipboard.writeText(accountId).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const toggleInterest = (subject: string) => {
    if (interests.includes(subject)) {
      setInterests((prev) => prev.filter((s) => s !== subject));
    } else {
      if (interests.length >= 10) return;
      setInterests((prev) => [...prev, subject]);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressProfilePhoto(file, 220, 0.8, 90000);
      setAvatarUrl(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || saving) return;

    setSaving(true);
    try {
      const updates: Partial<UserProfile> = {
        displayName: displayName.trim().slice(0, 80),
        gradeLevel: gradeLevel.trim().slice(0, 60),
        bio: bio.trim().slice(0, 300),
        targetExam,
        interests: interests.slice(0, 10),
        avatarUrl: avatarUrl || '',
      };

      if (!currentUser.isGuest && currentUser.uid) {
        await updateUserProfileFields(currentUser.uid, updates);
      }

      onProfileUpdated({
        ...updates,
        avatarUrl: avatarUrl || undefined,
      });
      onClose();
    } catch (err) {
      console.error('Failed to update profile:', err);
      setPhotoError('Unable to save profile changes right now.');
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
          {/* Profile Photo Upload + Monochrome Icon Placeholder */}
          <div className="flex items-center gap-3.5 p-3 rounded-[20px] bg-[#F4F4F6] dark:bg-[#222227]">
            <div className="w-14 h-14 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center overflow-hidden shrink-0">
              {isImageAvatar(avatarUrl) ? (
                <img
                  src={avatarUrl}
                  alt={displayName || 'Profile preview'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-neutral-950 dark:text-white">Profile Photo</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Upload a photo or keep the minimalist scholar icon
              </p>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-[11px] font-semibold hover:opacity-90"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isImageAvatar(avatarUrl) ? 'Change Photo' : 'Upload Photo'}</span>
                </button>
                {isImageAvatar(avatarUrl) && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-300 px-3 py-1.5 text-[11px] font-semibold hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              {photoError && <p className="text-[11px] text-red-500 mt-1.5">{photoError}</p>}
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

          <GradeLevelSelector value={gradeLevel} onChange={setGradeLevel} compact />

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

          {/* Expanded Subject Interests Tags */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold">
                Subject Focus Areas (Pick up to 10)
              </label>
              <span className="text-[11px] font-digits text-neutral-500 dark:text-neutral-400">
                {interests.length}/10 selected
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto no-scrollbar pr-0.5">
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
