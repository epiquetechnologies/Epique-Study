import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Layers, MessageSquare, Send, Users, X } from 'lucide-react';
import type { Conversation, SharedStudyResource, UserProfile } from '../types/study';
import { sendConversationMessage, subscribeUserConversations } from '../firebase';
import { getAllConversationsOffline } from '../utils/offlineDb';

interface ShareResourceModalProps {
  currentUser: UserProfile;
  resource: SharedStudyResource | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareResourceModal: React.FC<ShareResourceModalProps> = ({
  currentUser,
  resource,
  isOpen,
  onClose,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [note, setNote] = useState('');
  const [sharing, setSharing] = useState(false);
  const [success, setSuccess] = useState(false);

  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSuccess(false);
    setShareError(null);
    setNote('');

    let mounted = true;
    getAllConversationsOffline().then((cached) => {
      if (mounted && cached.length > 0) {
        setConversations(cached);
        if (!selectedConvId) setSelectedConvId(cached[0].id);
      }
    });

    if (!currentUser.isGuest && currentUser.uid) {
      const unsub = subscribeUserConversations(
        currentUser.uid,
        (list) => {
          if (mounted) {
            setConversations(list);
            if (!selectedConvId && list.length > 0) {
              setSelectedConvId(list[0].id);
            }
          }
        },
        () => {},
      );
      return () => {
        mounted = false;
        unsub();
      };
    }
  }, [isOpen, currentUser.uid, currentUser.isGuest]);

  if (!isOpen || !resource) return null;

  const resolveConversationLabel = (conv: Conversation): string => {
    if (conv.type === 'group') {
      return `${conv.name || 'Study Circle'} · Circle`;
    }
    const otherUid = conv.memberUids.find((u) => u !== currentUser.uid);
    const otherName =
      (otherUid && conv.memberDetails?.[otherUid]?.displayName) || conv.name || 'Study Partner';
    return `${otherName} · Direct`;
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || sharing) return;

    setSharing(true);
    setShareError(null);
    try {
      const text = note.trim()
        ? `${note.trim()}\n\nShared resource: ${resource.title}`
        : `Shared study resource: ${resource.title}`;

      await sendConversationMessage(selectedConvId, {
        conversationId: selectedConvId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName || 'Scholar',
        senderAvatarUrl: currentUser.avatarUrl,
        role: 'user',
        content: text,
        sharedResource: resource,
      });

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Unable to share resource.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        className="w-full max-w-md bg-white dark:bg-[#16161A] rounded-[26px] shadow-2xl p-5 sm:p-6 text-neutral-950 dark:text-neutral-100"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center">
              <Layers className="w-4 h-4 text-neutral-900 dark:text-white" />
            </span>
            <h3 className="font-bold text-base tracking-tight">Share Study Resource</h3>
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

        {/* Resource Preview Snippet */}
        <div className="p-3.5 rounded-[20px] bg-[#F4F4F6] dark:bg-[#222227] mb-4">
          <div className="text-[10px] uppercase font-bold tracking-wider text-neutral-500 mb-0.5">
            {resource.type}
          </div>
          <div className="font-bold text-sm text-neutral-950 dark:text-white">{resource.title}</div>
          {resource.subject && (
            <div className="text-xs text-neutral-500 mt-0.5">{resource.subject}</div>
          )}
        </div>

        {conversations.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-500">
            No active circles or chats found. Create a study circle first in Community.
          </div>
        ) : (
          <form onSubmit={handleShare} className="space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">Select Study Circle or Chat</label>
              <select
                value={selectedConvId}
                onChange={(e) => setSelectedConvId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
              >
                {conversations.map((c) => (
                  <option key={c.id} value={c.id}>
                    {resolveConversationLabel(c)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Note (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Try solving problem #4 in this session!"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
              />
            </div>

            {shareError && <p className="text-xs text-red-500 font-medium">{shareError}</p>}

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
                disabled={sharing || !selectedConvId || success}
                className="px-5 py-2 text-xs font-semibold rounded-full bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {success ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Shared</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>{sharing ? 'Sharing...' : 'Share'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
};
