export type ThemeMode = 'light' | 'dark';

export type NavSection = 'home' | 'studio' | 'community' | 'ranks' | 'profile';

export type SyllabusBoard = 'ZIMSEC' | 'Cambridge IGCSE' | 'IB Diploma' | 'General';

export type TtsProvider = 'gemini' | 'elevenlabs' | 'browser';

export type GeminiVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type CourseSortOption = 'custom' | 'recent' | 'syllabus' | 'title' | 'subject';

export type DiagramPrimitiveKind =
  | 'line'
  | 'arrow'
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'arc'
  | 'curve'
  | 'polygon'
  | 'path'
  | 'text';

export interface DiagramPoint {
  x: number;
  y: number;
}

export interface DiagramStep {
  id: string;
  kind: DiagramPrimitiveKind;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  rotation?: number;
  w?: number;
  h?: number;
  startAngle?: number;
  endAngle?: number;
  points?: DiagramPoint[];
  d?: string;
  label?: string;
  color?: string;
  fill?: string;
  dashed?: boolean;
  strokeWidth?: number;
}

export interface DiagramSpec {
  title: string;
  subject: string;
  caption?: string;
  steps: DiagramStep[];
}

export interface KeywordDefinition {
  term: string;
  definition: string;
}

export interface ReferenceImage {
  url: string;
  title: string;
  source: string;
  caption?: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  previewUrl?: string;
  dataBase64?: string;
  textExcerpt?: string;
}

export type WidgetThemeAccent =
  | 'emerald'
  | 'cobalt'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'teal'
  | 'slate';

