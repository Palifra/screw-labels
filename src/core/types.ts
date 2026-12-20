import type { Message } from './i18n.ts';

export type GroupId = 'screw' | 'wood' | 'sheet' | 'rod' | 'nut' | 'wash' | 'plug' | 'pin' | 'lift';
export type DriveKind = 'hexIn' | 'hexOut' | 'TX' | 'PZ' | 'PH' | 'SL';

/** value: millimetres for hexIn, hexOut and SL (slot width), bit number for TX, PZ and PH. */
export interface DriveSpec {
  kind: DriveKind;
  value: number;
}

export type Shape =
  | 'cylinder'
  | 'hex'
  | 'countersunk'
  | 'button'
  | 'washerHead'
  | 'hexFlange'
  | 'carriage'
  | 'rod'
  | 'setScrew'
  | 'nut'
  | 'flangeNut'
  | 'capNut'
  | 'wingNut'
  | 'squareNut'
  | 'washer'
  | 'springWasher'
  | 'toothWasher'
  | 'plug'
  | 'framePlug'
  | 'cavity'
  | 'boltAnchor'
  | 'dropIn'
  | 'ringShaft'
  | 'ringBore'
  | 'splitPin'
  | 'pin'
  | 'springPin'
  | 'eyeBolt'
  | 'eyeNut'
  | 'eyeShank'
  | 'ropeClip';

/** All sizes are in mm. */
export interface SizeDef {
  d: number;
  /** Diameter of the head; for hex and nut the key size, for a washer the outer diameter. */
  head: number;
  height: number;
  /** The first one is the default. Empty for washers, carriage bolts and rods. */
  drives: DriveSpec[];
  hole?: number;
  /** Length of the square neck under the head. */
  neck?: number;
  /** Bit number (PH) when the head has a cross; absent when there is no such size. */
  cross?: number;
  /** Flange nut: diameter of the flange. */
  flange?: number;
  /** Cap nut and wing nut: height of the body and diameter of the cap or of the middle. */
  body?: { height: number; width: number };
  /** Plugs and anchors: drill, what it is for (by length if that differs) and depth of the hole by length. */
  drill?: number;
  use?: string | Record<number, string>;
  depth?: Record<number, number>;
  /** Circlip: diameter of the groove, height of the lug and width of the ring. */
  groove?: number;
  ring?: { ear: number; width: number };
  /** Eye: outer and inner diameter, thickness, base (diameter and height) and length of the thread. */
  eye?: { outer: number; inner: number; thick: number; collar: number; base: number; thread?: number };
  /** Wire rope clip: thread, distance between the legs, width and thickness of the saddle. */
  clip?: { thread: number; spacing: number; width: number; depth: number };
  /** Split pin: thickness of the wire. Spring pin: thickness of the wall. */
  wire?: number;
  wall?: number;
  pitch?: number;
  finePitches?: number[];
  /** Empty for nuts and washers. */
  lengths: number[];
}

export interface TypeDef {
  id: string;
  group: GroupId;
  /** Empty when there is no standard. */
  standard: string;
  shape: Shape;
  tip: 'flat' | 'point' | 'drill' | 'cup';
  thread: 'full' | 'metricPartial' | 'woodPartial';
  /** metricPartial: thread length b = 2d + threadExtra. */
  threadExtra?: number;
  /** The thread is longer on screws over 125 and over 200 mm. */
  threadGrows?: boolean;
  /** The name on the label tells whether the thread is full or partial. */
  threadInName?: boolean;
  /** The thread is always partial. */
  partialOnly?: boolean;
  /** Types with the same sizes are one button in the list, and the choice between them is below it. */
  variantOf?: string;
  /** What is chosen: thread, point or key recess. Only on the main type. */
  variantLabel?: 'thread' | 'tip' | 'key';
  /** Mark before the size, when it differs from that of the group. */
  prefix?: 'M' | 'Ø';
  /** What `use` means for plugs and anchors. */
  useKind?: 'screw' | 'thickness' | 'panel';
  /** Largest own length, when it is not the usual one. */
  maxLength?: number;
  nylon?: boolean;
  /** Hex socket with a small guide hole in its bottom. */
  pilot?: boolean;
  materials: string[];
  sizes: SizeDef[];
  sources: string[];
}

export interface Overrides {
  pitch?: number;
  threadLength?: number | 'full';
  head?: number;
  height?: number;
  hole?: number;
  drive?: DriveSpec;
  material?: string;
  standard?: string;
  note?: string;
  use?: string;
  depth?: number;
}

export interface Selection {
  type: string;
  d: number;
  /** null for nuts and washers, or when the field for an own length is not valid. */
  length: number | null;
  customLength: boolean;
  material: string;
  driveKind: DriveKind | null;
  /** Only for a carriage bolt: teeth under the head in place of the square neck. */
  knurled?: true;
  /** Only for a carriage bolt: slot for a flat screwdriver. */
  slot?: true;
  /** Only for a carriage bolt up to M10, in place of the slot: a cross. */
  cross?: true;
  overrides: Overrides;
}

/** Saved bits, with the key `${type}:${d}:${kind}`. */
export type DriveDefaults = Record<string, number>;

export interface FieldError {
  field: keyof Overrides | 'length';
  message: Message;
}

/** A selection with all its values: advanced, then saved, then catalogue. */
export interface Resolved {
  type: TypeDef;
  size: SizeDef;
  d: number;
  length: number | null;
  head: number;
  height: number;
  hole: number | null;
  /** 0 when there is no square neck. */
  neck: number;
  knurled: boolean;
  slot: boolean;
  cross: boolean;
  pitch: number | null;
  finePitch: boolean;
  threadLength: number | null;
  /** The thread reaches the head. */
  fullThread: boolean;
  drive: DriveSpec | null;
  /** Id from the catalogue, for example “8.8 zn”. */
  material: string;
  /** Material typed by hand; it is printed as it is. */
  ownMaterial: string | null;
  standard: string;
  note: string;
  /** Plugs and anchors; null and '' for the others, or when it is not known for this length. */
  drill: number | null;
  depth: number | null;
  use: string;
  ownUse: string | null;
  changed: (keyof Overrides)[];
  errors: FieldError[];
}
