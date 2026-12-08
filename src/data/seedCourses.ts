import type { Course, HighlightNote, LeaderboardEntry, StudyMessage } from '../types/study';
import { PRESET_DIAGRAMS } from '../utils/diagramEngine';
import { ZIMSEC_COURSES, ZIMSEC_SEED_MESSAGES } from './zimsecCourses';

import { SELF_HOSTED_SUBJECT_COVERS } from './subjectArtwork';

export const HERO_ARTWORK = '/src/assets/images/hero_study_atelier_1796658630790.jpg';

const now = Date.now();
const day = 1000 * 60 * 60 * 24;

const EXTRA_SUBJECT_COURSES: Course[] = [
  {
    id: 'course_geography_tectonics',
    ownerId: 'guest_scholar',
    title: 'Plate Tectonics, Volcanoes & Landforms',
    subject: 'Geography',
    syllabus: 'ZIMSEC',
    topicCode: 'GEOG 4022 · Topic 1',
    summary: 'Subduction trenches, continental uplift, rift valleys, and river landform dynamics.',
    coverImage: SELF_HOSTED_SUBJECT_COVERS.Geography,
    mastery: 0,
    messageCount: 1,
    offlineCached: true,
    subtopics: ['Plate Boundaries', 'Subduction & Trench Arcs', 'Folding & Faulting'],
    createdAt: now - 46 * day,
    updatedAt: now - 46 * 3600000,
  },
  {
    id: 'course_cs_algorithms',
    ownerId: 'guest_scholar',
    title: 'Algorithms, Logic Gates & Data Structures',
    subject: 'Computer Science',
    syllabus: 'ZIMSEC',
    topicCode: 'CS 4021 · Topic 1',
    summary: 'Boolean truth tables, binary search efficiency, sorting traces, and pseudocode flow.',
    coverImage: SELF_HOSTED_SUBJECT_COVERS['Computer Science'],
    mastery: 0,
    messageCount: 1,
    offlineCached: true,
    subtopics: ['Binary & Hexadecimal', 'Logic Gates (AND/OR/NAND)', 'Searching & Sorting'],
    createdAt: now - 47 * day,
    updatedAt: now - 47 * 3600000,
  },
  {
    id: 'course_economics_markets',
    ownerId: 'guest_scholar',
    title: 'Demand, Supply & Market Equilibrium',
    subject: 'Economics',
    syllabus: 'ZIMSEC',
    topicCode: 'ECON 4050 · Topic 1',
    summary: 'Price elasticity, equilibrium shifts, consumer surplus, and government intervention.',
    coverImage: SELF_HOSTED_SUBJECT_COVERS.Economics,
    mastery: 0,
    messageCount: 1,
    offlineCached: true,
    subtopics: ['Law of Demand & Supply', 'Elasticity of Demand', 'Price Controls'],
    createdAt: now - 48 * day,
    updatedAt: now - 48 * 3600000,
  },
  {
    id: 'course_history_chimurenga',
    ownerId: 'guest_scholar',
    title: 'Pre-Colonial Kingdoms & Liberation History',
    subject: 'History',
    syllabus: 'ZIMSEC',
    topicCode: 'HIST 4044 · Topic 1',
    summary: 'Great Zimbabwe statecraft, trade networks, Mutapa diplomacy, and constitutional milestones.',
    coverImage: SELF_HOSTED_SUBJECT_COVERS.History,
    mastery: 0,
    messageCount: 1,
    offlineCached: true,
    subtopics: ['Great Zimbabwe & Trade', 'Mutapa & Rozvi States', 'Colonial Treaties & Independence'],
    createdAt: now - 49 * day,
    updatedAt: now - 49 * 3600000,
  },
  {
    id: 'course_english_comprehension',
    ownerId: 'guest_scholar',
    title: 'Summary Writing, Register & Essay Craft',
    subject: 'English',
    syllabus: 'ZIMSEC',
    topicCode: 'ENG 4005 · Paper 1–2',
    summary: 'Structured summary condensation, register nuance, persuasive rhetoric, and grammatical precision.',
    coverImage: SELF_HOSTED_SUBJECT_COVERS.English,
    mastery: 0,
    messageCount: 1,
    offlineCached: true,
    subtopics: ['Summary Word Limits', 'Tone & Register', 'Argumentative Composition'],
    createdAt: now - 50 * day,
    updatedAt: now - 50 * 3600000,
  },
];

