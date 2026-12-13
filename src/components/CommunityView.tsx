import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  BarChart2,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileText,
  Forward,
  Globe,
  Headphones,
  Image as ImageIcon,
  Info,
  Layers,
  LogIn,
  MessageSquare,
  Mic,
  Paperclip,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Trash2,
  User as UserIcon,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatAttachment,
  Conversation,
  ConversationMemberInfo,
  ConversationMessage,
  ConversationMessageReply,
  Course,
  FriendEntry,
  FriendRequest,
  ScholarDirectoryEntry,
  SharedStudyResource,
  SyllabusBoard,
  UserProfile,
} from '../types/study';
import {
  addMembersToStudyGroup,
  auth,
  createDirectConversation,
  createStudyGroup,
  deleteConversationMessageForAll,
  deleteConversationMessageForMe,
  deleteStudyGroup,
  editConversationMessage,
  fetchPublicStudyGroups,
  findScholarsWithSimilarInterests,
  generateScholarAccountId,
  type InterestMatchScholar,
  joinPublicStudyGroup,
  removeFriendFromFirestore,
  removeOrLeaveStudyGroup,
  respondToFriendRequest,
  searchScholarByAccountId,
  searchScholarsByName,
  sendConversationMessage,
  sendFriendRequest,
  setGroupMemberAdmin,
  subscribeConversationMessages,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
  subscribeUserConversations,
  subscribeUserFriends,
  syncFriendEntry,
  toggleMessageReaction,
  toggleStarMessage,
  updateStudyGroupDetails,
  voteInConversationPoll,
} from '../firebase';
import {
  getAllConversationsOffline,
  getConversationMessagesOffline,
  getFriendsOffline,
} from '../utils/offlineDb';
import { isImageAvatar } from '../utils/avatar';
import { isNativeAndroid } from '../utils/api';
import { saveFileCrossPlatform } from '../utils/mobileServices';
import { MarkdownMath } from './MarkdownMath';
import { SUBJECTS, SYLLABUS_BOARDS } from './HomeView';

interface CommunityViewProps {
  currentUser: UserProfile;
  courses: Course[];
  activeCourseId: string;
  onOpenCourse: (courseId: string) => void;
  onAskAi: (
    prompt: string,
    context?: { subject?: string; syllabus?: SyllabusBoard },
  ) => Promise<{ text: string }>;
  onOpenShareModal?: (resource: SharedStudyResource) => void;
  onOpenProfileEdit?: () => void;
  onSignInGoogle?: () => Promise<void> | void;
  onSelectScholar?: (scholar: ScholarDirectoryEntry) => void;
  externalConvId?: string | null;
  onMobileChatFocusChange?: (inChat: boolean) => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '🔥', '💡', '✅', '❓'] as const;
const MAX_TOTAL_ATTACHMENT_CHARS = 680000;
const MAX_VOICE_SECONDS = 45;

function formatUiFirebaseError(err: unknown, fallback = 'Action failed. Please try again.'): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  let core = raw;
  try {
    if (raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) core = parsed.error;
    }
  } catch {
    // plain text error
  }
  const lower = core.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Session permissions refreshing or sign-in required. Verify you are a circle member.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Cloud storage limit temporarily reached. Try again shortly.';
  }
  if (lower.includes('exceed') || lower.includes('invalid-argument') || lower.includes('too large')) {
    return 'Attachment is too large for chat storage. Try sending a smaller file or image.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Network unavailable. Check your connection and tap Retry.';
  }
  return core.length > 160 ? fallback : core;
}

