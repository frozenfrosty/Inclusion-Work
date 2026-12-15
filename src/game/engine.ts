import { UI_COPY } from './i18n';
import type {
  BodyState,
  ChoiceTag,
  ContractRole,
  CrewIdentity,
  CrewRoleId,
  EndingId,
  EndingSummary,
  GamePhase,
  GameState,
  JobContract,
  Language,
  RoomPlayer,
  ScenarioStep,
  SiteMeters,
  SiteVisualState,
  WorkerAppearance,
  WorkerGear,
} from './types';

export const ROLE_COLORS: Record<CrewRoleId, { bg: string; text: string }> = {
  maya: { bg: '#D97706', text: '#B45309' },
  devon: { bg: '#16A34A', text: '#15803D' },
  tariq: { bg: '#2563EB', text: '#1D4ED8' },
  elena: { bg: '#DC2626', text: '#B91C1C' },
};

export const CREW_IDENTITIES: CrewIdentity[] = [
  {
    id: 'maya',
    gender: 'female',
    name: 'Team Leader',
    storyTitle: 'Team Leader',
    roleColor: ROLE_COLORS.maya.bg,
    helmetColor: '#F59E0B',
    vestColor: '#DC2626',
    skinColor: '#FACC15',
    gear: 'none',
  },
  {
    id: 'devon',
    gender: 'male',
    name: 'Tools & Access',
    storyTitle: 'Tools & Access',
    roleColor: ROLE_COLORS.devon.bg,
    helmetColor: '#F8FAFC',
    vestColor: '#16A34A',
    skinColor: '#FACC15',
    gear: 'glasses',
  },
  {
    id: 'tariq',
    gender: 'male',
    name: 'Heavy Lifting',
    storyTitle: 'Heavy Lifting',
    roleColor: ROLE_COLORS.tariq.bg,
    helmetColor: '#2563EB',
    vestColor: '#F59E0B',
    skinColor: '#FACC15',
    gear: 'earmuffs',
  },
  {
    id: 'elena',
    gender: 'female',
    name: 'New Learner',
    storyTitle: 'New Learner',
    roleColor: ROLE_COLORS.elena.bg,
    helmetColor: '#EF4444',
    vestColor: '#0D9488',
    skinColor: '#FACC15',
    gear: 'toolbelt',
  },
];

export const HELMET_COLOR_OPTIONS = [
  '#F59E0B',
  '#F8FAFC',
  '#2563EB',
  '#16A34A',
  '#DC2626',
  '#0D9488',
];

export const VEST_COLOR_OPTIONS = [
  '#DC2626',
  '#16A34A',
  '#F59E0B',
  '#0D9488',
  '#2563EB',
  '#334155',
];

export const SKIN_COLOR_OPTIONS = ['#FACC15', '#F1C27D', '#E0AC69', '#C68642', '#8D5524', '#5C3824'];

export const GEAR_OPTIONS: WorkerGear[] = ['none', 'glasses', 'earmuffs', 'toolbelt'];

export const DEFAULT_CONTRACT: JobContract = {
  role: 'Crew Lead',
  accommodation: 'Accessible Ramps',
  teamPreference: 'Mixed-Skill Crew',
  inclusionPledge: true,
};

export function mapCharacterToContractRole(roleId: CrewRoleId): ContractRole {
  if (roleId === 'maya') return 'Crew Lead';
  if (roleId === 'elena') return 'Safety Partner';
  return 'Site Crew';
}

export function extractFirstName(
  displayName?: string | null,
  email?: string | null
): string {
  const trimmed = (displayName ?? '').trim();
  if (trimmed) {
    const first = trimmed.split(/\s+/)[0];
    if (first) return first.slice(0, 24);
  }
  const emailTrimmed = (email ?? '').trim();
  if (emailTrimmed && emailTrimmed.includes('@')) {
    const local = emailTrimmed.split('@')[0];
    const token = local.split(/[._-]+/).find(Boolean);
    if (token) {
      const clean = token.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '').slice(0, 20);
      if (clean) {
        return clean.charAt(0).toUpperCase() + clean.slice(1);
      }
    }
  }
  return '';
}