const EXTRA_MESSAGES: Record<string, StudyMessage[]> = {
  course_geography_tectonics: [
    {
      id: 'msg_geo_1',
      ownerId: 'guest_scholar',
      courseId: 'course_geography_tectonics',
      role: 'assistant',
      content: `### Convergent Subduction Dynamics

When dense basaltic oceanic lithosphere ($\\rho \\approx 3.0\\text{ g/cm}^3$) collides with buoyant granitic continental crust ($\\rho \\approx 2.7\\text{ g/cm}^3$), the oceanic slab undergoes subduction into the asthenosphere:

1. **Ocean Trench Formation**: Downward flexure creates deep bathymetric trenches.
2. **Flux Melting**: Water trapped in hydrated minerals lowers the mantle melting point, generating rising buoyant magma.
3. **Volcanic Arc**: Magma breaches the overriding plate roughly $150\\text{–}300\\text{ km}$ inland from the trench axis.`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.subductionZone,
      keywords: [
        { term: 'subduction', definition: 'Sinking of a denser tectonic plate beneath a lighter plate at a convergent margin.' },
      ],
      predictiveTip: 'Compare oceanic-continental vs. oceanic-oceanic subduction arcs in your next review.',
      createdAt: now - 3 * day - 60000,
    },
  ],
  course_cs_algorithms: [
    {
      id: 'msg_cs_1',
      ownerId: 'guest_scholar',
      courseId: 'course_cs_algorithms',
      role: 'assistant',
      content: `### Binary Search & Boolean Logic Fundamentals

Binary search inspects the midpoint of a **sorted array**, halving the remaining search interval on every comparison:

$$\\text{Steps} \\le \\lceil \\log_2(N + 1) \\rceil$$

Unlike linear search ($O(n)$), binary search locates any record among $1\\,000\\,000$ sorted items in at most **20 comparisons**.`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.csBinarySearch,
      widgets: [
        {
          id: 'cs_code_binary_search',
          kind: 'code_runner',
          title: 'Interactive Binary Search Lab',
          language: 'python',
          code: `nums = [2, 5, 8, 12, 16, 23, 38, 56]\ntarget = 23\nlow = 0\nhigh = len(nums) - 1\nsteps = 0\n\nwhile low <= high:\n    mid = (low + high) // 2\n    steps = steps + 1\n    print("Step", steps, "mid index", mid, "value", nums[mid])\n    if nums[mid] == target:\n        print("Found target at index", mid)\n        break\n    elif nums[mid] < target:\n        low = mid + 1\n    else:\n        high = mid - 1`,
          expectedOutput: 'Step 1 mid index 3 value 12\nStep 2 mid index 5 value 23\nFound target at index 5',
          explanation: 'Binary search cuts the search window in half on every probe, finding 23 in just 2 steps.',
          hint: 'Try changing target = 56 or target = 2 to see how low and high shift!',
        },
        {
          id: 'cs_mcq_1',
          kind: 'multiple_choice',
          title: 'Algorithm Complexity Check',
          question: 'What prerequisite MUST hold before binary search can run correctly?',
          options: [
            'The dataset must be sorted in order',
            'The array length must be a prime number',
            'All elements must be positive integers',
            'Each item must appear twice',
          ],
          correctIndex: 0,
          explanation: 'Comparing the middle element only eliminates half the array when elements are ordered.',
        },
      ],
      createdAt: now - 4 * day,
    },
  ],
  course_economics_markets: [
    {
      id: 'msg_econ_1',
      ownerId: 'guest_scholar',
      courseId: 'course_economics_markets',
      role: 'assistant',
      content: `### Market Equilibrium & Elasticity

At market equilibrium, **quantity demanded equals quantity supplied** ($Q_d = Q_s$), clearing excess shortages or surpluses:

$$\\text{PED} = \\frac{\\%\\Delta Q_d}{\\%\\Delta P}$$

Goods with few substitutes exhibit **inelastic demand** ($|\\text{PED}| < 1$), so raising price increases total producer revenue.`,
      hasDiagram: false,
      createdAt: now - 5 * day,
    },
  ],
  course_history_chimurenga: [
    {
      id: 'msg_hist_1',
      ownerId: 'guest_scholar',
      courseId: 'course_history_chimurenga',
      role: 'assistant',
      content: `### Statecraft & Trade at Great Zimbabwe

Great Zimbabwe flourished ($11\\text{th}–15\\text{th}$ centuries) through control of gold mining, cattle wealth, and Indian Ocean trade links via Sofala with Swahili city-states. Monumental dry-stone *madzimbabwe* enclosures symbolized political legitimacy and sacred leadership.`,
      hasDiagram: false,
      createdAt: now - 6 * day,
    },
  ],
  course_english_comprehension: [
    {
      id: 'msg_eng_1',
      ownerId: 'guest_scholar',
      courseId: 'course_english_comprehension',
      role: 'assistant',
      content: `### ZIMSEC English Summary Precision

High-scoring summaries isolate **exact content points** in continuous prose inside the strict word ceiling ($150–160$ words):

- Strip examples, metaphors, and repeated statistics unless essential.
- Link consecutive points smoothly with discourse markers (*furthermore*, *consequently*, *moreover*).
- Stay strictly factual without adding personal opinion.`,
      hasDiagram: false,
      createdAt: now - 7 * day,
    },
  ],
};

