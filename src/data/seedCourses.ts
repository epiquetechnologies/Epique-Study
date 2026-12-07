import type { Course, HighlightNote, LeaderboardEntry, StudyMessage } from '../types/study';
import { PRESET_DIAGRAMS } from '../utils/diagramEngine';

export const HERO_ARTWORK = '/src/assets/images/hero_study_atelier_1796658630790.jpg';

const now = Date.now();
const day = 1000 * 60 * 60 * 24;

export const SEED_COURSES: Course[] = [
  {
    id: 'course_physics_mechanics',
    ownerId: 'guest_scholar',
    title: 'Kinematics & Vector Mechanics',
    subject: 'Physics',
    summary: 'Projectile trajectories, parabolic symmetry, and orthogonal velocity components.',
    coverImage: '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
    mastery: 0,
    messageCount: 0,
    offlineCached: true,
    createdAt: now - 7 * day,
    updatedAt: now - 1 * day,
  },
  {
    id: 'course_geography_tectonics',
    ownerId: 'guest_scholar',
    title: 'Plate Tectonics & Landforms',
    subject: 'Geography',
    summary: 'Subduction trenches, continental uplift, and deltaic sediment transport.',
    coverImage: '/src/assets/images/course_geography_earth_1796658631936.jpg',
    mastery: 0,
    messageCount: 0,
    offlineCached: true,
    createdAt: now - 10 * day,
    updatedAt: now - 3 * day,
  },
  {
    id: 'course_calculus_integrals',
    ownerId: 'guest_scholar',
    title: 'Riemann Sums & Wave Integrals',
    subject: 'Calculus',
    summary: 'Connecting discrete area partitions to the Fundamental Theorem of Calculus.',
    coverImage: '/src/assets/images/course_calculus_waves_1796658632221.jpg',
    mastery: 0,
    messageCount: 0,
    offlineCached: true,
    createdAt: now - 14 * day,
    updatedAt: now - 2 * day,
  },
  {
    id: 'course_chemistry_lattices',
    ownerId: 'guest_scholar',
    title: 'Molecular Orbital & Crystal Geometry',
    subject: 'Chemistry',
    summary: 'Tetrahedral hybridization, bond angles, and crystalline lattice symmetry.',
    coverImage: '/src/assets/images/course_organic_chem_1796658632762.jpg',
    mastery: 0,
    messageCount: 0,
    offlineCached: true,
    createdAt: now - 20 * day,
    updatedAt: now - 6 * day,
  },
];

