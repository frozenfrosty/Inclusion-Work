export type Language = 'en' | 'ar';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type WorldStage = 'prep' | 'locker_open' | 'contract_open' | 'generator' | 'scenario';

export type BodyState = 'title' | 'playing' | 'paused' | 'gameover';

export type CrewRoleId = 'maya' | 'devon' | 'tariq' | 'elena';
export type CharacterGender = 'male' | 'female';

export type WorkerGear = 'none' | 'glasses' | 'earmuffs' | 'toolbelt';

export interface WorkerAppearance {
  gender: CharacterGender;
  helmetColor: string;
  vestColor: string;
  skinColor: string;
  gear: WorkerGear;
}

export interface CrewIdentity {
  id: CrewRoleId;
  gender: CharacterGender;
  name: string;
  storyTitle: string;
  roleColor: string;
  helmetColor: string;
  vestColor: string;
  skinColor: string;
  gear?: WorkerGear;
}

export type ContractRole = 'Site Crew' | 'Crew Lead' | 'Safety Partner';
export type AccommodationType = 'Accessible Ramps' | 'Visual Briefings' | 'Buddy Mentorship';
export type TeamPreference = 'Mixed-Skill Crew' | 'Standard Squad';

export interface JobContract {
  role: ContractRole;
  accommodation: AccommodationType;
  teamPreference: TeamPreference;
  inclusionPledge: boolean;
}

export interface SiteMeters {
  inclusion: number;
  trust: number;
  completion: number;
}

export type ChoiceTag = 'A' | 'B' | 'C';

export type SiteUpgradeKey =
  | 'ramp'
  | 'briefingBoard'
  | 'mentorHuddle'
  | 'safetyRails'
  | 'walkout';

export interface CrewVoice {
  crewId: CrewRoleId;
  line: string;
}

export interface ScenarioChoice {
  tag: ChoiceTag;
  shortTitle: string;
  label: string;
  deltas: SiteMeters;
  reaction: string;
  crewMood: 'celebrate' | 'steady' | 'walkout';
  unlockFeature?: SiteUpgradeKey;
}

export interface ScenarioStep {
  id: string;
  topic: string;
  dilemma: string;
  voices: CrewVoice[];
  choices: [ScenarioChoice, ScenarioChoice, ScenarioChoice];
}

export type EndingId = 'champion' | 'progress' | 'turnover';

export interface EndingSummary {
  id: EndingId;
  title: string;
  subtitle: string;
}

export interface SiteVisualState {
  rampInstalled: boolean;
  briefingBoardInstalled: boolean;
  mentorActive: boolean;
  safetyRailsInstalled: boolean;
  activeWorkers: number;
  crewMood: 'celebrate' | 'steady' | 'walkout';
  lastDeltaFlash: number;
}

export interface RoomPlayer {
  uid: string;
  displayName: string;
  crewRoleId: CrewRoleId;
  appearance?: WorkerAppearance;
  x: number;
  z: number;
  yaw: number;
  selectedVote: ChoiceTag | null;
  voteStepIndex?: number | null;
  voteRound?: number | null;
}

export interface RoomDoc {
  roomCode: string;
  hostId: string;
  phase: 'playing' | 'gameover';
  worldStage: WorldStage;
  stepIndex: number;
  memberIds: string[];
  voteRound?: number;
  contract: JobContract;
  meters: SiteMeters;
  siteVisuals: SiteVisualState;
  lastReaction: string | null;
  lastChoiceTag: ChoiceTag | null;
  endingId: EndingId | null;
}

export interface GameState {
  phase: GamePhase;
  worldStage: WorldStage;
  identity: CrewIdentity;
  contract: JobContract;
  steps: ScenarioStep[];
  stepIndex: number;
  meters: SiteMeters;
  lastReaction: string | null;
  lastChoiceTag: ChoiceTag | null;
  siteVisuals: SiteVisualState;
  ending: EndingSummary | null;
}
