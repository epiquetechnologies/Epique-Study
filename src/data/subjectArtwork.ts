export const SELF_HOSTED_SUBJECT_COVERS: Record<string, string> = {
  Mathematics: '/src/assets/images/subject_math_art_1796735881133.jpg',
  Physics: '/src/assets/images/subject_physics_art_1796735882710.jpg',
  Chemistry: '/src/assets/images/subject_chemistry_art_1796735882389.jpg',
  Biology: '/src/assets/images/subject_biology_art_1796735881341.jpg',
  'Computer Science': '/src/assets/images/subject_cs_art_1796735882514.jpg',
  Geography: '/src/assets/images/subject_geography_art_1796735883004.jpg',
  History: '/assets/subjects/history.svg',
  English: '/assets/subjects/english.svg',
  Economics: '/assets/subjects/economics.svg',
};

export function getSubjectArtwork(subject: string): string {
  const normalized = subject.trim().toLowerCase();
  for (const [key, url] of Object.entries(SELF_HOSTED_SUBJECT_COVERS)) {
    if (key.toLowerCase() === normalized) return url;
  }
  if (normalized.includes('math') || normalized.includes('calc') || normalized.includes('algebra')) {
    return SELF_HOSTED_SUBJECT_COVERS.Mathematics;
  }
  if (normalized.includes('phys') || normalized.includes('mech') || normalized.includes('optic')) {
    return SELF_HOSTED_SUBJECT_COVERS.Physics;
  }
  if (normalized.includes('chem') || normalized.includes('mol') || normalized.includes('acid')) {
    return SELF_HOSTED_SUBJECT_COVERS.Chemistry;
  }
  if (
    normalized.includes('bio') ||
    normalized.includes('anat') ||
    normalized.includes('heart') ||
    normalized.includes('cell')
  ) {
    return SELF_HOSTED_SUBJECT_COVERS.Biology;
  }
  if (normalized.includes('comp') || normalized.includes('code') || normalized.includes('algo')) {
    return SELF_HOSTED_SUBJECT_COVERS['Computer Science'];
  }
  if (normalized.includes('geo') || normalized.includes('earth') || normalized.includes('climate')) {
    return SELF_HOSTED_SUBJECT_COVERS.Geography;
  }
  if (normalized.includes('hist')) {
    return SELF_HOSTED_SUBJECT_COVERS.History;
  }
  if (normalized.includes('eng') || normalized.includes('lit')) {
    return SELF_HOSTED_SUBJECT_COVERS.English;
  }
  if (normalized.includes('econ') || normalized.includes('market')) {
    return SELF_HOSTED_SUBJECT_COVERS.Economics;
  }
  return SELF_HOSTED_SUBJECT_COVERS.Mathematics;
}
