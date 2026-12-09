import type {
  Course,
  DiagramSpec,
  KeywordDefinition,
  StudyMessage,
  StudyWidget,
  TextbookSubtopic,
} from '../types/study';
import { PRESET_DIAGRAMS } from '../utils/diagramEngine';

import { SELF_HOSTED_SUBJECT_COVERS } from './subjectArtwork';

const COVERS = {
  Mathematics: SELF_HOSTED_SUBJECT_COVERS.Mathematics,
  Physics: SELF_HOSTED_SUBJECT_COVERS.Physics,
  Chemistry: SELF_HOSTED_SUBJECT_COVERS.Chemistry,
  Biology: SELF_HOSTED_SUBJECT_COVERS.Biology,
};

interface ZimsecTopicSeed {
  id: string;
  code: string;
  subject: 'Mathematics' | 'Physics' | 'Chemistry' | 'Biology';
  title: string;
  summary: string;
  subtopics: string[];
  coreFormula: string;
  keyPrinciples: string[];
  workedExample: string;
  keywords: KeywordDefinition[];
  diagram?: DiagramSpec;
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
  selectBlank: {
    promptParts: string[];
    blanks: Array<{ options: string[]; correctOption: string }>;
    explanation: string;
  };
  sortOrder: {
    instruction: string;
    correctItems: string[];
    explanation: string;
  };
  structured: {
    title: string;
    markTotal: number;
    steps: Array<{ label: string; prompt: string; answer: string }>;
  };
}

const now = Date.now();
const day = 1000 * 60 * 60 * 24;