export const SEED_MESSAGES: Record<string, StudyMessage[]> = {
  course_physics_mechanics: [
    {
      id: 'msg_phys_1',
      ownerId: 'guest_scholar',
      courseId: 'course_physics_mechanics',
      role: 'user',
      content: 'How do horizontal and vertical velocities behave during projectile motion, and what determines maximum height?',
      hasDiagram: false,
      createdAt: now - 1 * day - 120000,
    },
    {
      id: 'msg_phys_2',
      ownerId: 'guest_scholar',
      courseId: 'course_physics_mechanics',
      role: 'assistant',
      content: `### Independent Orthogonal Motion

In ideal projectile motion (neglecting air resistance), gravity acts strictly along the vertical axis. That decouples the trajectory into two clean equations:

- **Horizontal motion** maintains constant velocity:
  $$v_x = v_0 \\cos(\\theta), \\quad x(t) = v_0 \\cos(\\theta) \\, t$$
- **Vertical motion** experiences uniform downward acceleration $g = 9.81\\text{ m/s}^2$:
  $$v_y(t) = v_0 \\sin(\\theta) - gt$$

At the apex $H_{\\max}$, the vertical velocity momentarily vanishes ($v_y = 0$), giving:

$$H_{\\max} = \\frac{v_0^2 \\sin^2(\\theta)}{2g}$$

Look at the live diagram on your whiteboard: notice how $v_x$ stays unchanged at the peak while $\\vec{g}$ pulls straight down. **If you double the launch speed $v_0$, by what factor does $H_{\\max}$ increase?**`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.projectileMotion,
      predictiveTip: 'Review vertical velocity sign reversal before solving range asymmetry problems.',
      createdAt: now - 1 * day - 60000,
    },
  ],
  course_geography_tectonics: [
    {
      id: 'msg_geo_1',
      ownerId: 'guest_scholar',
      courseId: 'course_geography_tectonics',
      role: 'user',
      content: 'Draw and explain how a convergent subduction zone forms both an ocean trench and a volcanic arc.',
      hasDiagram: false,
      createdAt: now - 3 * day - 120000,
    },
    {
      id: 'msg_geo_2',
      ownerId: 'guest_scholar',
      courseId: 'course_geography_tectonics',
      role: 'assistant',
      content: `### Convergent Subduction Dynamics

When dense basaltic **oceanic lithosphere** ($\\rho \\approx 3.0\\text{ g/cm}^3$) collides with buoyant granitic **continental crust** ($\\rho \\approx 2.7\\text{ g/cm}^3$), the oceanic slab bends downward into the asthenosphere:

1. **Ocean Trench Formation**: The downward flexure creates deep bathymetric trenches (such as the Mariana or Peru-Chile Trench).
2. **Flux Melting**: At $100\\text{–}150\\text{ km}$ depth, water trapped in hydrated minerals lowers the mantle melting point, generating rising buoyant magma.
3. **Volcanic Arc**: Magma breaches the overriding plate roughly $150\\text{–}300\\text{ km}$ inland from the trench axis.

**Interactive check:** Why do the deepest earthquakes occur progressively farther inland along the subducting Wadati-Benioff zone?`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.subductionZone,
      predictiveTip: 'Compare oceanic-continental vs. oceanic-oceanic subduction arcs in your next review.',
      createdAt: now - 3 * day - 60000,
    },
  ],
  course_calculus_integrals: [
    {
      id: 'msg_calc_1',
      ownerId: 'guest_scholar',
      courseId: 'course_calculus_integrals',
      role: 'user',
      content: 'Show visually why Riemann sums converge to the definite integral $\\int_a^b f(x)\\,dx$.',
      hasDiagram: false,
      createdAt: now - 2 * day - 120000,
    },
    {
      id: 'msg_calc_2',
      ownerId: 'guest_scholar',
      courseId: 'course_calculus_integrals',
      role: 'assistant',
      content: `### From Discrete Rectangles to Continuous Area

Partitioning $[a, b]$ into $n$ uniform subintervals of width $\\Delta x = \\frac{b - a}{n}$ lets us sum rectangular slices:

$$S_n = \\sum_{i=1}^{n} f(x_i^*) \\, \\Delta x$$

As $n \\to \\infty$ ($\\Delta x \\to 0$), the stair-step approximation error shrinks to zero for any continuous function, yielding the exact signed area:

$$\\int_a^b f(x)\\,dx = \\lim_{n \\to \\infty} \\sum_{i=1}^{n} f(x_i^*) \\, \\Delta x = F(b) - F(a)$$

Try sketching a narrower rectangle partition on the whiteboard next to the curve!`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.riemannIntegral,
      predictiveTip: 'Practice u-substitution with trigonometric bounds next.',
      createdAt: now - 2 * day - 60000,
    },
  ],
  course_chemistry_lattices: [
    {
      id: 'msg_chem_1',
      ownerId: 'guest_scholar',
      courseId: 'course_chemistry_lattices',
      role: 'user',
      content: 'Why does methane adopt a $109.5^\\circ$ tetrahedral bond angle instead of $90^\\circ$?',
      hasDiagram: false,
      createdAt: now - 6 * day - 120000,
    },
    {
      id: 'msg_chem_2',
      ownerId: 'guest_scholar',
      courseId: 'course_chemistry_lattices',
      role: 'assistant',
      content: `### VSEPR & $sp^3$ Hybridization

Four equivalent $sp^3$ hybrid orbitals arrange themselves in 3D space to maximize angular separation and minimize electron-pair repulsion. The exact tetrahedral angle satisfies:

$$\\theta = \\arccos\\left(-\\frac{1}{3}\\right) \\approx 109.47^\\circ$$

A flat $90^\\circ$ square-planar geometry leaves bonding pairs much closer together in a single plane, increasing electrostatic potential energy.`,
      hasDiagram: true,
      diagram: PRESET_DIAGRAMS.crystalLattice,
      predictiveTip: 'High forgetting-risk detected: schedule a 25-minute VSEPR refresh today.',
      createdAt: now - 6 * day - 60000,
    },
  ],
};

export const SEED_HIGHLIGHTS: HighlightNote[] = [
  {
    id: 'hl_seed_1',
    ownerId: 'guest_scholar',
    courseId: 'course_physics_mechanics',
    courseTitle: 'Kinematics & Vector Mechanics',
    excerpt: 'H_max = (v_0^2 sin^2(θ)) / (2g) — vertical velocity momentarily vanishes at the apex while v_x stays constant.',
    color: 'cobalt',
    createdAt: now - 1 * day,
  },
  {
    id: 'hl_seed_2',
    ownerId: 'guest_scholar',
    courseId: 'course_geography_tectonics',
    courseTitle: 'Plate Tectonics & Landforms',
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
    topSubject: 'Calculus',
    xp: 2490,
    streakDays: 14,
    masteryAvg: 88,
    coursesCompleted: 6,
    updatedAt: now - 7200000,
  },
  {
    uid: 'scholar_elena',
    displayName: 'Elena Rostova',
    topSubject: 'Geography',
    xp: 2110,
    streakDays: 11,
    masteryAvg: 85,
    coursesCompleted: 5,
    updatedAt: now - 10800000,
  },
  {
    uid: 'scholar_mateo',
    displayName: 'Mateo Silva',
    topSubject: 'Chemistry',
    xp: 1620,
    streakDays: 8,
    masteryAvg: 79,
    coursesCompleted: 4,
    updatedAt: now - 14400000,
  },
];
