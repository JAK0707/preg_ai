// ---------------------------------------------------------------------------
// EHG electrode placement reference points (3 signal + 1 reference).
//
// Coordinate convention: model faces +z; +x is the patient's LEFT (screen-right
// when viewed from the front); +y is cranial. Each point is defined by where a
// ray is cast from (`origin` direction) toward the torso; the marker is then
// snapped onto the abdominal surface, so placement stays anatomically
// consistent with the torso mesh.
//
// Positions are an illustrative reference layout — NOT a clinically validated
// placement protocol. Update this file when the clinical team finalizes the
// electrode geometry; the 3D viewer and legends read from here.
// ---------------------------------------------------------------------------

export interface ElectrodePoint {
  id: string
  label: string
  short: string
  location: string
  description: string
  /** Point on the plane the ray is cast from: [x, y] for frontal rays. */
  anchor: [number, number]
  /** Direction the ray comes FROM (unit-ish vector, pointing out of the body). */
  approach: [number, number, number]
  role: 'signal' | 'reference'
}

export const ELECTRODE_POINTS: ElectrodePoint[] = [
  {
    id: 'ch1',
    label: 'Channel 1',
    short: '1',
    location: 'Upper abdomen · fundal region',
    description: 'Over the uterine fundus — primary uterine signal pickup.',
    anchor: [0, 0.2],
    approach: [0, 0, 1],
    role: 'signal',
  },
  {
    id: 'ch2',
    label: 'Channel 2',
    short: '2',
    location: 'Mid abdomen · patient’s right of umbilicus',
    description: 'Right paramedian differential pickup.',
    anchor: [-0.13, -0.1],
    approach: [0, 0, 1],
    role: 'signal',
  },
  {
    id: 'ch3',
    label: 'Channel 3',
    short: '3',
    location: 'Mid abdomen · patient’s left of umbilicus',
    description: 'Left paramedian differential pickup.',
    anchor: [0.13, -0.1],
    approach: [0, 0, 1],
    role: 'signal',
  },
  {
    id: 'ref',
    label: 'Reference',
    short: 'R',
    location: 'Right iliac crest',
    description: 'Grounding / common-mode reference electrode.',
    anchor: [-0.34, -0.42],
    approach: [-1, 0, 0.35],
    role: 'reference',
  },
]