async function compressImageFileToDataUrl(
  file: File,
  maxDim = 720,
  quality = 0.78,
  maxChars = 210000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let q = quality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > maxChars && q > 0.35) {
          q -= 0.1;
          out = canvas.toDataURL('image/jpeg', q);
        }
        if (out.length > maxChars) {
          reject(new Error('Image is still too large after compression. Choose a smaller image.'));
          return;
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes || 1)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDayLabel(ts: number): string {
  const target = new Date(ts);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86400000;
  if (ts >= startToday) return 'Today';
  if (ts >= startYesterday) return 'Yesterday';
  return target.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatLastSeen(lastSeenTs?: number, isOnline?: boolean): string {
  if (isOnline) return 'Online now';
  if (!lastSeenTs) return 'Offline';
  const diffMin = Math.round((Date.now() - lastSeenTs) / 60000);
  if (diffMin <= 2) return 'Online now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `Last seen ${diffHrs}h ago`;
  return `Last seen ${Math.floor(diffHrs / 24)}d ago`;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  currentUser,
  courses,
  onOpenCourse,
  onAskAi,
  onOpenProfileEdit,
  onSignInGoogle,
  onSelectScholar,
  externalConvId,
  onMobileChatFocusChange,
}) => {
  // Navigation & Tabs
  const [activeTab, setActiveTab] = useState<'chats' | 'friends' | 'public_groups'>('chats');
  const [filterType, setFilterType] = useState<'all' | 'groups' | 'direct'>('all');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(externalConvId || null);

  // Conversations, Messages, Friends, Public Directory
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [publicGroups, setPublicGroups] = useState<Conversation[]>([]);

  // Search Scholars
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'name' | 'id'>('name');
  const [searchingScholar, setSearchingScholar] = useState(false);
  const [foundScholars, setFoundScholars] = useState<ScholarDirectoryEntry[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmRemoveFriendUid, setConfirmRemoveFriendUid] = useState<string | null>(null);
  const [presenceMap, setPresenceMap] = useState<
    Record<string, { isOnline: boolean; lastSeen?: number; avatarUrl?: string; displayName?: string }>
  >({});
  const [interestMatches, setInterestMatches] = useState<InterestMatchScholar[]>([]);
  const [loadingInterestMatches, setLoadingInterestMatches] = useState(false);
  const [selectedInterestFilter, setSelectedInterestFilter] = useState<string | null>(null);
  const [sentRequestUids, setSentRequestUids] = useState<Set<string>>(() => new Set());

  // Public Group Search & Join
  const [publicGroupQuery, setPublicGroupQuery] = useState('');
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  const [refreshingPublic, setRefreshingPublic] = useState(false);

  // Create Group Modal
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupTopic, setGroupTopic] = useState('');
  const [groupSubject, setGroupSubject] = useState('Mathematics');
  const [groupSyllabus, setGroupSyllabus] = useState<SyllabusBoard>(
    currentUser.targetExam || 'ZIMSEC',
  );
  const [groupAvatarUrl, setGroupAvatarUrl] = useState<string>('');
  const [isPublicGroup, setIsPublicGroup] = useState(false);
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);

  // Active Chat Composer & WhatsApp State
  const [messageInput, setMessageInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [pendingSharedCourse, setPendingSharedCourse] = useState<SharedStudyResource | null>(null);
  const [replyingTo, setReplyingTo] = useState<ConversationMessageReply | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);

  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [sendingPoll, setSendingPoll] = useState(false);
  const [showCoursePickerModal, setShowCoursePickerModal] = useState(false);
  const [forwardingMsg, setForwardingMsg] = useState<ConversationMessage | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [fbAuthUid, setFbAuthUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [activeMsgMenuId, setActiveMsgMenuId] = useState<string | null>(null);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [isDraggingOverChat, setIsDraggingOverChat] = useState(false);

  // In-chat Search & Starred filter
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [starredOnly, setStarredOnly] = useState(false);

  // Group Info & Admin Modal
  const [showGroupInfoModal, setShowGroupInfoModal] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupSubject, setEditGroupSubject] = useState('');
  const [editGroupSyllabus, setEditGroupSyllabus] = useState<SyllabusBoard>('ZIMSEC');
  const [editGroupTopic, setEditGroupTopic] = useState('');
  const [editGroupPublic, setEditGroupPublic] = useState(false);
  const [editGroupAvatar, setEditGroupAvatar] = useState('');
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);
  const [groupInfoError, setGroupInfoError] = useState<string | null>(null);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);

  // Sending / Status / Audio
  const [sendingMessage, setSendingMessage] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Voice recording state
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Inline audio playing
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // File Inputs & Scroll Refs
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const createGroupAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const editGroupAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const myAccountId = currentUser.accountId || generateScholarAccountId(currentUser.uid);
  const isAuthSynced =
    !currentUser.isGuest && Boolean(currentUser.uid) && fbAuthUid === currentUser.uid;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFbAuthUid(fbUser?.uid ?? null);
    });
    return () => unsub();
  }, []);

  // Dismiss contextual bubble menu when clicking anywhere outside
  useEffect(() => {
    if (!activeMsgMenuId && !activeReactionMsgId) return;
    const handleOutside = () => {
      setActiveMsgMenuId(null);
      setActiveReactionMsgId(null);
    };
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [activeMsgMenuId, activeReactionMsgId]);

  // Notify App.tsx when mobile user opens/closes an active chat to reclaim dock bottom space
  useEffect(() => {
    onMobileChatFocusChange?.(Boolean(selectedConvId));
    return () => onMobileChatFocusChange?.(false);
  }, [selectedConvId, onMobileChatFocusChange]);

  useEffect(() => {
    if (externalConvId) {
      setSelectedConvId(externalConvId);
      setActiveTab('chats');
    }
  }, [externalConvId]);

  // Register Android Hardware Back overlay/chat handler
  useEffect(() => {
    window.__epiqueCloseActiveOverlay = () => {
      if (lightboxImageUrl) {
        setLightboxImageUrl(null);
        return true;
      }
      if (showPollModal) {
        setShowPollModal(false);
        return true;
      }
      if (showCoursePickerModal) {
        setShowCoursePickerModal(false);
        return true;
      }
      if (forwardingMsg) {
        setForwardingMsg(null);
        return true;
      }
      if (showGroupInfoModal) {
        setShowGroupInfoModal(false);
        return true;
      }
      if (showCreateGroupModal) {
        setShowCreateGroupModal(false);
        return true;
      }
      if (showAttachMenu) {
        setShowAttachMenu(false);
        return true;
      }
      if (activeMsgMenuId || activeReactionMsgId) {
        setActiveMsgMenuId(null);
        setActiveReactionMsgId(null);
        return true;
      }
      if (chatSearchOpen) {
        setChatSearchOpen(false);
        return true;
      }
      if (selectedConvId) {
        setSelectedConvId(null);
        return true;
      }
      return false;
    };
    return () => {
      window.__epiqueCloseActiveOverlay = null;
    };
  }, [
    lightboxImageUrl,
    showPollModal,
    showCoursePickerModal,
    forwardingMsg,
    showGroupInfoModal,
    showCreateGroupModal,
    showAttachMenu,
    activeMsgMenuId,
    activeReactionMsgId,
    chatSearchOpen,
    selectedConvId,
  ]);

  // 1. Offline Hydration + Real-time Cloud Subscriptions (gated strictly on live Firebase Auth)
  useEffect(() => {
    let mounted = true;
    async function hydrateOffline() {
      const cachedConvs = await getAllConversationsOffline();
      if (mounted && cachedConvs.length > 0) {
        setConversations(cachedConvs.sort((a, b) => b.updatedAt - a.updatedAt));
      }
      const cachedFriends = await getFriendsOffline();
      if (mounted && cachedFriends.length > 0) {
        setFriends(cachedFriends);
      }
    }
    hydrateOffline();

    fetchPublicStudyGroups()
      .then((groups) => {
        if (mounted) setPublicGroups(groups);
      })
      .catch(() => {});

    if (!isAuthSynced) return;

    const unsubConv = subscribeUserConversations(
      currentUser.uid,
      (convs) => {
        if (mounted) setConversations(convs);
      },
      (err) => console.warn('Conversations subscription:', formatUiFirebaseError(err)),
    );

    const unsubFriends = subscribeUserFriends(
      currentUser.uid,
      (fList) => {
        if (mounted) setFriends(fList);
      },
      (err) => console.warn('Friends subscription:', formatUiFirebaseError(err)),
    );

    const unsubInReq = subscribeIncomingFriendRequests(
      currentUser.uid,
      (reqs) => {
        if (mounted) setIncomingRequests(reqs);
      },
      (err) => console.warn('Incoming requests subscription:', formatUiFirebaseError(err)),
    );

    const unsubOutReq = subscribeOutgoingFriendRequests(
      currentUser.uid,
      (reqs) => {
        if (mounted) {
          for (const req of reqs) {
            if (req.status === 'accepted' && req.receiverAccountId) {
              searchScholarByAccountId(req.receiverAccountId)
                .then((scholar) =>
                  syncFriendEntry(currentUser.uid, {
                    id: req.receiverUid,
                    friendUid: req.receiverUid,
                    friendAccountId: req.receiverAccountId,
                    friendName: scholar?.displayName || req.receiverAccountId || 'Study Partner',
                    friendAvatarUrl: scholar?.avatarUrl,
                    friendXp: scholar?.xp ?? 0,
                    friendStreak: scholar?.streakDays ?? 0,
                    createdAt: req.updatedAt,
                    updatedAt: req.updatedAt,
                  }),
                )
                .catch(() => {});
            }
          }
        }
      },
      (err) => console.warn('Outgoing requests subscription:', formatUiFirebaseError(err)),
    );

    return () => {
      mounted = false;
      unsubConv();
      unsubFriends();
      unsubInReq();
      unsubOutReq();
    };
  }, [currentUser.uid, currentUser.isGuest, fbAuthUid, isAuthSynced]);

  // 2. Subscribe to Active Conversation Messages (re-arms automatically once Firebase Auth completes)
  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      setChatError(null);
      setReplyingTo(null);
      setEditingMsgId(null);
      setChatSearchOpen(false);
      setChatSearchQuery('');
      setStarredOnly(false);
      setIsScrolledUp(false);
      return;
    }

    let mounted = true;
    setLoadingMsgs(true);
    setChatError(null);

    getConversationMessagesOffline(selectedConvId).then((offlineMsgs) => {
      if (mounted && offlineMsgs.length > 0) {
        setMessages(offlineMsgs);
        setLoadingMsgs(false);
      }
    });

    if (!isAuthSynced) {
      setLoadingMsgs(false);
      return;
    }

    const unsubMsgs = subscribeConversationMessages(
      selectedConvId,
      (cloudMsgs) => {
        if (mounted) {
          setMessages(cloudMsgs);
          setLoadingMsgs(false);
        }
      },
      (err) => {
        if (mounted) {
          setLoadingMsgs(false);
          setChatError(
            formatUiFirebaseError(err, 'Unable to sync live messages. Verify your connection or sign in.'),
          );
        }
      },
    );

    return () => {
      mounted = false;
      unsubMsgs();
    };
  }, [selectedConvId, currentUser.isGuest, fbAuthUid, isAuthSynced]);

  useEffect(() => {
    if (!chatSearchQuery && !starredOnly && !isScrolledUp) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isAiThinking, chatSearchQuery, starredOnly, isScrolledUp]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId],
  );

  // 2b. Live presence enrichment from account_directory for friends, DM partners & active circle members
  useEffect(() => {
    if (!isAuthSynced) return;
    let active = true;

    const targetAccountIds = new Set<string>();
    for (const f of friends) {
      if (f.friendAccountId) targetAccountIds.add(f.friendAccountId);
    }
    for (const c of conversations) {
      if (c.type === 'direct' && c.memberDetails) {
        const otherUid = c.memberUids.find((u) => u !== currentUser.uid);
        const accId = otherUid ? c.memberDetails[otherUid]?.accountId : undefined;
        if (accId) targetAccountIds.add(accId);
      }
    }
    if (activeConversation?.memberDetails) {
      for (const mUid of activeConversation.memberUids) {
        if (mUid === currentUser.uid) continue;
        const accId = activeConversation.memberDetails[mUid]?.accountId;
        if (accId) targetAccountIds.add(accId);
      }
    }

    const ids = Array.from(targetAccountIds).slice(0, 25);
    if (ids.length === 0) return;

    const refreshPresence = async () => {
      const updates: Record<
        string,
        { isOnline: boolean; lastSeen?: number; avatarUrl?: string; displayName?: string }
      > = {};
      await Promise.all(
        ids.map(async (accId) => {
          const entry = await searchScholarByAccountId(accId).catch(() => null);
          if (entry?.uid) {
            updates[entry.uid] = {
              isOnline: Boolean(entry.isOnline),
              lastSeen: entry.lastSeen,
              avatarUrl: entry.avatarUrl,
              displayName: entry.displayName,
            };
          }
        }),
      );
      if (active && Object.keys(updates).length > 0) {
        setPresenceMap((prev) => ({ ...prev, ...updates }));
      }
    };

    refreshPresence();
    const timer = window.setInterval(refreshPresence, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAuthSynced, currentUser.uid, friends, conversations, activeConversation]);

  // 2c. Privacy-safe study partner discovery by overlapping interests
  useEffect(() => {
    if (!isAuthSynced || activeTab !== 'friends') return;
    const myInterests = currentUser.interests || [];
    if (myInterests.length === 0) {
      setInterestMatches([]);
      return;
    }
    let active = true;
    setLoadingInterestMatches(true);
    findScholarsWithSimilarInterests(myInterests, currentUser.uid)
      .then((matches) => {
        if (active) setInterestMatches(matches);
      })
      .catch(() => {
        if (active) setInterestMatches([]);
      })
      .finally(() => {
        if (active) setLoadingInterestMatches(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthSynced, activeTab, currentUser.uid, currentUser.interests]);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.friendUid)), [friends]);
  const visibleInterestMatches = useMemo(() => {
    return interestMatches.filter((m) => {
      if (friendUidSet.has(m.scholar.uid)) return false;
      if (selectedInterestFilter) {
        return m.sharedInterests.some(
          (s) => s.toLowerCase() === selectedInterestFilter.toLowerCase(),
        );
      }
      return true;
    });
  }, [interestMatches, friendUidSet, selectedInterestFilter]);

  // Resolve clean display title & avatar for any conversation
  const getConversationMeta = (conv: Conversation) => {
    const isGroup = conv.type === 'group';
    if (isGroup) {
      return {
        isGroup: true,
        title: conv.name || 'Study Circle',
        avatarUrl: isImageAvatar(conv.avatarUrl) ? conv.avatarUrl : undefined,
        isOnline: false,
        lastSeen: undefined as number | undefined,
      };
    }
    const otherUid = conv.memberUids.find((u) => u !== currentUser.uid);
    const other = otherUid && conv.memberDetails ? conv.memberDetails[otherUid] : undefined;
    const friendRec = otherUid ? friends.find((f) => f.friendUid === otherUid) : undefined;
    const live = otherUid ? presenceMap[otherUid] : undefined;
    const title =
      live?.displayName || other?.displayName || friendRec?.friendName || conv.name || 'Study Partner';
    const candidateAvatar = live?.avatarUrl || other?.avatarUrl || friendRec?.friendAvatarUrl;
    return {
      isGroup: false,
      title,
      avatarUrl: isImageAvatar(candidateAvatar) ? candidateAvatar : undefined,
      isOnline: Boolean(live ? live.isOnline : (other?.isOnline ?? friendRec?.isOnline)),
      lastSeen: live?.lastSeen ?? other?.lastSeen ?? friendRec?.lastSeen,
    };
  };

  const activeConvMeta = activeConversation ? getConversationMeta(activeConversation) : null;

  const isCurrentUserGroupAdmin = useMemo(() => {
    if (!activeConversation || activeConversation.type !== 'group') return false;
    return (
      activeConversation.createdBy === currentUser.uid ||
      Boolean(activeConversation.adminUids?.includes(currentUser.uid))
    );
  }, [activeConversation, currentUser.uid]);

  const filteredConversations = useMemo(() => {
    if (filterType === 'groups') return conversations.filter((c) => c.type === 'group');
    if (filterType === 'direct') return conversations.filter((c) => c.type === 'direct');
    return conversations;
  }, [conversations, filterType]);

  const filteredMessages = useMemo(() => {
    let list = messages.filter((m) => !m.deletedFor?.includes(currentUser.uid));
    if (starredOnly) {
      list = list.filter((m) => m.starredBy?.includes(currentUser.uid));
    }
    if (chatSearchQuery.trim()) {
      const q = chatSearchQuery.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.content.toLowerCase().includes(q) ||
          m.senderName.toLowerCase().includes(q) ||
          (m.poll?.question && m.poll.question.toLowerCase().includes(q)) ||
          (m.sharedResource?.title && m.sharedResource.title.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [messages, starredOnly, chatSearchQuery, currentUser.uid]);

  const filteredPublicGroups = useMemo(() => {
    const q = publicGroupQuery.trim().toLowerCase();
    if (!q) return publicGroups;
    return publicGroups.filter(
      (g) =>
        (g.name || '').toLowerCase().includes(q) ||
        (g.subject || '').toLowerCase().includes(q) ||
        (g.topic || '').toLowerCase().includes(q),
    );
  }, [publicGroups, publicGroupQuery]);

  // Handlers
  const handleCopyAccountId = () => {
    navigator.clipboard.writeText(myAccountId).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleCopyMessageText = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedMsgId(msgId);
    setActiveMsgMenuId(null);
    setTimeout(() => setCopiedMsgId(null), 1500);
  };

  const handleSearchScholar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setActionSuccess(null);
    setFoundScholars([]);
    const qStr = searchQuery.trim();
    if (!qStr) return;
    setSearchingScholar(true);
    try {
      if (searchMode === 'id') {
        const scholar = await searchScholarByAccountId(qStr);
        if (!scholar) {
          setSearchError(`No scholar found with ID "${qStr}".`);
        } else if (scholar.uid === currentUser.uid) {
          setSearchError('That is your own Scholar ID.');
        } else {
          setFoundScholars([scholar]);
        }
      } else {
        const matches = await searchScholarsByName(qStr);
        const filtered = matches.filter((m) => m.uid !== currentUser.uid);
        if (filtered.length === 0) {
          setSearchError(`No scholars found matching "${qStr}".`);
        } else {
          setFoundScholars(filtered);
        }
      }
    } catch {
      setSearchError('Unable to search directory right now. Check connection.');
    } finally {
      setSearchingScholar(false);
    }
  };

  const handleSendFriendRequest = async (targetScholar: ScholarDirectoryEntry) => {
    setSearchError(null);
    try {
      const res = await sendFriendRequest(currentUser, targetScholar.accountId);
      setActionSuccess(res.message);
      setSentRequestUids((prev) => new Set(prev).add(targetScholar.uid));
      setFoundScholars((prev) => prev.filter((s) => s.uid !== targetScholar.uid));
      setTimeout(() => setActionSuccess(null), 3500);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Failed to send request.');
    }
  };

  const handleRespondRequest = async (req: FriendRequest, accept: boolean) => {
    try {
      await respondToFriendRequest(req, accept, currentUser);
      setIncomingRequests((prev) => prev.filter((r) => r.id !== req.id));
      if (accept) {
        setActionSuccess(`Added ${req.senderName} to your study partners.`);
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to respond to request.');
    }
  };

  const handleOpenDirectChat = async (friend: FriendEntry | ScholarDirectoryEntry) => {
    if (currentUser.isGuest) {
      setSearchError('Please sign in to start peer chats.');
      return;
    }
    try {
      setLoadingConv(true);
      const isFriend = 'friendUid' in friend;
      const friendData = {
        uid: isFriend ? friend.friendUid : friend.uid,
        accountId: isFriend ? friend.friendAccountId : friend.accountId,
        displayName: isFriend ? friend.friendName : friend.displayName,
        avatarUrl: isFriend ? friend.friendAvatarUrl : friend.avatarUrl,
      };
      const convId = await createDirectConversation(currentUser, friendData);
      setSelectedConvId(convId);
      setActiveTab('chats');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not open chat.');
    } finally {
      setLoadingConv(false);
    }
  };

  const handleCreateGroupAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCreateGroupError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 256, 0.78, 120000);
      setGroupAvatarUrl(dataUrl);
    } catch (err) {
      setCreateGroupError(err instanceof Error ? err.message : 'Could not process group photo.');
    }
  };

  const handleEditGroupAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGroupInfoError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 256, 0.78, 120000);
      setEditGroupAvatar(dataUrl);
    } catch (err) {
      setGroupInfoError(err instanceof Error ? err.message : 'Could not process group photo.');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreateGroupError(null);
    setCreatingGroup(true);
    try {
      const memberDetails: Record<string, ConversationMemberInfo> = {};
      for (const fUid of selectedFriendUids) {
        const friend = friends.find((f) => f.friendUid === fUid);
        if (friend) {
          memberDetails[fUid] = {
            uid: friend.friendUid,
            accountId: friend.friendAccountId,
            displayName: friend.friendName,
            avatarUrl: friend.friendAvatarUrl,
            role: 'member',
          };
        }
      }

      const convId = await createStudyGroup(currentUser, {
        name: groupName.trim(),
        topic: groupTopic.trim() || undefined,
        subject: groupSubject,
        syllabus: groupSyllabus,
        avatarUrl: groupAvatarUrl || undefined,
        isPublic: isPublicGroup,
        memberUids: selectedFriendUids,
        memberDetails,
      });

      setShowCreateGroupModal(false);
      setGroupName('');
      setGroupTopic('');
      setGroupAvatarUrl('');
      setSelectedFriendUids([]);
      setIsPublicGroup(false);
      setActiveTab('chats');
      setSelectedConvId(convId);

      if (isPublicGroup) {
        fetchPublicStudyGroups().then((g) => setPublicGroups(g)).catch(() => {});
      }
    } catch (err) {
      setCreateGroupError(
        err instanceof Error ? err.message : 'Unable to create study group. Sign in first.',
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleJoinPublicGroup = async (group: Conversation) => {
    if (currentUser.isGuest) {
      onSignInGoogle?.();
      return;
    }
    setJoiningGroupId(group.id);
    try {
      const joined = await joinPublicStudyGroup(group.id, currentUser);
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== joined.id);
        return [joined, ...filtered];
      });
      setSelectedConvId(joined.id);
      setActiveTab('chats');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to join study group.');
    } finally {
      setJoiningGroupId(null);
    }
  };

  // Attachment helpers & handlers
  const getCurrentAttachmentChars = (extra = 0) =>
    pendingAttachments.reduce((sum, a) => sum + (a.dataBase64?.length || 0), 0) +
    (audioBase64?.length || 0) +
    extra;

  const processImageAttachment = async (file: File) => {
    setShowAttachMenu(false);
    setChatError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 960, 0.78, 220000);
      if (getCurrentAttachmentChars(compressed.length) > MAX_TOTAL_ATTACHMENT_CHARS) {
        setChatError('Combined attachments exceed 680 KB. Send current items first.');
        return;
      }
      setPendingAttachments((prev) => [
        ...prev.slice(0, 3),
        {
          id: `att_img_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: file.name || 'StudyPhoto.jpg',
          mimeType: 'image/jpeg',
          size: compressed.length,
          previewUrl: compressed,
          dataBase64: compressed,
        },
      ]);
    } catch (err) {
      setChatError(formatUiFirebaseError(err, 'Photo compression failed.'));
    }
  };

  const handleSelectPhotoAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processImageAttachment(file);
  };

  const handleSelectDocumentAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    setChatError(null);
    if (file.size > 340 * 1024) {
      setChatError('Document must be under 340 KB for fast study chat delivery.');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      if (getCurrentAttachmentChars(dataUrl.length) > MAX_TOTAL_ATTACHMENT_CHARS) {
        setChatError('Combined attachments exceed 680 KB. Send current items first.');
        return;
      }
      setPendingAttachments((prev) => [
        ...prev.slice(0, 3),
        {
          id: `att_doc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataBase64: dataUrl,
        },
      ]);
    } catch {
      setChatError('Failed to read selected file.');
    }
  };

  const handleSelectVideoAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    await processVideoAttachment(file);
  };

  const processVideoAttachment = async (file: File) => {
    setChatError(null);
    if (file.size > 480 * 1024) {
      setChatError('Video must be under 480 KB (short clip) for fast study chat delivery.');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      if (getCurrentAttachmentChars(dataUrl.length) > MAX_TOTAL_ATTACHMENT_CHARS) {
        setChatError('Combined attachments exceed 680 KB. Send current items first.');
        return;
      }
      setPendingAttachments((prev) => [
        ...prev.slice(0, 3),
        {
          id: `att_vid_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: file.name || 'StudyClip.mp4',
          mimeType: file.type || 'video/mp4',
          size: file.size,
          previewUrl: dataUrl,
          dataBase64: dataUrl,
        },
      ]);
    } catch {
      setChatError('Failed to read selected video.');
    }
  };

  const handleDownloadAttachment = async (
    att: Pick<ChatAttachment, 'name' | 'mimeType'>,
    srcUrl: string,
  ) => {
    if (!srcUrl) return;
    if (isNativeAndroid() && srcUrl.startsWith('data:')) {
      await saveFileCrossPlatform({
        fileName: att.name || 'study-file',
        mimeType: att.mimeType || 'application/octet-stream',
        dataUrlOrBase64: srcUrl,
      });
      return;
    }
    try {
      const link = document.createElement('a');
      link.href = srcUrl;
      link.download = att.name || 'study-file';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // ignore fallback
    }
  };

  const openScholarModalByUid = (uid: string, fallbackName: string, fallbackAvatar?: string) => {
    if (!onSelectScholar || !uid || uid === 'epique_ai_tutor') return;
    const memberInfo = activeConversation?.memberDetails?.[uid];
    const live = presenceMap[uid];
    onSelectScholar({
      uid,
      accountId: memberInfo?.accountId || generateScholarAccountId(uid),
      displayName: live?.displayName || memberInfo?.displayName || fallbackName,
      avatarUrl: live?.avatarUrl || memberInfo?.avatarUrl || fallbackAvatar,
      xp: 0,
      streakDays: 0,
      isOnline: live?.isOnline ?? memberInfo?.isOnline,
      lastSeen: live?.lastSeen ?? memberInfo?.lastSeen,
      updatedAt: Date.now(),
    });
  };

  const handleCreateAndSendPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || sendingPoll) return;
    if (currentUser.isGuest || !isAuthSynced) {
      setChatError('Please sign in to create and vote on polls.');
      setShowPollModal(false);
      return;
    }
    const cleanQ = pollQuestion.trim();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean).slice(0, 6);
    if (!cleanQ || cleanOpts.length < 2) return;

    setSendingPoll(true);
    try {
      await sendConversationMessage(selectedConvId, {
        conversationId: selectedConvId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName || 'Scholar',
        senderAvatarUrl: currentUser.avatarUrl,
        role: 'user',
        content: `Poll: ${cleanQ}`,
        poll: {
          id: `poll_${Date.now()}`,
          question: cleanQ,
          allowMultiple: pollAllowMultiple,
          createdBy: currentUser.uid,
          options: cleanOpts.map((text, idx) => ({
            id: `opt_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            text,
            voterUids: [],
          })),
        },
      });
      setShowPollModal(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollAllowMultiple(false);
    } catch (err) {
      setChatError(formatUiFirebaseError(err, 'Unable to send poll.'));
    } finally {
      setSendingPoll(false);
    }
  };

  const jumpToMessage = (targetId: string) => {
    const el = msgRefs.current[targetId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === targetId ? null : curr));
    }, 1600);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedConvId || sendingMessage) return;

    if (currentUser.isGuest || !isAuthSynced) {
      setChatError(
        currentUser.isGuest
          ? 'Please sign in to send messages in peer chats and circles.'
          : 'Restoring your signed-in session — tap Retry in a moment.',
      );
      return;
    }

    const trimmed = messageInput.trim();
    const hasAudio = Boolean(audioBase64);
    const hasPendingFiles = pendingAttachments.length > 0;
    const hasCourseShare = Boolean(pendingSharedCourse);
    if (!trimmed && !hasAudio && !hasPendingFiles && !hasCourseShare) return;

    setChatError(null);
    setSendingMessage(true);
    const isAiTagged = /@(ai|tutor)/i.test(trimmed);

    // Save snapshots in case Firestore fails so user doesn't lose draft
    const draftText = messageInput;
    const draftAudioUrl = audioBlobUrl;
    const draftAudioB64 = audioBase64;
    const draftSecs = recordSeconds;
    const draftFiles = [...pendingAttachments];
    const draftCourse = pendingSharedCourse;
    const draftReply = replyingTo;

    try {
      const allAttachments: ChatAttachment[] = [...draftFiles];
      if (hasAudio && draftAudioB64) {
        allAttachments.push({
          id: `att_aud_${Date.now()}`,
          name: `Voice Note (${draftSecs || 2}s)`,
          mimeType: 'audio/webm',
          previewUrl: draftAudioB64,
          dataBase64: draftAudioB64,
          size: draftAudioB64.length,
        });
      }

      const fallbackText = draftCourse
        ? `Shared study session: ${draftCourse.title}`
        : hasAudio && !hasPendingFiles
          ? 'Voice note'
          : hasPendingFiles
            ? `Sent ${allAttachments.map((a) => a.name).join(', ')}`
            : '...';

      const userMsgContent = trimmed || fallbackText;

      setMessageInput('');
      setAudioBlobUrl(null);
      setAudioBase64(null);
      setRecordSeconds(0);
      setPendingAttachments([]);
      setPendingSharedCourse(null);
      setReplyingTo(null);

      await sendConversationMessage(selectedConvId, {
        conversationId: selectedConvId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName || 'Scholar',
        senderAvatarUrl: currentUser.avatarUrl,
        role: 'user',
        content: userMsgContent,
        isAiTagged,
        sharedResource: draftCourse || undefined,
        attachments: allAttachments.length > 0 ? allAttachments : undefined,
        replyTo: draftReply || undefined,
      });

      if (isAiTagged) {
        setIsAiThinking(true);
        const cleanQuery = trimmed.replace(/@(ai|tutor)/gi, '').trim();
        const contextualPrompt = draftReply
          ? `Referring to "${draftReply.senderName}: ${draftReply.content}" — ${cleanQuery || 'Explain this clearly.'}`
          : cleanQuery || 'Please provide a clear study summary.';
        const convSubject = activeConversation?.subject || 'General';
        const convSyllabus = activeConversation?.syllabus || currentUser.targetExam || 'ZIMSEC';

        try {
          const aiReply = await onAskAi(contextualPrompt, {
            subject: convSubject,
            syllabus: convSyllabus,
          });

          await sendConversationMessage(selectedConvId, {
            conversationId: selectedConvId,
            senderUid: 'epique_ai_tutor',
            senderName: 'Epique AI Tutor',
            role: 'assistant',
            content: aiReply.text,
            isAiTagged: true,
          });
        } catch (aiErr) {
          console.error('AI Tutor tag error:', aiErr);
          await sendConversationMessage(selectedConvId, {
            conversationId: selectedConvId,
            senderUid: 'epique_ai_tutor',
            senderName: 'Epique AI Tutor',
            role: 'assistant',
            content:
              'Epique AI Tutor is momentarily busy handling sessions. Please tag @ai again shortly.',
            isAiTagged: true,
          }).catch(() => {});
        } finally {
          setIsAiThinking(false);
        }
      }
    } catch (err) {
      // Restore user draft on send failure so nothing is lost
      setMessageInput(draftText);
      setAudioBlobUrl(draftAudioUrl);
      setAudioBase64(draftAudioB64);
      setRecordSeconds(draftSecs);
      setPendingAttachments(draftFiles);
      setPendingSharedCourse(draftCourse);
      setReplyingTo(draftReply);
      setChatError(
        formatUiFirebaseError(
          err,
          'Could not send message. Please check your connection and try again.',
        ),
      );
    } finally {
      setSendingMessage(false);
    }
  };

  // Voice recording (auto-capped at 45s for crisp, reliable Firestore payload size)
  const startRecordingAudio = async () => {
    setChatError(null);
    setShowAttachMenu(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const blobUrl = URL.createObjectURL(audioBlob);

        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          if (getCurrentAttachmentChars(result.length) > MAX_TOTAL_ATTACHMENT_CHARS) {
            URL.revokeObjectURL(blobUrl);
            setChatError('Voice note exceeded 680 KB limit. Try recording a shorter note.');
            return;
          }
          setAudioBlobUrl(blobUrl);
          setAudioBase64(result);
        };
        reader.readAsDataURL(audioBlob);

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (next >= MAX_VOICE_SECONDS && mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
            setIsRecordingAudio(false);
            if (recordTimerRef.current) {
              clearInterval(recordTimerRef.current);
              recordTimerRef.current = null;
            }
          }
          return next;
        });
      }, 1000);
    } catch {
      setChatError('Microphone access denied or audio device unavailable.');
    }
  };

  const stopRecordingAudio = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
    }
  };

  const cancelRecordingAudio = () => {
    stopRecordingAudio();
    setAudioBlobUrl(null);
    setAudioBase64(null);
    setRecordSeconds(0);
  };

  const playInlineAudio = (id: string, audioUrl: string) => {
    if (playingAudioId === id) {
      audioPlayerRef.current?.pause();
      setPlayingAudioId(null);
    } else {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(audioUrl);
      audioPlayerRef.current = audio;
      setPlayingAudioId(id);
      audio.play().catch(() => setPlayingAudioId(null));
      audio.onended = () => setPlayingAudioId(null);
      audio.onerror = () => setPlayingAudioId(null);
    }
  };

  const openGroupInfoModal = () => {
    if (!activeConversation) return;
    setEditGroupName(activeConversation.name || '');
    setEditGroupSubject(activeConversation.subject || 'Mathematics');
    setEditGroupSyllabus(activeConversation.syllabus || 'ZIMSEC');
    setEditGroupTopic(activeConversation.topic || '');
    setEditGroupPublic(Boolean(activeConversation.isPublic));
    setEditGroupAvatar(activeConversation.avatarUrl || '');
    setGroupInfoError(null);
    setConfirmDeleteGroup(false);
    setShowGroupInfoModal(true);
  };

  const handleSaveGroupDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !editGroupName.trim()) return;
    setSavingGroupInfo(true);
    setGroupInfoError(null);
    try {
      await updateStudyGroupDetails(activeConversation.id, {
        name: editGroupName.trim(),
        subject: editGroupSubject,
        syllabus: editGroupSyllabus,
        topic: editGroupTopic.trim(),
        isPublic: editGroupPublic,
        avatarUrl: editGroupAvatar,
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                name: editGroupName.trim(),
                subject: editGroupSubject,
                syllabus: editGroupSyllabus,
                topic: editGroupTopic.trim(),
                isPublic: editGroupPublic,
                avatarUrl: editGroupAvatar,
              }
            : c,
        ),
      );
      setShowGroupInfoModal(false);
    } catch (err) {
      setGroupInfoError(err instanceof Error ? err.message : 'Unable to save group changes.');
    } finally {
      setSavingGroupInfo(false);
    }
  };

  const handleToggleAdminRole = async (memberUid: string, makeAdmin: boolean) => {
    if (!activeConversation) return;
    setGroupInfoError(null);
    try {
      await setGroupMemberAdmin(activeConversation.id, memberUid, makeAdmin);
    } catch (err) {
      setGroupInfoError(err instanceof Error ? err.message : 'Could not update role.');
    }
  };

  const handleRemoveOrLeaveGroup = async (targetUid: string) => {
    if (!activeConversation) return;
    setGroupInfoError(null);
    try {
      await removeOrLeaveStudyGroup(activeConversation.id, targetUid);
      if (targetUid === currentUser.uid) {
        setShowGroupInfoModal(false);
        setSelectedConvId(null);
        setConversations((prev) => prev.filter((c) => c.id !== activeConversation.id));
      }
    } catch (err) {
      setGroupInfoError(err instanceof Error ? err.message : 'Could not update membership.');
    }
  };

  const handleDeleteGroupConfirm = async () => {
    if (!activeConversation) return;
    setGroupInfoError(null);
    try {
      await deleteStudyGroup(activeConversation.id);
      setShowGroupInfoModal(false);
      setConversations((prev) => prev.filter((c) => c.id !== activeConversation.id));
      setSelectedConvId(null);
    } catch (err) {
      setGroupInfoError(err instanceof Error ? err.message : 'Failed to delete group.');
    }
  };

  const handleForwardMessage = async (targetConvId: string) => {
    if (!forwardingMsg || currentUser.isGuest) return;
    try {
      await sendConversationMessage(targetConvId, {
        conversationId: targetConvId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName || 'Scholar',
        senderAvatarUrl: currentUser.avatarUrl,
        role: 'user',
        content: forwardingMsg.content,
        sharedResource: forwardingMsg.sharedResource,
        attachments: forwardingMsg.attachments,
      });
      setForwardingMsg(null);
      setSelectedConvId(targetConvId);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to forward message.');
    }
  };

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col md:flex-row gap-3 lg:gap-4 h-full overflow-hidden ${
        selectedConvId ? 'pb-0' : 'pb-[70px] md:pb-0'
      }`}
    >
      {/* Hidden File Inputs (Gallery, Camera, Document, Avatars) */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleSelectPhotoAttachment}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleSelectPhotoAttachment}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.doc,.docx,application/pdf"
        className="hidden"
        onChange={handleSelectDocumentAttachment}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleSelectVideoAttachment}
      />
      <input
        ref={createGroupAvatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleCreateGroupAvatarSelect}
      />
      <input
        ref={editGroupAvatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleEditGroupAvatarSelect}
      />

      {/* ================================================================= */}
      {/* LEFT PANEL: Conversations, Scholars Directory & Public Groups     */}
      {/* ================================================================= */}
      <section
        className={`w-full md:w-80 lg:w-[356px] shrink-0 flex flex-col min-h-0 rounded-[26px] bg-white dark:bg-[#16161A] shadow-[0_2px_20px_rgba(0,0,0,0.045)] overflow-hidden ${
          selectedConvId ? 'hidden md:flex' : 'flex flex-1 md:flex-none'
        }`}
      >
        {/* Top Frosted Header & Sleek Scholar ID Pill */}
        <div className="p-3.5 sm:p-4 bg-white/[0.98] dark:bg-[#16161A]/[0.98] md:bg-white/95 md:dark:bg-[#16161A]/95 md:backdrop-blur-xl space-y-3 shrink-0 z-10 border-b border-black/[0.04] dark:border-white/[0.05]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white leading-tight">
                Community
              </h2>
              <button
                type="button"
                onClick={handleCopyAccountId}
                title="Click to copy your Scholar ID"
                className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-[#2C2C34] transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="font-digits font-semibold tracking-tight">{myAccountId}</span>
                {copiedId ? (
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-neutral-400" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenProfileEdit && (
                <button
                  type="button"
                  onClick={onOpenProfileEdit}
                  aria-label="Edit Scholar Profile"
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center hover:opacity-85 transition-opacity"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCreateGroupError(null);
                  setShowCreateGroupModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Circle</span>
              </button>
            </div>
          </div>

          {/* Segmented Pill Nav matching Desktop App Theme */}
          <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] p-1 text-xs font-semibold">
            {(
              [
                { id: 'chats', label: 'Chats', icon: MessageSquare },
                { id: 'friends', label: 'Scholars', icon: Users },
                { id: 'public_groups', label: 'Public', icon: Globe },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-all ${
                    active
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                  {id === 'friends' && incomingRequests.length > 0 && (
                    <span
                      className={`font-digits px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      }`}
                    >
                      {incomingRequests.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Guest Sign-In Gate Notice */}
        {currentUser.isGuest && (
          <div className="mx-3.5 mt-3 p-3 rounded-[20px] bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-between gap-2.5 shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-bold text-neutral-950 dark:text-white">
                Sign in to unlock Study Chats
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                Sync circles, peer DMs & media securely
              </p>
            </div>
            {onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-[11px] font-semibold shrink-0 hover:opacity-90"
              >
                <LogIn className="w-3 h-3" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        )}

        {/* TAB 1: CHATS */}
        {activeTab === 'chats' && (
          <div className="flex-1 flex flex-col min-h-0 relative">
            <div className="px-3.5 pt-2.5 pb-1.5 flex items-center gap-1.5 shrink-0">
              {(['all', 'groups', 'direct'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`px-3 py-1 rounded-full capitalize text-[11px] font-semibold transition-colors ${
                    filterType === t
                      ? 'bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 hover:opacity-85'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar scroll-fade-y p-2 space-y-1">
              {filteredConversations.length === 0 ? (
                <div className="py-12 px-5 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] mx-auto flex items-center justify-center">
                    <MessageSquare className="w-5 h-5 text-neutral-400" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-neutral-900 dark:text-white">
                      No conversations yet
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-[210px] mx-auto">
                      Create a solo or group study circle or connect with scholars.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateGroupModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Study Circle</span>
                  </button>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const meta = getConversationMeta(conv);
                  const isSelected = selectedConvId === conv.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`w-full p-2.5 rounded-[18px] text-left flex items-center gap-3 transition-all ${
                        isSelected
                          ? 'bg-[#F4F4F6] dark:bg-[#222227]'
                          : 'hover:bg-[#F4F4F6]/65 dark:hover:bg-[#222227]/50'
                      }`}
                    >
                      <div className="relative w-11 h-11 rounded-2xl overflow-hidden bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center font-bold text-xs shrink-0">
                        {isImageAvatar(meta.avatarUrl) ? (
                          <img
                            src={meta.avatarUrl}
                            alt={meta.title}
                            className="w-full h-full object-cover"
                          />
                        ) : meta.isGroup ? (
                          <Users className="w-5 h-5" />
                        ) : (
                          <UserIcon className="w-5 h-5" />
                        )}
                        {!meta.isGroup && meta.isOnline && (
                          <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#16161A]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-bold text-sm truncate text-neutral-950 dark:text-white">
                            {meta.title}
                          </h4>
                          {conv.lastMessage && (
                            <span className="text-[10px] text-neutral-400 font-digits shrink-0">
                              {new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {conv.lastMessage?.content
                            ? `${conv.lastMessage.senderName || 'Scholar'}: ${conv.lastMessage.content}`
                            : 'No messages yet'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SCHOLARS & REQUESTS */}
        {activeTab === 'friends' && (
          <div className="flex-1 overflow-y-auto no-scrollbar scroll-fade-y p-3.5 space-y-4">
            {/* Search Box */}
            <div className="p-3.5 rounded-[20px] bg-[#F4F4F6] dark:bg-[#222227] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-950 dark:text-white inline-flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  <span>Find Scholars</span>
                </span>
                <div className="flex gap-1 p-0.5 rounded-full bg-white dark:bg-[#16161A] text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSearchMode('name')}
                    className={`px-2.5 py-0.5 rounded-full transition-colors ${
                      searchMode === 'name'
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'text-neutral-500'
                    }`}
                  >
                    Name
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchMode('id')}
                    className={`px-2.5 py-0.5 rounded-full transition-colors ${
                      searchMode === 'id'
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'text-neutral-500'
                    }`}
                  >
                    ID
                  </button>
                </div>
              </div>

              <form onSubmit={handleSearchScholar} className="flex gap-1.5">
                <input
                  type="text"
                  placeholder={searchMode === 'name' ? 'Search name...' : 'e.g. EPQ-4B9X'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-white dark:bg-[#16161A] font-digits text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
                <button
                  type="submit"
                  disabled={searchingScholar || !searchQuery.trim()}
                  className="px-3.5 py-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] text-xs font-semibold disabled:opacity-50 shrink-0"
                >
                  {searchingScholar ? '...' : 'Go'}
                </button>
              </form>

              {searchError && <p className="text-xs text-red-500 font-medium">{searchError}</p>}
              {actionSuccess && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{actionSuccess}</span>
                </p>
              )}

              {foundScholars.length > 0 && (
                <div className="space-y-2 pt-1">
                  {foundScholars.map((scholar) => (
                    <div
                      key={scholar.uid}
                      className="p-2.5 rounded-[16px] bg-white dark:bg-[#16161A] flex items-center justify-between gap-2 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectScholar?.(scholar)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-85"
                      >
                        <div className="relative w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0 overflow-hidden">
                          {isImageAvatar(scholar.avatarUrl) ? (
                            <img
                              src={scholar.avatarUrl}
                              alt={scholar.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserIcon className="w-4 h-4" />
                          )}
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#16161A] ${
                              scholar.isOnline ? 'bg-emerald-500' : 'bg-neutral-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate text-neutral-950 dark:text-white">
                            {scholar.displayName}
                          </div>
                          <div className="text-[10px] font-digits text-neutral-500 truncate">
                            {scholar.accountId} · {formatLastSeen(scholar.lastSeen, scholar.isOnline)}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendFriendRequest(scholar)}
                        className="px-3 py-1.5 text-[11px] font-semibold rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Privacy-Safe Similar Study Interests Discovery */}
            <div className="p-3.5 rounded-[20px] bg-[#F4F4F6]/80 dark:bg-[#222227]/75 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-950 dark:text-white inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Similar Study Interests</span>
                </span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  Shared subjects only
                </span>
              </div>

              {!(currentUser.interests && currentUser.interests.length > 0) ? (
                <div className="p-3 rounded-[16px] bg-white dark:bg-[#16161A] flex items-center justify-between gap-2">
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
                    Select study subjects in your profile to privately discover peers studying similar topics.
                  </p>
                  {onOpenProfileEdit && (
                    <button
                      type="button"
                      onClick={onOpenProfileEdit}
                      className="px-3 py-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] text-[11px] font-semibold shrink-0"
                    >
                      Select
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedInterestFilter(null)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 transition-colors ${
                        selectedInterestFilter === null
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      All Matches
                    </button>
                    {currentUser.interests.map((topic) => {
                      const activeFilter =
                        selectedInterestFilter?.toLowerCase() === topic.toLowerCase();
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() =>
                            setSelectedInterestFilter(activeFilter ? null : topic)
                          }
                          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 transition-colors ${
                            activeFilter
                              ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                              : 'bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>

                  {loadingInterestMatches ? (
                    <p className="py-3 text-center text-[11px] text-neutral-500 dark:text-neutral-400">
                      Matching shared subjects...
                    </p>
                  ) : visibleInterestMatches.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-neutral-500 dark:text-neutral-400">
                      No new matches for this subject filter yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {visibleInterestMatches.map(({ scholar, sharedInterests }) => {
                        const alreadySent = sentRequestUids.has(scholar.uid);
                        return (
                          <div
                            key={scholar.uid}
                            className="p-2.5 rounded-[16px] bg-white dark:bg-[#16161A] flex items-center justify-between gap-2 shadow-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0 overflow-hidden">
                                {isImageAvatar(scholar.avatarUrl) ? (
                                  <img
                                    src={scholar.avatarUrl}
                                    alt={scholar.displayName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <UserIcon className="w-4 h-4" />
                                )}
                                <span
                                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#16161A] ${
                                    scholar.isOnline ? 'bg-emerald-500' : 'bg-neutral-400'
                                  }`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-xs truncate text-neutral-950 dark:text-white">
                                  {scholar.displayName}
                                </div>
                                <div className="text-[10px] font-digits text-neutral-500 truncate">
                                  {scholar.accountId}
                                  {scholar.targetExam ? ` · ${scholar.targetExam}` : ''}
                                </div>
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {sharedInterests.slice(0, 3).map((subj) => (
                                    <span
                                      key={subj}
                                      className="px-2 py-0.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-[9px] font-semibold text-neutral-700 dark:text-neutral-200"
                                    >
                                      {subj}
                                    </span>
                                  ))}
                                  {sharedInterests.length > 3 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-[9px] font-digits text-neutral-500">
                                      +{sharedInterests.length - 3}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={alreadySent}
                              onClick={() => handleSendFriendRequest(scholar)}
                              className={`px-3 py-1.5 text-[11px] font-semibold rounded-full shrink-0 inline-flex items-center gap-1 ${
                                alreadySent
                                  ? 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-500 cursor-default'
                                  : 'bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D]'
                              }`}
                            >
                              {alreadySent ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Sent</span>
                                </>
                              ) : (
                                <span>Add</span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Incoming Requests */}
            {incomingRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 px-1">
                  Requests ({incomingRequests.length})
                </p>
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-[18px] bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate text-neutral-950 dark:text-white">
                        {req.senderName}
                      </div>
                      <div className="text-[10px] font-digits text-neutral-500">
                        {req.senderAccountId}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRespondRequest(req, true)}
                        className="px-3 py-1 text-xs font-semibold rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D]"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondRequest(req, false)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-full bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Confirmed Friends */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 px-1">
                Study Partners ({friends.length})
              </p>
              {friends.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  No study partners yet. Search scholars by name or ID above.
                </p>
              ) : (
                friends.map((friend) => {
                  const live = presenceMap[friend.friendUid];
                  const resolvedOnline = Boolean(live ? live.isOnline : friend.isOnline);
                  const resolvedLastSeen = live?.lastSeen ?? friend.lastSeen;
                  const resolvedAvatar = live?.avatarUrl || friend.friendAvatarUrl;
                  return (
                  <div
                    key={friend.friendUid}
                    className="p-2.5 rounded-[18px] bg-[#F4F4F6]/65 dark:bg-[#222227]/60 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectScholar?.({
                          uid: friend.friendUid,
                          accountId: friend.friendAccountId,
                          displayName: friend.friendName,
                          avatarUrl: resolvedAvatar,
                          xp: friend.friendXp || 0,
                          streakDays: friend.friendStreak || 0,
                          isOnline: resolvedOnline,
                          lastSeen: resolvedLastSeen,
                          updatedAt: friend.updatedAt,
                        })
                      }
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-85"
                    >
                      <div className="relative w-9 h-9 rounded-full bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0 overflow-hidden">
                        {isImageAvatar(resolvedAvatar) ? (
                          <img
                            src={resolvedAvatar}
                            alt={friend.friendName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserIcon className="w-4 h-4" />
                        )}
                        <span
                          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#16161A] ${
                            resolvedOnline ? 'bg-emerald-500' : 'bg-neutral-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs truncate text-neutral-950 dark:text-white">
                          {friend.friendName}
                        </div>
                        <div className="text-[10px] font-digits text-neutral-500 truncate">
                          {friend.friendAccountId} ·{' '}
                          {formatLastSeen(resolvedLastSeen, resolvedOnline)}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {confirmRemoveFriendUid === friend.friendUid ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await removeFriendFromFirestore(currentUser.uid, friend.friendUid);
                              setFriends((prev) =>
                                prev.filter((f) => f.friendUid !== friend.friendUid),
                              );
                              setConfirmRemoveFriendUid(null);
                            }}
                            className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveFriendUid(null)}
                            className="px-2 py-1 rounded-full bg-white dark:bg-[#16161A] text-[11px] text-neutral-500"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={loadingConv}
                            onClick={() => handleOpenDirectChat(friend)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${friend.friendName}`}
                            onClick={() => setConfirmRemoveFriendUid(friend.friendUid)}
                            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-neutral-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: PUBLIC STUDY GROUPS */}
        {activeTab === 'public_groups' && (
          <div className="flex-1 overflow-y-auto no-scrollbar scroll-fade-y p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={publicGroupQuery}
                  onChange={(e) => setPublicGroupQuery(e.target.value)}
                  placeholder="Search public study groups..."
                  className="w-full rounded-full bg-[#F4F4F6] dark:bg-[#222227] pl-9 pr-3.5 py-2 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />
              </div>
              <button
                type="button"
                aria-label="Refresh public groups"
                onClick={async () => {
                  setRefreshingPublic(true);
                  const fresh = await fetchPublicStudyGroups().catch(() => []);
                  setPublicGroups(fresh);
                  setRefreshingPublic(false);
                }}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingPublic ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {filteredPublicGroups.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-400 space-y-2">
                <Globe className="w-7 h-7 mx-auto opacity-40" />
                <p>No public study groups match. Toggle a new circle as Public to list it here.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPublicGroups.map((group) => {
                  const alreadyMember = group.memberUids.includes(currentUser.uid);
                  const isJoining = joiningGroupId === group.id;
                  return (
                    <div
                      key={group.id}
                      className="p-3 rounded-[20px] bg-[#F4F4F6]/80 dark:bg-[#222227]/70 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-2xl overflow-hidden bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0 font-bold text-xs">
                          {isImageAvatar(group.avatarUrl) ? (
                            <img
                              src={group.avatarUrl}
                              alt={group.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Users className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate text-neutral-950 dark:text-white">
                            {group.name}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {group.subject || 'General'} ·{' '}
                            <span className="font-digits font-semibold">
                              {group.memberUids.length}{' '}
                              {group.memberUids.length === 1 ? 'member' : 'members'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isJoining}
                        onClick={() => handleJoinPublicGroup(group)}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] hover:opacity-90 shrink-0 disabled:opacity-50"
                      >
                        {isJoining ? 'Joining...' : alreadyMember ? 'Open' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* RIGHT PANEL: WhatsApp-Grade Active Conversation Chat Studio        */}
      {/* ================================================================= */}
      <section
        onDragOver={(e) => {
          if (!selectedConvId) return;
          e.preventDefault();
          setIsDraggingOverChat(true);
        }}
        onDragLeave={() => setIsDraggingOverChat(false)}
        onDrop={async (e) => {
          if (!selectedConvId) return;
          e.preventDefault();
          setIsDraggingOverChat(false);
          const file = e.dataTransfer?.files?.[0];
          if (!file) return;
          if (file.type.startsWith('image/')) {
            await processImageAttachment(file);
          } else if (file.type.startsWith('video/')) {
            await processVideoAttachment(file);
          } else {
            if (file.size > 340 * 1024) {
              setChatError('Document must be under 340 KB for fast study chat delivery.');
              return;
            }
            const dataUrl = await fileToDataUrl(file).catch(() => '');
            if (dataUrl && getCurrentAttachmentChars(dataUrl.length) <= MAX_TOTAL_ATTACHMENT_CHARS) {
              setPendingAttachments((prev) => [
                ...prev.slice(0, 3),
                {
                  id: `att_doc_${Date.now()}`,
                  name: file.name,
                  mimeType: file.type || 'application/octet-stream',
                  size: file.size,
                  dataBase64: dataUrl,
                },
              ]);
            }
          }
        }}
        className={`flex-1 flex flex-col min-h-0 rounded-[26px] bg-white dark:bg-[#16161A] shadow-[0_2px_20px_rgba(0,0,0,0.045)] overflow-hidden relative ${
          selectedConvId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {isDraggingOverChat && selectedConvId && (
          <div className="absolute inset-0 z-40 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
            <div className="rounded-[24px] bg-white dark:bg-[#16161A] px-6 py-4 shadow-2xl text-center">
              <Paperclip className="w-6 h-6 mx-auto mb-1.5 text-neutral-900 dark:text-white" />
              <p className="text-xs font-bold text-neutral-950 dark:text-white">
                Drop photo, video, or PDF document to attach
              </p>
            </div>
          </div>
        )}
        {activeConversation && activeConvMeta ? (
          <>
            {/* Sticky Frosted Chat Header */}
            <header className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-white/[0.98] dark:bg-[#16161A]/[0.98] md:bg-white/95 md:dark:bg-[#16161A]/95 md:backdrop-blur-xl border-b border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-2 shrink-0 z-10">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setSelectedConvId(null)}
                  aria-label="Back to conversations"
                  className="md:hidden w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (activeConversation.type === 'group') {
                      openGroupInfoModal();
                    } else {
                      const otherUid = activeConversation.memberUids.find((u) => u !== currentUser.uid);
                      if (otherUid) {
                        openScholarModalByUid(otherUid, activeConvMeta.title, activeConvMeta.avatarUrl);
                      }
                    }
                  }}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-85"
                >
                  <div className="relative w-10 h-10 rounded-2xl overflow-hidden bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center font-bold text-xs shrink-0">
                    {isImageAvatar(activeConvMeta.avatarUrl) ? (
                      <img
                        src={activeConvMeta.avatarUrl}
                        alt={activeConvMeta.title}
                        className="w-full h-full object-cover"
                      />
                    ) : activeConvMeta.isGroup ? (
                      <Users className="w-5 h-5" />
                    ) : (
                      <UserIcon className="w-5 h-5" />
                    )}
                    {!activeConvMeta.isGroup && activeConvMeta.isOnline && (
                      <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#16161A]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base tracking-tight text-neutral-950 dark:text-white truncate leading-tight">
                      {activeConvMeta.title}
                    </h3>
                    {activeConversation.type === 'group' ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                        {activeConversation.memberUids.length}{' '}
                        {activeConversation.memberUids.length === 1 ? 'member' : 'members'} · Tap for info
                      </p>
                    ) : (
                      <p className="text-[11px] font-digits text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                        {formatLastSeen(activeConvMeta.lastSeen, activeConvMeta.isOnline)} · Tap profile
                      </p>
                    )}
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Search messages in chat"
                  onClick={() => setChatSearchOpen((v) => !v)}
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                    chatSearchOpen
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Filter starred messages"
                  onClick={() => setStarredOnly((v) => !v)}
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                    starredOnly
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                      : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${starredOnly ? 'fill-current' : ''}`} />
                </button>

                {activeConversation.type === 'group' && (
                  <button
                    type="button"
                    aria-label="Group info and admin controls"
                    onClick={openGroupInfoModal}
                    className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center hover:opacity-85"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </header>

            {/* In-Chat Search Sub-bar */}
            {chatSearchOpen && (
              <div className="px-4 py-2 bg-[#F4F4F6] dark:bg-[#1E1E24] flex items-center gap-2 border-b border-black/[0.04] dark:border-white/[0.05] shrink-0">
                <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Search conversation..."
                  className="flex-1 bg-transparent text-xs text-neutral-950 dark:text-white focus:outline-none"
                />
                <span className="text-[10px] font-digits text-neutral-500">
                  {filteredMessages.length} matches
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setChatSearchQuery('');
                    setChatSearchOpen(false);
                  }}
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-neutral-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Fady Scroll Messages Feed with Architectural Chat Texture & Scroll-to-Bottom FAB */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={chatScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setIsScrolledUp(distanceFromBottom > 140);
                }}
                className="flex-1 min-h-0 overflow-y-auto no-scrollbar scroll-fade-y bg-[#F7F7F9] dark:bg-[#101014] [background-image:radial-gradient(rgba(20,20,22,0.055)_1px,transparent_1px)] dark:[background-image:radial-gradient(rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:18px_18px] px-3.5 sm:px-5 py-6 space-y-2.5"
              >
                {loadingMsgs && filteredMessages.length === 0 ? (
                  <div className="flex items-center justify-center py-12 text-xs text-neutral-400">
                    Loading messages...
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#1C1C22] shadow-xs flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-neutral-500" />
                    </div>
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      {starredOnly
                        ? 'No starred messages yet'
                        : chatSearchQuery
                          ? 'No matching messages'
                          : 'Send a message, attach files, voice notes, or tag @ai to get study help.'}
                    </p>
                  </div>
                ) : (
                  filteredMessages.map((msg, idx) => {
                    const isMine = msg.senderUid === currentUser.uid;
                    const isAi = msg.role === 'assistant' || msg.senderUid === 'epique_ai_tutor';
                    const isStarred = msg.starredBy?.includes(currentUser.uid);
                    const canModify =
                      !msg.deletedForAll &&
                      (isMine || (activeConversation.type === 'group' && isCurrentUserGroupAdmin));

                    const prevMsg = idx > 0 ? filteredMessages[idx - 1] : null;
                    const showDateHeader =
                      !prevMsg ||
                      formatDayLabel(prevMsg.createdAt) !== formatDayLabel(msg.createdAt);

                    const reactionEntries = msg.reactions
                      ? Object.entries(msg.reactions).filter(([, uids]) => uids.length > 0)
                      : [];

                    const menuOpen = activeMsgMenuId === msg.id;
                    const resolvedSenderAvatar = isAi
                      ? undefined
                      : isMine
                        ? currentUser.avatarUrl
                        : presenceMap[msg.senderUid]?.avatarUrl ||
                          activeConversation.memberDetails?.[msg.senderUid]?.avatarUrl ||
                          msg.senderAvatarUrl;

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateHeader && (
                          <div className="flex justify-center py-1">
                            <span className="px-3 py-1 rounded-full bg-white/95 dark:bg-[#1C1C22]/95 shadow-xs text-[10px] font-semibold font-digits text-neutral-500 dark:text-neutral-400">
                              {formatDayLabel(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          ref={(el) => {
                            msgRefs.current[msg.id] = el;
                          }}
                          className={`flex flex-col transition-all duration-300 ${
                            isMine ? 'items-end' : 'items-start'
                          } ${
                            highlightedMsgId === msg.id
                              ? 'scale-[1.01] ring-2 ring-neutral-900/20 dark:ring-white/30 rounded-[22px] p-1 bg-black/[0.03] dark:bg-white/[0.04]'
                              : ''
                          }`}
                        >
                          <div
                            className={`flex items-end gap-2 max-w-[92%] sm:max-w-[78%] ${
                              isMine ? 'flex-row-reverse' : 'flex-row'
                            }`}
                          >
                            {/* Sender Avatar Beside Message Bubble (Clickable to inspect profile) */}
                            <button
                              type="button"
                              disabled={isAi || !onSelectScholar}
                              onClick={() =>
                                openScholarModalByUid(msg.senderUid, msg.senderName, resolvedSenderAvatar)
                              }
                              aria-label={`View ${msg.senderName} profile`}
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center overflow-hidden shrink-0 mb-0.5 shadow-xs disabled:cursor-default"
                            >
                              {isAi ? (
                                <Bot className="w-3.5 h-3.5" />
                              ) : isImageAvatar(resolvedSenderAvatar) ? (
                                <img
                                  src={resolvedSenderAvatar}
                                  alt={msg.senderName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <UserIcon className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <div
                              className={`group relative min-w-0 flex flex-col ${
                                isMine ? 'items-end' : 'items-start'
                              }`}
                            >
                              {/* Sender Name Above Message */}
                              <div className="flex items-center gap-1.5 mb-1 px-1">
                                {isAi && <Bot className="w-3 h-3 text-neutral-500" />}
                                <button
                                  type="button"
                                  disabled={isAi || !onSelectScholar}
                                  onClick={() =>
                                    openScholarModalByUid(
                                      msg.senderUid,
                                      msg.senderName,
                                      resolvedSenderAvatar,
                                    )
                                  }
                                  className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:underline disabled:no-underline disabled:cursor-default"
                                >
                                  {msg.senderName}
                                </button>
                              </div>

                              {/* Chat Bubble with Contextual Menu Trigger */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`relative rounded-[20px] px-3.5 py-2.5 pr-8 text-sm leading-relaxed transition-shadow ${
                                  isMine
                                    ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] rounded-br-[6px] shadow-[0_3px_12px_rgba(0,0,0,0.1)]'
                                    : 'bg-white dark:bg-[#1C1C22] text-neutral-950 dark:text-neutral-100 rounded-bl-[6px] shadow-[0_2px_10px_rgba(0,0,0,0.04)]'
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-label="Message actions"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteMsgId(null);
                                    setActiveMsgMenuId((curr) => (curr === msg.id ? null : msg.id));
                                  }}
                                  className={`absolute top-2 right-2 w-5 h-5 rounded-full inline-flex items-center justify-center transition-opacity ${
                                    menuOpen
                                      ? 'opacity-100'
                                      : 'opacity-50 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100'
                                  } ${
                                    isMine
                                      ? 'hover:bg-white/15 dark:hover:bg-black/10'
                                      : 'hover:bg-black/5 dark:hover:bg-white/10'
                                  }`}
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>

                                {/* Clickable Reply Quote Preview */}
                                {msg.replyTo && !msg.deletedForAll && (
                                  <button
                                    type="button"
                                    onClick={() => jumpToMessage(msg.replyTo!.id)}
                                    className={`w-full text-left mb-2 px-2.5 py-1.5 rounded-xl border-l-2 text-xs transition-opacity hover:opacity-85 ${
                                      isMine
                                        ? 'bg-white/10 dark:bg-black/5 border-white/60 dark:border-black/40'
                                        : 'bg-[#F4F4F6] dark:bg-[#26262E] border-neutral-500'
                                    }`}
                                  >
                                    <div className="font-bold text-[11px] opacity-90">
                                      {msg.replyTo.senderName}
                                    </div>
                                    <div className="opacity-75 truncate max-w-[240px]">
                                      {msg.replyTo.content}
                                    </div>
                                  </button>
                                )}

                                {/* Inline Edit Mode */}
                                {editingMsgId === msg.id ? (
                                  <div className="space-y-2 min-w-[210px]">
                                    <input
                                      type="text"
                                      value={editingMsgText}
                                      onChange={(e) => setEditingMsgText(e.target.value)}
                                      className="w-full rounded-xl px-2.5 py-1.5 text-xs bg-white text-neutral-950 dark:bg-[#141416] dark:text-white focus:outline-none"
                                    />
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEditingMsgId(null)}
                                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold opacity-80"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (editingMsgText.trim()) {
                                            await editConversationMessage(
                                              activeConversation.id,
                                              msg.id,
                                              editingMsgText,
                                            );
                                          }
                                          setEditingMsgId(null);
                                        }}
                                        className="px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-semibold"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                ) : msg.deletedForAll ? (
                                  <p className="text-xs italic opacity-65 pr-0">
                                    This message was deleted
                                  </p>
                                ) : (
                                  <>
                                    {msg.poll ? (
                                      (() => {
                                        const totalVotes = msg.poll.options.reduce(
                                          (sum, opt) => sum + (opt.voterUids?.length || 0),
                                          0,
                                        );
                                        return (
                                          <div className="min-w-[220px] sm:min-w-[260px] space-y-2.5 py-0.5">
                                            <div className="flex items-start justify-between gap-2">
                                              <div>
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider opacity-70">
                                                  <BarChart2 className="w-3 h-3" />
                                                  {msg.poll.allowMultiple ? 'Multiple Choice Poll' : 'Poll'}
                                                </span>
                                                <p className="text-xs sm:text-sm font-bold leading-snug mt-0.5">
                                                  {msg.poll.question}
                                                </p>
                                              </div>
                                            </div>

                                            <div className="space-y-1.5">
                                              {msg.poll.options.map((opt) => {
                                                const count = opt.voterUids?.length || 0;
                                                const voted = opt.voterUids?.includes(currentUser.uid);
                                                const pct =
                                                  totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                                                return (
                                                  <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => {
                                                      if (!currentUser.isGuest && isAuthSynced) {
                                                        voteInConversationPoll(
                                                          activeConversation.id,
                                                          msg.id,
                                                          opt.id,
                                                          currentUser.uid,
                                                        );
                                                      }
                                                    }}
                                                    className={`relative w-full text-left rounded-xl overflow-hidden px-3 py-2 text-xs transition-colors border ${
                                                      voted
                                                        ? isMine
                                                          ? 'border-white/50 dark:border-black/40 bg-white/15 dark:bg-black/10'
                                                          : 'border-neutral-900 dark:border-white bg-[#F4F4F6] dark:bg-[#26262E]'
                                                        : isMine
                                                          ? 'border-white/15 dark:border-black/15 bg-white/5 dark:bg-black/5'
                                                          : 'border-black/10 dark:border-white/10 bg-[#F9F9FB] dark:bg-[#222229]'
                                                    }`}
                                                  >
                                                    <span
                                                      aria-hidden="true"
                                                      style={{ width: `${pct}%` }}
                                                      className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                                        isMine
                                                          ? 'bg-white/15 dark:bg-black/10'
                                                          : 'bg-neutral-900/10 dark:bg-white/12'
                                                      }`}
                                                    />
                                                    <span className="relative z-10 flex items-center justify-between gap-2">
                                                      <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
                                                        {voted && <Check className="w-3.5 h-3.5 shrink-0" />}
                                                        <span className="truncate">{opt.text}</span>
                                                      </span>
                                                      <span className="font-digits text-[11px] font-bold opacity-80 shrink-0">
                                                        {count} ({pct}%)
                                                      </span>
                                                    </span>
                                                  </button>
                                                );
                                              })}
                                            </div>
                                            <p className="text-[10px] font-digits opacity-65">
                                              {totalVotes} total vote{totalVotes === 1 ? '' : 's'}
                                            </p>
                                          </div>
                                        );
                                      })()
                                    ) : isAi ? (
                                      <MarkdownMath content={msg.content} />
                                    ) : (
                                      <p className="whitespace-pre-wrap break-words text-[13px] sm:text-sm">
                                        {msg.content}
                                      </p>
                                    )}

                                    {/* Shared Study Session / Course Card */}
                                    {msg.sharedResource && (
                                      <div
                                        className={`mt-2 p-2.5 rounded-2xl ${
                                          isMine
                                            ? 'bg-white/10 dark:bg-black/5'
                                            : 'bg-[#F4F4F6] dark:bg-[#26262E]'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                                              {msg.sharedResource.subject || 'Study Session'}
                                            </p>
                                            <p className="text-xs font-bold truncate mt-0.5">
                                              {msg.sharedResource.title}
                                            </p>
                                          </div>
                                          <BookOpen className="w-4 h-4 shrink-0 opacity-75" />
                                        </div>
                                        {msg.sharedResource.type === 'course' && (
                                          <button
                                            type="button"
                                            onClick={() => onOpenCourse(msg.sharedResource!.id)}
                                            className={`mt-2 w-full rounded-full py-1.5 text-[11px] font-semibold transition-opacity hover:opacity-90 ${
                                              isMine
                                                ? 'bg-white text-[#141416] dark:bg-[#141416] dark:text-white'
                                                : 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                                            }`}
                                          >
                                            Open Study Session
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {/* Downloadable Attachments: Image / Video / Audio / PDF & Docs */}
                                    {msg.attachments && msg.attachments.length > 0 && (
                                      <div className="mt-2 space-y-2">
                                        {msg.attachments.map((att) => {
                                          const srcUrl = att.previewUrl || att.dataBase64 || '';
                                          if (att.mimeType.startsWith('image/') && srcUrl) {
                                            return (
                                              <div
                                                key={att.id}
                                                className="relative rounded-2xl overflow-hidden max-w-[260px]"
                                              >
                                                <button
                                                  type="button"
                                                  onClick={() => setLightboxImageUrl(srcUrl)}
                                                  className="block w-full text-left"
                                                >
                                                  <img
                                                    src={srcUrl}
                                                    alt={att.name}
                                                    className="w-full max-h-56 object-cover rounded-2xl"
                                                  />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleDownloadAttachment(att, srcUrl)}
                                                  aria-label={`Download ${att.name || 'image'}`}
                                                  className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white backdrop-blur-xs inline-flex items-center justify-center hover:bg-black/85"
                                                >
                                                  <Download className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            );
                                          }
                                          if (att.mimeType.startsWith('video/') && srcUrl) {
                                            return (
                                              <div
                                                key={att.id}
                                                className={`rounded-2xl overflow-hidden max-w-[280px] ${
                                                  isMine
                                                    ? 'bg-white/10 dark:bg-black/10'
                                                    : 'bg-[#F4F4F6] dark:bg-[#26262E]'
                                                }`}
                                              >
                                                <video
                                                  src={srcUrl}
                                                  controls
                                                  playsInline
                                                  preload="metadata"
                                                  className="w-full max-h-60 bg-black rounded-t-2xl"
                                                />
                                                <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                                                  <div className="min-w-0">
                                                    <p className="font-semibold truncate">{att.name}</p>
                                                    <p className="text-[10px] font-digits opacity-70">
                                                      {formatBytes(att.size)}
                                                    </p>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDownloadAttachment(att, srcUrl)}
                                                    aria-label={`Download ${att.name || 'video'}`}
                                                    className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-black/10 dark:bg-white/10 hover:opacity-80 shrink-0"
                                                  >
                                                    <Download className="w-3.5 h-3.5" />
                                                  </button>
                                                </div>
                                              </div>
                                            );
                                          }
                                          if (att.mimeType.startsWith('audio/') && srcUrl) {
                                            const isPlaying = playingAudioId === att.id;
                                            return (
                                              <div
                                                key={att.id}
                                                className={`flex items-center gap-2.5 p-2 rounded-2xl min-w-[205px] ${
                                                  isMine
                                                    ? 'bg-white/12 dark:bg-black/8'
                                                    : 'bg-[#F4F4F6] dark:bg-[#26262E]'
                                                }`}
                                              >
                                                <button
                                                  type="button"
                                                  aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                                                  onClick={() => playInlineAudio(att.id, srcUrl)}
                                                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
                                                    isMine
                                                      ? 'bg-white text-[#141416] dark:bg-[#141416] dark:text-white'
                                                      : 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                                                  }`}
                                                >
                                                  {isPlaying ? (
                                                    <Pause className="w-3.5 h-3.5" />
                                                  ) : (
                                                    <Play className="w-3.5 h-3.5 ml-0.5" />
                                                  )}
                                                </button>
                                                <div className="min-w-0 flex-1">
                                                  <div className="text-[11px] font-bold truncate">
                                                    {att.name || 'Voice Note'}
                                                  </div>
                                                  <div className="flex items-center gap-0.5 mt-1">
                                                    {[4, 8, 12, 7, 10, 14, 9, 6, 11, 8, 5].map((h, i) => (
                                                      <span
                                                        key={i}
                                                        style={{ height: `${h}px` }}
                                                        className={`w-1 rounded-full ${
                                                          isPlaying ? 'animate-pulse' : ''
                                                        } ${
                                                          isMine
                                                            ? 'bg-white/70 dark:bg-black/50'
                                                            : 'bg-neutral-500/60'
                                                        }`}
                                                      />
                                                    ))}
                                                  </div>
                                                </div>
                                                <button
                                                  type="button"
                                                  onClick={() => handleDownloadAttachment(att, srcUrl)}
                                                  aria-label={`Download ${att.name || 'audio'}`}
                                                  className="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-75 hover:opacity-100 shrink-0"
                                                >
                                                  <Download className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            );
                                          }
                                          return (
                                            <button
                                              key={att.id}
                                              type="button"
                                              onClick={() => handleDownloadAttachment(att, srcUrl)}
                                              className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-2xl text-xs transition-opacity hover:opacity-85 ${
                                                isMine
                                                  ? 'bg-white/12 dark:bg-black/8'
                                                  : 'bg-[#F4F4F6] dark:bg-[#26262E]'
                                              }`}
                                            >
                                              <FileText className="w-4 h-4 shrink-0" />
                                              <div className="min-w-0 flex-1">
                                                <p className="font-semibold truncate">{att.name}</p>
                                                <p className="text-[10px] font-digits opacity-70">
                                                  {formatBytes(att.size)} · Tap to download
                                                </p>
                                              </div>
                                              <Download className="w-3.5 h-3.5 shrink-0" />
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </>
                                )}

                                {/* Timestamp + Star + Read Ticks inside bubble */}
                                <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] font-digits opacity-65">
                                  {isStarred && <Star className="w-2.5 h-2.5 fill-current" />}
                                  {msg.editedAt && !msg.deletedForAll && <span>edited</span>}
                                  <span>
                                    {new Date(msg.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                  {isMine && <CheckCheck className="w-3 h-3" />}
                                </div>
                              </div>

                              {/* Reactions Bar */}
                              {reactionEntries.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1 px-1">
                                  {reactionEntries.map(([emoji, uids]) => {
                                    const iReacted = uids.includes(currentUser.uid);
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() =>
                                          toggleMessageReaction(
                                            activeConversation.id,
                                            msg.id,
                                            emoji,
                                            currentUser.uid,
                                          )
                                        }
                                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-digits shadow-xs transition-colors ${
                                          iReacted
                                            ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                                            : 'bg-white dark:bg-[#222227] text-neutral-800 dark:text-neutral-200'
                                        }`}
                                      >
                                        <span>{emoji}</span>
                                        <span className="font-semibold">{uids.length}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Unified Contextual Action & Emoji Popover */}
                              {menuOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`mt-1.5 w-56 rounded-[20px] bg-white dark:bg-[#222227] shadow-2xl p-1.5 text-xs space-y-1 z-30 border border-black/[0.05] dark:border-white/[0.06] ${
                                    isMine ? 'self-end' : 'self-start'
                                  }`}
                                >
                                  {!msg.deletedForAll && (
                                    <>
                                      <div className="flex items-center justify-between px-1 py-1 rounded-2xl bg-[#F4F4F6] dark:bg-[#18181D]">
                                        {REACTION_EMOJIS.map((emoji) => (
                                          <button
                                            key={emoji}
                                            type="button"
                                            onClick={() => {
                                              toggleMessageReaction(
                                                activeConversation.id,
                                                msg.id,
                                                emoji,
                                                currentUser.uid,
                                              );
                                              setActiveMsgMenuId(null);
                                            }}
                                            className="w-7 h-7 rounded-full hover:bg-white dark:hover:bg-[#2D2D36] text-sm flex items-center justify-center transition-transform hover:scale-110"
                                          >
                                            {emoji}
                                          </button>
                                        ))}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReplyingTo({
                                            id: msg.id,
                                            senderName: msg.senderName,
                                            content: msg.content.slice(0, 140),
                                          });
                                          setActiveMsgMenuId(null);
                                        }}
                                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36]"
                                      >
                                        <Reply className="w-3.5 h-3.5" />
                                        <span>Reply</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleCopyMessageText(msg.id, msg.content)}
                                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36]"
                                      >
                                        {copiedMsgId === msg.id ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                        <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy text'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          toggleStarMessage(activeConversation.id, msg.id, currentUser.uid);
                                          setActiveMsgMenuId(null);
                                        }}
                                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36]"
                                      >
                                        <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                                        <span>{isStarred ? 'Unstar' : 'Star message'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setForwardingMsg(msg);
                                          setActiveMsgMenuId(null);
                                        }}
                                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36]"
                                      >
                                        <Forward className="w-3.5 h-3.5" />
                                        <span>Forward</span>
                                      </button>

                                      {isMine && !isAi && !msg.poll && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMsgId(msg.id);
                                            setEditingMsgText(msg.content);
                                            setActiveMsgMenuId(null);
                                          }}
                                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36]"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                          <span>Edit</span>
                                        </button>
                                      )}
                                    </>
                                  )}

                                  {confirmDeleteMsgId === msg.id ? (
                                    <div className="space-y-1 pt-1 px-1">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await deleteConversationMessageForMe(
                                            activeConversation.id,
                                            msg.id,
                                            currentUser.uid,
                                          );
                                          setMessages((prev) =>
                                            prev.map((m) =>
                                              m.id === msg.id
                                                ? {
                                                    ...m,
                                                    deletedFor: [...(m.deletedFor || []), currentUser.uid],
                                                  }
                                                : m,
                                            ),
                                          );
                                          setConfirmDeleteMsgId(null);
                                          setActiveMsgMenuId(null);
                                        }}
                                        className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#2D2D36] text-neutral-900 dark:text-white py-1.5 text-[11px] font-semibold hover:opacity-90"
                                      >
                                        Delete for me
                                      </button>
                                      {canModify && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await deleteConversationMessageForAll(
                                              activeConversation.id,
                                              msg.id,
                                            );
                                            setConfirmDeleteMsgId(null);
                                            setActiveMsgMenuId(null);
                                          }}
                                          className="w-full rounded-xl bg-red-600 text-white py-1.5 text-[11px] font-semibold hover:opacity-90"
                                        >
                                          Delete for everyone
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMsgId(null)}
                                        className="w-full py-1 text-[11px] text-neutral-500"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMsgId(msg.id)}
                                      className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}

                {isAiThinking && (
                  <div className="flex items-center gap-2 text-xs text-neutral-500 px-2">
                    <Sparkles className="w-3.5 h-3.5 animate-spin" />
                    <span>Epique AI Tutor is preparing a study explanation...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Scroll-to-Bottom Floating Pill Button */}
              {isScrolledUp && (
                <button
                  type="button"
                  aria-label="Scroll to latest messages"
                  onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="absolute bottom-3 right-4 z-20 w-9 h-9 rounded-full bg-white dark:bg-[#222227] text-neutral-900 dark:text-white shadow-lg border border-black/[0.06] dark:border-white/[0.08] inline-flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Inline Error Alert Banner (preserves message draft) */}
            {chatError && (
              <div className="px-4 py-2 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{chatError}</span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {currentUser.isGuest && onSignInGoogle ? (
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
                    >
                      Sign in
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendMessage()}
                      className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
                    >
                      Retry
                    </button>
                  )}
                  <button type="button" onClick={() => setChatError(null)} aria-label="Dismiss error">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Pending Reply Bar */}
            {replyingTo && (
              <div className="px-4 py-2 bg-[#F4F4F6] dark:bg-[#1E1E24] border-t border-black/[0.04] dark:border-white/[0.05] flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="min-w-0 border-l-2 border-[#141416] dark:border-white pl-2.5">
                  <p className="font-bold text-[11px] text-neutral-900 dark:text-white">
                    Replying to {replyingTo.senderName}
                  </p>
                  <p className="text-neutral-500 truncate">{replyingTo.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancel reply"
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-neutral-500 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Pending Attachments & Audio Preview Bar */}
            {(pendingAttachments.length > 0 || pendingSharedCourse || audioBlobUrl) && (
              <div className="px-4 py-2 bg-[#F4F4F6] dark:bg-[#1E1E24] flex flex-wrap items-center gap-2 border-t border-black/[0.04] dark:border-white/[0.05] shrink-0">
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] px-2.5 py-1 text-xs shadow-xs"
                  >
                    {att.mimeType.startsWith('image/') && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                    ) : att.mimeType.startsWith('video/') ? (
                      <Video className="w-3.5 h-3.5 text-neutral-500" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                    <span className="max-w-[120px] truncate font-medium">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAttachments((prev) => prev.filter((p) => p.id !== att.id))
                      }
                    >
                      <X className="w-3 h-3 text-neutral-400" />
                    </button>
                  </div>
                ))}

                {pendingSharedCourse && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] px-3 py-1 text-xs shadow-xs">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span className="max-w-[140px] truncate font-semibold">
                      {pendingSharedCourse.title}
                    </span>
                    <button type="button" onClick={() => setPendingSharedCourse(null)}>
                      <X className="w-3 h-3 text-neutral-400" />
                    </button>
                  </div>
                )}

                {audioBlobUrl && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] px-3 py-1 text-xs shadow-xs">
                    <Mic className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="font-digits font-semibold">
                      Voice Note ({recordSeconds || 1}s)
                    </span>
                    <button type="button" onClick={cancelRecordingAudio}>
                      <X className="w-3 h-3 text-neutral-400" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Sticky Composer Bar — Pinned strictly to bottom on mobile */}
            <footer className="relative p-2.5 sm:px-4 sm:py-3 bg-white/[0.98] dark:bg-[#16161A]/[0.98] md:bg-white/95 md:dark:bg-[#16161A]/95 md:backdrop-blur-xl border-t border-black/[0.05] dark:border-white/[0.06] shrink-0">
              {/* Attachments Popover (Gallery, Camera, Video, Document, Voice Note, Poll, Session) */}
              <AnimatePresence>
                {showAttachMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute bottom-full left-3 mb-2 p-2 rounded-[22px] bg-white dark:bg-[#222227] shadow-2xl border border-black/[0.06] dark:border-white/[0.08] grid grid-cols-2 gap-1.5 z-30 w-72"
                  >
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <ImageIcon className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <Video className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <Camera className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <FileText className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>PDF / Doc</span>
                    </button>
                    <button
                      type="button"
                      onClick={startRecordingAudio}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <Mic className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Voice Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        setShowPollModal(true);
                      }}
                      className="flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <BarChart2 className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Create Poll</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        setShowCoursePickerModal(true);
                      }}
                      className="col-span-2 flex items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F4F4F6] dark:hover:bg-[#2D2D36] text-xs font-semibold text-left"
                    >
                      <Layers className="w-4 h-4 text-neutral-700 dark:text-neutral-200" />
                      <span>Share Study Session</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {isRecordingAudio ? (
                <div className="flex items-center justify-between gap-3 rounded-full bg-red-50 dark:bg-red-950/40 px-4 py-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                    <span className="font-digits">Recording {recordSeconds}s / {MAX_VOICE_SECONDS}s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelRecordingAudio}
                      className="px-3 py-1 rounded-full bg-white dark:bg-[#16161A] text-xs font-semibold text-neutral-700 dark:text-neutral-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={stopRecordingAudio}
                      className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Attach photo, document, voice note, or study session"
                    onClick={() => setShowAttachMenu((v) => !v)}
                    className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                      showAttachMenu
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                        : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0 flex items-center gap-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2 focus-within:ring-2 focus-within:ring-neutral-950 dark:focus-within:ring-white">
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      onPaste={async (e) => {
                        const items = e.clipboardData?.items;
                        if (!items) return;
                        for (let i = 0; i < items.length; i++) {
                          if (items[i].type.startsWith('image/')) {
                            const f = items[i].getAsFile();
                            if (f) {
                              e.preventDefault();
                              await processImageAttachment(f);
                              break;
                            }
                          }
                        }
                      }}
                      placeholder="Message or @ai to ask tutor..."
                      className="flex-1 min-w-0 bg-transparent text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMessageInput((prev) =>
                          prev.includes('@ai') ? prev : `${prev ? `${prev} ` : ''}@ai `,
                        )
                      }
                      title="Tag Epique AI Tutor"
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-[#16161A] text-neutral-700 dark:text-neutral-200 hover:opacity-80 shrink-0"
                    >
                      @ai
                    </button>
                  </div>

                  {!messageInput.trim() &&
                  pendingAttachments.length === 0 &&
                  !pendingSharedCourse &&
                  !audioBase64 ? (
                    <button
                      type="button"
                      aria-label="Record voice note"
                      onClick={startRecordingAudio}
                      className="w-9 h-9 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center shrink-0 hover:opacity-90"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={sendingMessage}
                      aria-label="Send message"
                      className="w-9 h-9 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center shrink-0 hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
              )}
            </footer>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-[22px] bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center">
              <MessageSquare className="w-7 h-7 text-neutral-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                Epique Study Messenger
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-xs mx-auto">
                Pick a study circle or partner on the left to share lessons, photos, voice notes, documents, or collaborate live with @ai.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateGroupModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Study Circle</span>
            </button>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* MODAL 1: CREATE STUDY GROUP (Solo or Multi-Member + Avatar Pic)   */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showCreateGroupModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <motion.form
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onSubmit={handleCreateGroup}
              className="w-full max-w-md rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  New Study Circle
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateGroupModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Group Profile Picture Picker */}
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => createGroupAvatarInputRef.current?.click()}
                  className="relative w-16 h-16 rounded-[20px] overflow-hidden bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center shrink-0 hover:opacity-85 transition-opacity"
                >
                  {groupAvatarUrl ? (
                    <img
                      src={groupAvatarUrl}
                      alt="Group avatar preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-5 h-5 text-neutral-500" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => createGroupAvatarInputRef.current?.click()}
                      className="text-xs font-bold text-neutral-950 dark:text-white hover:underline"
                    >
                      {groupAvatarUrl ? 'Change group photo' : 'Upload group photo'}
                    </button>
                    {groupAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setGroupAvatarUrl('')}
                        className="text-[11px] font-semibold text-red-500 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Optional square image for chat & header
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Circle name (e.g. Form 4 Physics Revision)"
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={groupSubject}
                    onChange={(e) => setGroupSubject(e.target.value)}
                    aria-label="Group subject"
                    className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                  >
                    {SUBJECTS.filter((s) => s !== 'Auto').map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    value={groupSyllabus}
                    onChange={(e) => setGroupSyllabus(e.target.value as SyllabusBoard)}
                    aria-label="Group syllabus"
                    className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                  >
                    {SYLLABUS_BOARDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={groupTopic}
                  onChange={(e) => setGroupTopic(e.target.value)}
                  placeholder="Focus topic (optional)"
                  className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white focus:outline-none"
                />

                <label className="flex items-center justify-between p-3 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      <span>Public Discoverable Group</span>
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      Visible in Public search for scholars to join
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPublicGroup}
                    onChange={(e) => setIsPublicGroup(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white"
                  />
                </label>

                {friends.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      Add Study Partners (optional)
                    </p>
                    <div className="max-h-32 overflow-y-auto space-y-1 no-scrollbar">
                      {friends.map((f) => {
                        const checked = selectedFriendUids.includes(f.friendUid);
                        return (
                          <label
                            key={f.friendUid}
                            className="flex items-center justify-between p-2 rounded-xl bg-[#F4F4F6]/60 dark:bg-[#222227]/60 cursor-pointer text-xs"
                          >
                            <span className="font-semibold">{f.friendName}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedFriendUids((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== f.friendUid)
                                    : [...prev, f.friendUid],
                                )
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {createGroupError && (
                  <p className="text-xs text-red-500 font-medium">{createGroupError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateGroupModal(false)}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingGroup || !groupName.trim()}
                  className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {creatingGroup ? 'Creating...' : 'Create Circle'}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 2: GROUP INFO, ADMIN PROMOTION, EDIT & DELETE GROUP         */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showGroupInfoModal && activeConversation && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-lg rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  Circle Details & Members
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGroupInfoModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Admin Edit Section */}
              {isCurrentUserGroupAdmin ? (
                <form onSubmit={handleSaveGroupDetails} className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => editGroupAvatarInputRef.current?.click()}
                      className="relative w-16 h-16 rounded-[20px] overflow-hidden bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0"
                    >
                      {editGroupAvatar ? (
                        <img
                          src={editGroupAvatar}
                          alt={editGroupName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => editGroupAvatarInputRef.current?.click()}
                          className="text-xs font-bold text-neutral-950 dark:text-white hover:underline"
                        >
                          {editGroupAvatar ? 'Change Group Photo' : 'Upload Group Photo'}
                        </button>
                        {editGroupAvatar && (
                          <button
                            type="button"
                            onClick={() => setEditGroupAvatar('')}
                            className="text-[11px] font-semibold text-red-500 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        Shown in Chats list and group header
                      </p>
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                    placeholder="Group name"
                    className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2 text-sm text-neutral-950 dark:text-white focus:outline-none"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editGroupSubject}
                      onChange={(e) => setEditGroupSubject(e.target.value)}
                      className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold"
                    >
                      {SUBJECTS.filter((s) => s !== 'Auto').map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editGroupSyllabus}
                      onChange={(e) => setEditGroupSyllabus(e.target.value as SyllabusBoard)}
                      className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold"
                    >
                      {SYLLABUS_BOARDS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    value={editGroupTopic}
                    onChange={(e) => setEditGroupTopic(e.target.value)}
                    placeholder="Group description / focus"
                    className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2 text-xs"
                  />

                  <label className="flex items-center justify-between p-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-semibold cursor-pointer">
                    <span>Publicly Discoverable Group</span>
                    <input
                      type="checkbox"
                      checked={editGroupPublic}
                      onChange={(e) => setEditGroupPublic(e.target.checked)}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={savingGroupInfo}
                    className="w-full rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {savingGroupInfo ? 'Saving...' : 'Save Circle Details'}
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227]">
                  <div className="w-12 h-12 rounded-2xl overflow-hidden bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    {activeConversation.avatarUrl ? (
                      <img
                        src={activeConversation.avatarUrl}
                        alt={activeConversation.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{activeConversation.name}</p>
                    <p className="text-xs text-neutral-500">
                      {activeConversation.subject || 'General'}
                      {activeConversation.topic ? ` · ${activeConversation.topic}` : ''}
                    </p>
                  </div>
                </div>
              )}

              {groupInfoError && <p className="text-xs text-red-500 font-medium">{groupInfoError}</p>}

              {/* Add Friends to Group (Admins only) */}
              {isCurrentUserGroupAdmin &&
                friends.some((f) => !activeConversation.memberUids.includes(f.friendUid)) && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Invite Study Partners
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {friends
                        .filter((f) => !activeConversation.memberUids.includes(f.friendUid))
                        .map((f) => (
                          <button
                            key={f.friendUid}
                            type="button"
                            onClick={() =>
                              addMembersToStudyGroup(activeConversation.id, [
                                {
                                  uid: f.friendUid,
                                  accountId: f.friendAccountId,
                                  displayName: f.friendName,
                                  avatarUrl: f.friendAvatarUrl,
                                  role: 'member',
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 text-xs font-semibold hover:opacity-85"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>{f.friendName}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

              {/* Members Roster & Make Admin Controls */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  Members ({activeConversation.memberUids.length})
                </p>
                <div className="space-y-1.5 max-h-52 overflow-y-auto no-scrollbar">
                  {activeConversation.memberUids.map((mUid) => {
                    const info = activeConversation.memberDetails?.[mUid];
                    const live = presenceMap[mUid];
                    const isOwner = mUid === activeConversation.createdBy;
                    const isMemberAdmin =
                      isOwner || Boolean(activeConversation.adminUids?.includes(mUid));
                    const name =
                      live?.displayName ||
                      info?.displayName ||
                      (mUid === currentUser.uid ? currentUser.displayName : 'Scholar');
                    const memberAvatar = live?.avatarUrl || info?.avatarUrl;
                    const memberOnline = mUid === currentUser.uid ? true : Boolean(live?.isOnline);

                    return (
                      <div
                        key={mUid}
                        className="p-2.5 rounded-2xl bg-[#F4F4F6]/70 dark:bg-[#222227]/70 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => openScholarModalByUid(mUid, name, memberAvatar)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-85"
                        >
                          <div className="relative w-8 h-8 rounded-full bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0 overflow-hidden">
                            {isImageAvatar(memberAvatar) ? (
                              <img src={memberAvatar} alt={name} className="w-full h-full object-cover" />
                            ) : (
                              <UserIcon className="w-4 h-4" />
                            )}
                            <span
                              className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-2 ring-[#F4F4F6] dark:ring-[#222227] ${
                                memberOnline ? 'bg-emerald-500' : 'bg-neutral-400'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {name} {mUid === currentUser.uid ? '(You)' : ''}
                            </p>
                            <p className="text-[10px] font-digits text-neutral-500 truncate">
                              {isOwner ? 'Owner' : isMemberAdmin ? 'Admin' : 'Scholar'}
                              {info?.accountId ? ` · ${info.accountId}` : ''}
                              {mUid !== currentUser.uid && live
                                ? ` · ${formatLastSeen(live.lastSeen, live.isOnline)}`
                                : ''}
                            </p>
                          </div>
                        </button>

                        {isCurrentUserGroupAdmin && !isOwner && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleAdminRole(mUid, !isMemberAdmin)}
                              title={isMemberAdmin ? 'Revoke Admin' : 'Make Admin'}
                              className="px-2.5 py-1 rounded-full bg-white dark:bg-[#16161A] text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              {isMemberAdmin ? (
                                <>
                                  <ShieldCheck className="w-3 h-3 text-emerald-500" />
                                  <span>Admin</span>
                                </>
                              ) : (
                                <>
                                  <Shield className="w-3 h-3" />
                                  <span>Make Admin</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOrLeaveGroup(mUid)}
                              title="Remove member"
                              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Leave / Delete Group Footer Actions */}
              <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2">
                {activeConversation.createdBy !== currentUser.uid && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOrLeaveGroup(currentUser.uid)}
                    className="rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 px-4 py-2 text-xs font-semibold"
                  >
                    Leave Circle
                  </button>
                )}

                {isCurrentUserGroupAdmin && (
                  <div className="flex items-center gap-2 ml-auto">
                    {!confirmDeleteGroup ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGroup(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-600 text-white px-4 py-2 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Circle</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleDeleteGroupConfirm}
                          className="rounded-full bg-red-600 text-white px-4 py-2 text-xs font-bold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGroup(false)}
                          className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 3: ATTACH STUDY SESSION / COURSE PICKER                     */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showCoursePickerModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-md rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Share Study Session</h3>
                <button
                  type="button"
                  onClick={() => setShowCoursePickerModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto no-scrollbar space-y-1.5">
                {courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setPendingSharedCourse({
                        type: 'course',
                        id: c.id,
                        title: c.title,
                        subject: c.subject,
                        summary: c.summary,
                      });
                      setShowCoursePickerModal(false);
                    }}
                    className="w-full p-3 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-left hover:opacity-85 transition-opacity"
                  >
                    <p className="text-[10px] font-bold text-neutral-500 uppercase">{c.subject}</p>
                    <p className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                      {c.title}
                    </p>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 4: FORWARD MESSAGE PICKER                                   */}
      {/* ================================================================= */}
      <AnimatePresence>
        {forwardingMsg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-sm rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Forward to Circle or Chat</h3>
                <button
                  type="button"
                  onClick={() => setForwardingMsg(null)}
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto no-scrollbar space-y-1.5">
                {conversations.map((c) => {
                  const meta = getConversationMeta(c);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleForwardMessage(c.id)}
                      className="w-full p-3 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-between text-xs font-bold hover:opacity-85"
                    >
                      <span className="truncate">{meta.title}</span>
                      <Forward className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 5: IMAGE LIGHTBOX                                           */}
      {/* ================================================================= */}
      <AnimatePresence>
        {lightboxImageUrl && (
          <div
            onClick={() => setLightboxImageUrl(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          >
            <div className="relative max-w-3xl max-h-[88dvh]" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxImageUrl(null)}
                aria-label="Close image preview"
                className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-[#141416] shadow-lg inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={lightboxImageUrl}
                alt="Attachment preview"
                className="max-h-[85dvh] rounded-2xl object-contain"
              />
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 6: CREATE LIVE POLL IN CHAT                                 */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showPollModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <motion.form
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onSubmit={handleCreateAndSendPoll}
              className="w-full max-w-md rounded-[26px] bg-white dark:bg-[#16161A] p-5 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-neutral-800 dark:text-white" />
                  <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                    Create Chat Poll
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPollModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1">
                    Question
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="e.g. Which Physics past paper should we solve next?"
                    className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2.5 text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    Options
                  </label>
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        required={idx < 2}
                        maxLength={120}
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[idx] = e.target.value;
                          setPollOptions(next);
                        }}
                        placeholder={`Option ${idx + 1}`}
                        className="flex-1 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-3.5 py-2 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          aria-label={`Remove option ${idx + 1}`}
                          onClick={() =>
                            setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="w-7 h-7 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center text-neutral-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {pollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:opacity-80 pt-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add option
                    </button>
                  )}
                </div>

                <label className="flex items-center justify-between p-3 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] cursor-pointer text-xs font-semibold">
                  <span>Allow multiple selections</span>
                  <input
                    type="checkbox"
                    checked={pollAllowMultiple}
                    onChange={(e) => setPollAllowMultiple(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPollModal(false)}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    sendingPoll ||
                    !pollQuestion.trim() ||
                    pollOptions.filter((o) => o.trim()).length < 2
                  }
                  className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {sendingPoll ? 'Sending...' : 'Send Poll'}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
