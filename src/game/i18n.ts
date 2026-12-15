import type {
  AccommodationType,
  CharacterGender,
  CrewRoleId,
  Language,
  WorkerGear,
} from './types';

export const UI_COPY: Record<
  Language,
  {
    gameTitle: string;
    checkingSession: string;
    signInGoogle: string;
    signingIn: string;
    soloPlay: string;
    createRoom: string;
    startingRoom: string;
    joinRoomPlaceholder: string;
    joinBtn: string;
    signOut: string;
    customizeBtn: string;
    controlsHint: string;
    prepStage: string;
    machineStage: string;
    inclusionMeter: string;
    trustMeter: string;
    completionMeter: string;
    prepObjective: string;
    generatorObjective: string;
    crewVotes: string;
    lockChoice: string;
    votePrefix: string;
    nextDilemma: string;
    viewOutcome: string;
    contractTitle: string;
    chooseCharacterLabel: string;
    accommodationLabel: string;
    pledgeLabel: string;
    signContractBtn: string;
    lockerTitle: string;
    characterGenderLabel: string;
    dragRotateHint: string;
    hardhatLabel: string;
    vestLabel: string;
    skinLabel: string;
    gearLabel: string;
    doneBtn: string;
    pausedTitle: string;
    resumeBtn: string;
    restartBtn: string;
    leaveRoomBtn: string;
    titleBtn: string;
    playAgainBtn: string;
    leaveBtn: string;
    inspectionApproved: string;
    inspectionProgress: string;
    inspectionHalted: string;
    muteLabel: string;
    unmuteLabel: string;
    pauseLabel: string;
    copyInviteTitle: string;
    langToggleLabel: string;
    langButtonText: string;
    crewNames: Record<CrewRoleId, string>;
    crewRoleTitles: Record<CrewRoleId, string>;
    accommodations: Record<AccommodationType, string>;
    gearNames: Record<WorkerGear, string>;
    characterGenders: Record<CharacterGender, string>;
    zones: {
      locker: string;
      contract: string;
      generator: string;
    };
  }