export function getIdentityById(id: CrewRoleId): CrewIdentity {
  return CREW_IDENTITIES.find((c) => c.id === id) ?? CREW_IDENTITIES[0];
}

export function getDefaultAppearance(id: CrewRoleId): WorkerAppearance {
  const ident = getIdentityById(id);
  return {
    gender: ident.gender,
    helmetColor: ident.helmetColor,
    vestColor: ident.vestColor,
    skinColor: ident.skinColor,
    gear: ident.gear ?? 'none',
  };
}

export function clampMeter(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getBodyState(phase: GamePhase): BodyState {
  return phase;
}

export function getInitialMeters(contract: JobContract): SiteMeters {
  const baseInclusion = contract.inclusionPledge ? 55 : 40;
  const baseTrust = contract.teamPreference === 'Mixed-Skill Crew' ? 52 : 45;
  return {
    inclusion: baseInclusion,
    trust: baseTrust,
    completion: 20,
  };
}

export function formatCrewName(
  roleId: CrewRoleId,
  _nameOverrides?: Partial<Record<CrewRoleId, string>>,
  lang: Language = 'en'
): string {
  return UI_COPY[lang].crewNames[roleId];
}

export function generateScenarioFromContract(
  contract: JobContract,
  nameOverrides?: Partial<Record<CrewRoleId, string>>,
  lang: Language = 'en'
): ScenarioStep[] {
  const leader = formatCrewName('maya', nameOverrides, lang);
  const tools = formatCrewName('devon', nameOverrides, lang);
  const lifting = formatCrewName('tariq', nameOverrides, lang);
  const learner = formatCrewName('elena', nameOverrides, lang);

  if (lang === 'ar') {
    const accommodationLabel =
      contract.accommodation === 'Accessible Ramps'
        ? 'منحدرات واسعة للجميع'
        : contract.accommodation === 'Visual Briefings'
          ? 'لوحات صور واضحة للجميع'
          : 'التعلم المشترك بين الزملاء';

    return [
      {
        id: 'site-setup',
        topic: 'تسهيل الحركة',
        dilemma: `توقفت عربة ${tools} أمام الدرج الضيق بسبب عدم توفر ${accommodationLabel}. قف على أحد الاختيارات لتتفقوا معاً.`,
        voices: [
          { crewId: 'devon', line: 'العربة لا تمر عبر هذا الدرج.' },
          { crewId: 'maya', line: 'لنركب منحدراً واسعاً أولاً.' },
          { crewId: 'tariq', line: 'أو نضع لوحات واضحة للطريق.' },
          { crewId: 'elena', line: 'الاستعجال يترك زملاءنا خلفنا.' },
        ],
        choices: [
          {
            tag: 'A',
            shortTitle: 'بناء منحدر',
            label: 'بناء منحدر واسع ليدخل الجميع بسهولة',
            deltas: { inclusion: 18, trust: 15, completion: 18 },
            reaction: `يثبت ${leader} و${tools} المنحدر الواسع، ويمر ${lifting} و${learner} بالعربات بكل سهولة.`,
            crewMood: 'celebrate',
            unlockFeature: 'ramp',
          },
          {
            tag: 'B',
            shortTitle: 'لوحات طريق',
            label: 'وضع لوحات صور وتوضيح الممر',
            deltas: { inclusion: 10, trust: 8, completion: 16 },
            reaction: `يضع ${lifting} اللوحات الواضحة بينما يعبر ${tools} الممر بحذر.`,
            crewMood: 'steady',
            unlockFeature: 'briefingBoard',
          },
          {
            tag: 'C',
            shortTitle: 'تجاهل وإكمال',
            label: 'تجاهل المنحدر والاستعجال في العمل',
            deltas: { inclusion: -18, trust: -16, completion: 22 },
            reaction: `يتقدم العمل بسرعة، لكن ${tools} و${learner} لا يستطيعان الوصول للمكان.`,
            crewMood: 'walkout',
            unlockFeature: 'walkout',
          },
        ],
      },
      {
        id: 'diverse-teamwork',
        topic: 'التواصل الواضح',
        dilemma: `انضم ${lifting} للتو ولا يعرف إشارات الفريق بعد، بينما يختلف ${leader} و${tools} على طريقة العمل.`,
        voices: [
          { crewId: 'tariq', line: 'لا أعرف إشارات الفريق بعد.' },
          { crewId: 'maya', line: 'لنجلس معاً لدقائق ونشرحها.' },
          { crewId: 'devon', line: 'سماع رأي الجميع يحمينا.' },
          { crewId: 'elena', line: 'اللوحة الموحدة تفيد الكل.' },
        ],
        choices: [
          {
            tag: 'A',
            shortTitle: 'حديث جماعي',
            label: 'اجتماع سريع يشارك فيه الأربعة معاً',
            deltas: { inclusion: 16, trust: 16, completion: 20 },
            reaction: `يتفق ${leader} و${tools} و${lifting} و${learner} على إشارات واضحة ويرفعون الطابق الثاني معاً.`,
            crewMood: 'celebrate',
            unlockFeature: 'briefingBoard',
          },
          {
            tag: 'B',
            shortTitle: 'لوحة إشارات',
            label: 'وضع لوحة بسيطة للإشارات في الجوار',
            deltas: { inclusion: 9, trust: 8, completion: 18 },
            reaction: `يراجع ${lifting} اللوحة البسيطة ويواصل الفريق العمل بهدوء.`,
            crewMood: 'steady',
            unlockFeature: 'briefingBoard',
          },
          {
            tag: 'C',
            shortTitle: 'عمل منفرد',
            label: `الطلب من ${lifting} أن يتدبر أمره وحده`,
            deltas: { inclusion: -16, trust: -18, completion: 14 },
            reaction: `يفوت ${lifting} إحدى الإشارات، فيتباطأ الفريق وتضعف الثقة بين الجميع.`,
            crewMood: 'walkout',
            unlockFeature: 'walkout',
          },
        ],
      },
      {
        id: 'mentorship',
        topic: 'التعلم معاً',
        dilemma: `بقي ${learner} ينظف الأرضية وحده في الزاوية بينما يشغّل ${lifting} و${tools} آلة الرفع الكبيرة.`,
        voices: [
          { crewId: 'elena', line: 'أريد أن أتعلم العمل معكم.' },
          { crewId: 'tariq', line: 'تعال لتجرب العمل معي!' },
          { crewId: 'maya', line: 'تعليم بعضنا يقوّي الفريق.' },
          { crewId: 'devon', line: 'لا نترك المتعلم الجديد وحده.' },
        ],
        choices: [
          {
            tag: 'A',
            shortTitle: 'تعليم عملي',
            label: `مشاركة ${lifting} في تعليم ${learner} خطوة بخطوة`,
            deltas: { inclusion: 16, trust: 14, completion: 22 },
            reaction: `يعلّم ${lifting} زميله ${learner} خطوة بخطوة بينما يساعد ${leader} و${tools} في توجيه العمل.`,
            crewMood: 'celebrate',
            unlockFeature: 'mentorHuddle',
          },
          {
            tag: 'B',
            shortTitle: 'مراقبة فقط',
            label: `إعطاء ${learner} ورقة للمراقبة عن بُعد`,
            deltas: { inclusion: 8, trust: 6, completion: 18 },
            reaction: `يراقب ${learner} من بعيد وهو يتمنى لو شارك مع الفريق.`,
            crewMood: 'steady',
          },
          {
            tag: 'C',
            shortTitle: 'إبعاد المتعلم',
            label: `إبقاء ${learner} بعيداً عن المهام المهمة`,
            deltas: { inclusion: -18, trust: -15, completion: 12 },
            reaction: `يشعر ${learner} بالإهمال ويترك المكان احتجاجاً على المعاملة غير العادلة.`,
            crewMood: 'walkout',
            unlockFeature: 'walkout',
          },
        ],
      },
      {
        id: 'safety-pressure',
        topic: 'السلامة أولاً',
        dilemma: `بدأ المطر قبل وقت الانتهاء. لاحظ ${learner} و${tools} أن سياج الحماية العلوي مفكوك بينما يضغط البعض للإسراع.`,
        voices: [
          { crewId: 'elena', line: 'السياج في الأعلى غير ثابت!' },
          { crewId: 'devon', line: 'سلامتنا أهم من السرعة.' },
          { crewId: 'maya', line: 'لنتعاون جميعاً لتثبيت السياج.' },
          { crewId: 'tariq', line: 'معاً ننتهي بأمان وسرعة.' },
        ],
        choices: [
          {
            tag: 'A',
            shortTitle: 'تثبيت السياج',
            label: 'الاستماع للتحذير وتثبيت السياج معاً',
            deltas: { inclusion: 14, trust: 18, completion: 22 },
            reaction: `يثبت الأربعة السياج معاً في وقت قياسي ويكملون المبنى بأمان وفخر!`,
            crewMood: 'celebrate',
            unlockFeature: 'safetyRails',
          },
          {
            tag: 'B',
            shortTitle: 'وضع أقماع',
            label: 'وضع أقماع تحذير عند الحافة والمتابعة',
            deltas: { inclusion: 7, trust: 8, completion: 18 },
            reaction: `يضع ${tools} الأقماع عند الحافة؛ ويكمل الفريق العمل بحذر.`,
            crewMood: 'steady',
          },
          {
            tag: 'C',
            shortTitle: 'تجاهل التحذير',
            label: `رفض تحذير ${learner} والاستعجال في الإنهاء`,
            deltas: { inclusion: -20, trust: -22, completion: 10 },
            reaction: `يغادر ${learner} و${tools} و${lifting} المكان بسبب تجاهل تحذيرات السلامة.`,
            crewMood: 'walkout',
            unlockFeature: 'walkout',
          },
        ],
      },
    ];
  }

  const accommodationLabel =
    contract.accommodation === 'Accessible Ramps'
      ? 'wide ramps'
      : contract.accommodation === 'Visual Briefings'
        ? 'clear picture signs'
        : 'learning together';

  return [
    {
      id: 'site-setup',
      topic: 'Easy Access',
      dilemma: `${tools}'s heavy cart cannot get up the narrow stairs because ${accommodationLabel} are missing. Walk to a glowing brick to choose.`,
      voices: [
        { crewId: 'devon', line: "My cart can't get up these stairs." },
        { crewId: 'maya', line: "Let's build a wide ramp first." },
        { crewId: 'tariq', line: 'Or put up clear picture signs.' },
        { crewId: 'elena', line: 'Rushing leaves teammates behind.' },
      ],
      choices: [
        {
          tag: 'A',
          shortTitle: 'Add Ramp',
          label: 'Build a wide ramp so everyone can enter',
          deltas: { inclusion: 18, trust: 15, completion: 18 },
          reaction: `${leader} and ${tools} build the wide ramp as ${lifting} and ${learner} roll carts straight in.`,
          crewMood: 'celebrate',
          unlockFeature: 'ramp',
        },
        {
          tag: 'B',
          shortTitle: 'Put Up Signs',
          label: 'Put up clear picture signs & clear path',
          deltas: { inclusion: 10, trust: 8, completion: 16 },
          reaction: `${lifting} sets up clear signs while ${tools} takes the narrow path carefully.`,
          crewMood: 'steady',
          unlockFeature: 'briefingBoard',
        },
        {
          tag: 'C',
          shortTitle: 'Skip & Rush',
          label: 'Skip the ramp and keep rushing forward',
          deltas: { inclusion: -18, trust: -16, completion: 22 },
          reaction: `Work moves fast, but ${tools} and ${learner} are blocked from joining in.`,
          crewMood: 'walkout',
          unlockFeature: 'walkout',
        },
      ],
    },
    {
      id: 'diverse-teamwork',
      topic: 'Team Communication',
      dilemma: `${lifting} just joined this area and doesn't know the team signals yet while ${leader} and ${tools} disagree.`,
      voices: [
        { crewId: 'tariq', line: "I don't know the team signals yet." },
        { crewId: 'maya', line: "Let's pause for a quick group chat." },
        { crewId: 'devon', line: 'Hearing everyone keeps us safe.' },
        { crewId: 'elena', line: 'A shared board helps everyone.' },
      ],
      choices: [
        {
          tag: 'A',
          shortTitle: 'Group Chat',
          label: 'Have a quick chat so all 4 roles agree',
          deltas: { inclusion: 16, trust: 16, completion: 20 },
          reaction: `${leader}, ${tools}, ${lifting}, and ${learner} agree on clear signals and build the next level together.`,
          crewMood: 'celebrate',
          unlockFeature: 'briefingBoard',
        },
        {
          tag: 'B',
          shortTitle: 'Signal Board',
          label: 'Put a simple signal chart nearby',
          deltas: { inclusion: 9, trust: 8, completion: 18 },
          reaction: `${lifting} checks the chart while the team keeps building steadily.`,
          crewMood: 'steady',
          unlockFeature: 'briefingBoard',
        },
        {
          tag: 'C',
          shortTitle: 'Work Alone',
          label: `Tell ${lifting} to figure it out alone`,
          deltas: { inclusion: -16, trust: -18, completion: 14 },
          reaction: `${lifting} misses a signal, slowing the build down and hurting trust.`,
          crewMood: 'walkout',
          unlockFeature: 'walkout',
        },
      ],
    },
    {
      id: 'mentorship',
      topic: 'Helping Newcomers',
      dilemma: `${learner} is left sweeping alone in the corner while ${lifting} and ${tools} run the big lifting machine.`,
      voices: [
        { crewId: 'elena', line: 'I want to learn how to lift safely.' },
        { crewId: 'tariq', line: 'Come learn with me right now!' },
        { crewId: 'maya', line: 'Teaching each other helps everyone.' },
        { crewId: 'devon', line: 'New learners deserve real tasks.' },
      ],
      choices: [
        {
          tag: 'A',
          shortTitle: 'Teach Together',
          label: `Have ${lifting} teach ${learner} step by step`,
          deltas: { inclusion: 16, trust: 14, completion: 22 },
          reaction: `${lifting} teaches ${learner} step by step while ${leader} and ${tools} guide the lift together.`,
          crewMood: 'celebrate',
          unlockFeature: 'mentorHuddle',
        },
        {
          tag: 'B',
          shortTitle: 'Watch & Note',
          label: `Give ${learner} a checklist to watch from afar`,
          deltas: { inclusion: 8, trust: 6, completion: 18 },
          reaction: `${learner} watches with a checklist, hoping to get a real turn later.`,
          crewMood: 'steady',
        },
        {
          tag: 'C',
          shortTitle: 'Keep Aside',
          label: `Keep ${learner} away from the main tasks`,
          deltas: { inclusion: -18, trust: -15, completion: 12 },
          reaction: `${learner} puts down the broom and steps away over unfair treatment.`,
          crewMood: 'walkout',
          unlockFeature: 'walkout',
        },
      ],
    },
    {
      id: 'safety-pressure',
      topic: 'Safety First',
      dilemma: `Rain starts before finish time. ${learner} and ${tools} spot a loose fence up high while others want to rush.`,
      voices: [
        { crewId: 'elena', line: 'The top safety fence is loose!' },
        { crewId: 'devon', line: 'Safety comes before speed.' },
        { crewId: 'maya', line: "Let's all fix the fence together." },
        { crewId: 'tariq', line: 'Together we finish safe and fast.' },
      ],
      choices: [
        {
          tag: 'A',
          shortTitle: 'Fix Fence',
          label: 'Listen and fix the safety fence together',
          deltas: { inclusion: 14, trust: 18, completion: 22 },
          reaction: `${leader}, ${tools}, ${lifting}, and ${learner} fix the safety fence fast and finish the building together!`,
          crewMood: 'celebrate',
          unlockFeature: 'safetyRails',
        },
        {
          tag: 'B',
          shortTitle: 'Put Cones',
          label: 'Put orange cones by the edge and continue',
          deltas: { inclusion: 7, trust: 8, completion: 18 },
          reaction: `${tools} places orange cones along the edge while the crew finishes carefully.`,
          crewMood: 'steady',
        },
        {
          tag: 'C',
          shortTitle: 'Ignore Warning',
          label: `Ignore ${learner}'s warning and rush to finish`,
          deltas: { inclusion: -20, trust: -22, completion: 10 },
          reaction: `${learner}, ${tools}, and ${lifting} step away because their safety warning was ignored.`,
          crewMood: 'walkout',
          unlockFeature: 'walkout',
        },
      ],
    },
  ];
}

export function getEndingById(id: EndingId, lang: Language = 'en'): EndingSummary {
  if (lang === 'ar') {
    if (id === 'champion') {
      return {
        id: 'champion',
        title: 'أ. عمل جماعي رائع!',
        subtitle: 'يحتفل الأربعة معاً بنجاحهم لأن الجميع شعر بالترحيب والاحترام.',
      };
    }
    if (id === 'progress') {
      return {
        id: 'progress',
        title: 'ب. تقدم جيد',
        subtitle: 'نتيجة جيدة، لكن بعض الزملاء ما زالوا بحاجة لمزيد من الدعم.',
      };
    }
    return {
      id: 'turnover',
      title: 'ج. شعور بالإقصاء',
      subtitle: 'غادر بعض الزملاء لعدم سماعهم، مما أبطأ إنجاز العمل.',
    };
  }

  if (id === 'champion') {
    return {
      id: 'champion',
      title: 'A. Great Teamwork!',
      subtitle: 'All four teammates celebrate together—everyone felt welcome and proud.',
    };
  }
  if (id === 'progress') {
    return {
      id: 'progress',
      title: 'B. Getting Better',
      subtitle: 'Good progress, though a few teammates still need more support.',
    };
  }
  return {
    id: 'turnover',
    title: 'C. Left Out',
    subtitle: 'Teammates felt unheard and walked away, slowing everything down.',
  };
}

export function computeEnding(meters: SiteMeters, lang: Language = 'en'): EndingSummary {
  if (meters.inclusion >= 75 && meters.trust >= 70) {
    return getEndingById('champion', lang);
  }
  if (meters.inclusion >= 45 && meters.trust >= 45) {
    return getEndingById('progress', lang);
  }
  return getEndingById('turnover', lang);
}

export function createInitialSiteVisuals(): SiteVisualState {
  return {
    rampInstalled: false,
    briefingBoardInstalled: false,
    mentorActive: false,
    safetyRailsInstalled: false,
    activeWorkers: 4,
    crewMood: 'steady',
    lastDeltaFlash: 0,
  };
}

export function createInitialGameState(autostart = false): GameState {
  const contract = { ...DEFAULT_CONTRACT };
  return {
    phase: autostart ? 'playing' : 'title',
    worldStage: autostart ? 'scenario' : 'prep',
    identity: CREW_IDENTITIES[0],
    contract,
    steps: generateScenarioFromContract(contract),
    stepIndex: 0,
    meters: getInitialMeters(contract),
    lastReaction: null,
    lastChoiceTag: null,
    siteVisuals: createInitialSiteVisuals(),
    ending: null,
  };
}

export function applyChoice(state: GameState, tag: ChoiceTag): GameState {
  if (state.phase !== 'playing' || state.worldStage !== 'scenario' || state.lastReaction !== null) {
    return state;
  }
  const currentStep = state.steps[state.stepIndex];
  if (!currentStep) return state;

  const choice = currentStep.choices.find((c) => c.tag === tag);
  if (!choice) return state;

  const nextMeters: SiteMeters = {
    inclusion: clampMeter(state.meters.inclusion + choice.deltas.inclusion),
    trust: clampMeter(state.meters.trust + choice.deltas.trust),
    completion: clampMeter(state.meters.completion + choice.deltas.completion),
  };

  const nextVisuals: SiteVisualState = {
    ...state.siteVisuals,
    crewMood: choice.crewMood,
    lastDeltaFlash: state.siteVisuals.lastDeltaFlash + 1,
  };

  if (choice.unlockFeature === 'ramp') nextVisuals.rampInstalled = true;
  if (choice.unlockFeature === 'briefingBoard') nextVisuals.briefingBoardInstalled = true;
  if (choice.unlockFeature === 'mentorHuddle') nextVisuals.mentorActive = true;
  if (choice.unlockFeature === 'safetyRails') nextVisuals.safetyRailsInstalled = true;
  if (choice.unlockFeature === 'walkout') {
    nextVisuals.activeWorkers = Math.max(1, nextVisuals.activeWorkers - 1);
  } else if (choice.crewMood === 'celebrate') {
    nextVisuals.activeWorkers = Math.min(4, nextVisuals.activeWorkers + 1);
  }

  return {
    ...state,
    meters: nextMeters,
    lastReaction: choice.reaction,
    lastChoiceTag: tag,
    siteVisuals: nextVisuals,
  };
}

export function advanceScenario(state: GameState, lang: Language = 'en'): GameState {
  if (state.phase !== 'playing' || state.worldStage !== 'scenario') return state;
  const nextIndex = state.stepIndex + 1;
  if (nextIndex >= state.steps.length) {
    const ending = computeEnding(state.meters, lang);
    return {
      ...state,
      phase: 'gameover',
      lastReaction: null,
      lastChoiceTag: null,
      ending,
    };
  }
  return {
    ...state,
    stepIndex: nextIndex,
    lastReaction: null,
    lastChoiceTag: null,
  };
}

export function cycleIdentity(current: CrewIdentity): CrewIdentity {
  const idx = CREW_IDENTITIES.findIndex((c) => c.id === current.id);
  return CREW_IDENTITIES[(idx + 1) % CREW_IDENTITIES.length];
}

export function pickAvailableCrewRole(takenRoles: CrewRoleId[]): CrewRoleId {
  const free = CREW_IDENTITIES.find((c) => !takenRoles.includes(c.id));
  return free ? free.id : CREW_IDENTITIES[takenRoles.length % CREW_IDENTITIES.length].id;
}

export function resolveTeamVotes(
  players: Pick<RoomPlayer, 'uid' | 'selectedVote' | 'voteStepIndex' | 'voteRound'>[],
  stepIndex: number,
  voteRound: number,
  hostId?: string
): {
  votedCount: number;
  totalCount: number;
  allVoted: boolean;
  winningChoice: ChoiceTag | null;
} {
  const totalCount = players.length;
  const counts: Record<ChoiceTag, number> = { A: 0, B: 0, C: 0 };
  let votedCount = 0;

  for (const p of players) {
    if (p.selectedVote && p.voteStepIndex === stepIndex && p.voteRound === voteRound) {
      counts[p.selectedVote] += 1;
      votedCount += 1;
    }
  }

  if (votedCount === 0) {
    return { votedCount: 0, totalCount, allVoted: false, winningChoice: null };
  }

  const allVoted = totalCount > 0 && votedCount === totalCount;
  const maxVotes = Math.max(counts.A, counts.B, counts.C);
  const tied = (['A', 'B', 'C'] as ChoiceTag[]).filter((t) => counts[t] === maxVotes);

  let winningChoice: ChoiceTag = tied[0];
  if (tied.length > 1 && hostId) {
    const host = players.find(
      (p) =>
        p.uid === hostId &&
        p.voteStepIndex === stepIndex &&
        p.voteRound === voteRound
    );
    const hostVote = host?.selectedVote;
    if (hostVote && tied.includes(hostVote)) {
      winningChoice = hostVote;
    }
  }

  return { votedCount, totalCount, allVoted, winningChoice };
}