const ZIMSEC_TOPIC_SEEDS: ZimsecTopicSeed[] = [
  // ======================== ZIMSEC MATHEMATICS (4004) ========================
  {
    id: 'zimsec_math_01_number',
    code: 'MATH 4004 · Topic 1',
    subject: 'Mathematics',
    title: 'Number Concepts, Bounds & Standard Form',
    summary: 'Number sets, recurring decimals, significant figures, upper/lower bounds, ratios, and standard form.',
    subtopics: [
      'Types of Numbers & Primes',
      'Fractions, Decimals & Percentages',
      'Standard Form & Indices',
      'Estimation & Error Bounds',
      'Ratio, Rate & Proportion',
    ],
    coreFormula: '$$a \\times 10^n \\quad (1 \\le a < 10,\\; n \\in \\mathbb{Z}), \\qquad \\text{Bounds: } x \\pm \\frac{1}{2}\\text{ unit}$$',
    keyPrinciples: [
      'A rational number can always be expressed as $\\frac{p}{q}$ ($q \\ne 0$); an irrational number like $\\sqrt{2}$ or $\\pi$ cannot.',
      'To find the upper or lower bound of a rounded quantity, add or subtract half of the rounding unit.',
      'In direct proportion $y = kx$, whereas in inverse proportion $y = \\frac{k}{x}$.',
    ],
    workedExample: 'A ZIMSEC fence side is measured as $12.4\\text{ m}$ correct to 1 d.p. Lower bound $= 12.4 - 0.05 = 12.35\\text{ m}$; upper bound $= 12.4 + 0.05 = 12.45\\text{ m}$. Write $0.00452$ in standard form as $4.52 \\times 10^{-3}$.',
    keywords: [
      { term: 'rational', definition: 'Expressible as an exact fraction p/q of two integers with q non-zero.' },
      { term: 'irrational', definition: 'Non-terminating, non-repeating decimal such as π or √2.' },
      { term: 'proportion', definition: 'Comparison showing two ratios vary together directly or inversely.' },
    ],
    quiz: {
      question: 'What is $0.000704$ written in standard form correct to 2 significant figures?',
      options: ['$7.0 \\times 10^{-4}$', '$7.04 \\times 10^{-4}$', '$7.0 \\times 10^{-3}$', '$0.70 \\times 10^{-3}$'],
      correctIndex: 0,
      explanation: 'Rounding $7.04 \\times 10^{-4}$ to 2 significant figures keeps the first two digits: $7.0 \\times 10^{-4}$.',
    },
    selectBlank: {
      promptParts: ['For a length $L = 8.0\\text{ cm}$ to the nearest $0.1\\text{ cm}$, the lower bound is ', ' cm and the upper bound is ', ' cm.'],
      blanks: [
        { options: ['7.5', '7.95', '7.99'], correctOption: '7.95' },
        { options: ['8.05', '8.5', '8.1'], correctOption: '8.05' },
      ],
      explanation: 'Half of $0.1\\text{ cm}$ is $0.05\\text{ cm}$, giving $[7.95,\\; 8.05)$.',
    },
    sortOrder: {
      instruction: 'Order these numbers from smallest to largest:',
      correctItems: ['3.2 × 10⁻³', '0.031', '4.5%', '1 / 12'],
      explanation: '$0.0032 < 0.031 < 0.045 < 0.0833...$',
    },
    structured: {
      title: 'ZIMSEC Paper 1 Structured Practice: Bounds & Ratio',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A rectangle measures $6.4\\text{ cm}$ by $4.2\\text{ cm}$ (each to 1 d.p.). Calculate its minimum possible perimeter [2].', answer: '$P_{\\min} = 2(6.35 + 4.15) = 2(10.50) = 21.0\\text{ cm}$.' },
        { label: '(b)', prompt: 'Share $\\$450$ between Tariro and Chipo in the ratio $4:5$ [2].', answer: 'Total parts $= 9$. Chipo receives $\\frac{5}{9} \\times 450 = \\$250$; Tariro receives $\\$200$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_02_sets',
    code: 'MATH 4004 · Topic 2',
    subject: 'Mathematics',
    title: 'Sets, Logic & Venn Diagrams',
    summary: 'Set builder notation, union, intersection, complements, and 2- & 3-set word problem modelling.',
    subtopics: [
      'Set Notation & Universal Set',
      'Subsets & Complements',
      'Union & Intersection Rules',
      '2-Set Venn Diagram Equations',
      '3-Set Problem Solving',
    ],
    coreFormula: '$$n(A \\cup B) = n(A) + n(B) - n(A \\cap B), \\qquad A \\cup A\' = \\xi$$',
    keyPrinciples: [
      'The universal set $\\xi$ contains all elements under consideration; $n(A\') = n(\\xi) - n(A)$.',
      'Always fill the innermost intersection $n(A \\cap B \\cap C)$ first when solving 3-set Venn diagrams.',
      'De Morgan laws: $(A \\cup B)\' = A\' \\cap B\'$ and $(A \\cap B)\' = A\' \\cup B\'$.',
    ],
    workedExample: 'In a class of $40$ ZIMSEC candidates, $26$ study Physics, $22$ study Chemistry, and $4$ study neither. Then $n(P \\cup C) = 40 - 4 = 36$, so $n(P \\cap C) = 26 + 22 - 36 = 12$ students take both.',
    keywords: [
      { term: 'theorem', definition: 'Proven rule connecting union, intersection, and cardinality in sets.' },
      { term: 'simultaneous', definition: 'Solving conditions from overlapping Venn regions together.' },
    ],
    quiz: {
      question: 'If $\\xi = \\{1,2,3,4,5,6\\}$, $A = \\{2,4,6\\}$, and $B = \\{1,2,3\\}$, what is $A\' \\cap B$?',
      options: ['$\\{1,3\\}$', '$\\{2\\}$', '$\\{1,3,5\\}$', '$\\{4,6\\}$'],
      correctIndex: 0,
      explanation: '$A\' = \\{1,3,5\\}$; intersecting with $B = \\{1,2,3\\}$ gives $\\{1,3\\}$.',
    },
    selectBlank: {
      promptParts: ['In any two sets $A$ and $B$, if $A \\subset B$ then $A \\cap B =$ ', ' and $A \\cup B =$ ', '.'],
      blanks: [
        { options: ['A', 'B', '∅'], correctOption: 'A' },
        { options: ['B', 'A', 'ξ'], correctOption: 'B' },
      ],
      explanation: 'When $A$ lies completely inside $B$, their overlap is $A$ and their union is $B$.',
    },
    sortOrder: {
      instruction: 'Order the steps to solve a 3-set Venn diagram word problem:',
      correctItems: [
        'Record total universal set n(ξ)',
        'Fill central triple intersection n(A ∩ B ∩ C)',
        'Subtract triple overlap to fill double-only intersections',
        'Calculate remaining single-only regions and outer complement',
      ],
      explanation: 'Working strictly inside-out prevents double-counting elements.',
    },
    structured: {
      title: 'ZIMSEC Paper 2: Set Problem Solving',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'In 50 learners, 30 play Soccer ($S$), 25 play Netball ($N$), and $x$ play both while $5$ play neither. Form an equation in $x$ [2].', answer: '$(30 - x) + x + (25 - x) + 5 = 50 \\implies 60 - x = 50$.' },
        { label: '(b)', prompt: 'Hence find how many play Soccer only [2].', answer: '$x = 10$, so Soccer only $= 30 - 10 = 20$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_03_financial',
    code: 'MATH 4004 · Topic 3',
    subject: 'Mathematics',
    title: 'Financial & Consumer Mathematics',
    summary: 'Simple and compound interest, hire purchase, depreciation, percentage profit/loss, and exchange rates.',
    subtopics: [
      'Percentage Profit, Loss & Discount',
      'Simple Interest',
      'Compound Interest & Depreciation',
      'Hire Purchase Agreements',
      'Currency Exchange, Tax & Commission',
    ],
    coreFormula: '$$I = \\frac{PRT}{100}, \\qquad A = P\\left(1 + \\frac{R}{100}\\right)^n$$',
    keyPrinciples: [
      'Percentage profit or loss is always computed over the original cost price unless stated otherwise.',
      'For compound depreciation, replace $+$ with $-$: $V = P\\left(1 - \\frac{R}{100}\\right)^n$.',
      'Hire purchase total price equals deposit plus all monthly instalments.',
    ],
    workedExample: '$\\$2000$ invested at $6\\%$ p.a. compound interest for $3$ years yields $A = 2000(1.06)^3 = \\$2382.03$, so interest earned $= \\$382.03$.',
    keywords: [
      { term: 'proportion', definition: 'Direct scaling used for currency exchange and unit tax calculations.' },
      { term: 'indices', definition: 'Exponent n in (1 + r)^n representing compounding periods.' },
    ],
    quiz: {
      question: 'A jacket priced at $\\$80$ is sold after a $15\\%$ discount. What is the sale price?',
      options: ['$\\$68$', '$\\$65$', '$\\$72$', '$\\$60$'],
      correctIndex: 0,
      explanation: '$85\\% \\times 80 = 0.85 \\times 80 = \\$68$.',
    },
    selectBlank: {
      promptParts: ['To find original price after a $20\\%$ increase to $\\$360$, divide $\\$360$ by ', ' giving ', '.'],
      blanks: [
        { options: ['1.20', '0.80', '0.20'], correctOption: '1.20' },
        { options: ['$300', '$288', '$320'], correctOption: '$300' },
      ],
      explanation: 'Reverse percentage divides by the multiplier $1.20$: $360 / 1.20 = \\$300$.',
    },
    sortOrder: {
      instruction: 'Order the steps to calculate total interest on a Hire Purchase TV:',
      correctItems: [
        'Subtract deposit from cash price to note cash alternative',
        'Multiply monthly instalment by number of months',
        'Add deposit to total instalments for Hire Purchase price',
        'Subtract cash price from Hire Purchase price for extra interest paid',
      ],
      explanation: 'Compare total HP payout directly against the cash price.',
    },
    structured: {
      title: 'ZIMSEC Commerce Arithmetic Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A solar battery loses $10\\%$ of its value yearly. If bought for $\\$500$, find its value after 2 years [2].', answer: '$V = 500(0.9)^2 = 500(0.81) = \\$405$.' },
        { label: '(b)', prompt: 'Calculate the percentage drop overall after 2 years [2].', answer: '$\\frac{500 - 405}{500} \\times 100\\% = 19\\%$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_04_mensuration',
    code: 'MATH 4004 · Topic 4',
    subject: 'Mathematics',
    title: 'Measures, Mensuration & Similarity',
    summary: 'Perimeter, sectors, prisms, cones, spheres, density-volume relations, and area/volume scale factors.',
    subtopics: [
      'SI Unit Conversions (Area & Volume)',
      'Arc Length & Sector Area',
      'Prisms & Cylinders Surface/Volume',
      'Pyramids, Cones & Spheres',
      'Similar Shapes: Area & Volume Ratios',
    ],
    coreFormula: '$$A_{\\text{sector}} = \\frac{\\theta}{360}\\pi r^2, \\qquad V_{\\text{cone}} = \\frac{1}{3}\\pi r^2 h, \\qquad \\frac{V_1}{V_2} = k^3$$',
    keyPrinciples: [
      'Convert volume units carefully: $1\\text{ m}^3 = 10^6\\text{ cm}^3$ and $1\\text{ litre} = 1000\\text{ cm}^3$.',
      'If linear scale factor between similar solids is $k$, areas scale by $k^2$ and volumes by $k^3$.',
      'Curved surface area of a cone uses slant height $l = \\sqrt{r^2 + h^2}$: $A = \\pi r l$.',
    ],
    workedExample: 'Two similar bottles have heights $10\\text{ cm}$ and $15\\text{ cm}$ ($k = 1.5$). If the smaller holds $240\\text{ ml}$, the larger holds $240 \\times 1.5^3 = 240 \\times 3.375 = 810\\text{ ml}$.',
    keywords: [
      { term: 'mensuration', definition: 'Measurement and calculation of length, area, surface area, and volume.' },
      { term: 'proportion', definition: 'Ratio scaling laws connecting length k, area k², and volume k³.' },
    ],
    quiz: {
      question: 'Two similar cones have surface areas in ratio $4:9$. What is the ratio of their volumes?',
      options: ['$8:27$', '$2:3$', '$16:81$', '$4:9$'],
      correctIndex: 0,
      explanation: 'Area ratio $4:9 \\implies$ length ratio $\\sqrt{4}:\\sqrt{9} = 2:3 \\implies$ volume ratio $2^3:3^3 = 8:27$.',
    },
    selectBlank: {
      promptParts: ['Total surface area of a closed cylinder of radius $r$ and height $h$ equals ', ' $+$ ', '.'],
      blanks: [
        { options: ['2πr²', 'πr²', '4πr²'], correctOption: '2πr²' },
        { options: ['2πrh', 'πrh', 'πrl'], correctOption: '2πrh' },
      ],
      explanation: 'Two circular end caps ($2\\pi r^2$) plus the unrolled rectangular wall ($2\\pi r h$).',
    },
    sortOrder: {
      instruction: 'Order steps to find the volume of a conical frustum:',
      correctItems: [
        'Use similar triangles to find full height H of original cone',
        'Calculate volume of large cone (1/3 π R² H)',
        'Calculate volume of removed top cone (1/3 π r² (H - h))',
        'Subtract top cone volume from large cone volume',
      ],
      explanation: 'A frustum equals the full cone minus the coaxial smaller top cone.',
    },
    structured: {
      title: 'ZIMSEC Paper 2: Sector & Cone Question',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A sector of radius $12\\text{ cm}$ and angle $60^\\circ$ is folded into a cone. Find the arc length in terms of $\\pi$ [2].', answer: '$l_{\\text{arc}} = \\frac{60}{360}(2\\pi \\times 12) = 4\\pi\\text{ cm}$.' },
        { label: '(b)', prompt: 'Find the base radius of the cone formed [2].', answer: '$2\\pi r = 4\\pi \\implies r = 2\\text{ cm}$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_05_graphs',
    code: 'MATH 4004 · Topic 5',
    subject: 'Mathematics',
    title: 'Coordinate Geometry, Kinematics & Variation Graphs',
    summary: 'Gradient, straight-line equations, distance-time & velocity-time graphs, and direct/inverse variation curves.',
    subtopics: [
      'Midpoint, Distance & Gradient',
      'Equation y = mx + c & Perpendicular Lines',
      'Distance-Time & Velocity-Time Graphs',
      'Direct, Inverse, Joint & Partial Variation',
      'Graphical Solution of Equations & Tangents',
    ],
    coreFormula: '$$m = \\frac{y_2 - y_1}{x_2 - x_1}, \\qquad m_1 m_2 = -1, \\qquad \\text{Distance} = \\int v\\,dt$$',
    keyPrinciples: [
      'On a velocity-time graph, the gradient equals acceleration and the area under the curve equals displacement.',
      'Two perpendicular lines satisfy $m_1 \\times m_2 = -1$.',
      'Partial variation models fixed + variable costs: $C = a + bn$.',
    ],
    workedExample: 'Line through $(2,5)$ perpendicular to $y = 2x - 1$: $m_2 = -\\frac{1}{2}$, so $y - 5 = -\\frac{1}{2}(x - 2) \\implies y = -0.5x + 6$.',
    keywords: [
      { term: 'gradient', definition: 'Rate of change Δy/Δx; equals velocity on a d-t graph or acceleration on a v-t graph.' },
      { term: 'tangent', definition: 'Line touching a curve at one point used to estimate instantaneous rate of change.' },
      { term: 'displacement', definition: 'Net distance travelled in a direction, given by area under a velocity-time graph.' },
    ],
    quiz: {
      question: 'A car decelerates uniformly from $20\\text{ m/s}$ to rest in $5\\text{ s}$. What distance does it cover?',
      options: ['$50\\text{ m}$', '$100\\text{ m}$', '$4\\text{ m}$', '$25\\text{ m}$'],
      correctIndex: 0,
      explanation: 'Area of triangle under $v$-$t$ graph $= \\frac{1}{2} \\times 5 \\times 20 = 50\\text{ m}$.',
    },
    selectBlank: {
      promptParts: ['On a velocity-time graph, the gradient gives ', ' and the area under the graph gives ', '.'],
      blanks: [
        { options: ['acceleration', 'distance', 'speed'], correctOption: 'acceleration' },
        { options: ['displacement', 'force', 'gradient'], correctOption: 'displacement' },
      ],
      explanation: '$\\text{slope} = \\Delta v / \\Delta t = a$, while area $= v\\Delta t = s$.',
    },
    sortOrder: {
      instruction: 'Order the steps to find a tangent gradient on a curve at x = 3:',
      correctItems: [
        'Plot smooth quadratic or cubic curve from value table',
        'Locate point on curve at x = 3',
        'Align ruler so it touches only at x = 3 symmetrically',
        'Pick two wide points on the drawn line and compute rise / run',
      ],
      explanation: 'Choosing wide points on the tangent reduces reading error.',
    },
    structured: {
      title: 'ZIMSEC Kinematics Graph Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A line passes through $A(1,3)$ and $B(5,11)$. Find its gradient [2].', answer: '$m = \\frac{11 - 3}{5 - 1} = \\frac{8}{4} = 2$.' },
        { label: '(b)', prompt: 'Write down the equation of the line [2].', answer: '$3 = 2(1) + c \\implies c = 1$, so $y = 2x + 1$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_06_algebra',
    code: 'MATH 4004 · Topic 6',
    subject: 'Mathematics',
    title: 'Algebraic Manipulation, Indices & Formulae',
    summary: 'Expanding brackets, factorising quadratics/difference of squares, fractional equations, indices, and subjects.',
    subtopics: [
      'Expansion & Factorisation (Grouping, DoTS)',
      'Laws of Positive, Zero, Negative & Fractional Indices',
      'Algebraic Fractions Simplification',
      'Changing the Subject of a Formula',
      'Surds & Exact Simplification',
    ],
    coreFormula: '$$a^2 - b^2 = (a-b)(a+b), \\qquad a^{-n} = \\frac{1}{a^n}, \\qquad a^{p/q} = (\\sqrt[q]{a})^p$$',
    keyPrinciples: [
      'Always remove fractions first by multiplying through by the LCM of denominators.',
      'To change the subject when the target letter appears twice, collect its terms on one side and factorise it out.',
      'Negative indices indicate reciprocals, not negative values.',
    ],
    workedExample: 'Evaluate $27^{-2/3} = (\\sqrt[3]{27})^{-2} = 3^{-2} = \\frac{1}{9}$. Factorise $3x^2 - 12 = 3(x^2 - 4) = 3(x-2)(x+2)$.',
    keywords: [
      { term: 'factorisation', definition: 'Expressing an algebraic sum as a product of brackets or factors.' },
      { term: 'indices', definition: 'Power rules governing multiplication, division, roots, and reciprocals.' },
    ],
    quiz: {
      question: 'Simplify $16^{3/4}$:',
      options: ['$8$', '$12$', '$64$', '$4$'],
      correctIndex: 0,
      explanation: '$(\\sqrt[4]{16})^3 = 2^3 = 8$.',
    },
    selectBlank: {
      promptParts: ['Factorising $4x^2 - 25y^2$ yields ', ' using the ', ' identity.'],
      blanks: [
        { options: ['(2x - 5y)(2x + 5y)', '(2x - 5y)²', '2(x - 5y)(x + 5y)'], correctOption: '(2x - 5y)(2x + 5y)' },
        { options: ['difference of two squares', 'perfect square', 'grouping'], correctOption: 'difference of two squares' },
      ],
      explanation: '$(2x)^2 - (5y)^2 = (2x-5y)(2x+5y)$.',
    },
    sortOrder: {
      instruction: 'Order steps to make x the subject in y = (ax + b)/(cx - d):',
      correctItems: [
        'Multiply both sides by denominator (cx - d)',
        'Expand brackets ycx - yd = ax + b',
        'Group all x terms on one side: ycx - ax = b + yd',
        'Factorise x(yc - a) and divide to isolate x',
      ],
      explanation: 'Clear fractions first, expand, gather like terms, then factorise.',
    },
    structured: {
      title: 'ZIMSEC Paper 1 Algebra Drill',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Factorise completely $6x^2 - x - 2$ [2].', answer: '$(3x - 2)(2x + 1)$.' },
        { label: '(b)', prompt: 'Make $u$ the subject of $\\frac{1}{f} = \\frac{1}{u} + \\frac{1}{v}$ [2].', answer: '$\\frac{1}{u} = \\frac{1}{f} - \\frac{1}{v} = \\frac{v - f}{fv} \\implies u = \\frac{fv}{v - f}$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_07_equations',
    code: 'MATH 4004 · Topic 7',
    subject: 'Mathematics',
    title: 'Equations, Quadratics & Linear Inequalities',
    summary: 'Simultaneous linear/non-linear systems, quadratic formula, completing the square, parabola sketching & feasible regions.',
    subtopics: [
      'Linear & Simultaneous Equations',
      'Quadratic Factorisation & Formula',
      'Completing the Square & Vertex Form',
      'Linear Inequalities & Graphical Regions',
      'Word Problems Leading to Quadratics',
    ],
    coreFormula: '$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}, \\qquad y = a(x - h)^2 + k$$',
    keyPrinciples: [
      'Multiplying or dividing an inequality by a negative number reverses the inequality sign.',
      'Use dashed boundary lines for $<$ or $>$ and solid lines for $\\le$ or $\\ge$.',
      'The axis of symmetry of $y = ax^2 + bx + c$ is $x = -\\frac{b}{2a}$.',
    ],
    workedExample: 'Solve $x^2 - 6x + 5 = 0$ by completing the square: $(x - 3)^2 - 4 = 0 \\implies x = 3 \\pm 2 \\implies x = 5$ or $x = 1$. Vertex lies at $(3, -4)$.',
    keywords: [
      { term: 'parabola', definition: 'Symmetrical curve of a quadratic function with a turning point vertex.' },
      { term: 'discriminant', definition: 'b² - 4ac, determining root count and nature.' },
      { term: 'inequality', definition: 'Relation bounded by <, >, ≤, or ≥ defining feasible solution regions.' },
    ],
    diagram: PRESET_DIAGRAMS.quadraticParabola,
    quiz: {
      question: 'What is the vertex of $y = (x - 4)^2 - 3$?',
      options: ['$(4, -3)$', '$(-4, -3)$', '$(4, 3)$', '$(-4, 3)$'],
      correctIndex: 0,
      explanation: 'Minimum occurs when $(x-4)=0 \\implies x=4$, giving $y=-3$.',
    },
    selectBlank: {
      promptParts: ['If the discriminant $b^2 - 4ac < 0$, the quadratic has ', ' and its graph ', ' the $x$-axis.'],
      blanks: [
        { options: ['no real roots', 'two distinct roots', 'one repeated root'], correctOption: 'no real roots' },
        { options: ['does not cross', 'touches at one point', 'cuts twice'], correctOption: 'does not cross' },
      ],
      explanation: 'A negative discriminant has no real square root, so no $x$-intercepts exist.',
    },
    sortOrder: {
      instruction: 'Order the steps to solve a quadratic equation by formula:',
      correctItems: [
        'Rewrite equation into standard form ax² + bx + c = 0',
        'Identify coefficients a, b, and c including signs',
        'Compute discriminant Δ = b² - 4ac carefully',
        'Substitute into (-b ± √Δ)/(2a) for the two roots',
      ],
      explanation: 'Standard form ensures signs of $a$, $b$, $c$ are read cleanly.',
    },
    structured: {
      title: 'ZIMSEC Quadratics & Regions Practice',
      markTotal: 5,
      steps: [
        { label: '(a)', prompt: 'Solve $2x^2 - 5x - 7 = 0$ correct to 2 d.p. [3].', answer: '$x = \\frac{5 \\pm \\sqrt{25 + 56}}{4} = \\frac{5 \\pm 9}{4} \\implies x = 3.50$ or $x = -1.00$.' },
        { label: '(b)', prompt: 'List integer values satisfying $-2 < 2n \\le 6$ [2].', answer: '$-1 < n \\le 3 \\implies n \\in \\{0, 1, 2, 3\\}$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_08_geometry',
    code: 'MATH 4004 · Topic 8',
    subject: 'Mathematics',
    title: 'Geometry, Circle Theorems & Bearings',
    summary: 'Parallel lines, regular polygons, all 7 circle theorems, tangent angles, and 3-figure compass bearings.',
    subtopics: [
      'Angles, Parallel Lines & Polygons',
      'Angle at Centre vs Circumference',
      'Angles in Same Segment & Semicircle',
      'Cyclic Quadrilaterals',
      'Tangents, Alternate Segment Theorem & Bearings',
    ],
    coreFormula: '$$\\text{Sum of interior angles} = (n - 2)180^\\circ, \\qquad \\text{Exterior angle} = \\frac{360^\\circ}{n}$$',
    keyPrinciples: [
      'Angle subtended at the centre is twice the angle at the circumference standing on the same arc.',
      'Opposite angles of a cyclic quadrilateral sum to $180^\\circ$; angle in a semicircle is $90^\\circ$.',
      'Angle between a tangent and chord equals the angle subtended by the chord in the alternate segment.',
    ],
    workedExample: 'If a regular polygon has interior angle $150^\\circ$, each exterior angle $= 180^\\circ - 150^\\circ = 30^\\circ$, so sides $n = \\frac{360^\\circ}{30^\\circ} = 12$.',
    keywords: [
      { term: 'tangent', definition: 'Line perpendicular to radius at point of contact on circle.' },
      { term: 'chord', definition: 'Line segment joining two points on the circumference.' },
      { term: 'bearing', definition: 'Three-digit clockwise angle from North.' },
    ],
    quiz: {
      question: 'Two tangents from an external point $T$ touch a circle at $A$ and $B$. If $\\angle ATB = 50^\\circ$, find $\\angle AOB$ at the centre:',
      options: ['$130^\\circ$', '$50^\\circ$', '$65^\\circ$', '$100^\\circ$'],
      correctIndex: 0,
      explanation: 'Radius $\\perp$ tangent gives two $90^\\circ$ angles in quad $OATB$, so $\\angle AOB = 180^\\circ - 50^\\circ = 130^\\circ$.',
    },
    selectBlank: {
      promptParts: ['If bearing of $B$ from $A$ is $070^\\circ$, then the back-bearing of $A$ from $B$ is ', ' using ', ' angles.'],
      blanks: [
        { options: ['250°', '110°', '290°'], correctOption: '250°' },
        { options: ['co-interior / parallel North lines', 'cyclic quad', 'vertical'], correctOption: 'co-interior / parallel North lines' },
      ],
      explanation: '$70^\\circ + 180^\\circ = 250^\\circ$ because North lines at $A$ and $B$ are parallel.',
    },
    sortOrder: {
      instruction: 'Order the steps to prove opposite angles of a cyclic quad sum to 180°:',
      correctItems: [
        'Join two opposite vertices to the centre O forming angles 2x and 2y',
        'Apply angle at centre = 2 × angle at circumference for both arcs',
        'Sum angles around centre O: 2x + 2y = 360°',
        'Divide by 2 to conclude x + y = 180°',
      ],
      explanation: 'Follows directly from the central angle theorem around point $O$.',
    },
    structured: {
      title: 'ZIMSEC Circle Geometry Exam Practice',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: '$PQRS$ is cyclic; $\\angle PQR = 112^\\circ$ and $QR = RS$. Find $\\angle PSR$ [2].', answer: '$\\angle PSR = 180^\\circ - 112^\\circ = 68^\\circ$ (opposite angles of cyclic quad).' },
        { label: '(b)', prompt: 'Hence find $\\angle QSR$ [2].', answer: 'In isosceles $\\triangle QRS$, $\\angle QSR = \\frac{180^\\circ - 112^\\circ}{2} = 34^\\circ$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_09_trig',
    code: 'MATH 4004 · Topic 9',
    subject: 'Mathematics',
    title: 'Pythagoras & Non-Right Trigonometry',
    summary: 'Right-triangle ratios, elevation/depression angles, Sine & Cosine Rules, area formula, and 3D triangles.',
    subtopics: [
      'Pythagoras Theorem & Triples',
      'SOHCAHTOA & Angles of Elevation/Depression',
      'Sine Rule (a/sin A = b/sin B)',
      'Cosine Rule (a² = b² + c² - 2bc cos A)',
      'Triangle Area = ½ab sin C & 3D Problems',
    ],
    coreFormula: '$$\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C}, \\qquad a^2 = b^2 + c^2 - 2bc\\cos A$$',
    keyPrinciples: [
      'Use the Sine Rule when given an angle and its opposite side; use Cosine Rule for SAS or SSS.',
      'For obtuse angles $\\theta \\in (90^\\circ, 180^\\circ)$, $\\cos\\theta$ is negative and $\\sin\\theta = \\sin(180^\\circ - \\theta)$.',
      'Area of any triangle is $\\frac{1}{2}ab\\sin C$ using two sides and their included angle.',
    ],
    workedExample: 'Triangle $ABC$ has $b=7\\text{ cm}$, $c=10\\text{ cm}$, $\\angle A = 60^\\circ$: $a^2 = 49 + 100 - 2(7)(10)(0.5) = 79 \\implies a \\approx 8.89\\text{ cm}$.',
    keywords: [
      { term: 'hypotenuse', definition: 'Longest side in a right-angled triangle opposite the 90° angle.' },
      { term: 'bearing', definition: 'Compass direction used alongside Sine and Cosine Rules in navigation.' },
    ],
    quiz: {
      question: 'In $\\triangle ABC$, $a = 8$, $b = 6$, and $\\angle C = 30^\\circ$. What is the exact area?',
      options: ['$12$', '$24$', '$12\\sqrt{3}$', '$48$'],
      correctIndex: 0,
      explanation: '$\\text{Area} = \\frac{1}{2}(8)(6)\\sin 30^\\circ = 24 \\times 0.5 = 12$.',
    },
    selectBlank: {
      promptParts: ['Given all three sides of a non-right triangle (SSS), use the ', ' to find the largest angle opposite the ', ' side.'],
      blanks: [
        { options: ['Cosine Rule', 'Sine Rule', 'Pythagoras Theorem'], correctOption: 'Cosine Rule' },
        { options: ['longest', 'shortest', 'vertical'], correctOption: 'longest' },
      ],
      explanation: '$\\cos A = \\frac{b^2 + c^2 - a^2}{2bc}$ cleanly identifies whether the largest angle is obtuse.',
    },
    sortOrder: {
      instruction: 'Order steps to solve a 3D flag-pole height problem:',
      correctItems: [
        'Identify the horizontal base triangle and draw a 2D plan view',
        'Apply Sine or Cosine Rule to find horizontal distance to pole foot',
        'Extract the vertical right-angled triangle using height h',
        'Compute h = distance × tan(angle of elevation)',
      ],
      explanation: 'Break 3D geometry into two linked 2D right/non-right triangles.',
    },
    structured: {
      title: 'ZIMSEC Non-Right Trigonometry Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A ship sails $12\\text{ km}$ East then $5\\text{ km}$ North. Find straight-line distance from start [2].', answer: '$d = \\sqrt{12^2 + 5^2} = \\sqrt{169} = 13\\text{ km}$.' },
        { label: '(b)', prompt: 'Find the bearing of the ship from its starting point [2].', answer: '$\\theta = \\arctan(5/12) = 22.6^\\circ \\implies \\text{Bearing} = 090^\\circ - 22.6^\\circ = 067.4^\\circ$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_10_vectors_matrices',
    code: 'MATH 4004 · Topic 10',
    subject: 'Mathematics',
    title: 'Vectors & 2×2 Matrices',
    summary: 'Column vectors, magnitude, parallel & collinear proofs, matrix multiplication, determinants & inverses.',
    subtopics: [
      'Column Vectors & Vector Arithmetic',
      'Magnitude |v| & Unit Direction',
      'Vector Geometry, Midpoints & Collinearity',
      '2×2 Matrix Addition & Multiplication',
      'Determinant, Singular Matrices & Inverse',
    ],
    coreFormula: '$$|\\mathbf{v}| = \\sqrt{x^2 + y^2}, \\qquad M^{-1} = \\frac{1}{ad - bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}$$',
    keyPrinciples: [
      'Two vectors are parallel if $\\mathbf{u} = k\\mathbf{v}$; if they also share a point, points are collinear.',
      'A singular matrix has determinant $ad - bc = 0$ and has no inverse.',
      'Matrix multiplication is non-commutative: generally $AB \\ne BA$.',
    ],
    workedExample: 'If $A = \\begin{pmatrix} 4 & 2 \\\\ 3 & 2 \\end{pmatrix}$, $\\det(A) = 8 - 6 = 2$, so $A^{-1} = \\frac{1}{2}\\begin{pmatrix} 2 & -2 \\\\ -3 & 4 \\end{pmatrix}$.',
    keywords: [
      { term: 'modulus', definition: 'Length of a vector computed using √(x² + y²).' },
      { term: 'determinant', definition: 'ad - bc for a 2×2 matrix; zero if singular.' },
      { term: 'matrix', definition: 'Rectangular array used for linear equations and geometric transformations.' },
    ],
    quiz: {
      question: 'For what value of $k$ is the matrix $\\begin{pmatrix} k & 6 \\\\ 2 & 3 \\end{pmatrix}$ singular?',
      options: ['$4$', '$3$', '$12$', '$-4$'],
      correctIndex: 0,
      explanation: '$\\det = 3k - 12 = 0 \\implies k = 4$.',
    },
    selectBlank: {
      promptParts: ['The magnitude of column vector $\\binom{6}{-8}$ is ', ' and multiplying by $M^{-1}$ gives the ', ' matrix.'],
      blanks: [
        { options: ['10', '14', '2'], correctOption: '10' },
        { options: ['identity', 'zero', 'singular'], correctOption: 'identity' },
      ],
      explanation: '$\\sqrt{6^2 + (-8)^2} = 10$, and $MM^{-1} = I$.',
    },
    sortOrder: {
      instruction: 'Order steps to solve simultaneous equations using matrices:',
      correctItems: [
        'Write coefficients and constants in form A·x = b',
        'Compute determinant Δ = ad - bc',
        'Construct inverse A⁻¹ = (1/Δ)[[d, -b], [-c, a]]',
        'Multiply x = A⁻¹·b to obtain x and y',
      ],
      explanation: 'Pre-multiplying both sides by $A^{-1}$ isolates the unknown column vector.',
    },
    structured: {
      title: 'ZIMSEC Vectors & Matrices Exam Drill',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'If $\\vec{OA} = \\binom{2}{5}$ and $\\vec{OB} = \\binom{8}{-3}$, find $\\vec{AB}$ [2].', answer: '$\\vec{AB} = \\vec{OB} - \\vec{OA} = \\binom{8-2}{-3-5} = \\binom{6}{-8}$.' },
        { label: '(b)', prompt: 'Find $|\\vec{AB}|$ [2].', answer: '$|\\vec{AB}| = \\sqrt{6^2 + (-8)^2} = 10$ units.' },
      ],
    },
  },
  {
    id: 'zimsec_math_11_transformations',
    code: 'MATH 4004 · Topic 11',
    subject: 'Mathematics',
    title: 'Geometric Transformations & Matrices',
    summary: 'Translation, reflection, rotation, enlargement, shear, stretch, and identifying 2×2 transformation matrices.',
    subtopics: [
      'Translation Vectors',
      'Reflection & Mirror Lines',
      'Rotation Centre, Angle & Direction',
      'Enlargement & Negative Scale Factors',
      'Shear, Stretch & Matrix Representation',
    ],
    coreFormula: '$$M = \\begin{pmatrix} x\'_{(1,0)} & x\'_{(0,1)} \\\\ y\'_{(1,0)} & y\'_{(0,1)} \\end{pmatrix}$$',
    keyPrinciples: [
      'Column 1 of a transformation matrix shows where $(1,0)$ lands; Column 2 shows where $(0,1)$ lands.',
      'Area of image $= |\\det(M)| \\times \\text{Area of object}$.',
      'Always state ALL required parameters when describing: e.g., for rotation give angle, direction, and centre.',
    ],
    workedExample: 'Matrix $\\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ maps $(1,0)\\to(0,1)$ and $(0,1)\\to(-1,0)$, representing a $90^\\circ$ anticlockwise rotation about $(0,0)$.',
    keywords: [
      { term: 'matrix', definition: '2×2 operator transforming coordinate points cleanly.' },
      { term: 'determinant', definition: 'Absolute determinant equals the area scale factor of any linear transformation.' },
    ],
    quiz: {
      question: 'Which matrix represents an enlargement scale factor $3$ centred at the origin?',
      options: ['$\\begin{pmatrix} 3 & 0 \\\\ 0 & 3 \\end{pmatrix}$', '$\\begin{pmatrix} 0 & 3 \\\\ 3 & 0 \\end{pmatrix}$', '$\\begin{pmatrix} 3 & 3 \\\\ 0 & 0 \\end{pmatrix}$', '$\\begin{pmatrix} 1 & 0 \\\\ 0 & 3 \\end{pmatrix}$'],
      correctIndex: 0,
      explanation: 'Both $x$ and $y$ coordinates scale by factor $3$: $(3x, 3y)$.',
    },
    selectBlank: {
      promptParts: ['Under a ', ' parallel to the $x$-axis, areas are invariant, whereas a ', ' with factor $k$ scales area by $|k|$.'],
      blanks: [
        { options: ['shear', 'stretch', 'enlargement'], correctOption: 'shear' },
        { options: ['stretch', 'rotation', 'reflection'], correctOption: 'stretch' },
      ],
      explanation: 'Shears keep base and perpendicular height unchanged ($\det = 1$), while one-way stretches scale area by $k$.',
    },
    sortOrder: {
      instruction: 'Order steps to find the matrix of a given transformation:',
      correctItems: [
        'Take unit base vector i = (1, 0) and find its image',
        'Take unit vector j = (0, 1) and find its image',
        'Place image of i into column 1 and image of j into column 2',
        'Verify with a triangle vertex to confirm correctness',
      ],
      explanation: 'Any linear transformation is uniquely defined by the images of $(1,0)$ and $(0,1)$.',
    },
    structured: {
      title: 'ZIMSEC Transformations Description Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Describe fully the transformation with matrix $\\begin{pmatrix} 1 & 0 \\\\ 0 & -1 \\end{pmatrix}$ [2].', answer: 'Reflection in the $x$-axis ($y = 0$).' },
        { label: '(b)', prompt: 'A triangle of area $8\\text{ cm}^2$ is transformed by $\\begin{pmatrix} 2 & 1 \\\\ 0 & 3 \\end{pmatrix}$. Find the image area [2].', answer: '$\\det = 6 - 0 = 6 \\implies \\text{Area} = 8 \\times 6 = 48\\text{ cm}^2$.' },
      ],
    },
  },
  {
    id: 'zimsec_math_12_stats_loci',
    code: 'MATH 4004 · Topic 12',
    subject: 'Mathematics',
    title: 'Statistics, Probability & Geometric Loci',
    summary: 'Grouped frequency means, histograms, cumulative frequency ogives, tree diagrams, and compass loci constructions.',
    subtopics: [
      'Mean, Median, Mode & Variance (Grouped Data)',
      'Histograms & Frequency Density',
      'Cumulative Frequency Curves (Ogives) & IQR',
      'Combined Probability & Tree Diagrams',
      'Standard Compass Loci & Intersections',
    ],
    coreFormula: '$$\\bar{x} = \\frac{\\sum fx}{\\sum f}, \\qquad \\text{Frequency Density} = \\frac{\\text{Frequency}}{\\text{Class Width}}$$',
    keyPrinciples: [
      'Interquartile range $\\text{IQR} = Q_3 - Q_1$ measures the middle $50\\%$ spread cleanly without outlier distortion.',
      'For probability without replacement, decrease denominator and numerator accordingly on second branches.',
      'Equidistant from two points is the perpendicular bisector; equidistant from two intersecting lines is the angle bisector.',
    ],
    workedExample: 'Locus of points $4\\text{ cm}$ from fixed point $P$ is a circle radius $4\\text{ cm}$ centred at $P$; locus equidistant from lines $AB$ and $BC$ is the angle bisector of $\\angle ABC$.',
    keywords: [
      { term: 'ogive', definition: 'Cumulative frequency curve used to estimate median, quartiles, and percentiles.' },
      { term: 'histogram', definition: 'Bar chart using frequency density on vertical axis when class widths vary.' },
      { term: 'locus', definition: 'Path traced by points obeying a geometric distance or angle rule.' },
    ],
    quiz: {
      question: 'A class interval $20 \\le x < 35$ has frequency $45$. What is its frequency density?',
      options: ['$3$', '$45$', '$15$', '$0.33$'],
      correctIndex: 0,
      explanation: 'Class width $= 35 - 20 = 15$; Frequency density $= 45 / 15 = 3$.',
    },
    selectBlank: {
      promptParts: ['The locus equidistant from two fixed points $A$ and $B$ is the ', ', while points equidistant from point $O$ form a ', '.'],
      blanks: [
        { options: ['perpendicular bisector of AB', 'angle bisector', 'parallel line'], correctOption: 'perpendicular bisector of AB' },
        { options: ['circle', 'chord', 'bisector'], correctOption: 'circle' },
      ],
      explanation: 'All points equidistant from $A$ and $B$ lie on the perpendicular bisector; fixed distance from $O$ forms a circle.',
    },
    sortOrder: {
      instruction: 'Order steps to estimate the interquartile range from a grouped table:',
      correctItems: [
        'Compute cumulative frequency column adding sequentially',
        'Plot points at upper class boundaries and draw smooth ogive',
        'Read x-values at 25% total (Q1) and 75% total (Q3)',
        'Compute IQR = Q3 - Q1',
      ],
      explanation: 'Always plot cumulative frequency against upper class boundaries.',
    },
    structured: {
      title: 'ZIMSEC Probability Tree Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A bag holds 3 red and 5 blue beads. Two beads are drawn without replacement. Find $P(\\text{both red})$ [2].', answer: '$\\frac{3}{8} \\times \\frac{2}{7} = \\frac{6}{56} = \\frac{3}{28}$.' },
        { label: '(b)', prompt: 'Find $P(\\text{different colours})$ [2].', answer: '$(\\frac{3}{8} \\times \\frac{5}{7}) + (\\frac{5}{8} \\times \\frac{3}{7}) = \\frac{30}{56} = \\frac{15}{28}$.' },
      ],
    },
  },

  // ======================== ZIMSEC PHYSICS (4023) ========================
  {
    id: 'zimsec_phys_01_units',
    code: 'PHYS 4023 · Topic 1',
    subject: 'Physics',
    title: 'Physical Quantities, Units & Measurement',
    summary: 'Base SI quantities, vernier calipers, micrometer screw gauge, pendulum period, scalars vs vectors & errors.',
    subtopics: [
      'SI Base & Derived Quantities',
      'Vernier Calipers & Micrometer Screw Gauge',
      'Errors, Zero Error & Significant Figures',
      'Scalars vs Vectors & Vector Addition',
      'Measuring Time & Pendulum Period',
    ],
    coreFormula: '$$\\text{Density } \\rho = \\frac{m}{V}, \\qquad \\text{Resultant } R = \\sqrt{F_x^2 + F_y^2}$$',
    keyPrinciples: [
      'Vernier calipers measure to $0.01\\text{ cm}$ ($0.1\\text{ mm}$); micrometer screw gauge measures to $0.01\\text{ mm}$.',
      'Always subtract positive zero error or add magnitude of negative zero error.',
      'Time $20$ oscillations of a pendulum and divide by $20$ to minimize human reaction-time error.',
    ],
    workedExample: 'Micrometer main scale reads $4.5\\text{ mm}$ and thimble aligns at division $28$: Reading $= 4.5 + 0.28 = 4.78\\text{ mm}$.',
    keywords: [
      { term: 'displacement', definition: 'Vector measuring shortest directed straight-line change in position.' },
      { term: 'velocity', definition: 'Vector rate of change of displacement per second.' },
    ],
    quiz: {
      question: 'Which pair consists purely of vector quantities?',
      options: ['Velocity and Impulse', 'Speed and Mass', 'Energy and Pressure', 'Distance and Current'],
      correctIndex: 0,
      explanation: 'Velocity and impulse both possess magnitude and direction.',
    },
    selectBlank: {
      promptParts: ['To measure wire diameter accurately to $0.01\\text{ mm}$, use a ', ', whereas for an internal tube bore use ', '.'],
      blanks: [
        { options: ['micrometer screw gauge', 'metre rule', 'measuring cylinder'], correctOption: 'micrometer screw gauge' },
        { options: ['vernier calipers', 'balance scale', 'ammeter'], correctOption: 'vernier calipers' },
      ],
      explanation: 'Inside jaws of vernier calipers fit internal bores cleanly, while micrometers achieve $0.01\\text{ mm}$ precision on thin wires.',
    },
    sortOrder: {
      instruction: 'Order steps to measure pendulum period accurately in a ZIMSEC practical:',
      correctItems: [
        'Release bob through a small angle (< 10°)',
        'Use a vertical fiducial marker at equilibrium centre',
        'Count 20 complete oscillations and record total time',
        'Divide total time by 20 and repeat for mean T',
      ],
      explanation: 'Small angles preserve simple harmonic timing while averaging 20 swings suppresses reaction delay.',
    },
    structured: {
      title: 'ZIMSEC Physics Practical Measurement Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A student pulls with $3\\text{ N}$ East and $4\\text{ N}$ North simultaneously. Find resultant force [2].', answer: '$F = \\sqrt{3^2 + 4^2} = 5\\text{ N}$.' },
        { label: '(b)', prompt: 'Calculate the direction angle North of East [2].', answer: '$\\theta = \\arctan(4/3) = 53.1^\\circ$ North of East.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_02_kinematics',
    code: 'PHYS 4023 · Topic 2',
    subject: 'Physics',
    title: 'Kinematics, Newton’s Laws & Momentum',
    summary: 'SUVAT equations, projectile trajectory, terminal velocity, Newton’s 3 laws, linear momentum & collisions.',
    subtopics: [
      'Displacement, Velocity & Acceleration Graphs',
      'Equations of Uniformly Accelerated Motion',
      'Free Fall & Terminal Velocity',
      'Newton’s Three Laws & Friction',
      'Linear Momentum & Impulse Conservation',
    ],
    coreFormula: '$$v = u + at, \\qquad s = ut + \\frac{1}{2}at^2, \\qquad F = ma = \\frac{\\Delta p}{\\Delta t}$$',
    keyPrinciples: [
      'At terminal velocity, downward weight equals upward air drag so net force and acceleration are zero.',
      'Total momentum before collision equals total momentum after collision if no external resultant force acts.',
      'Crumple zones increase impact time $\\Delta t$, reducing peak force $F = \\Delta p / \\Delta t$.',
    ],
    workedExample: 'A $2\\text{ kg}$ trolley moving at $4\\text{ m/s}$ collides and sticks to a stationary $2\\text{ kg}$ trolley: $2(4) = (2+2)v \\implies v = 2\\text{ m/s}$.',
    keywords: [
      { term: 'acceleration', definition: 'Rate of velocity change Δv/Δt measured in m/s².' },
      { term: 'momentum', definition: 'Mass × velocity (kg·m/s), conserved across closed collisions.' },
      { term: 'impulse', definition: 'Force × contact duration, equal to total momentum change.' },
    ],
    diagram: PRESET_DIAGRAMS.projectileMotion,
    quiz: {
      question: 'A ball is thrown vertically upwards. At its highest point, what are its velocity and acceleration?',
      options: ['$v = 0,\\; a = 9.81\\text{ m/s}^2$ downward', '$v = 0,\\; a = 0$', '$v = 9.81,\\; a = 0$', '$v = 9.81,\\; a = 9.81$'],
      correctIndex: 0,
      explanation: 'Motion pauses instantaneously ($v=0$), while gravity pulls downward continuously ($g \\approx 9.81\\text{ m/s}^2$).',
    },
    selectBlank: {
      promptParts: ['Car seatbelts and airbags protect passengers by ', ' collision time $\\Delta t$, which ', ' the average impact force.'],
      blanks: [
        { options: ['increasing', 'decreasing', 'halving'], correctOption: 'increasing' },
        { options: ['reduces', 'doubles', 'eliminates'], correctOption: 'reduces' },
      ],
      explanation: 'Since $F = \\Delta p / \\Delta t$, lengthening $\\Delta t$ lowers force $F$.',
    },
    sortOrder: {
      instruction: 'Order stages of a skydiver falling from an aircraft to terminal velocity:',
      correctItems: [
        'Weight vastly exceeds air drag; downward acceleration is near g',
        'Speed increases rapidly, causing air resistance to grow',
        'Drag equals weight; resultant force becomes zero (terminal velocity)',
        'Parachute opens; huge drag causes sharp deceleration to lower steady speed',
      ],
      explanation: 'Fluid drag grows with speed until balancing weight.',
    },
    structured: {
      title: 'ZIMSEC Kinematics & Impulse Question',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A $1200\\text{ kg}$ car accelerates from rest to $15\\text{ m/s}$ in $6\\text{ s}$. Find acceleration [2].', answer: '$a = \\frac{15 - 0}{6} = 2.5\\text{ m/s}^2$.' },
        { label: '(b)', prompt: 'Calculate the net driving force [2].', answer: '$F = ma = 1200 \\times 2.5 = 3000\\text{ N}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_03_forces_pressure',
    code: 'PHYS 4023 · Topic 3',
    subject: 'Physics',
    title: 'Moments, Springs & Fluid Pressure',
    summary: 'Principle of moments, centre of gravity, Hooke’s Law, fluid pressure P=ρgh, manometers & hydraulic systems.',
    subtopics: [
      'Turning Effect & Principle of Moments',
      'Centre of Gravity & Stability',
      'Hooke’s Law & Spring Constant',
      'Pressure in Solids & Liquids (P = ρgh)',
      'Barometers, Manometers & Hydraulics',
    ],
    coreFormula: '$$M = Fd, \\qquad F = ke, \\qquad P = \\frac{F}{A} = \\rho g h$$',
    keyPrinciples: [
      'For equilibrium, net resultant force = 0 AND total clockwise moments = total anticlockwise moments.',
      'Fluid pressure depends only on vertical depth $h$, density $\\rho$, and $g$, never container shape.',
      'Hydraulic presses transmit identical pressure $F_1/A_1 = F_2/A_2$ cleanly to multiply force.',
    ],
    workedExample: 'Uniform metre rule balanced at $50\\text{ cm}$. A $4\\text{ N}$ mass at $20\\text{ cm}$ ($d = 30\\text{ cm}$) balances force $F$ at $70\\text{ cm}$ ($d = 20\\text{ cm}$): $4 \\times 30 = F \\times 20 \\implies F = 6\\text{ N}$.',
    keywords: [
      { term: 'moment', definition: 'Turning effect equal to force multiplied by perpendicular distance from pivot.' },
      { term: 'equilibrium', definition: 'Condition of zero net force and balanced clockwise/anticlockwise moments.' },
      { term: 'pressure', definition: 'Normal force per unit area, transmitted equally through enclosed liquids.' },
    ],
    quiz: {
      question: 'A spring stretches $4\\text{ cm}$ under a $12\\text{ N}$ load (within proportional limit). What extension occurs under $18\\text{ N}$?',
      options: ['$6\\text{ cm}$', '$8\\text{ cm}$', '$2.7\\text{ cm}$', '$12\\text{ cm}$'],
      correctIndex: 0,
      explanation: '$k = 12/4 = 3\\text{ N/cm} \\implies e = 18/3 = 6\\text{ cm}$.',
    },
    selectBlank: {
      promptParts: ['Lowering an object’s centre of gravity and ', ' its base area makes it ', ' stable.'],
      blanks: [
        { options: ['widening', 'narrowing', 'curving'], correctOption: 'widening' },
        { options: ['more', 'less', 'neutrally'], correctOption: 'more' },
      ],
      explanation: 'A wide base and low CoG require greater tilt before weight falls outside the base.',
    },
    sortOrder: {
      instruction: 'Order steps to measure atmospheric pressure with a mercury barometer:',
      correctItems: [
        'Fill a 1 m thick glass tube completely with pure mercury',
        'Invert tube carefully into an open dish of mercury without trapping air',
        'Measure vertical mercury column height from dish surface (~760 mm)',
        'Compute P_atm = ρ g h using mercury density 13 600 kg/m³',
      ],
      explanation: 'Atmospheric air pushing the dish supports the vertical mercury column.',
    },
    structured: {
      title: 'ZIMSEC Hydraulics & Moments Practice',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A hydraulic piston of area $0.02\\text{ m}^2$ receives a $100\\text{ N}$ push. Find liquid pressure [2].', answer: '$P = \\frac{100}{0.02} = 5000\\text{ Pa}$.' },
        { label: '(b)', prompt: 'Find the force lifted on an output piston of area $0.50\\text{ m}^2$ [2].', answer: '$F_2 = 5000 \\times 0.50 = 2500\\text{ N}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_04_energy',
    code: 'PHYS 4023 · Topic 4',
    subject: 'Physics',
    title: 'Work, Energy, Power & Machines',
    summary: 'Kinetic & gravitational potential energy, conservation law, power, efficiency & mechanical advantage.',
    subtopics: [
      'Work Done W = Fd',
      'Kinetic & Gravitational Potential Energy',
      'Conservation of Energy & Renewable Sources',
      'Power P = W/t & P = Fv',
      'Efficiency, Mechanical Advantage & Velocity Ratio',
    ],
    coreFormula: '$$E_k = \\frac{1}{2}mv^2, \\qquad E_p = mgh, \\qquad \\eta = \\frac{\\text{Useful Output}}{\\text{Total Input}} \\times 100\\%$$',
    keyPrinciples: [
      'In frictionless free fall, gravitational potential energy converts completely into kinetic energy: $mgh = \\frac{1}{2}mv^2$.',
      'Work is done ONLY along the component of displacement parallel to the force.',
      'For any real machine, $\\text{Efficiency} = \\frac{\\text{MA}}{\\text{VR}} \\times 100\\%$.',
    ],
    workedExample: 'A $60\\text{ kg}$ student runs up $4\\text{ m}$ high stairs in $3\\text{ s}$: $W = 60(9.81)(4) = 2354.4\\text{ J}$, Power $P = \\frac{2354.4}{3} = 784.8\\text{ W}$.',
    keywords: [
      { term: 'efficiency', definition: 'Useful energy output divided by total energy input, never exceeding 100%.' },
      { term: 'equilibrium', definition: 'Zero net energy waste requires balanced steady motion.' },
    ],
    quiz: {
      question: 'An electric motor draws $500\\text{ J}$ and lifts a load gaining $350\\text{ J}$ GPE. What is its efficiency?',
      options: ['$70\\%$', '$30\\%$', '$143\\%$', '$50\\%$'],
      correctIndex: 0,
      explanation: '$\\eta = (350 / 500) \\times 100\\% = 70\\%$.',
    },
    selectBlank: {
      promptParts: ['If the speed of a moving car doubles, its kinetic energy becomes ', ' times larger because $E_k \\propto$ ', '.'],
      blanks: [
        { options: ['4', '2', '8'], correctOption: '4' },
        { options: ['v²', 'v', '√v'], correctOption: 'v²' },
      ],
      explanation: '$\\frac{1}{2}m(2v)^2 = 4(\\frac{1}{2}mv^2)$.',
    },
    sortOrder: {
      instruction: 'Trace energy transformations in a hydroelectric Kariba-style dam:',
      correctItems: [
        'Stored reservoir water holds gravitational potential energy',
        'Falling water down penstocks converts GPE to kinetic energy',
        'Water spins turbine blades turning generator rotor',
        'Electromagnetic induction outputs electrical energy to the grid',
      ],
      explanation: 'Potential $\\to$ Kinetic $\\to$ Mechanical rotation $\\to$ Electrical.',
    },
    structured: {
      title: 'ZIMSEC Energy Conservation Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A $2\\text{ kg}$ stone falls $5\\text{ m}$ from rest. Find KE just before impact ($g = 10\\text{ m/s}^2$) [2].', answer: '$E_k = mgh = 2 \\times 10 \\times 5 = 100\\text{ J}$.' },
        { label: '(b)', prompt: 'Calculate its impact speed [2].', answer: '$\\frac{1}{2}(2)v^2 = 100 \\implies v = \\sqrt{100} = 10\\text{ m/s}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_05_thermal',
    code: 'PHYS 4023 · Topic 5',
    subject: 'Physics',
    title: 'Thermal Physics & Heat Transfer',
    summary: 'Kinetic particle model, gas laws, thermal expansion, SHC, latent heat, conduction, convection & radiation.',
    subtopics: [
      'Kinetic Theory & Brownian Motion',
      'Thermal Expansion & Bimetallic Strips',
      'Specific Heat Capacity Q = mcΔθ',
      'Latent Heat of Fusion & Vaporisation',
      'Conduction, Convection & Infrared Radiation',
    ],
    coreFormula: '$$Q = mc\\Delta\\theta, \\qquad Q = ml, \\qquad P_1V_1 = P_2V_2 \\;(\\text{constant } T)$$',
    keyPrinciples: [
      'During melting or boiling, thermal energy breaks intermolecular bonds while temperature stays constant.',
      'Metals conduct rapidly via both lattice vibrations AND mobile free electrons.',
      'Matte black surfaces are both the best absorbers and best emitters of infrared radiation.',
    ],
    workedExample: 'Heat needed to raise $2\\text{ kg}$ of water ($c = 4200\\text{ J/kg}\\cdot\\text{K}$) from $20^\\circ\\text{C}$ to $80^\\circ\\text{C}$: $Q = 2 \\times 4200 \\times 60 = 504\\,000\\text{ J} = 504\\text{ kJ}$.',
    keywords: [
      { term: 'conduction', definition: 'Heat transfer through direct particle collisions and free electrons.' },
      { term: 'convection', definition: 'Bulk circular heat currents driven by warm fluid rising and cool fluid sinking.' },
      { term: 'radiation', definition: 'Infrared thermal wave transfer requiring zero material medium.' },
    ],
    quiz: {
      question: 'Why does evaporation cool the remaining liquid?',
      options: ['Most energetic surface molecules escape, lowering average KE', 'Cold air enters the liquid', 'Specific heat capacity rises', 'Molecules freeze instantly'],
      correctIndex: 0,
      explanation: 'Fastest molecules overcome attraction and leave, lowering mean kinetic energy (temperature).',
    },
    selectBlank: {
      promptParts: ['In a vacuum flask, silvered walls reduce heat transfer by ', ' while the vacuum prevents ', ' and convection.'],
      blanks: [
        { options: ['radiation', 'conduction', 'evaporation'], correctOption: 'radiation' },
        { options: ['conduction', 'radiation', 'reflection'], correctOption: 'conduction' },
      ],
      explanation: 'Vacuum eliminates particle-dependent conduction/convection; shiny silver reflects IR.',
    },
    sortOrder: {
      instruction: 'Order what happens when heating ice at -10 °C until it becomes steam:',
      correctItems: [
        'Solid ice warms up towards 0 °C (Q = mcΔθ)',
        'Ice melts steadily at constant 0 °C (latent heat of fusion)',
        'Liquid water warms from 0 °C to 100 °C',
        'Water boils into steam at constant 100 °C (latent heat of vaporisation)',
      ],
      explanation: 'Flat temperature plateaus mark latent-heat phase transitions.',
    },
    structured: {
      title: 'ZIMSEC Calorimetry Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A $2\\text{ kW}$ kettle heats $1\\text{ kg}$ water ($c=4200$) by $50^\\circ\\text{C}$. Find energy required [2].', answer: '$Q = 1 \\times 4200 \\times 50 = 210\\,000\\text{ J}$.' },
        { label: '(b)', prompt: 'Calculate minimum time taken [2].', answer: '$t = \\frac{210\\,000}{2000} = 105\\text{ s}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_06_waves',
    code: 'PHYS 4023 · Topic 6',
    subject: 'Physics',
    title: 'Waves, Light Optics & Sound',
    summary: 'Wave equation v=fλ, reflection, Snell’s Law, total internal reflection, converging lenses, EM waves & sound.',
    subtopics: [
      'Transverse vs Longitudinal Waves (v = fλ)',
      'Reflection, Refraction & Snell’s Law',
      'Total Internal Reflection & Optical Fibres',
      'Converging Lenses & Ray Diagrams',
      'EM Spectrum & Sound Waves / Echoes',
    ],
    coreFormula: '$$v = f\\lambda, \\qquad n = \\frac{\\sin i}{\\sin r} = \\frac{1}{\\sin c}$$',
    keyPrinciples: [
      'Total internal reflection occurs when light travels from denser to rarer medium AND angle $i > c$.',
      'All electromagnetic waves travel at $3.0 \\times 10^8\\text{ m/s}$ in a vacuum and are transverse.',
      'Sound is a longitudinal mechanical wave requiring a medium; frequency controls pitch and amplitude controls loudness.',
    ],
    workedExample: 'Glass refractive index $n = 1.50$: critical angle $\\sin c = \\frac{1}{1.50} = 0.667 \\implies c \\approx 41.8^\\circ$.',
    keywords: [
      { term: 'refraction', definition: 'Wave bending due to speed change across media boundary.' },
      { term: 'diffraction', definition: 'Spreading of waves around obstacles or apertures.' },
      { term: 'wavelength', definition: 'Distance λ between consecutive wave crests or compressions.' },
      { term: 'frequency', definition: 'Complete wave cycles per second in Hertz.' },
    ],
    quiz: {
      question: 'A wave of frequency $50\\text{ Hz}$ has wavelength $0.4\\text{ m}$. What is its wave speed?',
      options: ['$20\\text{ m/s}$', '$125\\text{ m/s}$', '$50.4\\text{ m/s}$', '$8\\text{ m/s}$'],
      correctIndex: 0,
      explanation: '$v = f\\lambda = 50 \\times 0.4 = 20\\text{ m/s}$.',
    },
    selectBlank: {
      promptParts: ['As frequency increases across the EM spectrum from radio to gamma rays, wavelength ', ' and photon energy ', '.'],
      blanks: [
        { options: ['decreases', 'increases', 'stays constant'], correctOption: 'decreases' },
        { options: ['increases', 'decreases', 'vanishes'], correctOption: 'increases' },
      ],
      explanation: '$c = f\\lambda$, so higher frequency means shorter wavelength and higher energy.',
    },
    sortOrder: {
      instruction: 'Order EM spectrum bands from longest wavelength to shortest:',
      correctItems: ['Radio Waves', 'Infrared', 'Visible Light', 'Ultraviolet & X-rays'],
      explanation: 'Radio (m–km) $\\to$ IR $\\to$ Visible $\\to$ UV/X-rays (nm–pm).',
    },
    structured: {
      title: 'ZIMSEC Echo & Optics Drill',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A student claps facing a cliff and hears the echo $1.6\\text{ s}$ later ($v_{\\text{sound}} = 340\\text{ m/s}$). Find cliff distance [2].', answer: '$d = \\frac{v t}{2} = \\frac{340 \\times 1.6}{2} = 272\\text{ m}$.' },
        { label: '(b)', prompt: 'State two conditions required for total internal reflection [2].', answer: '1) Travelling from optically denser to less dense medium. 2) Angle of incidence exceeds critical angle.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_07_electricity',
    code: 'PHYS 4023 · Topic 7',
    subject: 'Physics',
    title: 'Electrostatics, Circuits & Magnetism',
    summary: 'Charge Q=It, Ohm’s law, series/parallel resistors, I-V graphs, electrical power, domestic wiring & magnets.',
    subtopics: [
      'Electrostatic Charge & Electric Fields',
      'Current Q = It, EMF & Potential Difference',
      'Ohm’s Law, R = V/I & I-V Curves',
      'Series & Parallel Resistor Networks',
      'Electrical Power, Domestic Fuses & Magnetism',
    ],
    coreFormula: '$$V = IR, \\qquad P = VI = I^2R, \\qquad R_{\\text{series}} = R_1+R_2, \\quad \\frac{1}{R_{\\text{par}}} = \\frac{1}{R_1}+\\frac{1}{R_2}$$',
    keyPrinciples: [
      'In series, current is identical everywhere and voltages divide; in parallel, voltage is equal across branches and currents divide.',
      'Ammeters connect in series (tiny resistance); voltmeters connect in parallel (very high resistance).',
      'Fuses and switches must ALWAYS sit on the live wire so appliances become dead when isolated.',
    ],
    workedExample: 'Two resistors $6\\,\\Omega$ and $3\\,\\Omega$ in parallel: $R_p = \\frac{6 \\times 3}{6 + 3} = 2\\,\\Omega$. Across $12\\text{ V}$, total $I = 12/2 = 6\\text{ A}$.',
    keywords: [
      { term: 'resistance', definition: 'Ratio of potential difference to current V/I measured in Ohms.' },
      { term: 'electromotive', definition: 'Total energy supplied per coulomb of charge by a source.' },
    ],
    quiz: {
      question: 'A $2\\text{ kW}$ heater operates on $250\\text{ V}$. Which fuse rating should be fitted in the plug?',
      options: ['$10\\text{ A}$', '$5\\text{ A}$', '$8\\text{ A}$', '$3\\text{ A}$'],
      correctIndex: 0,
      explanation: '$I = P/V = 2000/250 = 8\\text{ A}$; choose the next standard fuse just above $8\\text{ A}$, i.e., $10\\text{ A}$ (or $13\\text{ A}$).',
    },
    selectBlank: {
      promptParts: ['In a 3-pin plug, the ', ' wire is brown and holds the fuse, while the green-and-yellow ', ' wire prevents shock on metal casings.'],
      blanks: [
        { options: ['live', 'neutral', 'earth'], correctOption: 'live' },
        { options: ['earth', 'neutral', 'live'], correctOption: 'earth' },
      ],
      explanation: 'Brown = Live (carries fuse); Green/Yellow = Earth safety path.',
    },
    sortOrder: {
      instruction: 'Order steps to measure resistance of an unknown wire using a circuit:',
      correctItems: [
        'Connect battery, switch, ammeter, and test wire in series',
        'Connect a high-resistance voltmeter in parallel across the wire',
        'Adjust variable resistor to record multiple V and I pairs',
        'Plot V against I and calculate gradient R = V / I',
      ],
      explanation: 'Ammeter measures branch current; voltmeter measures drop across the resistor.',
    },
    structured: {
      title: 'ZIMSEC Circuit Calculation Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Calculate combined resistance of $4\\,\\Omega$ and $12\\,\\Omega$ in parallel [2].', answer: '$R = \\frac{4 \\times 12}{4 + 12} = \\frac{48}{16} = 3\\,\\Omega$.' },
        { label: '(b)', prompt: 'Find current drawn from a $9\\text{ V}$ battery [2].', answer: '$I = \\frac{V}{R} = \\frac{9}{3} = 3\\text{ A}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_08_electromag',
    code: 'PHYS 4023 · Topic 8',
    subject: 'Physics',
    title: 'Electromagnetism, Transformers & Electronics',
    summary: 'Motor effect, Fleming’s left/right-hand rules, Faraday/Lenz induction, transformers & basic logic gates.',
    subtopics: [
      'Magnetic Field of Wire & Solenoid',
      'Motor Effect & Fleming’s Left-Hand Rule',
      'Electromagnetic Induction & Generators',
      'Transformers & High-Voltage Grid Transmission',
      'CRO Waveform & AND/OR/NOT Logic Gates',
    ],
    coreFormula: '$$\\frac{V_s}{V_p} = \\frac{N_s}{N_p}, \\qquad P_{\\text{loss}} = I^2R, \\qquad V_p I_p = V_s I_s$$',
    keyPrinciples: [
      'A transformer works ONLY on alternating current (AC) because changing magnetic flux is needed to induce secondary voltage.',
      'Stepping up voltage slashes line current $I = P/V$, reducing $I^2R$ heat losses in overhead cables.',
      'Lenz’s law: induced current always opposes the change that produces it (conservation of energy).',
    ],
    workedExample: 'Transformer $N_p = 400$, $N_s = 100$, $V_p = 240\\text{ V}$: $V_s = 240 \\times \\frac{100}{400} = 60\\text{ V}$ (step-down).',
    keywords: [
      { term: 'induction', definition: 'Production of induced e.m.f. across a conductor cutting magnetic flux.' },
      { term: 'efficiency', definition: 'Ideal transformers conserve power P_in = P_out near 98–100%.' },
    ],
    quiz: {
      question: 'Why are transformer cores made of laminated soft iron?',
      options: ['Soft iron links flux easily; laminations cut eddy current heating', 'Iron resists magnetism permanently', 'Laminations increase core resistance to magnetic flux', 'Copper cannot melt'],
      correctIndex: 0,
      explanation: 'Soft iron easily magnetises/demagnetises while thin insulated laminations reduce eddy-current $I^2R$ losses.',
    },
    selectBlank: {
      promptParts: ['Fleming’s ', ' Rule predicts force direction in a motor, while ', ' Rule gives induced current direction in a generator.'],
      blanks: [
        { options: ['Left-Hand', 'Right-Hand', 'Grip'], correctOption: 'Left-Hand' },
        { options: ['Right-Hand', 'Left-Hand', 'Screw'], correctOption: 'Right-Hand' },
      ],
      explanation: 'Left = Motor (Input current -> Motion); Right = Generator (Motion -> Induced current).',
    },
    sortOrder: {
      instruction: 'Order stages of electrical power transmission from Hwange station to homes:',
      correctItems: [
        'Generator outputs AC electricity at moderate voltage',
        'Step-up transformer raises voltage sharply to lower cable current',
        'Overhead grid transmits power with minimal I²R heating loss',
        'Step-down transformers lower voltage safely to 240 V for houses',
      ],
      explanation: 'High voltage transmission minimizes ohmic $I^2R$ heat waste.',
    },
    structured: {
      title: 'ZIMSEC Transformer & Logic Gate Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A transformer steps $240\\text{ V}$ down to $12\\text{ V}$ with $2000$ primary turns. Find $N_s$ [2].', answer: '$N_s = 2000 \\times \\frac{12}{240} = 100$ turns.' },
        { label: '(b)', prompt: 'If a $24\\text{ W}$ lamp runs on the secondary, find ideal primary current [2].', answer: '$I_p = \\frac{24}{240} = 0.1\\text{ A}$.' },
      ],
    },
  },
  {
    id: 'zimsec_phys_09_nuclear',
    code: 'PHYS 4023 · Topic 9',
    subject: 'Physics',
    title: 'Atomic & Nuclear Physics',
    summary: 'Nuclear model, α/β/γ properties, balancing decay equations, half-life curves, fission, fusion & safety.',
    subtopics: [
      'Rutherford Nuclear Model & Isotopes',
      'Alpha, Beta & Gamma Emissions Comparison',
      'Balancing Nuclear Decay Equations',
      'Half-Life & Radioactive Decay Graphs',
      'Nuclear Fission, Fusion & Radiation Safety',
    ],
    coreFormula: '$$N(t) = N_0 \\left(\\frac{1}{2}\\right)^{t / t_{1/2}}, \\qquad {^A_Z X} \\to {^{A-4}_{Z-2} Y} + {^4_2\\text{He}}$$',
    keyPrinciples: [
      'Alpha ($^4_2\\text{He}$) is strongly ionising, stopped by paper; Gamma ($\\gamma$) is uncharged, weakly ionising, needs thick lead.',
      'Background radiation must ALWAYS be subtracted from Geiger-Müller readings before finding half-life.',
      'Half-life is completely unaffected by temperature, pressure, or chemical bonding.',
    ],
    workedExample: 'Sample starts at $800\\text{ Bq}$ and drops to $100\\text{ Bq}$ in $18\\text{ hours}$: $800 \\to 400 \\to 200 \\to 100$ ($3$ half-lives) $\\implies t_{1/2} = \\frac{18}{3} = 6\\text{ h}$.',
    keywords: [
      { term: 'isotope', definition: 'Atoms of the same element with equal protons but differing neutron counts.' },
      { term: 'half-life', definition: 'Time taken for half of unstable nuclei or corrected activity to decay.' },
      { term: 'fission', definition: 'Splitting a heavy nucleus like U-235 to release nuclear energy.' },
      { term: 'fusion', definition: 'Joining light hydrogen nuclei under intense heat inside stars.' },
    ],
    quiz: {
      question: 'When a nucleus undergoes beta-minus ($\\beta^-$) decay, what changes?',
      options: ['Atomic number increases by 1; mass number stays the same', 'Mass number drops by 4', 'Atomic number drops by 2', 'Both decrease by 1'],
      correctIndex: 0,
      explanation: 'A neutron transforms into a proton plus an emitted fast electron ($^0_{-1}e$).',
    },
    selectBlank: {
      promptParts: ['The most strongly ionising radiation is ', ', whereas the most penetrating electromagnetic radiation is ', '.'],
      blanks: [
        { options: ['alpha (α)', 'beta (β)', 'gamma (γ)'], correctOption: 'alpha (α)' },
        { options: ['gamma (γ)', 'alpha (α)', 'beta (β)'], correctOption: 'gamma (γ)' },
      ],
      explanation: 'Massive $+2$ alpha particles strip electrons densely; uncharged gamma rays penetrate deepest.',
    },
    sortOrder: {
      instruction: 'Order radiation types from least penetrating to most penetrating:',
      correctItems: [
        'Alpha particles (stopped by paper / skin)',
        'Beta particles (stopped by a few mm of aluminium)',
        'Gamma rays (strongly reduced only by thick lead/concrete)',
      ],
      explanation: 'Penetrating power is inversely related to ionising density.',
    },
    structured: {
      title: 'ZIMSEC Half-Life Practice',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A GM counter reads $110\\text{ cpm}$ initially when background is $10\\text{ cpm}$. After $24\\text{ min}$ it reads $35\\text{ cpm}$. Find corrected initial & final rates [2].', answer: 'Initial $= 110 - 10 = 100\\text{ cpm}$; Final $= 35 - 10 = 25\\text{ cpm}$.' },
        { label: '(b)', prompt: 'Calculate the half-life [2].', answer: '$100 \\to 50 \\to 25$ is 2 half-lives in $24\\text{ min} \\implies t_{1/2} = 12\\text{ min}$.' },
      ],
    },
  },

  // ======================== ZIMSEC CHEMISTRY (4024) ========================
  {
    id: 'zimsec_chem_01_matter',
    code: 'CHEM 4024 · Topic 1',
    subject: 'Chemistry',
    title: 'Particulate Nature & Separation Methods',
    summary: 'States of matter, heating/cooling curves, diffusion rates, chromatography, fractional distillation & purity checks.',
    subtopics: [
      'States of Matter & Phase Changes',
      'Diffusion & Molecular Mass Effects',
      'Filtration, Crystallisation & Sublimation',
      'Simple vs Fractional Distillation',
      'Paper Chromatography & Rf Values',
    ],
    coreFormula: '$$R_f = \\frac{\\text{Distance moved by spot}}{\\text{Distance moved by solvent front}}$$',
    keyPrinciples: [
      'Pure substances melt and boil at sharp, fixed temperatures; impurities lower melting point and raise boiling point.',
      'Lighter gas molecules (smaller $M_r$) diffuse significantly faster than heavier gas molecules.',
      'Draw the chromatography baseline in graphite pencil because ink would dissolve and smudge the solvent.',
    ],
    workedExample: 'Ammonia ($M_r = 17$) diffuses faster down a tube than hydrogen chloride ($M_r = 36.5$), forming a white ring of $\\text{NH}_4\\text{Cl}$ closer to the $\\text{HCl}$ end.',
    keywords: [
      { term: 'diffusion', definition: 'Spontaneous particle spreading down a concentration gradient.' },
      { term: 'chromatography', definition: 'Separation of dissolved dyes using stationary paper and mobile solvent.' },
    ],
    quiz: {
      question: 'Why must the solvent level in a chromatography beaker sit BELOW the pencil baseline?',
      options: ['So ink spots do not wash straight into the bulk solvent', 'To speed up evaporation', 'To react with pencil lead', 'To lower R_f above 1.0'],
      correctIndex: 0,
      explanation: 'Submerging spots dissolves them directly into the beaker instead of carrying them upward by capillary action.',
    },
    selectBlank: {
      promptParts: ['To separate miscible liquids ethanol and water by boiling point difference, use ', '; to obtain dry salt crystals safely, use ', '.'],
      blanks: [
        { options: ['fractional distillation', 'filtration', 'sublimation'], correctOption: 'fractional distillation' },
        { options: ['crystallisation', 'chromatography', 'decanting'], correctOption: 'crystallisation' },
      ],
      explanation: 'Fractionating columns separate close boiling liquids; gentle crystallisation preserves hydrated crystals.',
    },
    sortOrder: {
      instruction: 'Order steps to obtain pure dry sodium chloride from rock salt:',
      correctItems: [
        'Crush rock salt and stir in warm water to dissolve NaCl',
        'Filter mixture to remove insoluble sand residue',
        'Heat filtrate gently until crystallisation point and cool',
        'Filter crystals and dry gently between filter papers',
      ],
      explanation: 'Dissolve $\\to$ Filter insoluble rock $\\to$ Crystallise $\\to$ Dry.',
    },
    structured: {
      title: 'ZIMSEC Purity & Chromatography Drill',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A dye spot travels $4.2\\text{ cm}$ while the solvent front travels $6.0\\text{ cm}$. Compute $R_f$ [2].', answer: '$R_f = \\frac{4.2}{6.0} = 0.70$.' },
        { label: '(b)', prompt: 'How do you confirm whether a distilled water sample is pure? [2]', answer: 'Measure its boiling point; pure water boils sharply at $100^\\circ\\text{C}$ (and freezes at $0^\\circ\\text{C}$).' },
      ],
    },
  },
  {
    id: 'zimsec_chem_02_bonding',
    code: 'CHEM 4024 · Topic 2',
    subject: 'Chemistry',
    title: 'Atomic Structure, Bonding & Formulas',
    summary: 'Electron shells, isotopes, ionic vs covalent vs metallic bonding, diamond/graphite allotropes & chemical formulas.',
    subtopics: [
      'Subatomic Particles & Shell Configurations',
      'Isotopes & Relative Atomic Mass',
      'Ionic Lattices & Dot-Cross Diagrams',
      'Covalent Molecules & Giant Structures',
      'Metallic Bonding & Chemical Formula Writing',
    ],
    coreFormula: '$$A_r = \\sum (\\text{isotopic mass} \\times \\text{fractional abundance})$$',
    keyPrinciples: [
      'Ionic compounds conduct ONLY when molten or aqueous because ions become free to move.',
      'Graphite conducts electricity via delocalised electrons between hexagonal layers; diamond has 4 covalent bonds per C and does not conduct.',
      'Metals conduct electricity and are malleable due to positive metal ions sliding in a sea of delocalised electrons.',
    ],
    workedExample: 'Chlorine has $75\\%$ $^{35}\\text{Cl}$ and $25\\%$ $^{37}\\text{Cl}$: $A_r = (35 \\times 0.75) + (37 \\times 0.25) = 35.5$.',
    keywords: [
      { term: 'ionic', definition: 'Electrostatic lattice bonding formed via electron transfer between metals and non-metals.' },
      { term: 'covalent', definition: 'Shared electron pairs between non-metal atoms.' },
      { term: 'allotrope', definition: 'Distinct structural forms of an element in the same state, like diamond and graphite.' },
      { term: 'valency', definition: 'Combining capacity determined by electrons lost, gained, or shared.' },
    ],
    diagram: PRESET_DIAGRAMS.crystalLattice,
    quiz: {
      question: 'Which statement explains why simple covalent molecules like $\\text{CO}_2$ have low boiling points?',
      options: ['Weak intermolecular forces require little energy to overcome', 'Covalent bonds within molecules break easily', 'They form giant ionic crystals', 'Electrons are delocalised'],
      correctIndex: 0,
      explanation: 'Boiling separates molecules by breaking weak intermolecular attractions, NOT strong intramolecular covalent bonds.',
    },
    selectBlank: {
      promptParts: ['In sodium chloride crystals, ', ' forces hold alternating cations and anions, conducting electricity only when ', ' or dissolved.'],
      blanks: [
        { options: ['electrostatic', 'van der Waals', 'metallic'], correctOption: 'electrostatic' },
        { options: ['molten', 'solid', 'frozen'], correctOption: 'molten' },
      ],
      explanation: 'Solid ionic ions are locked in place; melting frees ions to carry charge.',
    },
    sortOrder: {
      instruction: 'Order steps to determine the formula of magnesium nitride:',
      correctItems: [
        'Write valence ions: Mg forms 2+ and N forms 3-',
        'Cross-multiply valencies to balance total positive and negative charge',
        'Check charge balance: 3(+2) + 2(-3) = 0',
        'Write formula Mg₃N₂',
      ],
      explanation: 'Net ionic charge of any compound must sum to zero.',
    },
    structured: {
      title: 'ZIMSEC Bonding & Allotropes Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Compare electrical conductivity of diamond vs graphite [2].', answer: 'Diamond has 4 covalent bonds per C (no free electrons, insulator); graphite uses 3 bonds leaving 1 delocalised electron per C to conduct.' },
        { label: '(b)', prompt: 'Give the formula of aluminium sulfate [2].', answer: '$\\text{Al}^{3+}$ and $\\text{SO}_4^{2-} \\implies \\text{Al}_2(\\text{SO}_4)_3$.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_03_stoich',
    code: 'CHEM 4024 · Topic 3',
    subject: 'Chemistry',
    title: 'Stoichiometry & The Mole Concept',
    summary: 'Molar mass, Avogadro constant, molar gas volume 24 dm³, limiting reagents, empirical formula & titrations.',
    subtopics: [
      'Relative Molecular Mass & Moles (n = m/Mr)',
      'Molar Gas Volume (24 dm³ at r.t.p.)',
      'Solution Concentration (mol/dm³) & Titrations',
      'Empirical & Molecular Formula Calculations',
      'Limiting Reactant, Yield & Percentage Purity',
    ],
    coreFormula: '$$n = \\frac{m}{M_r} = \\frac{V_{\\text{gas}}}{24\\text{ dm}^3} = cV$$',
    keyPrinciples: [
      '$1\\text{ mole}$ of any gas occupies $24\\text{ dm}^3$ ($24\\,000\\text{ cm}^3$) at room temperature and pressure (r.t.p.).',
      'Always convert titration volumes from $\\text{cm}^3$ to $\\text{dm}^3$ by dividing by $1000$.',
      'The limiting reactant runs out completely first and dictates maximum theoretical yield.',
    ],
    workedExample: '$25\\text{ cm}^3$ of $0.1\\text{ mol/dm}^3\\text{ NaOH}$ neutralises $20\\text{ cm}^3$ of $\\text{HCl}$ ($1:1$): $n = 0.1 \\times 0.025 = 0.0025\\text{ mol} \\implies c_{\\text{HCl}} = \\frac{0.0025}{0.020} = 0.125\\text{ mol/dm}^3$.',
    keywords: [
      { term: 'mole', definition: 'Amount of substance containing 6.02 × 10²³ particles.' },
      { term: 'stoichiometry', definition: 'Mole ratio balancing reactants and products in chemical reactions.' },
      { term: 'titration', definition: 'Precision volumetric reaction measuring exact solution concentration.' },
    ],
    quiz: {
      question: 'What volume does $0.25\\text{ mol}$ of $\\text{CO}_2$ gas occupy at r.t.p. ($24\\text{ dm}^3/\\text{mol}$)?',
      options: ['$6\\text{ dm}^3$', '$24\\text{ dm}^3$', '$12\\text{ dm}^3$', '$96\\text{ dm}^3$'],
      correctIndex: 0,
      explanation: '$V = n \\times 24 = 0.25 \\times 24 = 6.0\\text{ dm}^3$.',
    },
    selectBlank: {
      promptParts: ['To find percentage yield, divide actual ', ' by ', ' yield and multiply by $100\\%$.'],
      blanks: [
        { options: ['experimental mass', 'molar mass', 'limiting mass'], correctOption: 'experimental mass' },
        { options: ['theoretical', 'impurity', 'empirical'], correctOption: 'theoretical' },
      ],
      explanation: 'Actual yield never exceeds theoretical yield calculated from balanced stoichiometry.',
    },
    sortOrder: {
      instruction: 'Order steps to deduce empirical formula from percentage mass:',
      correctItems: [
        'Write mass or percentage of each element',
        'Divide each mass by its element Ar to find moles',
        'Divide all mole values by the smallest mole number',
        'Multiply by small integer if fractional to get simplest ratio',
      ],
      explanation: 'Mass $\\to$ Moles $\\to$ Divide by smallest $\\to$ Whole-number ratio.',
    },
    structured: {
      title: 'ZIMSEC Mole & Empirical Formula Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A hydrocarbon has $80\\%\\text{ C}$ ($A_r=12$) and $20\\%\\text{ H}$ ($A_r=1$). Find empirical formula [2].', answer: '$\\text{C}: 80/12=6.67$; $\\text{H}: 20/1=20 \\implies 1:3 \\implies \\text{CH}_3$.' },
        { label: '(b)', prompt: 'Its molecular $M_r = 30$. State its molecular formula [2].', answer: '$M_r(\\text{CH}_3) = 15$; factor $= 30/15 = 2 \\implies \\text{C}_2\\text{H}_6$.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_04_electrochem',
    code: 'CHEM 4024 · Topic 4',
    subject: 'Chemistry',
    title: 'Electrochemistry & Industrial Electrolysis',
    summary: 'Molten vs aqueous electrolysis, selective ion discharge, half-equations, electroplating & Al/Cu extraction.',
    subtopics: [
      'Electrolytes & Molten Binary Electrolysis',
      'Selective Discharge in Aqueous Solutions',
      'Ionic Half-Equations (OILRIG)',
      'Electroplating & Copper Refining',
      'Extraction of Aluminium (Hall-Héroult)',
    ],
    coreFormula: '$$\\text{Cathode (-): } M^{n+} + ne^- \\to M, \\qquad \\text{Anode (+): } 2\\text{O}^{2-} \\to \\text{O}_2 + 4e^-$$',
    keyPrinciples: [
      'OILRIG: Oxidation Is Loss of electrons (occurs at the Anode); Reduction Is Gain (occurs at the Cathode).',
      'In aqueous solutions, metals less reactive than hydrogen (Cu, Ag) discharge ahead of $H^+$; concentrated halides ($Cl^-, Br^-$) discharge ahead of $OH^-$.',
      'Cryolite ($\\text{Na}_3\\text{AlF}_6$) lowers bauxite alumina’s melting point from $2000^\\circ\\text{C}$ to ~$950^\\circ\\text{C}$.',
    ],
    workedExample: 'Electroplating a spoon with silver: Spoon = Cathode $(-)$, Pure Ag bar = Anode $(+)$, Electrolyte = $\\text{AgNO}_3(aq)$. $\\text{Ag}^+ + e^- \\to \\text{Ag}(s)$.',
    keywords: [
      { term: 'electrolysis', definition: 'Breaking down ionic liquids/solutions using direct electrical current.' },
      { term: 'electrolyte', definition: 'Molten or aqueous ionic medium containing mobile ions.' },
      { term: 'oxidation', definition: 'Loss of electrons occurring at the positive anode.' },
      { term: 'reduction', definition: 'Gain of electrons occurring at the negative cathode.' },
    ],
    quiz: {
      question: 'During electrolysis of concentrated aqueous sodium chloride (brine), what is produced at the cathode and anode?',
      options: ['H₂ at cathode, Cl₂ at anode', 'Na at cathode, Cl₂ at anode', 'H₂ at cathode, O₂ at anode', 'Na at cathode, O₂ at anode'],
      correctIndex: 0,
      explanation: '$\\text{Na}^+$ stays in solution while $\\text{H}^+$ reduces to $\\text{H}_2$; high $\\text{Cl}^-$ concentration discharges as $\\text{Cl}_2$.',
    },
    selectBlank: {
      promptParts: ['In aluminium extraction, oxygen formed at the hot ', ' anodes reacts to produce ', ', requiring periodic anode replacement.'],
      blanks: [
        { options: ['graphite (carbon)', 'platinum', 'steel'], correctOption: 'graphite (carbon)' },
        { options: ['carbon dioxide', 'hydrogen', 'nitrogen'], correctOption: 'carbon dioxide' },
      ],
      explanation: '$\\text{C}(s) + \\text{O}_2(g) \\to \\text{CO}_2(g)$ burns away the positive carbon blocks.',
    },
    sortOrder: {
      instruction: 'Order steps in purifying blister copper by electrolysis:',
      correctItems: [
        'Make impure copper the anode and pure copper sheet the cathode',
        'Immerse both electrodes in aqueous copper(II) sulfate electrolyte',
        'Cu atoms at anode oxidise into Cu²⁺ ions; impurities drop as anode sludge',
        'Cu²⁺ ions migrate to cathode and plate as 99.99% pure copper',
      ],
      explanation: 'Pure copper transfers steadily from anode to cathode.',
    },
    structured: {
      title: 'ZIMSEC Electrolysis Half-Equation Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Write the cathode half-equation for molten $\\text{PbBr}_2$ [2].', answer: '$\\text{Pb}^{2+}(l) + 2e^- \\to \\text{Pb}(l)$.' },
        { label: '(b)', prompt: 'Write the anode half-equation and state observation [2].', answer: '$2\\text{Br}^-(l) \\to \\text{Br}_2(g) + 2e^-$; reddish-brown fumes evolve.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_05_energetics_rates',
    code: 'CHEM 4024 · Topic 5',
    subject: 'Chemistry',
    title: 'Energetics, Reaction Rates & Equilibrium',
    summary: 'Exothermic/endothermic profiles, bond energy ΔH, collision theory, catalysts & Le Chatelier equilibrium.',
    subtopics: [
      'Exothermic & Endothermic Enthalpy Profiles',
      'Bond Breaking vs Bond Making (ΔH)',
      'Collision Theory: Concentration, Temp & Surface Area',
      'Catalysts & Activation Energy',
      'Reversible Reactions & Dynamic Equilibrium',
    ],
    coreFormula: '$$\\Delta H = \\sum E_{\\text{bonds broken}} - \\sum E_{\\text{bonds formed}}$$',
    keyPrinciples: [
      'Bond breaking absorbs energy (endothermic); bond making releases energy (exothermic).',
      'Higher temperature boosts BOTH collision frequency AND the fraction of particles exceeding activation energy $E_a$.',
      'A catalyst lowers $E_a$ equally for forward and reverse pathways without altering $\\Delta H$ or equilibrium yield.',
    ],
    workedExample: 'Raising temperature shifts an exothermic equilibrium ($\\Delta H < 0$) to the LEFT (endothermic direction), reducing product yield while speeding up attainment.',
    keywords: [
      { term: 'exothermic', definition: 'Reaction releasing heat energy to surroundings (negative ΔH).' },
      { term: 'endothermic', definition: 'Reaction absorbing heat from surroundings (positive ΔH).' },
      { term: 'catalyst', definition: 'Speeds up reaction by offering a lower activation energy pathway.' },
    ],
    quiz: {
      question: 'Increasing the surface area of solid marble chips reacting with $\\text{HCl}$ changes the reaction rate by:',
      options: ['Increasing frequency of successful collisions', 'Lowering activation energy Ea', 'Making the reaction more exothermic', 'Changing final gas volume'],
      correctIndex: 0,
      explanation: 'Powdering exposes more solid particles at once, boosting collision frequency.',
    },
    selectBlank: {
      promptParts: ['An exothermic reaction has ', ' products than reactants and an enthalpy change $\\Delta H$ that is ', '.'],
      blanks: [
        { options: ['lower energy', 'higher energy', 'equal energy'], correctOption: 'lower energy' },
        { options: ['negative', 'positive', 'zero'], correctOption: 'negative' },
      ],
      explanation: 'Surplus chemical energy escapes to the surroundings as heat ($\\Delta H < 0$).',
    },
    sortOrder: {
      instruction: 'Order steps to measure rate of CO₂ gas evolution experimentally:',
      correctItems: [
        'Place acid in conical flask attached to a gas syringe',
        'Add weighed calcium carbonate chips and start stopwatch immediately',
        'Record gas volume at fixed 10-second intervals until constant',
        'Plot volume vs time; steepest initial gradient gives fastest rate',
      ],
      explanation: 'Gradient $\\Delta V / \\Delta t$ peaks at $t=0$ when concentration is highest.',
    },
    structured: {
      title: 'ZIMSEC Equilibrium & Rates Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'In $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)\\;(\\Delta H = -92\\text{ kJ})$, how does raising pressure affect yield? [2]', answer: 'Yield of $\\text{NH}_3$ increases because 4 gas moles convert to fewer (2) gas moles on the right.' },
        { label: '(b)', prompt: 'Explain the effect of adding iron catalyst on final equilibrium yield [2].', answer: 'No change in yield; iron speeds up both forward and reverse rates equally.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_06_acids_salts',
    code: 'CHEM 4024 · Topic 6',
    subject: 'Chemistry',
    title: 'Acids, Bases, Salts & Ion Tests',
    summary: 'Strong vs weak acids, oxides classification, soluble/insoluble salt prep & qualitative cation/anion tests.',
    subtopics: [
      'pH Scale, Strong vs Weak Acids & Bases',
      'Reactions of Acids & Oxide Types',
      'Preparation of Soluble Salts (Titration vs Excess Solid)',
      'Precipitation of Insoluble Salts',
      'Qualitative Analysis: Cations, Anions & Gases',
    ],
    coreFormula: '$$\\text{H}^+(aq) + \\text{OH}^-(aq) \\to \\text{H}_2\\text{O}(l), \\qquad \\text{Ag}^+ + \\text{Cl}^- \\to \\text{AgCl}(s)$$',
    keyPrinciples: [
      'Basic oxides are metal oxides ($\\text{CaO}$); acidic oxides are non-metal ($\\text{SO}_2$); amphoteric oxides ($\\text{Al}_2\\text{O}_3,\\text{ ZnO}$) react with BOTH acids and alkalis.',
      'Prepare Group I/ammonium soluble salts by titration; prepare other soluble salts by adding excess insoluble base/carbonate.',
      'Insoluble salts like $\\text{BaSO}_4$ or $\\text{PbI}_2$ are prepared by ionic precipitation then washed and dried.',
    ],
    workedExample: 'Testing for chloride ions: acidify with dilute $\\text{HNO}_3$, add aqueous $\\text{AgNO}_3 \\to$ white precipitate of $\\text{AgCl}$. Sulfate gives white $\\text{BaSO}_4$ with $\\text{Ba(NO}_3)_2$.',
    keywords: [
      { term: 'neutralisation', definition: 'Reaction between H⁺ ions and base/alkali forming salt and water.' },
      { term: 'titration', definition: 'Method used to make soluble sodium, potassium, and ammonium salts safely.' },
    ],
    quiz: {
      question: 'Which pair of solutions reacts via precipitation to prepare insoluble lead(II) iodide?',
      options: ['$\\text{Pb(NO}_3)_2(aq)$ and $\\text{KI}(aq)$', '$\\text{PbO}(s)$ and $\\text{HI}(aq)$', '$\\text{PbCO}_3(s)$ and $\\text{KI}(aq)$', '$\\text{PbSO}_4(s)$ and $\\text{NaI}(aq)$'],
      correctIndex: 0,
      explanation: 'Both reactants must be soluble aqueous salts to mix ions freely and precipitate $\\text{PbI}_2(s)$.',
    },
    selectBlank: {
      promptParts: ['Copper(II) ions form a ', ' precipitate with $\\text{NaOH}(aq)$, while Iron(III) ions form a ', ' precipitate.'],
      blanks: [
        { options: ['light blue', 'green', 'white'], correctOption: 'light blue' },
        { options: ['reddish-brown', 'dirty green', 'yellow'], correctOption: 'reddish-brown' },
      ],
      explanation: '$\\text{Cu(OH)}_2$ is pale blue; $\\text{Fe(OH)}_3$ is rust reddish-brown.',
    },
    sortOrder: {
      instruction: 'Order steps to make pure copper(II) sulfate crystals from CuO and H₂SO₄:',
      correctItems: [
        'Warm dilute sulfuric acid gently in a beaker',
        'Add black copper(II) oxide spoonfuls in excess until some remains undissolved',
        'Filter off excess unreacted CuO leaving blue filtrate',
        'Evaporate filtrate partially, cool to crystallise, filter and dry',
      ],
      explanation: 'Adding base in excess guarantees zero unreacted acid contaminates crystals.',
    },
    structured: {
      title: 'ZIMSEC Qualitative Ion Identification',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Describe the chemical test and positive result for ammonia gas $\\text{NH}_3$ [2].', answer: 'Hold damp red litmus paper in the gas; it turns blue.' },
        { label: '(b)', prompt: 'A solution gives white precipitate with $\\text{NaOH}$ soluble in excess, and white precipitate with $\\text{NH}_3$ soluble in excess. Identify the cation [2].', answer: '$\\text{Zn}^{2+}$ (Zinc ions form amphoteric/complex soluble hydroxides in both).' },
      ],
    },
  },
  {
    id: 'zimsec_chem_07_periodic_metals',
    code: 'CHEM 4024 · Topic 7',
    subject: 'Chemistry',
    title: 'Periodic Table, Metals & Blast Furnace',
    summary: 'Group I & VII trends, transition metals, reactivity series, iron extraction at ZISCO-style blast furnace & rusting.',
    subtopics: [
      'Group I Alkali Metals & Group VII Halogens',
      'Transition Elements & Alloys',
      'Reactivity Series & Displacement Reactions',
      'Blast Furnace Extraction of Iron',
      'Thermal Decomposition & Rust Prevention',
    ],
    coreFormula: '$$\\text{Fe}_2\\text{O}_3(s) + 3\\text{CO}(g) \\to 2\\text{Fe}(l) + 3\\text{CO}_2(g), \\qquad \\text{CaO} + \\text{SiO}_2 \\to \\text{CaSiO}_3$$',
    keyPrinciples: [
      'Reactivity INCREASES down Group I (outer electron further from nucleus) and DECREASES down Group VII (harder to attract an electron).',
      'More reactive metals displace less reactive metal ions from solution and form more stable carbonates.',
      'Sacrificial protection with zinc (galvanising) protects iron even if scratched because zinc oxidises preferentially.',
    ],
    workedExample: 'In the Blast Furnace, coke burns in hot air ($\text{C} + \\text{O}_2 \\to \\text{CO}_2$), reduces with more coke to $\text{CO}$, then $\text{CO}$ reduces haematite $\\text{Fe}_2\\text{O}_3$ to molten iron; limestone removes acidic silica sand as slag $\\text{CaSiO}_3$.',
    keywords: [
      { term: 'reduction', definition: 'Removal of oxygen from iron(III) oxide by carbon monoxide in the blast furnace.' },
      { term: 'oxidation', definition: 'Loss of electrons occurring when reactive metals rust or displace less reactive metals.' },
    ],
    quiz: {
      question: 'Which halogen displaces bromine from aqueous potassium bromide ($\\text{KBr}$)?',
      options: ['Chlorine ($\\text{Cl}_2$)', 'Iodine ($\\text{I}_2$)', 'Astatine', 'Argon'],
      correctIndex: 0,
      explanation: 'Reactivity down Group VII decreases ($\\text{F} > \\text{Cl} > \\text{Br} > \\text{I}$), so $\\text{Cl}_2$ displaces $\\text{Br}^-$.',
    },
    selectBlank: {
      promptParts: ['In the Blast Furnace, acidic ', ' impurity is removed by basic calcium oxide to form molten ', ' floating above iron.'],
      blanks: [
        { options: ['silicon dioxide (sand)', 'carbon monoxide', 'nitrogen'], correctOption: 'silicon dioxide (sand)' },
        { options: ['slag (CaSiO₃)', 'limestone', 'haematite'], correctOption: 'slag (CaSiO₃)' },
      ],
      explanation: '$\\text{CaCO}_3 \\to \\text{CaO} + \\text{CO}_2$; $\\text{CaO} + \\text{SiO}_2 \\to \\text{CaSiO}_3$.',
    },
    sortOrder: {
      instruction: 'Rank these metals from MOST reactive to LEAST reactive:',
      correctItems: ['Potassium', 'Magnesium', 'Zinc', 'Copper'],
      explanation: 'Matches standard reactivity series: K > Na > Ca > Mg > Al > Zn > Fe > H > Cu.',
    },
    structured: {
      title: 'ZIMSEC Metals & Blast Furnace Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'State two essential conditions required for iron to rust [2].', answer: 'Presence of BOTH water (moisture) and oxygen (air).' },
        { label: '(b)', prompt: 'Why is aluminium resistant to corrosion despite high reactivity? [2]', answer: 'It forms a tough, non-porous surface layer of aluminium oxide ($\\text{Al}_2\\text{O}_3$) blocking further attack.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_08_nonmetals',
    code: 'CHEM 4024 · Topic 8',
    subject: 'Chemistry',
    title: 'Haber Process, Contact Process, Air & Water',
    summary: 'Nitrogen fixation, Haber ammonia, Contact sulfuric acid, fertilisers, water hardness & atmospheric pollutants.',
    subtopics: [
      'Air Composition & Pollutants (SO₂, CO, NOx)',
      'Haber Process (N₂ + 3H₂ ⇌ 2NH₃)',
      'Contact Process (H₂SO₄ Production)',
      'NPK Fertilisers & Acid Rain',
      'Water Purification & Permanent/Temporary Hardness',
    ],
    coreFormula: '$$\\text{N}_2 + 3\\text{H}_2 \\underset{450^\\circ\\text{C},\\; 200\\text{ atm},\\; \\text{Fe}}{\\rightleftharpoons} 2\\text{NH}_3, \\qquad 2\\text{SO}_2 + \\text{O}_2 \\underset{\\text{V}_2\\text{O}_5}{\\rightleftharpoons} 2\\text{SO}_3$$',
    keyPrinciples: [
      'Haber process compromises at $450^\\circ\\text{C}$ and $200\\text{ atm}$ over iron catalyst to balance reasonable yield with fast rate.',
      'In Contact Process, $\\text{SO}_3$ is absorbed into concentrated $\\text{H}_2\\text{SO}_4$ (forming oleum) rather than directly into water to avoid hazardous acid mist.',
      'Carbon monoxide binds irreversibly to haemoglobin, blocking oxygen transport.',
    ],
    workedExample: 'Ammonium sulfate $((\\text{NH}_4)_2\\text{SO}_4)$ fertiliser supplies nitrogen from ammonia neutralised by sulfuric acid from the Contact Process.',
    keywords: [
      { term: 'catalyst', definition: 'Finely divided iron in Haber; vanadium(V) oxide V₂O₅ in Contact Process.' },
      { term: 'eutrophication', definition: 'Algal blooms triggered when excess NPK fertiliser nitrates leach into rivers.' },
    ],
    quiz: {
      question: 'Which catalyst is used in the Contact Process oxidation of $\\text{SO}_2$ to $\\text{SO}_3$?',
      options: ['Vanadium(V) oxide ($\\text{V}_2\\text{O}_5$)', 'Finely divided Iron', 'Nickel', 'Manganese(IV) oxide'],
      correctIndex: 0,
      explanation: '$\\text{V}_2\\text{O}_5$ catalyses $2\\text{SO}_2 + \\text{O}_2 \\rightleftharpoons 2\\text{SO}_3$ at $450^\\circ\\text{C}$.',
    },
    selectBlank: {
      promptParts: ['Temporary water hardness caused by dissolved calcium ', ' can be removed by boiling, whereas permanent hardness uses ', ' or ion exchange.'],
      blanks: [
        { options: ['hydrogencarbonate', 'sulfate', 'chloride'], correctOption: 'hydrogencarbonate' },
        { options: ['washing soda (Na₂CO₃)', 'filtration', 'chlorination'], correctOption: 'washing soda (Na₂CO₃)' },
      ],
      explanation: 'Boiling decomposes $\\text{Ca(HCO}_3)_2$ into insoluble $\\text{CaCO}_3$ limescale.',
    },
    sortOrder: {
      instruction: 'Order stages of the Contact Process for sulfuric acid:',
      correctItems: [
        'Burn sulfur in dry air to form sulfur dioxide SO₂',
        'Oxidise SO₂ to SO₃ over V₂O₅ catalyst at 450 °C',
        'Dissolve SO₃ into 98% H₂SO₄ forming oleum (H₂S₂O₇)',
        'Dilute oleum carefully with water to yield concentrated H₂SO₄',
      ],
      explanation: 'Dissolving via oleum avoids corrosive acid mist formation.',
    },
    structured: {
      title: 'ZIMSEC Industrial Chemistry Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'State the sources of $\\text{N}_2$ and $\\text{H}_2$ for the Haber Process [2].', answer: 'Nitrogen from fractional distillation of liquid air; Hydrogen from cracking/steam reforming of natural gas (methane).' },
        { label: '(b)', prompt: 'Explain why catalytic converters are fitted to car exhausts [2].', answer: 'They convert toxic $\\text{CO}$ and $\\text{NO}_x$ into harmless $\\text{CO}_2$ and $\\text{N}_2$.' },
      ],
    },
  },
  {
    id: 'zimsec_chem_09_hydrocarbons',
    code: 'CHEM 4024 · Topic 9',
    subject: 'Chemistry',
    title: 'Organic Chemistry & Hydrocarbons',
    summary: 'Homologous series, alkanes substitution, alkenes addition, bromine water unsaturation test, cracking & petroleum fractions.',
    subtopics: [
      'Homologous Series & Structural Isomers',
      'Fractional Distillation of Petroleum',
      'Alkanes: Combustion & UV Substitution',
      'Alkenes: Addition Reactions & Bromine Test',
      'Catalytic Cracking of Long Alkanes',
    ],
    coreFormula: '$$\\text{Alkanes: } C_nH_{2n+2}, \\qquad \\text{Alkenes: } C_nH_{2n}, \\qquad C_nH_{2n} + \\text{Br}_2 \\to C_nH_{2n}\\text{Br}_2$$',
    keyPrinciples: [
      'Saturated alkanes undergo free-radical substitution with chlorine under UV light and leave bromine water orange.',
      'Unsaturated alkenes ($\\text{C=C}$) rapidly decolourise orange bromine water via electrophilic addition.',
      'Cracking converts surplus heavy fuel fractions into high-demand petrol and alkenes for plastics.',
    ],
    workedExample: 'Cracking decane: $\\text{C}_{10}\\text{H}_{22} \\to \\text{C}_8\\text{H}_{18} + \\text{C}_2\\text{H}_4$ (octane + ethene). Always verify C and H atom totals match on both sides.',
    keywords: [
      { term: 'homologous series', definition: 'Family of organic compounds with the same functional group and -CH₂- progression.' },
      { term: 'cracking', definition: 'Breaking long-chain hydrocarbons over hot alumina/silica catalyst into shorter alkanes and alkenes.' },
    ],
    quiz: {
      question: 'Which reagent distinguishes ethene gas from ethane gas immediately at room temperature?',
      options: ['Aqueous bromine water (turns orange to colourless)', 'Damp red litmus', 'Limewater', 'Cold water'],
      correctIndex: 0,
      explanation: 'Ethene’s $\\text{C=C}$ double bond adds $\\text{Br}_2$, decolourising bromine water instantly.',
    },
    selectBlank: {
      promptParts: ['Incomplete combustion of alkanes in poor air supply produces toxic ', ' gas and solid black ', '.'],
      blanks: [
        { options: ['carbon monoxide (CO)', 'oxygen', 'hydrogen'], correctOption: 'carbon monoxide (CO)' },
        { options: ['soot (carbon)', 'ash', 'sulfur'], correctOption: 'soot (carbon)' },
      ],
      explanation: 'Insufficient oxygen forms $\\text{CO}$ and carbon particles instead of pure $\\text{CO}_2$.',
    },
    sortOrder: {
      instruction: 'Order petroleum fractions from LOWEST boiling point (top of column) to HIGHEST:',
      correctItems: [
        'Refinery Gas (bottled fuel)',
        'Petrol / Gasoline (cars)',
        'Kerosene & Diesel (jets & trucks)',
        'Bitumen (road surfacing)',
      ],
      explanation: 'Smaller hydrocarbon chains condense near the cool top of the fractionating tower.',
    },
    structured: {
      title: 'ZIMSEC Hydrocarbons Reaction Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Write a balanced equation for hydration of ethene with steam ($300^\\circ\\text{C}$, $\\text{H}_3\\text{PO}_4$) [2].', answer: '$\\text{C}_2\\text{H}_4(g) + \\text{H}_2\\text{O}(g) \\to \\text{C}_2\\text{H}_5\\text{OH}(l)$.' },
        { label: '(b)', prompt: 'Balance cracking equation: $\\text{C}_{12}\\text{H}_{26} \\to \\text{C}_8\\text{H}_{18} + 2\\text{?}$ [2]', answer: '$2\\text{C}_2\\text{H}_4$ (4 carbons and 8 hydrogens balance $12-8=4$ C, $26-18=8$ H).' },
      ],
    },
  },
  {
    id: 'zimsec_chem_10_polymers',
    code: 'CHEM 4024 · Topic 10',
    subject: 'Chemistry',
    title: 'Alcohols, Carboxylic Acids & Polymers',
    summary: 'Fermentation vs hydration, ethanol oxidation, esterification, addition vs condensation polymers & nylon/terylene.',
    subtopics: [
      'Alcohols Production: Fermentation & Hydration',
      'Reactions & Oxidation of Ethanol',
      'Carboxylic Acids & Esterification',
      'Addition Polymerisation (Polyethene, PVC)',
      'Condensation Polymers: Nylon, Terylene & Proteins',
    ],
    coreFormula: '$$\\text{C}_6\\text{H}_{12}\\text{O}_6 \\xrightarrow{\\text{yeast } 35^\\circ\\text{C}} 2\\text{C}_2\\text{H}_5\\text{OH} + 2\\text{CO}_2, \\qquad \\text{Alcohol} + \\text{Acid} \\rightleftharpoons \\text{Ester} + \\text{H}_2\\text{O}$$',
    keyPrinciples: [
      'Fermentation requires anaerobic conditions at ~$35^\\circ\\text{C}$ so yeast enzymes neither freeze nor denature.',
      'Addition polymerisation combines unsaturated monomers with zero by-product; condensation polymerisation eliminates water.',
      'Nylon contains amide linkages ($-\\text{CONH}-$), identical to natural proteins; Terylene contains ester linkages ($-\\text{COO}-$).',
    ],
    workedExample: 'Ethanol + Ethanoic acid (with conc. $\\text{H}_2\\text{SO}_4$ catalyst) $\\rightleftharpoons$ Ethyl ethanoate + Water (fruity aroma).',
    keywords: [
      { term: 'esterification', definition: 'Reversible acid-catalysed reaction forming fragrant esters from alcohols and carboxylic acids.' },
      { term: 'polymerisation', definition: 'Linking thousands of monomer units into macromolecular chains.' },
      { term: 'enzyme', definition: 'Biological protein catalyst inside yeast driving anaerobic fermentation.' },
    ],
    quiz: {
      question: 'Which linkage joins amino acid monomers inside proteins and synthetic nylon?',
      options: ['Amide / peptide linkage ($-\\text{CONH}-$)', 'Ester linkage ($-\\text{COO}-$)', 'Carbon-carbon double bond', 'Ionic lattice'],
      correctIndex: 0,
      explanation: 'Amine ($-\\text{NH}_2$) and carboxylic acid ($-\\text{COOH}$) condense eliminating $\\text{H}_2\\text{O}$ into $-\\text{CONH}-$.',
    },
    selectBlank: {
      promptParts: ['Oxidising ethanol with acidified potassium ', ' turns solution from orange to green and yields ', ' acid.'],
      blanks: [
        { options: ['dichromate(VI)', 'manganate(VII)', 'chloride'], correctOption: 'dichromate(VI)' },
        { options: ['ethanoic', 'methanoic', 'sulfuric'], correctOption: 'ethanoic' },
      ],
      explanation: '$\\text{Cr}_2\\text{O}_7^{2-}$ (orange) reduces to $\\text{Cr}^{3+}$ (green) while oxidising ethanol to $\\text{CH}_3\\text{COOH}$.',
    },
    sortOrder: {
      instruction: 'Order steps in producing pure fuel ethanol by maize fermentation:',
      correctItems: [
        'Break maize starch down enzymatically into glucose solution',
        'Add yeast at 35 °C under an anaerobic airlock',
        'Wait until bubbles of CO₂ cease (~15% ethanol limit)',
        'Fractionally distil the mixture to isolate pure ethanol',
      ],
      explanation: 'Yeast dies once ethanol exceeds ~15%, requiring fractional distillation.',
    },
    structured: {
      title: 'ZIMSEC Polymers & Esters Practice',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Compare raw-material sustainability of fermentation vs catalytic hydration [2].', answer: 'Fermentation uses renewable plant sugars/biomass at low temperature; hydration uses finite crude oil ethene at high energy cost.' },
        { label: '(b)', prompt: 'Why are poly(ethene) plastics an environmental disposal hazard? [2]', answer: 'They are chemically inert and non-biodegradable, persisting in landfills and burning into toxic fumes.' },
      ],
    },
  },

  // ======================== ZIMSEC BIOLOGY (4025) ========================
  {
    id: 'zimsec_bio_01_cells',
    code: 'BIO 4025 · Topic 1',
    subject: 'Biology',
    title: 'Cell Structure, Magnification & Specialised Cells',
    summary: 'Animal vs plant organelles, light & electron microscopy, magnification formula & root hair/xylem/RBC adaptations.',
    subtopics: [
      'Plant, Animal & Bacterial Cell Ultrastructure',
      'Organelle Functions (Mitochondria, Chloroplasts)',
      'Microscope Magnification Calculations (I = A × M)',
      'Cell Specialisation: Root Hair, Xylem & RBC',
      'Levels of Biological Organisation',
    ],
    coreFormula: '$$\\text{Magnification} = \\frac{\\text{Image Size}}{\\text{Actual Size}}, \\qquad 1\\text{ mm} = 1000\\,\\mu\\text{m}$$',
    keyPrinciples: [
      'Plant cells uniquely possess a cellulose cell wall, permanent large vacuole, and chloroplasts.',
      'Root hair cells extend long thin projections to maximise surface area for water and mineral uptake.',
      'Red blood cells lack nuclei and possess biconcave shape packed with haemoglobin for maximum $\\text{O}_2$ transport.',
    ],
    workedExample: 'A cell diagram measures $45\\text{ mm}$ wide; its actual width is $30\\,\\mu\\text{m}$: Convert $45\\text{ mm} = 45\\,000\\,\\mu\\text{m}$, so $M = \\frac{45\\,000}{30} = \\times 1500$.',
    keywords: [
      { term: 'organelle', definition: 'Specialised membrane-bound compartment like a mitochondrion or chloroplast inside a cell.' },
      { term: 'respiration', definition: 'Aerobic ATP production occurring inside mitochondria.' },
    ],
    quiz: {
      question: 'Which three structures appear in plant palisade cells but are absent from animal liver cells?',
      options: ['Cellulose cell wall, chloroplasts, permanent vacuole', 'Nucleus, cytoplasm, ribosomes', 'Cell membrane, mitochondria, cytoplasm', 'Glycogen granules, nucleus, lysosomes'],
      correctIndex: 0,
      explanation: 'Cell wall, chloroplasts, and central sap vacuole distinguish plant cells.',
    },
    selectBlank: {
      promptParts: ['Xylem vessels lose their end walls and contain waterproof ', ' to withstand negative pressure while ', ' cells use elongated extensions to absorb water.'],
      blanks: [
        { options: ['lignin', 'cellulose', 'chitin'], correctOption: 'lignin' },
        { options: ['root hair', 'ciliated', 'sperm'], correctOption: 'root hair' },
      ],
      explanation: 'Lignin prevents collapse under transpiration tension and gives woody support.',
    },
    sortOrder: {
      instruction: 'Order levels of biological organisation from simplest to most complex:',
      correctItems: ['Cell', 'Tissue', 'Organ', 'Organ System & Organism'],
      explanation: 'Specialised cells aggregate into tissues, forming organs and systems.',
    },
    structured: {
      title: 'ZIMSEC Cell Microscopy Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A micrograph at $\\times 400$ shows a nucleus $12\\text{ mm}$ wide. Calculate actual diameter in $\\mu\\text{m}$ [2].', answer: '$A = \\frac{12\\,000\\,\\mu\\text{m}}{400} = 30\\,\\mu\\text{m}$.' },
        { label: '(b)', prompt: 'Explain two adaptations of ciliated epithelial cells lining the trachea [2].', answer: 'Goblet cells secrete mucus trapping dust/bacteria; rhythmically beating cilia sweep mucus upward to be swallowed.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_02_transport',
    code: 'BIO 4025 · Topic 2',
    subject: 'Biology',
    title: 'Movement Across Cell Membranes',
    summary: 'Diffusion factors, osmosis water potential, turgid vs plasmolysed plant cells, lysis & active transport via ATP.',
    subtopics: [
      'Diffusion & Surface-Area-to-Volume Ratio',
      'Osmosis & Water Potential Gradients',
      'Turgidity, Flaccidity & Plasmolysis in Plants',
      'Crenation & Lysis in Animal Cells',
      'Active Transport Against Concentration Gradients',
    ],
    coreFormula: '$$\\text{Water moves: High } \\Psi_w \\text{ (dilute)} \\xrightarrow{\\text{partially permeable membrane}} \\text{Low } \\Psi_w \\text{ (concentrated)}$$',
    keyPrinciples: [
      'Pure water has the highest water potential ($0$); adding solutes lowers water potential (makes it more negative).',
      'Plant cells in pure water become turgid without bursting thanks to their rigid cellulose cell wall.',
      'Active transport requires carrier proteins AND ATP energy from aerobic respiration.',
    ],
    workedExample: 'Potato strips placed in $1.0\\text{ mol/dm}^3$ sucrose lose water by osmosis, decrease in mass/length, and feel flaccid due to plasmolysis.',
    keywords: [
      { term: 'osmosis', definition: 'Net diffusion of water from higher to lower water potential across a partially permeable membrane.' },
      { term: 'plasmolysis', definition: 'Detachment of plant cell membrane/cytoplasm from cell wall after severe osmotic water loss.' },
      { term: 'active transport', definition: 'ATP-powered pumping of ions up a concentration gradient.' },
    ],
    quiz: {
      question: 'What happens to a red blood cell placed in pure distilled water?',
      options: ['Swells by osmosis and bursts (haemolysis)', 'Shrinks and becomes crenated', 'Becomes turgid cleanly', 'Stays completely unchanged'],
      correctIndex: 0,
      explanation: 'Animal cells lack a rigid cell wall, so rapid osmotic inflow causes membrane rupture.',
    },
    selectBlank: {
      promptParts: ['Root hair cells absorb nitrate mineral ions even when soil concentration is lower than cell sap via ', ', using ', ' generated by mitochondria.'],
      blanks: [
        { options: ['active transport', 'osmosis', 'simple diffusion'], correctOption: 'active transport' },
        { options: ['ATP energy', 'sunlight', 'osmotic pressure'], correctOption: 'ATP energy' },
      ],
      explanation: 'Uphill uptake requires metabolic ATP and protein pumps.',
    },
    sortOrder: {
      instruction: 'Order what happens to plant leaf cells during a severe drought:',
      correctItems: [
        'Soil water potential drops below root sap',
        'Water leaves plant vacuoles down water potential gradient',
        'Turgor pressure drops and cells become flaccid',
        'Plant stems and leaves wilt visibly',
      ],
      explanation: 'Loss of internal turgor causes soft non-woody shoots to wilt.',
    },
    structured: {
      title: 'ZIMSEC Osmosis Practical Evaluation',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A potato cylinder rises from $4.00\\text{ g}$ to $4.40\\text{ g}$ in solution X. Find percentage mass change [2].', answer: '$\\frac{4.40 - 4.00}{4.00} \\times 100\\% = +10\\%$.' },
        { label: '(b)', prompt: 'Explain what this reveals about solution X’s water potential relative to potato sap [2].', answer: 'Solution X has a higher water potential than the potato cells, so water moved into cells by osmosis.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_03_enzymes',
    code: 'BIO 4025 · Topic 3',
    subject: 'Biology',
    title: 'Biological Molecules, Food Tests & Enzymes',
    summary: 'Carbohydrates, lipids, proteins, Benedict’s/Biuret/Iodine/Emulsion tests, lock-and-key model & denaturation.',
    subtopics: [
      'Carbohydrates, Lipids & Proteins Elements/Monomers',
      'Biochemical Food Tests (Benedict’s, Biuret, Iodine, Ethanol)',
      'Lock-and-Key Hypothesis & Active Site Specificity',
      'Effect of Temperature & Denaturation',
      'Effect of pH on Digestive Enzymes',
    ],
    coreFormula: '$$E + S \\rightleftharpoons ES \\to E + P$$',
    keyPrinciples: [
      'Enzymes are biological protein catalysts remaining chemically unchanged after speeding up substrate conversion.',
      'Beyond optimum temperature, excessive thermal vibration breaks hydrogen bonds, permanently denaturing the active site.',
      'Pepsin works best in acidic stomach ($\\text{pH } 2$); amylase and trypsin work best near neutral/alkaline $\\text{pH } 7\\text{–}8$.',
    ],
    workedExample: 'Benedict’s reagent heated with reducing sugar (glucose) changes colour sequentially: Blue $\\to$ Green $\\to$ Yellow $\\to$ Brick-red precipitate.',
    keywords: [
      { term: 'enzyme', definition: 'Specific 3D globular protein catalyst lowering activation energy in cells.' },
      { term: 'denaturation', definition: 'Irreversible loss of enzyme active-site shape from excess heat or extreme pH.' },
    ],
    quiz: {
      question: 'Which reagent tests positively for protein by turning from blue to purple/lilac?',
      options: ['Biuret reagent', 'Iodine solution', 'Benedict’s solution', 'Ethanol emulsion'],
      correctIndex: 0,
      explanation: 'Biuret (NaOH + dilute $\\text{CuSO}_4$) turns violet/purple when peptide bonds are present.',
    },
    selectBlank: {
      promptParts: ['Enzymes only bind complementary substrates at their ', ' site; boiling permanently ', ' the enzyme so it stops functioning.'],
      blanks: [
        { options: ['active', 'allosteric', 'nuclear'], correctOption: 'active' },
        { options: ['denatures', 'freezes', 'activates'], correctOption: 'denatures' },
      ],
      explanation: 'High heat destroys 3D active site geometry permanently (not "killed"—enzymes aren’t alive!).',
    },
    sortOrder: {
      instruction: 'Order stages of the Lock-and-Key enzyme reaction mechanism:',
      correctItems: [
        'Substrate molecule collides with complementary enzyme active site',
        'Temporary enzyme-substrate complex forms',
        'Bonds strain and substrate breaks/joins into products',
        'Products detach leaving enzyme unchanged to repeat catalysis',
      ],
      explanation: 'Shape complementarity explains strict enzyme specificity.',
    },
    structured: {
      title: 'ZIMSEC Food Tests & Enzymes Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Why does enzyme reaction rate fall slowly near $5^\\circ\\text{C}$ vs crashing above $60^\\circ\\text{C}$? [2]', answer: 'At $5^\\circ\\text{C}$, low KE merely slows collisions (reversible); above $60^\\circ\\text{C}$ the active site denatures permanently.' },
        { label: '(b)', prompt: 'Describe the ethanol emulsion test for fats/oils [2].', answer: 'Shake sample with ethanol to dissolve lipid, pour into cold water $\\to$ cloudy white emulsion forms.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_04_plant_nutrition',
    code: 'BIO 4025 · Topic 4',
    subject: 'Biology',
    title: 'Photosynthesis, Leaf Structure & Plant Transport',
    summary: 'Photosynthesis equation, limiting factors, leaf cross-section, xylem transpiration stream & phloem translocation.',
    subtopics: [
      'Photosynthesis Equation & Light Absorption',
      'Limiting Factors (Light, CO₂, Temperature)',
      'Leaf Histology (Palisade, Spongy, Stomata)',
      'Xylem Transpiration Stream & Potometer',
      'Phloem Translocation & Mineral Deficiencies',
    ],
    coreFormula: '$$6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\xrightarrow{\\text{light, chlorophyll}} \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$$',
    keyPrinciples: [
      'Palisade mesophyll cells lie directly under the transparent upper epidermis packed with chloroplasts to maximise light capture.',
      'Transpiration accelerates in warm, windy, dry, bright conditions (stoma open, steeper humidity gradient).',
      'Nitrate deficiency causes stunted growth; magnesium deficiency causes chlorosis (yellow leaves).',
    ],
    workedExample: 'In a potometer, tracking air bubble distance moved in 5 minutes estimates transpiration water uptake rate under fans vs still air.',
    keywords: [
      { term: 'photosynthesis', definition: 'Light-driven synthesis of glucose from CO₂ and H₂O inside chloroplasts.' },
      { term: 'transpiration', definition: 'Evaporation of water vapour from mesophyll cells exiting via leaf stomata.' },
      { term: 'translocation', definition: 'Active transport of sucrose and amino acids through phloem from source to sink.' },
    ],
    quiz: {
      question: 'Which mineral ion is essential for synthesising chlorophyll molecules inside leaves?',
      options: ['Magnesium ($\\text{Mg}^{2+}$)', 'Nitrate ($\\text{NO}_3^-$)', 'Calcium', 'Sodium'],
      correctIndex: 0,
      explanation: 'Magnesium sits at the centre of the chlorophyll ring; lack of it causes yellowing (chlorosis).',
    },
    selectBlank: {
      promptParts: ['High atmospheric ', ' slows transpiration by reducing the diffusion gradient, whereas high ', ' sweeps humid air away and speeds it up.'],
      blanks: [
        { options: ['humidity', 'temperature', 'wind speed'], correctOption: 'humidity' },
        { options: ['wind speed', 'humidity', 'darkness'], correctOption: 'wind speed' },
      ],
      explanation: 'Humid air saturates the outside of stomata, reducing water vapour gradient.',
    },
    sortOrder: {
      instruction: 'Order steps to test a green leaf safely for starch:',
      correctItems: [
        'Boil leaf in water to kill cells and break membranes',
        'Heat leaf in ethanol bath (flame off!) to extract green chlorophyll',
        'Rinse brittle leaf in warm water to soften tissue',
        'Add iodine drops; blue-black colour confirms starch',
      ],
      explanation: 'Never heat flammable ethanol over a naked Bunsen flame.',
    },
    structured: {
      title: 'ZIMSEC Plant Transport & Leaf Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Compare direction and transported substances in xylem vs phloem [2].', answer: 'Xylem: water & mineral ions upward only (unidirectional). Phloem: sucrose & amino acids both up and down (bidirectional).' },
        { label: '(b)', prompt: 'Why is a leaf broad and thin? [2]', answer: 'Broad surface intercepts maximum light; thinness keeps diffusion path short for $\\text{CO}_2$ to reach palisade cells.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_05_animal_nutrition',
    code: 'BIO 4025 · Topic 5',
    subject: 'Biology',
    title: 'Human Diet, Digestion & Villus Absorption',
    summary: 'Balanced diet nutrients, deficiency diseases, mechanical & chemical digestion, bile emulsification & small intestine villi.',
    subtopics: [
      'Balanced Diet & Deficiency Diseases (Scurvy, Rickets, Kwashiorkor)',
      'Human Teeth & Mechanical Digestion',
      'Alimentary Canal & Peristalsis',
      'Chemical Digestion & Bile Emulsification',
      'Small Intestine Villi & Hepatic Portal System',
    ],
    coreFormula: '$$\\text{Starch} \\xrightarrow{\\text{amylase}} \\text{Maltose} \\xrightarrow{\\text{maltase}} \\text{Glucose}$$',
    keyPrinciples: [
      'Bile is NOT an enzyme—it mechanically emulsifies large fat globules into tiny droplets (increasing surface area for lipase) and neutralises stomach chyme.',
      'Villi possess 1-cell-thick epithelium, rich capillary networks (glucose/amino acids), and lacteals (fatty acids & glycerol).',
      'Excess amino acids cannot be stored and are deaminated in the liver into urea.',
    ],
    workedExample: 'Digestion along canal: Mouth (salivary amylase pH 7) $\\to$ Stomach (pepsin pH 2 + HCl) $\\to$ Duodenum (bile + pancreatic amylase/trypsin/lipase) $\\to$ Ileum (villi absorption).',
    keywords: [
      { term: 'enzyme', definition: 'Amylase, protease, and lipase hydrolyse insoluble food polymers into soluble monomers.' },
      { term: 'diffusion', definition: 'Movement of digested monomers across thin villus walls into capillaries.' },
    ],
    quiz: {
      question: 'What is the main function of bile released into the duodenum?',
      options: ['Emulsifies fats and neutralises stomach acid', 'Digests proteins into amino acids', 'Produces hydrochloric acid', 'Absorbs water from faeces'],
      correctIndex: 0,
      explanation: 'Alkaline bile neutralises acidic chyme and breaks fat drops into emulsions for faster lipase action.',
    },
    selectBlank: {
      promptParts: ['Inside each intestinal villus, glucose and amino acids enter blood ', ', while fatty acids and glycerol enter the lymphatic ', '.'],
      blanks: [
        { options: ['capillaries', 'lacteals', 'veins'], correctOption: 'capillaries' },
        { options: ['lacteals', 'alveoli', 'nephrons'], correctOption: 'lacteals' },
      ],
      explanation: 'Capillaries feed the hepatic portal vein; lacteals carry chylomicrons.',
    },
    sortOrder: {
      instruction: 'Order stages of human nutrition from ingestion to egestion:',
      correctItems: [
        'Ingestion of food into mouth and mechanical chewing',
        'Chemical hydrolysis of polymers into small soluble molecules',
        'Absorption across ileum villi into blood and lymph',
        'Assimilation into body cells & egestion of undigested fibre',
      ],
      explanation: 'Ingestion $\\to$ Digestion $\\to$ Absorption $\\to$ Assimilation $\\to$ Egestion.',
    },
    structured: {
      title: 'ZIMSEC Human Nutrition Practice',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'State two ways small intestine villi are adapted for rapid absorption [2].', answer: 'Huge folded surface area with microvilli; one-cell-thick lining for short diffusion path; dense blood capillary network keeping gradient steep.' },
        { label: '(b)', prompt: 'Identify the deficiency disease caused by lack of Vitamin C and state one symptom [2].', answer: 'Scurvy: bleeding/swollen gums and slow wound healing.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_06_respiration',
    code: 'BIO 4025 · Topic 6',
    subject: 'Biology',
    title: 'Respiration & Mammalian Gas Exchange',
    summary: 'Aerobic vs anaerobic respiration, lactic acid oxygen debt, breathing ventilation mechanics & alveolar adaptations.',
    subtopics: [
      'Aerobic vs Anaerobic Respiration (Muscles & Yeast)',
      'ATP Uses & Oxygen Debt Repayment',
      'Human Respiratory Tract & Trachea Cartilage',
      'Inhalation & Exhalation Intercostal/Diaphragm Mechanics',
      'Alveoli Adaptations & Effects of Smoking',
    ],
    coreFormula: '$$\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2 \\to 6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{38 ATP}$$',
    keyPrinciples: [
      'During vigorous sprinting, muscle cells respire anaerobically forming lactic acid, creating an oxygen debt repaid by deep fast breathing afterwards.',
      'Inhalation: external intercostals contract (ribs move up/out), diaphragm contracts and flattens $\\to$ thoracic volume rises, pressure drops below atmospheric.',
      'Tobacco tar paralyses cilia (causing smoker’s cough) and causes emphysema/lung cancer; CO reduces oxygen capacity.',
    ],
    workedExample: 'Lactic acid accumulated during intense athletics travels via blood to the liver, where oxygen oxidises it back into carbon dioxide + water or glucose.',
    keywords: [
      { term: 'respiration', definition: 'Controlled release of energy (ATP) from glucose in every living cell.' },
      { term: 'alveoli', definition: 'Microscopic thin-walled lung sacs maximised for rapid O₂ uptake and CO₂ removal.' },
    ],
    quiz: {
      question: 'What happens during inhalation in humans?',
      options: ['Diaphragm flattens and external intercostals contract', 'Diaphragm domes upward and volume falls', 'Internal intercostals pull ribs inward', 'Thorax pressure rises above atmospheric'],
      correctIndex: 0,
      explanation: 'Contracting diaphragm flattens and ribs lift upward/outward, increasing volume and dropping pressure.',
    },
    selectBlank: {
      promptParts: ['Anaerobic respiration in human muscle yields ', ' acid, whereas in yeast it yields ', ' and carbon dioxide.'],
      blanks: [
        { options: ['lactic', 'hydrochloric', 'sulfuric'], correctOption: 'lactic' },
        { options: ['ethanol', 'glucose', 'urea'], correctOption: 'ethanol' },
      ],
      explanation: 'Mammalian muscles do not produce $\\text{CO}_2$ anaerobically, unlike alcoholic yeast.',
    },
    sortOrder: {
      instruction: 'Order pathway of inhaled oxygen from nose to blood plasma/RBC:',
      correctItems: [
        'Nasal cavity warms, moistens, and filters incoming air',
        'Trachea supported by C-shaped cartilage rings',
        'Bronchi and bronchioles branch into alveolar sacs',
        'Oxygen dissolves in moisture and diffuses across capillary wall into RBC',
      ],
      explanation: 'Upper airways condition air before diffusion across thin alveolar epithelium.',
    },
    structured: {
      title: 'ZIMSEC Gas Exchange & Breathing Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Compare inspired vs expired air concentrations of $\\text{O}_2$, $\\text{CO}_2$, and water vapour [2].', answer: 'Expired air has lower $\\text{O}_2$ (~16% vs 21%), higher $\\text{CO}_2$ (~4% vs 0.04%), and is saturated with water vapour.' },
        { label: '(b)', prompt: 'Why must alveoli remain moist inside? [2]', answer: 'Oxygen must dissolve in thin alveolar fluid before diffusing cleanly across cell membranes.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_07_circulation',
    code: 'BIO 4025 · Topic 7',
    subject: 'Biology',
    title: 'Circulatory System & Human Immunity',
    summary: 'Double circulation, heart valves & wall thickness, arteries/veins/capillaries, blood clotting & vaccination.',
    subtopics: [
      'Double Circulatory System & Heart Chambers',
      'Valves, Coronary Arteries & Heartbeat Regulation',
      'Arteries, Veins & Capillaries Structure/Function',
      'Blood Components: RBC, Phagocytes, Lymphocytes & Platelets',
      'Clotting Cascade & Active/Passive Immunity',
    ],
    coreFormula: '$$\\text{Right Ventricle} \\xrightarrow{\\text{lungs}} \\text{Left Atrium} \\to \\text{Left Ventricle (thickest)} \\xrightarrow{\\text{body}} \\text{Aorta}$$',
    keyPrinciples: [
      'The left ventricle has a much thicker muscular wall than the right ventricle because it pumps oxygenated blood all around the systemic body.',
      'Arteries carry high-pressure blood away with thick elastic muscular walls; veins have valves and wide lumens to return low-pressure blood.',
      'Vaccination injects dead/weakened antigens stimulating memory lymphocytes for rapid secondary antibody response.',
    ],
    workedExample: 'Coronary heart disease occurs when fatty plaques (atheroma) narrow coronary arteries, starving heart muscle cells of oxygen and glucose.',
    keywords: [
      { term: 'homeostasis', definition: 'Blood distributes metabolic heat evenly to support body temperature stability.' },
      { term: 'enzyme', definition: 'Thrombin enzyme catalyses soluble fibrinogen conversion into insoluble fibrin mesh during clotting.' },
    ],
    quiz: {
      question: 'Which blood vessel carries deoxygenated blood from the right ventricle directly to the lungs?',
      options: ['Pulmonary artery', 'Pulmonary vein', 'Aorta', 'Vena cava'],
      correctIndex: 0,
      explanation: 'Arteries always leave the heart; the pulmonary artery is the only adult artery carrying deoxygenated blood.',
    },
    selectBlank: {
      promptParts: ['White blood cells called ', ' engulf pathogens non-specifically, while ', ' produce targeted Y-shaped antibodies.'],
      blanks: [
        { options: ['phagocytes', 'platelets', 'erythrocytes'], correctOption: 'phagocytes' },
        { options: ['lymphocytes', 'phagocytes', 'fibrinogens'], correctOption: 'lymphocytes' },
      ],
      explanation: 'Phagocytes perform phagocytosis; lymphocytes mount specific antibody immunity.',
    },
    sortOrder: {
      instruction: 'Trace one red blood cell through complete double circulation starting at Right Atrium:',
      correctItems: [
        'Right Atrium -> Right Ventricle -> Pulmonary Artery',
        'Lungs (oxygenated) -> Pulmonary Vein -> Left Atrium',
        'Left Ventricle -> Aorta -> Systemic Body Capillaries',
        'Vena Cava returns deoxygenated blood to Right Atrium',
      ],
      explanation: 'Blood visits the heart twice per full body circuit.',
    },
    structured: {
      title: 'ZIMSEC Circulation & Immunity Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Explain why veins possess semilunar pocket valves whereas arteries generally do not [2].', answer: 'Venous blood flows at low pressure; valves prevent backflow toward tissues, whereas arterial pressure keeps blood flowing forward.' },
        { label: '(b)', prompt: 'Distinguish active vs passive immunity [2].', answer: 'Active: body makes own antibodies & memory cells (long-term); Passive: ready-made antibodies received (instant, short-lived, e.g. breast milk).' },
      ],
    },
  },
  {
    id: 'zimsec_bio_08_homeostasis',
    code: 'BIO 4025 · Topic 8',
    subject: 'Biology',
    title: 'Excretion, Homeostasis & Coordination',
    summary: 'Kidney nephron filtration, osmoregulation (ADH), liver deamination, thermoregulation, insulin, reflex arc & eye.',
    subtopics: [
      'Kidney Structure, Nephron Ultrafiltration & Reabsorption',
      'Osmoregulation & ADH Feedback',
      'Thermoregulation (Vasodilation & Vasoconstriction)',
      'Blood Glucose Control (Insulin vs Glucagon)',
      'Nervous Reflex Arc, Synapse & Eye Accommodation',
    ],
    coreFormula: '$$\\text{High Glucose} \\xrightarrow{\\text{Insulin (pancreas)}} \\text{Glucose} \\to \\text{Glycogen (liver/muscles)}$$',
    keyPrinciples: [
      'In the kidney glomerulus, high pressure forces water, urea, glucose, and salts into Bowman’s capsule while large proteins remain in blood; ALL glucose is selectively reabsorbed in the proximal tubule.',
      'Skin arterioles dilate (vasodilation) near the surface when hot to radiate heat; constrict (vasoconstriction) when cold to conserve core heat.',
      'For near object focus, ciliary muscles contract $\\to$ suspensory ligaments slacken $\\to$ lens becomes thicker and more convex.',
    ],
    workedExample: 'Dehydration increases blood concentration $\\to$ hypothalamus triggers pituitary to secrete more ADH $\\to$ collecting ducts become more permeable $\\to$ concentrated small urine volume.',
    keywords: [
      { term: 'homeostasis', definition: 'Maintaining internal blood temperature, water potential, and glucose constant via negative feedback.' },
      { term: 'nephron', definition: 'Microscopic kidney tubule filtering urea and balancing blood water/salts.' },
    ],
    quiz: {
      question: 'When focusing on a close book page, what happens to the ciliary muscles and lens?',
      options: ['Ciliary muscles contract; suspensory ligaments slacken; lens gets thicker', 'Ciliary muscles relax; ligaments pull tight; lens flattens', 'Iris dilates pupil widely', 'Optic nerve stretches'],
      correctIndex: 0,
      explanation: 'Contracting the circular ciliary ring relieves tension on ligaments, letting the elastic lens bulge thicker to refract light strongly.',
    },
    selectBlank: {
      promptParts: ['When blood glucose drops too low, the pancreas secretes ', ', stimulating liver cells to convert stored ', ' back into glucose.'],
      blanks: [
        { options: ['glucagon', 'insulin', 'adrenaline'], correctOption: 'glucagon' },
        { options: ['glycogen', 'starch', 'urea'], correctOption: 'glycogen' },
      ],
      explanation: 'Remember: Insulin lowers high sugar; Glucagon raises sugar when "glucose is gone".',
    },
    sortOrder: {
      instruction: 'Order the nervous pathway of a rapid hot-stove reflex arc:',
      correctItems: [
        'Heat pain receptor in skin generates electrical impulse',
        'Sensory neurone transmits impulse toward spinal cord',
        'Relay neurone in spinal cord bridges across synapses',
        'Motor neurone triggers arm bicep effector muscle to withdraw',
      ],
      explanation: 'Bypasses conscious brain deliberation for instant protection.',
    },
    structured: {
      title: 'ZIMSEC Kidney & Thermoregulation Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Why should healthy urine contain zero glucose and zero plasma proteins? [2]', answer: 'Proteins are too large to pass glomerulus capillary pores; filtered glucose is 100% actively reabsorbed in proximal convoluted tubules.' },
        { label: '(b)', prompt: 'How does sweating cool down skin? [2]', answer: 'Water absorbs latent heat of vaporisation from skin blood as it evaporates.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_09_reproduction',
    code: 'BIO 4025 · Topic 9',
    subject: 'Biology',
    title: 'Reproduction in Plants & Humans',
    summary: 'Insect vs wind flowers, pollen tube fertilisation, seed germination, menstrual hormones (FSH, LH, oestrogen, progesterone) & placenta.',
    subtopics: [
      'Asexual vs Sexual Reproduction',
      'Insect vs Wind-Pollinated Flowers & Fertilisation',
      'Seed Structure, Germination & Dispersal',
      'Human Reproductive Systems & Placenta Exchange',
      'Menstrual Cycle Hormones, Birth Control & STIs',
    ],
    coreFormula: '$$\\text{FSH} \\to \\text{Oestrogen} \\to \\text{LH Surge (Day 14 Ovulation)} \\to \\text{Progesterone}$$',
    keyPrinciples: [
      'Insect-pollinated flowers have bright petals, nectar, scented anthers inside; wind-pollinated flowers have feathery exposed stigmas and light smooth pollen.',
      'Seed germination strictly needs Water, Oxygen, and Suitable Warmth (WOW)—light is usually NOT required until shoots emerge.',
      'The placenta keeps maternal and fetal blood close for $\\text{O}_2$/nutrient/waste exchange without letting high-pressure blood mix directly.',
    ],
    workedExample: 'Progesterone secreted by the corpus luteum (and later placenta) maintains the thick spongy uterine lining and inhibits FSH/LH to prevent another follicle maturing during pregnancy.',
    keywords: [
      { term: 'diffusion', definition: 'Oxygen, glucose, and CO₂ cross thin placental villi along concentration gradients.' },
      { term: 'meiosis', definition: 'Halves chromosome number when producing haploid pollen grains, ovules, sperm, and ova.' },
    ],
    quiz: {
      question: 'Which hormone peaks sharply around Day 14 to trigger ovulation?',
      options: ['Luteinising Hormone (LH)', 'Progesterone', 'Insulin', 'Adrenaline'],
      correctIndex: 0,
      explanation: 'Rising oestrogen triggers an LH surge from the pituitary gland, releasing the mature egg.',
    },
    selectBlank: {
      promptParts: ['Germinating seeds require water to activate ', ', oxygen for ', ', and a suitable temperature; light is generally not essential initially.'],
      blanks: [
        { options: ['hydrolytic enzymes', 'chloroplasts', 'stomata'], correctOption: 'hydrolytic enzymes' },
        { options: ['aerobic respiration', 'photosynthesis', 'transpiration'], correctOption: 'aerobic respiration' },
      ],
      explanation: 'Amylase breaks stored seed starch down into maltose/glucose for ATP growth energy.',
    },
    sortOrder: {
      instruction: 'Order key events of sexual plant reproduction:',
      correctItems: [
        'Pollen transfers from anther to compatible stigma (pollination)',
        'Pollen tube grows down the style into the ovule micropyle',
        'Male nucleus fuses with ovule egg nucleus forming diploid zygote',
        'Ovule matures into seed while ovary wall becomes fruit',
      ],
      explanation: 'Pollination precedes pollen-tube growth and internal fertilisation.',
    },
    structured: {
      title: 'ZIMSEC Reproduction & Menstrual Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'List two substances passing from fetus blood to mother blood across the placenta [2].', answer: 'Carbon dioxide and urea (nitrogenous waste).' },
        { label: '(b)', prompt: 'Explain why HIV reduces resistance to opportunistic infections like TB [2].', answer: 'HIV destroys T-lymphocytes needed to coordinate antibody and cell-mediated immunity.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_10_genetics',
    code: 'BIO 4025 · Topic 10',
    subject: 'Biology',
    title: 'Inheritance, Genetics, Variation & Selection',
    summary: 'DNA/genes, mitosis vs meiosis, monohybrid crosses, codominance (ABO blood groups), mutations, evolution & selective breeding.',
    subtopics: [
      'Chromosomes, Genes, Alleles & DNA',
      'Mitosis vs Meiosis Comparison',
      'Monohybrid Inheritance & Genetic Diagrams',
      'Codominance & Sex Linkage (X/Y Chromosomes)',
      'Continuous vs Discontinuous Variation & Natural Selection',
    ],
    coreFormula: '$$\\text{Het } Tt \\times Tt \\implies \\text{Genotypes } 1\\,TT : 2\\,Tt : 1\\,tt \\quad (3:1\\text{ phenotype})$$',
    keyPrinciples: [
      'Mitosis yields 2 diploid identical cells (growth/repair); Meiosis yields 4 haploid genetically varied gametes.',
      'ABO blood groups show codominance ($I^A, I^B$ equally expressed as AB) alongside recessive $I^O$.',
      'Natural selection acts on existing random genetic mutations giving survival advantage in a changing environment.',
    ],
    workedExample: 'Crossing heterozygous parents $I^A I^O \\times I^B I^O$ can produce ALL four blood phenotypes: $I^A I^B$ (AB), $I^A I^O$ (A), $I^B I^O$ (B), and $I^O I^O$ (O).',
    keywords: [
      { term: 'mitosis', definition: 'Equational cell division generating two genetically identical diploid daughter cells.' },
      { term: 'meiosis', definition: 'Reduction division generating four varied haploid gametes.' },
      { term: 'genotype', definition: 'Exact pair of alleles carried by an individual (e.g., Tt).' },
      { term: 'phenotype', definition: 'Observable traits arising from genotype plus environment.' },
      { term: 'allele', definition: 'Alternative DNA sequence form of a specific gene.' },
    ],
    quiz: {
      question: 'Two brown-eyed heterozygous parents ($Bb \\times Bb$) have a child. What is the probability the child has blue eyes ($bb$)?',
      options: ['$25\\%$ ($1/4$)', '$50\\%$', '$75\\%$', '$0\\%$'],
      correctIndex: 0,
      explanation: 'Punnett square gives $BB, Bb, Bb, bb$ $\\to 1$ out of $4$ ($25\\%$) is homozygous recessive $bb$.',
    },
    selectBlank: {
      promptParts: ['Human height displays ', ' variation controlled by many genes plus environment, whereas ABO blood group shows ', ' variation.'],
      blanks: [
        { options: ['continuous', 'discontinuous', 'mutational'], correctOption: 'continuous' },
        { options: ['discontinuous', 'continuous', 'polygenic'], correctOption: 'discontinuous' },
      ],
      explanation: 'Height forms a smooth bell curve; blood types sit in discrete distinct categories.',
    },
    sortOrder: {
      instruction: 'Order Darwin’s steps of natural selection (e.g. antibiotic resistance):',
      correctItems: [
        'Genetic variation already exists within the bacterial population',
        'Selection pressure (antibiotic) kills susceptible strains',
        'Resistant mutants survive and reproduce rapidly',
        'Advantageous resistance allele rises in frequency over generations',
      ],
      explanation: 'Antibiotics select pre-existing resistant variants rather than intentionally teaching bacteria.',
    },
    structured: {
      title: 'ZIMSEC Monohybrid Cross & Selection Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'A father with blood group A ($I^A I^O$) and mother with group O ($I^O I^O$) have children. Give possible child genotypes & phenotypes [2].', answer: '$50\\%\\; I^A I^O$ (Group A) and $50\\%\\; I^O I^O$ (Group O).' },
        { label: '(b)', prompt: 'State two key differences between natural selection and artificial selective breeding [2].', answer: 'Environment selects traits for survival vs humans select desired traits (e.g. milk yield); natural selection takes longer without human control.' },
      ],
    },
  },
  {
    id: 'zimsec_bio_11_ecology',
    code: 'BIO 4025 · Topic 11',
    subject: 'Biology',
    title: 'Ecology, Nutrient Cycles & Biotechnology',
    summary: 'Food chains & 10% energy pyramids, carbon & nitrogen cycles, eutrophication, deforestation & fermenter biotechnology.',
    subtopics: [
      'Ecosystems, Food Webs & Trophic Energy Loss',
      'Pyramids of Number, Biomass & Energy',
      'Carbon Cycle & Nitrogen Fixation Cycle',
      'Human Impact: Deforestation & Eutrophication',
      'Biotechnology: Yeast, Yoghurt, Penicillin & Insulin',
    ],
    coreFormula: '$$\\text{Ecological Efficiency} \\approx 10\\% \\text{ transferred per trophic level}$$',
    keyPrinciples: [
      'Roughly $90\\%$ of energy is lost at each trophic step through respiration heat, movement, and indigestible waste, limiting chains to 4–5 levels.',
      'Nitrogen-fixing bacteria (*Rhizobium* in legume root nodules) convert atmospheric $\\text{N}_2$ directly into ammonium ions for plants.',
      'In industrial fermenters, water jackets remove metabolic heat so enzyme cultures stay at optimum temperature.',
    ],
    workedExample: 'Eutrophication cascade: Excess fertiliser nitrates wash into dam $\\to$ rapid algal bloom blocks sunlight $\\to$ submerged weeds die $\\to$ decomposers multiply and consume dissolved $\\text{O}_2 \\to$ fish suffocate.',
    keywords: [
      { term: 'eutrophication', definition: 'Aquatic deoxygenation chain reaction triggered by nutrient/nitrate runoff.' },
      { term: 'photosynthesis', definition: 'Primary entry step pulling atmospheric CO₂ into food webs.' },
      { term: 'respiration', definition: 'Returns organic carbon compounds back into atmospheric CO₂.' },
    ],
    quiz: {
      question: 'Which bacteria convert soil nitrates back into atmospheric nitrogen gas under waterlogged anaerobic conditions?',
      options: ['Denitrifying bacteria', 'Nitrogen-fixing bacteria', 'Nitrifying bacteria', 'Lactobacillus'],
      correctIndex: 0,
      explanation: 'Denitrifying bacteria thrive in anaerobic waterlogged soils and reduce nitrates back to $\\text{N}_2$ gas.',
    },
    selectBlank: {
      promptParts: ['Legume plants like groundnuts enrich Zimbabwean soils because root-nodule ', ' bacteria fix atmospheric ', ' into usable nitrates/ammonium.'],
      blanks: [
        { options: ['Rhizobium', 'Penicillium', 'HIV'], correctOption: 'Rhizobium' },
        { options: ['nitrogen (N₂)', 'oxygen (O₂)', 'methane'], correctOption: 'nitrogen (N₂)' },
      ],
      explanation: 'Crop rotation with legumes naturally restores soil nitrogen fertility.',
    },
    sortOrder: {
      instruction: 'Order stages of freshwater eutrophication after fertiliser runoff:',
      correctItems: [
        'Leached nitrates and phosphates trigger rapid surface algal bloom',
        'Dense algae block light from deeper aquatic plants which die',
        'Aerobic decomposer bacteria multiply feeding on dead plant matter',
        'Dissolved oxygen plummets causing fish and invertebrates to suffocate',
      ],
      explanation: 'Oxygen consumption by decomposers causes aquatic die-off.',
    },
    structured: {
      title: 'ZIMSEC Ecology & Biotechnology Check',
      markTotal: 4,
      steps: [
        { label: '(a)', prompt: 'Why is a pyramid of energy ALWAYS upright even when a single tree supports 10,000 insects? [2]', answer: 'Energy is always lost (~90%) as heat/waste at every trophic transfer; an oak tree has far more total energy than the insects it feeds.' },
        { label: '(b)', prompt: 'Explain the role of sterile air paddles inside a Penicillin fermenter [2].', answer: 'Provides oxygen for aerobic respiration of Penicillium fungus and stirs nutrients/heat evenly.' },
      ],
    },
  },
];

function buildSubtopicLessons(seed: ZimsecTopicSeed): TextbookSubtopic[] {
  return seed.subtopics.map((sub, idx) => {
    const step = idx + 1;
    const isFirst = idx === 0;
    const content = [
      `### ${seed.code} · Subtopic ${step}: ${sub}`,
      '',
      `Under the **ZIMSEC ${seed.subject} Syllabus**, **${sub}** builds directly upon core quantitative relationships and laboratory reasoning:`,
      '',
      seed.coreFormula,
      '',
      '#### Key Textbook Principles',
      ...seed.keyPrinciples.map((p) => `- ${p}`),
      '',
      '#### Worked Example & Exam Strategy',
      seed.workedExample,
      '',
      isFirst
        ? `Use the interactive **Multiple Choice**, **Dropdown Select**, **Sequence Sort**, and **Structured Question** widgets below to master **${sub}**, or ask a follow-up in chat to test your understanding!`
        : `Complete the interactive practice widgets below specifically targeting **${sub}** (${seed.title}), or tap **Ask Teacher** to try another ZIMSEC exam variant.`,
    ].join('\n');

    const widgets: StudyWidget[] = [
      {
        id: `${seed.id}_s${idx}_mcq`,
        kind: 'multiple_choice',
        title: `${sub} — Quick Check`,
        question: seed.quiz.question,
        options: seed.quiz.options,
        correctIndex: seed.quiz.correctIndex,
        explanation: seed.quiz.explanation,
      },
      {
        id: `${seed.id}_s${idx}_sel`,
        kind: 'select_blank',
        title: `${seed.subject} Concept Fill-In`,
        promptParts: seed.selectBlank.promptParts,
        blanks: seed.selectBlank.blanks,
        explanation: seed.selectBlank.explanation,
      },
      {
        id: `${seed.id}_s${idx}_sort`,
        kind: 'sort_order',
        title: 'Logical Process Ordering',
        instruction: seed.sortOrder.instruction,
        correctItems: seed.sortOrder.correctItems,
        explanation: seed.sortOrder.explanation,
      },
      {
        id: `${seed.id}_s${idx}_struct`,
        kind: 'structured_breakdown',
        title: seed.structured.title,
        markTotal: seed.structured.markTotal,
        steps: seed.structured.steps,
      },
    ];

    return {
      id: `${seed.id}_sub_${idx}`,
      title: sub,
      content,
      keywords: seed.keywords,
      diagram: seed.diagram,
      widgets,
    };
  });
}

export const ZIMSEC_COURSES: Course[] = ZIMSEC_TOPIC_SEEDS.map((seed, index) => {
  const lessons = buildSubtopicLessons(seed);
  return {
    id: seed.id,
    ownerId: 'guest_scholar',
    title: seed.title,
    subject: seed.subject,
    summary: seed.summary,
    coverImage: COVERS[seed.subject],
    messageCount: 1,
    offlineCached: true,
    syllabus: 'ZIMSEC',
    topicCode: seed.code,
    subtopics: seed.subtopics,
    subtopicLessons: lessons,
    createdAt: now - (45 - index) * day,
    updatedAt: now - index * 3600000,
  };
});

export const ZIMSEC_SEED_MESSAGES: Record<string, StudyMessage[]> = Object.fromEntries(
  ZIMSEC_COURSES.map((course) => {
    const first = course.subtopicLessons?.[0];
    const msg: StudyMessage = {
      id: `msg_${course.id}_intro`,
      ownerId: 'guest_scholar',
      courseId: course.id,
      role: 'assistant',
      content: first?.content || course.summary,
      hasDiagram: Boolean(first?.diagram),
      diagram: first?.diagram,
      keywords: first?.keywords,
      widgets: first?.widgets,
      predictiveTip: `Review all ${course.subtopics?.length ?? 5} ZIMSEC subtopics in this chapter to strengthen long-term retention.`,
      createdAt: course.updatedAt,
    };
    return [course.id, [msg]];
  }),
);