> = {
  en: {
    gameTitle: 'Inclusion at Work',
    checkingSession: 'Checking account...',
    signInGoogle: 'Sign in with Google',
    signingIn: 'Signing in...',
    soloPlay: 'Play',
    createRoom: 'Create Room',
    startingRoom: 'Starting...',
    joinRoomPlaceholder: 'Room code (XX-000)',
    joinBtn: 'Join',
    signOut: 'Sign out',
    customizeBtn: 'Customize',
    controlsHint: 'WASD / Arrows Move · Click to Lock Mouse · E Interact · Esc Unlock',
    prepStage: 'Setup',
    machineStage: 'Start',
    inclusionMeter: 'Everyone Included',
    trustMeter: 'Team Trust',
    completionMeter: 'Goal Progress',
    prepObjective: 'Walk to the Plan Desk to choose your role and start.',
    generatorObjective: 'Walk to the Start Table to begin the team story.',
    crewVotes: 'Team Votes',
    lockChoice: 'Confirm',
    votePrefix: 'Vote',
    nextDilemma: 'Continue [E]',
    viewOutcome: 'See Result [E]',
    contractTitle: 'Team Plan & Role',
    chooseCharacterLabel: 'Choose Your Role',
    accommodationLabel: 'What Helps Your Team Most?',
    pledgeLabel: 'I agree to treat everyone fairly and safely',
    signContractBtn: 'Confirm Plan',
    lockerTitle: 'Customize Minifigure',
    characterGenderLabel: 'Character',
    dragRotateHint: 'Drag to turn',
    hardhatLabel: 'Helmet',
    vestLabel: 'Torso',
    skinLabel: 'Brick Tone',
    gearLabel: 'Item',
    doneBtn: 'Done',
    pausedTitle: 'Paused',
    resumeBtn: 'Resume',
    restartBtn: 'Restart',
    leaveRoomBtn: 'Leave Room',
    titleBtn: 'Main Menu',
    playAgainBtn: 'Play Again',
    leaveBtn: 'Leave',
    inspectionApproved: 'Great Teamwork',
    inspectionProgress: 'Room to Grow',
    inspectionHalted: 'Team Split',
    muteLabel: 'Mute sound',
    unmuteLabel: 'Unmute sound',
    pauseLabel: 'Pause',
    copyInviteTitle: 'Copy invite link',
    langToggleLabel: 'Switch language to Arabic',
    langButtonText: 'عربي',
    crewNames: {
      maya: 'Team Leader',
      devon: 'Tools & Access',
      tariq: 'Heavy Lifting',
      elena: 'New Learner',
    },
    crewRoleTitles: {
      maya: 'Team Leader',
      devon: 'Tools & Access',
      tariq: 'Heavy Lifting',
      elena: 'New Learner',
    },
    accommodations: {
      'Accessible Ramps': 'Wide Ramps',
      'Visual Briefings': 'Clear Picture Signs',
      'Buddy Mentorship': 'Learn Together',
    },
    gearNames: {
      none: 'None',
      glasses: 'Glasses',
      earmuffs: 'Headphones',
      toolbelt: 'Tool Belt',
    },
    characterGenders: {
      male: 'Male',
      female: 'Female',
    },
    zones: {
      locker: 'Customize Figure',
      contract: 'Open Team Plan',
      generator: 'Start Story',
    },
  },
  ar: {
    gameTitle: 'الشمولية في العمل',
    checkingSession: 'جارٍ التحقق من الحساب...',
    signInGoogle: 'تسجيل الدخول عبر Google',
    signingIn: 'جارٍ الدخول...',
    soloPlay: 'ابدأ اللعب',
    createRoom: 'إنشاء غرفة',
    startingRoom: 'جارٍ البدء...',
    joinRoomPlaceholder: 'رمز الغرفة (XX-000)',
    joinBtn: 'انضمام',
    signOut: 'خروج',
    customizeBtn: 'تعديل الشكل',
    controlsHint: 'WASD / الأسهم للحركة · اضغط لقفل الفأرة · E للتفاعل · Esc للتحرير',
    prepStage: 'تجهيز',
    machineStage: 'البدء',
    inclusionMeter: 'مشاركة الجميع',
    trustMeter: 'ثقة الفريق',
    completionMeter: 'تقدم العمل',
    prepObjective: 'اذهب إلى طاولة الخطة لاختيار دورك والبدء.',
    generatorObjective: 'اذهب إلى طاولة البدء لتشغيل قصة الفريق.',
    crewVotes: 'أصوات الفريق',
    lockChoice: 'اعتماد',
    votePrefix: 'اختيار',
    nextDilemma: 'التالي [E]',
    viewOutcome: 'عرض النتيجة [E]',
    contractTitle: 'خطة الفريق والدور',
    chooseCharacterLabel: 'اختر دورك في الفريق',
    accommodationLabel: 'ما الذي يساعد فريقك أكثر؟',
    pledgeLabel: 'أتعهد بمعاملة الجميع بعدل واحترام',
    signContractBtn: 'تأكيد الخطة',
    lockerTitle: 'تعديل المجسم',
    characterGenderLabel: 'الشخصية',
    dragRotateHint: 'اسحب للتدوير',
    hardhatLabel: 'الخوذة',
    vestLabel: 'السترة',
    skinLabel: 'لون المجسم',
    gearLabel: 'إضافة',
    doneBtn: 'حفظ',
    pausedTitle: 'إيقاف مؤقت',
    resumeBtn: 'متابعة',
    restartBtn: 'إعادة البدء',
    leaveRoomBtn: 'مغادرة الغرفة',
    titleBtn: 'القائمة الرئيسية',
    playAgainBtn: 'العب مجدداً',
    leaveBtn: 'مغادرة',
    inspectionApproved: 'عمل جماعي رائع',
    inspectionProgress: 'تحسن مستمر',
    inspectionHalted: 'تراجع الفريق',
    muteLabel: 'كتم الصوت',
    unmuteLabel: 'تشغيل الصوت',
    pauseLabel: 'إيقاف',
    copyInviteTitle: 'نسخ رابط الدعوة',
    langToggleLabel: 'التبديل إلى الإنجليزية',
    langButtonText: 'EN',
    crewNames: {
      maya: 'قائد الفريق',
      devon: 'الأدوات والوصول',
      tariq: 'نقل الأغراض',
      elena: 'المتعلم الجديد',
    },
    crewRoleTitles: {
      maya: 'قائد الفريق',
      devon: 'الأدوات والوصول',
      tariq: 'نقل الأغراض',
      elena: 'المتعلم الجديد',
    },
    accommodations: {
      'Accessible Ramps': 'منحدرات واسعة',
      'Visual Briefings': 'لوحات صور واضحة',
      'Buddy Mentorship': 'التعلم معاً',
    },
    gearNames: {
      none: 'بدون',
      glasses: 'نظارة',
      earmuffs: 'سماعات أذن',
      toolbelt: 'حزام أدوات',
    },
    characterGenders: {
      male: 'ذكر',
      female: 'أنثى',
    },
    zones: {
      locker: 'تعديل الشكل',
      contract: 'فتح خطة الفريق',
      generator: 'بدء القصة',
    },
  },
};
