import type { KeywordDefinition } from '../types/study';

export const GLOBAL_GLOSSARY: Record<string, string> = {
  // Mathematics
  discriminant: 'The expression b² - 4ac under the quadratic square root; determines whether roots are two real, one repeated, or complex.',
  parabola: 'The symmetrical U-shaped curve formed by plotting a quadratic function y = ax² + bx + c.',
  gradient: 'The rate of change or steepness of a line, calculated as rise divided by run: (y₂ - y₁)/(x₂ - x₁).',
  rational: 'Any real number expressible as a ratio p/q of two integers where q ≠ 0.',
  irrational: 'A real number whose decimal expansion neither terminates nor repeats, such as √2 or π.',
  mensuration: 'The branch of mathematics concerned with measuring lengths, areas, surface areas, and volumes of geometric solids.',
  bearing: 'A clockwise angle measured in degrees from true North (000° to 360°), always written with three digits.',
  determinant: 'A scalar value (ad - bc) computed from a 2×2 matrix indicating whether the matrix has an inverse and its area scale factor.',
  modulus: 'The magnitude or length of a vector, given by √(x² + y²) for a 2D column vector.',
  theorem: 'A mathematical statement proved logically from accepted axioms and previously established results.',
  locus: 'The set of all points satisfying one or more geometric rules, such as a circle or perpendicular bisector.',
  ogive: 'A smooth S-shaped cumulative frequency curve used to read medians, quartiles, and percentiles.',
  histogram: 'A statistical bar chart where bar areas are proportional to frequency density (frequency ÷ class width).',
  proportion: 'An equality stating two ratios are equivalent; can be direct (y ∝ x) or inverse (y ∝ 1/x).',
  hypotenuse: 'The longest side of a right-angled triangle, always opposite the 90° angle.',
  tangent: 'A straight line touching a curve or circle at exactly one point, perpendicular to the radius at the point of contact.',
  chord: 'A straight line segment whose endpoints both lie on the circumference of a circle.',
  factorisation: 'Rewriting an algebraic expression as a product of simpler factors.',
  indices: 'Exponents indicating how many times a base number or variable is multiplied by itself.',
  inequality: 'A mathematical relation comparing two expressions using <, >, ≤, or ≥.',
  simultaneous: 'Two or more equations solved together to find variable values satisfying all equations at once.',
  matrix: 'A rectangular array of numbers arranged in rows and columns representing data or linear transformations.',

  // Physics
  displacement: 'Shortest straight-line distance from start to finish in a stated direction (a vector quantity in metres).',
  velocity: 'Rate of change of displacement with respect to time in a specific direction (m/s).',
  acceleration: 'Rate of change of velocity per unit time: a = (v - u)/t, measured in m/s².',
  momentum: 'Product of an object’s mass and velocity (p = mv), conserved in all closed-system collisions.',
  impulse: 'Product of force and the time interval over which it acts (FΔt), equal to change in momentum.',
  moment: 'Turning effect of a force about a pivot, equal to force × perpendicular distance from pivot (N·m).',
  equilibrium: 'State where resultant net force is zero and total clockwise moments equal total anticlockwise moments.',
  pressure: 'Normal force acting per unit cross-sectional area (P = F/A, unit Pascals or N/m²).',
  efficiency: 'Ratio of useful energy or power output to total input, expressed as a decimal or percentage.',
  refraction: 'Bending of a wave when entering a medium of different optical density due to a change in speed.',
  diffraction: 'Spreading out of waves as they pass through a narrow gap or around an obstacle.',
  wavelength: 'Distance between two consecutive points in phase on a wave, such as crest to crest (λ).',
  frequency: 'Number of complete wave oscillations passing a fixed point every second, measured in Hertz (Hz).',
  resistance: 'Opposition to electric current flow in a conductor, defined as V/I and measured in Ohms (Ω).',
  electromotive: 'Electromotive force (e.m.f.): total electrical energy converted from chemical/mechanical energy per unit charge.',
  induction: 'Generating an e.m.f. across a conductor whenever the magnetic flux linking it changes.',
  isotope: 'Atoms of the same element with the same proton number but different numbers of neutrons (mass number).',
  'half-life': 'Average time taken for half of the unstable nuclei in a radioactive sample to decay.',
  fission: 'Splitting of a heavy atomic nucleus into two lighter nuclei, releasing huge nuclear energy and neutrons.',
  fusion: 'Joining of two light atomic nuclei to form a heavier nucleus at extreme temperature, releasing energy.',
  conduction: 'Transfer of thermal energy through vibrating lattice particles and free electrons without bulk fluid movement.',
  convection: 'Transfer of heat through a fluid via circulation currents caused by density differences when heated.',
  radiation: 'Transfer of thermal energy via infrared electromagnetic waves; requires no material medium.',

  // Chemistry
  diffusion: 'Net spontaneous movement of particles from a region of higher concentration to lower concentration down a gradient.',
  chromatography: 'Analytical separation technique based on differences in solubility and adsorption between stationary and mobile phases.',
  valency: 'Combining power of an atom or radical equal to the number of electrons lost, gained, or shared to reach stability.',
  ionic: 'Electrostatic attraction between oppositely charged cations and anions formed by electron transfer.',
  covalent: 'Strong chemical bond formed by sharing pairs of valence electrons between non-metal atoms.',
  stoichiometry: 'Quantitative relationship between reactants and products in a balanced chemical equation.',
  mole: 'SI unit measuring 6.02 × 10²³ elementary particles (Avogadro’s constant) of a substance.',
  titration: 'Volumetric laboratory method using a burette and indicator to determine unknown solution concentration.',
  electrolysis: 'Chemical decomposition of an ionic compound in molten or aqueous state by passing direct electric current.',
  electrolyte: 'A molten ionic liquid or aqueous ionic solution capable of conducting electricity via mobile ions.',
  oxidation: 'Loss of electrons, gain of oxygen, loss of hydrogen, or an increase in oxidation state.',
  reduction: 'Gain of electrons, loss of oxygen, gain of hydrogen, or a decrease in oxidation state.',
  catalyst: 'Substance that increases the rate of a chemical reaction via an alternative lower-activation-energy pathway without being consumed.',
  exothermic: 'Reaction releasing thermal energy to the surroundings (ΔH < 0), raising surrounding temperature.',
  endothermic: 'Reaction absorbing thermal energy from the surroundings (ΔH > 0), lowering surrounding temperature.',
  neutralisation: 'Reaction between an acid (H⁺) and a base (OH⁻/O²⁻) to produce a salt and water.',
  allotrope: 'Different structural forms of the same element in the same physical state, such as diamond and graphite.',
  'homologous series': 'Family of organic compounds sharing the same general formula, functional group, and chemical properties, differing by -CH₂-.',
  esterification: 'Reversible condensation reaction between an alcohol and a carboxylic acid forming an ester and water.',
  polymerisation: 'Joining of many small unsaturated monomer molecules together to form a long-chain macromolecule.',
  cracking: 'Thermal or catalytic breakdown of long-chain alkanes into shorter useful alkanes and alkenes.',

  // Biology
  organelle: 'Membrane-bound or specialised subcellular structure performing a specific function within a eukaryotic cell.',
  osmosis: 'Net movement of water molecules from a region of higher water potential to lower water potential across a partially permeable membrane.',
  plasmolysis: 'Shrinkage of plant cell cytoplasm away from the cell wall due to osmotic water loss in a hypertonic solution.',
  'active transport': 'Movement of ions or molecules against a concentration gradient using energy from ATP hydrolysis.',
  enzyme: 'Globular protein biological catalyst speeding up metabolic reactions by lowering activation energy.',
  denaturation: 'Permanent loss of an enzyme’s 3D active site shape caused by excessive heat or extreme pH.',
  photosynthesis: 'Process by which green plants convert light energy, CO₂, and water into glucose and oxygen inside chloroplasts.',
  transpiration: 'Loss of water vapour from aerial plant parts, mainly through leaf stomata, driving the transpiration stream.',
  translocation: 'Active bidirectional movement of dissolved sucrose and amino acids through phloem sieve tubes.',
  respiration: 'Enzyme-controlled biochemical breakdown of glucose inside living cells to release ATP energy.',
  alveoli: 'Tiny thin-walled air sacs in lungs providing massive moist surface area for rapid O₂/CO₂ gas exchange.',
  homeostasis: 'Maintenance of a constant internal body environment (temperature, glucose, water potential) via negative feedback.',
  nephron: 'Microscopic functional filtration unit in the kidney responsible for ultrafiltration and selective reabsorption.',
  mitosis: 'Nuclear division producing two genetically identical diploid daughter cells for growth and tissue repair.',
  meiosis: 'Reduction nuclear division producing four genetically varied haploid gametes with half the chromosome number.',
  genotype: 'The specific combination of alleles possessed by an organism for a given trait (e.g., Tt or tt).',
  phenotype: 'The observable physical or biochemical expression resulting from genotype plus environmental influence.',
  allele: 'An alternative variant form of a gene occupying the same locus on homologous chromosomes.',
  eutrophication: 'Excessive algal bloom in water caused by nitrate/phosphate runoff, leading to oxygen depletion and aquatic death.',

  // Humanities / CS
  subduction: 'Tectonic process where denser oceanic lithosphere sinks beneath buoyant continental or younger oceanic crust.',
  orographic: 'Precipitation forced when moist air rises over mountain barriers, cools adiabatically, and condenses.',
  algorithm: 'A finite, step-by-step set of unambiguous instructions used to solve a computational problem.',
  recursion: 'A programming technique where a function calls itself on a smaller subproblem until reaching a base case.',
};

export function buildMergedGlossary(
  messageKeywords?: KeywordDefinition[],
): Record<string, string> {
  const merged: Record<string, string> = { ...GLOBAL_GLOSSARY };
  if (messageKeywords) {
    for (const item of messageKeywords) {
      const k = item.term?.trim().toLowerCase();
      if (k && item.definition?.trim()) {
        merged[k] = item.definition.trim();
      }
    }
  }
  return merged;
}
