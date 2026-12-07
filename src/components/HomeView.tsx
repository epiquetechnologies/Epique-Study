import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Course } from '../types/study';
import { HERO_ARTWORK } from '../data/seedCourses';

interface HomeViewProps {
  courses: Course[];
  onSelectCourse: (courseId: string) => void;
  onCreateCourse: (title: string, subject: string) => string;
  onStartNewSession: (subject: string, prompt: string) => void;
  userName: string;
}

const SUBJECTS = [
  'Mathematics',
  'Physics',
  'Geography',
  'Calculus',
  'Chemistry',
  'Biology',
  'Economics',
  'Computer Science',
] as const;

const SUBJECT_COVERS: Record<string, string> = {
  Mathematics: '/src/assets/images/course_calculus_waves_1796658632221.jpg',
  Physics: '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
  Geography: '/src/assets/images/course_geography_earth_1796658631936.jpg',
  Calculus: '/src/assets/images/course_calculus_waves_1796658632221.jpg',
  Chemistry: '/src/assets/images/course_organic_chem_1796658632762.jpg',
  Biology: '/src/assets/images/course_organic_chem_1796658632762.jpg',
  Economics: '/src/assets/images/course_geography_earth_1796658631936.jpg',
  'Computer Science': '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
};

const SUBJECT_DEFAULT_PROMPTS: Record<string, string> = {
  Mathematics: 'Explain quadratic equations and how to solve them step by step with a parabola graph.',
  Physics: 'Draw a free-body diagram of forces on a block sliding down an inclined plane.',
  Geography: 'Illustrate how a rain shadow desert forms across a coastal mountain range.',
  Calculus: 'Visualize the definite integral as a Riemann sum approaching continuous area.',
  Chemistry: 'Draw the tetrahedral sp3 geometry of methane and explain the 109.5° angle.',
  Biology: 'Diagram cellular respiration across glycolysis, Krebs cycle, and oxidative phosphorylation.',
  Economics: 'Graph supply and demand equilibrium shifts and deadweight loss under a price ceiling.',
  'Computer Science': 'Visualize binary search tree traversal and time complexity step by step.',
};

