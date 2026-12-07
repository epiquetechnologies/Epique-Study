export type ThemeMode = 'light' | 'dark';

export type NavSection = 'home' | 'studio' | 'ranks' | 'profile';

export type DiagramPrimitiveKind =
  | 'line'
  | 'arrow'
  | 'circle'
  | 'rect'
  | 'arc'
  | 'curve'
  | 'polygon'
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
  w?: number;
  h?: number;
  startAngle?: number;
  endAngle?: number;
  points?: DiagramPoint[];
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

export interface StudyMessage {
  id: string;
  ownerId: string;
  courseId: string;
  role: 'user' | 'assistant';
  content: string;
  hasDiagram: boolean;
  diagram?: DiagramSpec;
  predictiveTip?: string;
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
  mastery: number;
  messageCount: number;
  offlineCached: boolean;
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
  displayName: string;
  avatarUrl?: string;
  themePreference: ThemeMode;
  xp: number;
  streakDays: number;
  studyMinutes: number;
  masteryAvg: number;
  isGuest: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  topSubject: string;
  xp: number;
  streakDays: number;
  masteryAvg: number;
  coursesCompleted: number;
  updatedAt: number;
}

export interface PredictiveCourseForecast {
  courseId: string;
  title: string;
  subject: string;
  currentMastery: number;
  retentionScore: number;
  predicted7DayMastery: number;
  reviewPriority: 'High' | 'Medium' | 'Low';
  recommendedMinutes: number;
}

export interface TrajectoryPoint {
  dayLabel: string;
  projectedScore: number;
  baselineScore: number;
}

export interface AppSettings {
  theme: ThemeMode;
  editorialSerif: boolean;
  autoSpeak: boolean;
  autoDrawDiagrams: boolean;
  autoCacheOffline: boolean;
  voiceRate: number;
}