export interface MultipleChoiceWidget {
  id: string;
  kind: 'multiple_choice';
  title?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SelectBlankWidget {
  id: string;
  kind: 'select_blank';
  title?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  promptParts: string[];
  blanks: Array<{
    options: string[];
    correctOption: string;
  }>;
  explanation: string;
}

export interface SortOrderWidget {
  id: string;
  kind: 'sort_order';
  title?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  instruction: string;
  correctItems: string[];
  explanation: string;
}

export interface StructuredBreakdownWidget {
  id: string;
  kind: 'structured_breakdown';
  title: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  markTotal?: number;
  steps: Array<{
    label: string;
    prompt: string;
    answer: string;
  }>;
}

export interface CodeRunnerWidget {
  id: string;
  kind: 'code_runner';
  title: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  language: 'python' | 'javascript' | 'pseudocode' | 'sql' | 'html';
  code: string;
  expectedOutput?: string;
  explanation?: string;
  hint?: string;
}

export interface CustomThemeWidget {
  id: string;
  kind: 'custom_widget';
  mode: 'cards' | 'compare' | 'timeline' | 'scenario';
  title: string;
  subtitle?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  items: Array<{
    label: string;
    detail: string;
    formula?: string;
    example?: string;
  }>;
  takeaway?: string;
}

export interface DynamicUiElement {
  id: string;
  type:
    | 'slider'
    | 'toggle'
    | 'stepper'
    | 'button'
    | 'input'
    | 'select'
    | 'meter'
    | 'stat'
    | 'callout';
  label: string;
  stateKey?: string;
  valueExpr?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: string[];
  placeholder?: string;
  description?: string;
  variant?: 'primary' | 'secondary' | 'accent';
}

export interface DynamicUiTrigger {
  id: string;
  on: 'click' | 'change' | 'threshold';
  targetIdOrKey: string;
  conditionExpr?: string;
  instruction: string;
  sendDataKeys?: string[];
  autoSendToAi?: boolean;
}

export interface DynamicUiWidget {
  id: string;
  kind: 'dynamic_ui';
  title: string;
  subtitle?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  initialState: Record<string, string | number | boolean>;
  elements: DynamicUiElement[];
  triggers?: DynamicUiTrigger[];
  takeaway?: string;
}

export interface EducationalResource {
  id: string;
  title: string;
  snippet: string;
  url: string;
  source: 'Wikipedia' | 'Open Library' | 'OpenAlex' | 'PubChem';
  meta?: string;
}

export interface QuizTestQuestion {
  id: string;
  prompt: string;
  type?: 'mcq' | 'short';
  options?: string[];
  correctIndex?: number;
  sampleAnswer?: string;
  explanation: string;
}

export interface QuizTestWidget {
  id: string;
  kind: 'quiz_test';
  title: string;
  subject?: string;
  badge?: string;
  accent?: WidgetThemeAccent;
  questions: QuizTestQuestion[];
}

export type StudyWidget =
  | MultipleChoiceWidget
  | SelectBlankWidget
  | SortOrderWidget
  | StructuredBreakdownWidget
  | CodeRunnerWidget
  | CustomThemeWidget
  | DynamicUiWidget
  | QuizTestWidget;

export interface TextbookSubtopic {
  id: string;
  title: string;
  content: string;
  keywords?: KeywordDefinition[];
  diagram?: DiagramSpec;
  widgets?: StudyWidget[];
}

export interface StudyMessage {
  id: string;
  ownerId: string;
  courseId: string;
  role: 'user' | 'assistant';
  content: string;
  hasDiagram: boolean;
  diagram?: DiagramSpec;
  referenceImages?: ReferenceImage[];
  attachments?: Array<Pick<ChatAttachment, 'id' | 'name' | 'mimeType' | 'size' | 'previewUrl'>>;
  predictiveTip?: string;
  keywords?: KeywordDefinition[];
  widgets?: StudyWidget[];
  createdAt: number;
  animateReveal?: boolean;
}

export interface Course {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  summary: string;
  coverImage: string;
  mastery?: number;
  messageCount: number;
  offlineCached: boolean;
  syllabus?: SyllabusBoard;
  topicCode?: string;
  subtopics?: string[];
  subtopicLessons?: TextbookSubtopic[];
  customOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export type HighlightColor = 'amber' | 'cobalt' | 'emerald' | 'ink';

export interface HighlightNote {
  id: string;
  ownerId: string;
  courseId: string;
  courseTitle: string;
  excerpt: string;
  color: HighlightColor;
  createdAt: number;
}

export interface UserProfile {
  uid: string;
  email?: string;
  accountId?: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  gradeLevel?: string;
  targetExam?: SyllabusBoard;
  interests?: string[];
  role?: 'scholar' | 'admin';
  friendCount?: number;
  themePreference: ThemeMode;
  xp: number;
  dailyXpHistory?: Record<string, number>;
  streakDays: number;
  lastStreakDate?: string;
  weeklyStudyDays?: string[];
  studyMinutes: number;
  masteryAvg?: number;
  betaUnlocked?: boolean;
  betaCodeHash?: string;
  isOnline?: boolean;
  lastSeen?: number;
  isGuest: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ScholarDirectoryEntry {
  accountId: string;
  uid: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  gradeLevel?: string;
  targetExam?: SyllabusBoard;
  interests?: string[];
  xp: number;
  streakDays: number;
  isOnline?: boolean;
  lastSeen?: number;
  updatedAt: number;
}

export interface FriendRequest {
  id: string;
  senderUid: string;
  senderAccountId: string;
  senderName: string;
  senderAvatarUrl?: string;
  receiverUid: string;
  receiverAccountId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
  updatedAt: number;
}

export interface FriendEntry {
  id: string;
  friendUid: string;
  friendAccountId: string;
  friendName: string;
  friendAvatarUrl?: string;
  friendXp: number;
  friendStreak: number;
  isOnline?: boolean;
  lastSeen?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SharedStudyResource {
  type: 'course' | 'session' | 'flashcards' | 'audio';
  id: string;
  title: string;
  subject: string;
  summary?: string;
  excerpt?: string;
  audioBase64?: string;
  audioDurationSec?: number;
  coursePayload?: Partial<Course>;
}

export interface ConversationMemberInfo {
  uid: string;
  displayName: string;
  accountId?: string;
  avatarUrl?: string;
  role?: 'owner' | 'admin' | 'member';
  isOnline?: boolean;
  lastSeen?: number;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  topic?: string;
  subject?: string;
  syllabus?: SyllabusBoard;
  avatarUrl?: string;
  isPublic?: boolean;
  createdBy: string;
  adminUids?: string[];
  memberUids: string[];
  memberDetails?: Record<string, ConversationMemberInfo>;
  lastMessage?: {
    content: string;
    senderUid?: string;
    senderName: string;
    role?: 'user' | 'assistant' | 'system';
    createdAt: number;
  };
  createdAt: number;
  updatedAt: number;
}

export interface ConversationMessageReply {
  id: string;
  senderName: string;
  content: string;
}

export interface ConversationPollOption {
  id: string;
  text: string;
  voterUids: string[];
}

export interface ConversationPoll {
  id: string;
  question: string;
  options: ConversationPollOption[];
  allowMultiple?: boolean;
  createdBy: string;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderAvatarUrl?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  isAiTagged?: boolean;
  sharedResource?: SharedStudyResource;
  attachments?: Array<Pick<ChatAttachment, 'id' | 'name' | 'mimeType' | 'size' | 'previewUrl' | 'dataBase64'>>;
  poll?: ConversationPoll;
  replyTo?: ConversationMessageReply;
  reactions?: Record<string, string[]>;
  starredBy?: string[];
  deletedFor?: string[];
  editedAt?: number;
  deletedForAll?: boolean;
  widgets?: StudyWidget[];
  diagram?: DiagramSpec;
  expiresAt?: number;
  createdAt: number;
}

export interface SystemAnnouncement {
  id: string;
  type: 'report' | 'announcement' | 'challenge' | 'digest';
  title: string;
  summary: string;
  bodyMarkdown: string;
  authorName: string;
  badge?: string;
  actionUrl?: string;
  metrics?: {
    xpGained?: number;
    streakDays?: number;
    activeMinutes?: number;
    topSubject?: string;
    cohortPercentile?: number;
  };
  createdAt: number;
}

export interface UserInboxNotification {
  id: string;
  ownerId: string;
  type: 'weekly_report' | 'streak_alert' | 'friend_request' | 'resource_share' | 'admin_broadcast';
  title: string;
  body: string;
  read: boolean;
  metrics?: {
    xpGained?: number;
    streakDays?: number;
    activeMinutes?: number;
    topSubject?: string;
  };
  actionPayload?: {
    type?: string;
    targetId?: string;
    url?: string;
  };
  createdAt: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  topSubject: string;
  xp: number;
  streakDays: number;
  masteryAvg?: number;
  coursesCompleted: number;
  updatedAt: number;
}

export interface PredictiveCourseForecast {
  courseId: string;
  title: string;
  subject: string;
  sessionCount: number;
  retentionScore: number;
  projectedXpGain: number;
  reviewPriority: 'High' | 'Medium' | 'Low';
  recommendedMinutes: number;
}

export interface TrajectoryPoint {
  dayLabel: string;
  projectedXp: number;
  baselineXp: number;
}

export type AiReliabilityMode = 'adaptive' | 'high_stability' | 'ultra_fast';

export interface AppSettings {
  theme: ThemeMode;
  syllabus: SyllabusBoard;
  editorialSerif: boolean;
  autoSpeak: boolean;
  autoDrawDiagrams: boolean;
  boardUsageRatio?: number;
  autoCacheOffline: boolean;
  voiceRate: number;
  ttsProvider: TtsProvider;
  ttsVoice: string;
  courseSortBy: CourseSortOption;
  aiReliabilityMode?: AiReliabilityMode;
  toneRatio?: number;
  dailyReminderEnabled?: boolean;
  dailyReminderTime?: string;
  lastReminderDate?: string;
}