function formatRelativeDay(ts: number): string {
  const diffDays = Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays}d ago`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  courses,
  onSelectCourse,
  onCreateCourse,
  onStartNewSession,
  userName,
}) => {
  const [heroSubject, setHeroSubject] = useState<string>('Mathematics');
  const [heroPrompt, setHeroPrompt] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'mastery'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Mathematics');

  const filterSubjects = useMemo(() => {
    const set = new Set<string>(['All', ...courses.map((c) => c.subject), 'Mathematics', 'Physics', 'Calculus', 'Geography', 'Chemistry']);
    return Array.from(set);
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses
      .filter((c) => (subjectFilter === 'All' ? true : c.subject === subjectFilter))
      .filter(
        (c) =>
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q),
      )
      .sort((a, b) => (sortBy === 'recent' ? b.updatedAt - a.updatedAt : b.mastery - a.mastery));
  }, [courses, subjectFilter, searchQuery, sortBy]);

  const latestCourse = courses[0];

  const handleStartHeroSession = (e: React.FormEvent) => {
    e.preventDefault();
    const promptToSend =
      heroPrompt.trim() ||
      SUBJECT_DEFAULT_PROMPTS[heroSubject] ||
      SUBJECT_DEFAULT_PROMPTS.Mathematics;
    onStartNewSession(heroSubject, promptToSend);
    setHeroPrompt('');
  };

  const handleNewCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateCourse(newTitle.trim(), newSubject);
    setNewTitle('');
    setShowNewCourse(false);
  };

  return (
    <div className="space-y-7 pb-24 md:pb-12">
      {/* Compact Greeting + Prompt Bar */}
      <motion.section
        initial={{ y: 8 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Hello, {userName}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-neutral-950 dark:text-white mt-0.5 text-balance">
              What do you want to master today?
            </h1>
          </div>

          {latestCourse && (
            <button
              type="button"
              onClick={() => onSelectCourse(latestCourse.id)}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] px-4 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 shadow-[0_2px_12px_rgba(0,0,0,0.04)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Resume {latestCourse.subject}
            </button>
          )}
        </div>

        {/* Borderless Prompt Capsule + Solid Action Trigger */}
        <form onSubmit={handleStartHeroSession} className="space-y-3">
          <div className="flex items-center gap-2 rounded-full bg-white dark:bg-[#16161A] p-1.5 pl-4 shadow-[0_4px_20px_rgba(0,0,0,0.05)] focus-within:ring-2 focus-within:ring-neutral-950 dark:focus-within:ring-white transition-shadow">
            <Sparkles className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={heroPrompt}
              onChange={(e) => setHeroPrompt(e.target.value)}
              aria-label="Topic or question for new session"
              placeholder={`Ask ${heroSubject} or start a live session...`}
              className="flex-1 min-w-0 bg-transparent text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Start</span>
              <span className="hidden sm:inline">Start New Session</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Horizontal Scroll Subject Filters with Fady Fog Ends */}
          <div
            data-testid="hero-subject-scroll"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x-fog px-5 -mx-2 py-0.5"
          >
            {SUBJECTS.map((subj) => {
              const active = heroSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setHeroSubject(subj)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D] shadow-xs'
                      : 'bg-white/90 dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300 shadow-[0_1px_6px_rgba(0,0,0,0.03)] hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </form>
      </motion.section>

      {/* Featured Monochrome Studio Hero Banner */}
      <motion.section
        initial={{ y: 8 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.28, delay: 0.04 }}
        className="grid grid-cols-12 gap-3 sm:gap-5 items-center rounded-[22px] sm:rounded-[24px] bg-[#141416] dark:bg-[#16161A] text-white p-3.5 sm:p-5 shadow-[0_10px_28px_rgba(0,0,0,0.09)]"
      >
        <div className="col-span-8 sm:col-span-7 lg:col-span-8 space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-medium text-neutral-200">
            <span>Epique Study Studio</span>
            <span>·</span>
            <span>Live Whiteboard</span>
          </div>

          <h2 className="text-sm sm:text-xl lg:text-2xl font-bold tracking-tight leading-snug text-balance">
            Visual lessons with live diagrams, formulas, and voice coaching.
          </h2>
          <p className="hidden sm:block text-xs text-neutral-300 max-w-xl leading-snug line-clamp-2">
            Work through equations, physics vectors, calculus curves, or landforms side-by-side on an interactive board saved offline.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() =>
                onStartNewSession(
                  heroSubject,
                  heroPrompt.trim() ||
                    SUBJECT_DEFAULT_PROMPTS[heroSubject] ||
                    SUBJECT_DEFAULT_PROMPTS.Mathematics,
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-white text-[#141416] pl-3 pr-1 py-1 text-[11px] sm:text-xs font-semibold hover:opacity-95 active:scale-[0.98] transition-all"
            >
              <span>Launch {heroSubject}</span>
              <span className="w-6 h-6 rounded-full bg-[#141416] text-white inline-flex items-center justify-center">
                <ArrowUpRight className="w-3 h-3" />
              </span>
            </button>

            {latestCourse && (
              <button
                type="button"
                onClick={() => onSelectCourse(latestCourse.id)}
                className="sm:hidden inline-flex items-center gap-1 rounded-full bg-white/10 text-white px-2.5 py-1.5 text-[11px] font-medium"
              >
                <BookOpen className="w-3 h-3" />
                Resume
              </button>
            )}
          </div>
        </div>

        {/* Compact margined, all-corner rounded illustration inside hero */}
        <div className="col-span-4 sm:col-span-5 lg:col-span-4">
          <div className="rounded-[16px] sm:rounded-[18px] bg-white/10 p-1.5 sm:p-2">
            <div className="aspect-square sm:aspect-[16/10] w-full rounded-[12px] sm:rounded-[13px] overflow-hidden bg-neutral-900">
              <img
                src={HERO_ARTWORK}
                alt="Epique Study geometric notebook, prism, and compass"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[12px] sm:rounded-[13px]"
              />
            </div>
          </div>
        </div>
      </motion.section>

      {/* Saved Courses Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Saved Courses
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Tap any course to continue your notes and whiteboard
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNewCourse((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16161A] text-neutral-950 dark:text-white px-4 py-2 text-xs font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Course
          </button>
        </div>

        {showNewCourse && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleNewCourseSubmit}
            className="rounded-[24px] bg-white dark:bg-[#16161A] p-4 shadow-[0_4px_20px_rgba(0,0,0,0.05)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Course title (e.g., Quadratic Algebra & Conics)"
              required
              className="flex-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2.5 text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
            />
            <select
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              aria-label="Select course subject"
              className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2.5 text-sm text-neutral-950 dark:text-white focus:outline-none"
            >
              {SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
            >
              Create
            </button>
          </motion.form>
        )}

        {/* Horizontal Fady-Fog Course Filters & Search Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div
            data-testid="course-filter-scroll"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x-fog px-5 -mx-2 py-0.5 md:max-w-xl"
          >
            {filterSubjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSubjectFilter(subj)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subjectFilter === subj
                    ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                    : 'bg-white dark:bg-[#16161A] text-neutral-600 dark:text-neutral-300 shadow-[0_1px_6px_rgba(0,0,0,0.03)] hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter courses"
                placeholder="Search courses..."
                className="w-full rounded-full bg-white dark:bg-[#16161A] pl-9 pr-4 py-2 text-xs text-neutral-950 dark:text-white shadow-[0_1px_8px_rgba(0,0,0,0.04)] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'mastery')}
              aria-label="Sort courses"
              className="rounded-full bg-white dark:bg-[#16161A] px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 shadow-[0_1px_8px_rgba(0,0,0,0.04)] focus:outline-none"
            >
              <option value="recent">Recent</option>
              <option value="mastery">Mastery</option>
            </select>
          </div>
        </div>

        {/* Courses Grid */}
        {filteredCourses.length === 0 ? (
          <div className="rounded-[24px] bg-white dark:bg-[#16161A] p-10 text-center shadow-[0_2px_16px_rgba(0,0,0,0.04)]">
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No courses match your filter. Start a new session above to begin.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {filteredCourses.map((course, index) => {
              const imgSrc =
                course.coverImage ||
                SUBJECT_COVERS[course.subject] ||
                SUBJECT_COVERS.Physics;
              return (
                <motion.button
                  key={course.id}
                  type="button"
                  initial={{ y: 8 }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.14) }}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onSelectCourse(course.id)}
                  className="group text-left rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.045)] hover:shadow-[0_10px_28px_rgba(0,0,0,0.08)] transition-all flex flex-col overflow-hidden"
                >
                  <div className="p-2 sm:p-2.5 pb-0">
                    <div className="relative aspect-[4/3] w-full rounded-[18px] overflow-hidden bg-neutral-100 dark:bg-[#222227]">
                      <img
                        src={imgSrc}
                        alt={`${course.title} cover illustration`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover rounded-[18px] group-hover:scale-[1.04] transition-transform duration-300"
                      />
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 pt-2.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300 truncate">
                          {course.subject}
                        </span>
                        <span className="shrink-0">{formatRelativeDay(course.updatedAt)}</span>
                      </div>
                      <h3 className="mt-1 text-sm sm:text-base font-bold text-neutral-950 dark:text-white leading-snug line-clamp-2">
                        {course.title}
                      </h3>
                      <p className="mt-1 hidden sm:line-clamp-2 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                        {course.summary}
                      </p>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-2.5">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-tabular text-neutral-500 dark:text-neutral-400">
                          <span>Mastery</span>
                          <span className="text-neutral-900 dark:text-neutral-200 font-semibold">
                            {course.mastery}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#F0F0F3] dark:bg-[#25252B] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#141416] dark:bg-white transition-all"
                            style={{ width: `${course.mastery}%` }}
                          />
                        </div>
                      </div>

                      <span className="w-8 h-8 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