export const SEED_COURSES: Course[] = [...ZIMSEC_COURSES, ...EXTRA_SUBJECT_COURSES];

export const SEED_MESSAGES: Record<string, StudyMessage[]> = {
  ...ZIMSEC_SEED_MESSAGES,
  ...EXTRA_MESSAGES,
};

export const SEED_HIGHLIGHTS: HighlightNote[] = [
  {
    id: 'hl_seed_1',
    ownerId: 'guest_scholar',
    courseId: 'zimsec_phys_02_kinematics',
    courseTitle: 'Kinematics, Newton’s Laws & Momentum',
    excerpt: 'At terminal velocity, downward weight equals upward air drag so net force and acceleration are zero.',
    color: 'cobalt',
    createdAt: now - 1 * day,
  },
  {
    id: 'hl_seed_2',
    ownerId: 'guest_scholar',
    courseId: 'course_geography_tectonics',
    courseTitle: 'Plate Tectonics, Volcanoes & Landforms',
    excerpt: 'Water released from the subducting oceanic slab lowers mantle melting temperature, creating volcanic arcs inland.',
    color: 'emerald',
    createdAt: now - 2 * day,
  },
];

export const SEED_LEADERBOARD: LeaderboardEntry[] = [
  {
    uid: 'scholar_amara',
    displayName: 'Amara Okafor',
    topSubject: 'Physics',
    xp: 2840,
    streakDays: 19,
    masteryAvg: 91,
    coursesCompleted: 7,
    updatedAt: now - 3600000,
  },
  {
    uid: 'scholar_kenji',
    displayName: 'Kenji Takahashi',
    topSubject: 'Mathematics',
    xp: 2490,
    streakDays: 14,
    masteryAvg: 88,
    coursesCompleted: 6,
    updatedAt: now - 7200000,
  },
  {
    uid: 'scholar_elena',
    displayName: 'Elena Rostova',
    topSubject: 'Chemistry',
    xp: 2110,
    streakDays: 11,
    masteryAvg: 85,
    coursesCompleted: 5,
    updatedAt: now - 10800000,
  },
  {
    uid: 'scholar_mateo',
    displayName: 'Mateo Silva',
    topSubject: 'Biology',
    xp: 1620,
    streakDays: 8,
    masteryAvg: 79,
    coursesCompleted: 4,
    updatedAt: now - 14400000,
  },
];
