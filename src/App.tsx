import { onAuthStateChanged, type User } from 'firebase/auth';
import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { auth, signInWithGoogle, signOutGoogle } from './firebase/client';
import {
  createMultiplayerRoom,
  joinMultiplayerRoom,
  normalizeRoomCode,
  subscribeToRoom,
  subscribeToRoomPlayers,
  syncPlayerAppearance,
  syncPlayerTransform,
  syncPlayerVote,
  updateSharedRoomState,
} from './firebase/roomSync';
import { gameAudio } from './game/audio';
import {
  advanceScenario,
  applyChoice,
  createInitialGameState,
  createInitialSiteVisuals,
  DEFAULT_CONTRACT,
  extractFirstName,
  generateScenarioFromContract,
  getBodyState,
  getDefaultAppearance,
  getEndingById,
  getIdentityById,
  getInitialMeters,
  mapCharacterToContractRole,
  resolveTeamVotes,
} from './game/engine';
import type { InteractiveZone } from './game/thirdPerson';
import type {
  ChoiceTag,
  CrewIdentity,
  CrewRoleId,
  GameState,
  JobContract,
  Language,
  RoomDoc,
  RoomPlayer,
  WorkerAppearance,
} from './game/types';
import { ConstructionScene } from './three/ConstructionScene';

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#f4ede2] p-6">
          <div className="max-w-sm w-full bg-[#faf6ee] border-2 border-slate-900 rounded-md p-5 shadow-[6px_6px_0px_#1e293b] text-center space-y-3">
            <h2 className="font-display text-2xl font-bold text-slate-900">Connection Issue</h2>
            <p className="text-xs text-slate-700">
              Please reload to rejoin your construction crew.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-slate-900 text-[#faf6ee] text-sm font-semibold rounded-md cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getQueryFlags(): { autostart: boolean; roomFromUrl: string; initialLang: Language } {
  if (typeof window === 'undefined') {
    return { autostart: false, roomFromUrl: '', initialLang: 'en' };
  }
  const params = new URLSearchParams(window.location.search);
  const urlLang = params.get('lang');
  const savedLang = window.localStorage.getItem('inclusion_lang');
  const initialLang: Language =
    urlLang === 'ar' || (urlLang !== 'en' && savedLang === 'ar') ? 'ar' : 'en';
  return {
    autostart: params.get('autostart') === '1',
    roomFromUrl: normalizeRoomCode(params.get('room') ?? ''),
    initialLang,
  };
}

function InclusionGame() {
  const { autostart, roomFromUrl, initialLang } = useMemo(() => getQueryFlags(), []);

  // Language & RTL state
  const [lang, setLang] = useState<Language>(initialLang);

  // Solo & Custom Character state
  const [soloState, setSoloState] = useState<GameState>(() => createInitialGameState(autostart));
  const [customIdentity, setCustomIdentity] = useState<CrewIdentity>(() =>
    createInitialGameState(autostart).identity
  );
  const [lockerOpen, setLockerOpen] = useState(false);
  const [nearbyZone, setNearbyZone] = useState<InteractiveZone | null>(null);
  const [muted, setMuted] = useState(false);

  // Firebase Auth & Multiplayer state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState(roomFromUrl);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomDoc, setRoomDoc] = useState<RoomDoc | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayer[]>([]);
  const [localPaused, setLocalPaused] = useState(false);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const reactionTimerRef = useRef<number | null>(null);
  const lastAudioFlashRef = useRef(0);
  const resolvingVoteRef = useRef(false);
  const hasCustomizedRef = useRef(false);

  if (runtimeError) {
    throw runtimeError;
  }

  const playerFirstName = useMemo(
    () => (user ? extractFirstName(user.displayName, user.email) : ''),
    [user]
  );

  // Sync HTML dir/lang + localStorage
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem('inclusion_lang', lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setRoomCode(null);
        setRoomDoc(null);
        setRoomPlayers([]);
      }
    });
    return unsub;
  }, []);

  // Firestore room + players subscriptions
  useEffect(() => {
    if (!authReady || !user || !roomCode) return;

    const unsubRoom = subscribeToRoom(
      roomCode,
      (docData) => {
        if (!docData) {
          setRoomCode(null);
          setRoomDoc(null);
          setRoomPlayers([]);
          setLobbyError('Room closed by host.');
          return;
        }
        setRoomDoc(docData);
      },
      (err) => setRuntimeError(err)
    );

    const unsubPlayers = subscribeToRoomPlayers(
      roomCode,
      (players) => {
        setRoomPlayers(players);
      },
      (err) => setRuntimeError(err)
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [authReady, user, roomCode]);

  // Effective unified GameState (live Firestore room when online, soloState otherwise)
  const effectiveGameState: GameState = useMemo(() => {
    if (!roomCode || !roomDoc) {
      const steps = generateScenarioFromContract(soloState.contract, undefined, lang);
      const ending = soloState.ending ? getEndingById(soloState.ending.id, lang) : null;
      const worldStage = lockerOpen ? 'locker_open' : soloState.worldStage;
      return {
        ...soloState,
        worldStage,
        identity: customIdentity,
        steps,
        ending,
      };
    }

    const myPlayer = user ? roomPlayers.find((p) => p.uid === user.uid) : undefined;
    const baseIdent = getIdentityById(myPlayer?.crewRoleId ?? customIdentity.id);
    const syncedAppearance = myPlayer?.appearance;
    const identity: CrewIdentity = {
      ...baseIdent,
      gender: syncedAppearance?.gender ?? customIdentity.gender,
      helmetColor: syncedAppearance?.helmetColor ?? customIdentity.helmetColor,
      vestColor: syncedAppearance?.vestColor ?? customIdentity.vestColor,
      skinColor: syncedAppearance?.skinColor ?? customIdentity.skinColor,
      gear: syncedAppearance?.gear ?? customIdentity.gear,
    };

    const steps = generateScenarioFromContract(roomDoc.contract, undefined, lang);
    const phase = localPaused && roomDoc.phase === 'playing' ? 'paused' : roomDoc.phase;
    const worldStage = lockerOpen && phase === 'playing' ? 'locker_open' : roomDoc.worldStage;

    return {
      phase,
      worldStage,
      identity,
      contract: roomDoc.contract,
      steps,
      stepIndex: roomDoc.stepIndex,
      meters: roomDoc.meters,
      lastReaction: roomDoc.lastReaction,
      lastChoiceTag: roomDoc.lastChoiceTag,
      siteVisuals: roomDoc.siteVisuals,
      ending: roomDoc.endingId ? getEndingById(roomDoc.endingId, lang) : null,
    };
  }, [
    roomCode,
    roomDoc,
    roomPlayers,
    user,
    localPaused,
    soloState,
    customIdentity,
    lang,
    lockerOpen,
  ]);

  useEffect(() => {
    document.body.dataset.state = getBodyState(effectiveGameState.phase);
  }, [effectiveGameState.phase]);

  // Audio cue on shared multiplayer reactions / endings
  useEffect(() => {
    if (!roomCode || !roomDoc) return;
    if (roomDoc.siteVisuals.lastDeltaFlash !== lastAudioFlashRef.current) {
      lastAudioFlashRef.current = roomDoc.siteVisuals.lastDeltaFlash;
      if (roomDoc.siteVisuals.crewMood === 'celebrate') gameAudio.playPositive();
      else if (roomDoc.siteVisuals.crewMood === 'steady') gameAudio.playSteady();
      else gameAudio.playWarning();
    }
    if (roomDoc.phase === 'gameover' && roomDoc.endingId) {
      gameAudio.playEnding(roomDoc.endingId);
    }
  }, [roomCode, roomDoc]);

  const handleToggleLang = useCallback(() => {
    gameAudio.playClick();
    setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  }, []);

  const handleUpdateCustomization = useCallback(
    (patch: Partial<CrewIdentity>) => {
      gameAudio.playClick();
      hasCustomizedRef.current = true;
      const base = patch.id ? getIdentityById(patch.id) : customIdentity;
      const nextIdent: CrewIdentity = {
        ...base,
        ...patch,
        helmetColor:
          patch.helmetColor ??
          (patch.id ? getDefaultAppearance(patch.id).helmetColor : customIdentity.helmetColor),
        vestColor:
          patch.vestColor ??
          (patch.id ? getDefaultAppearance(patch.id).vestColor : customIdentity.vestColor),
        skinColor:
          patch.skinColor ??
          (patch.id ? getDefaultAppearance(patch.id).skinColor : customIdentity.skinColor),
        gear:
          patch.gear ?? (patch.id ? getDefaultAppearance(patch.id).gear : customIdentity.gear),
      };
      setCustomIdentity(nextIdent);

      if (roomCode && user) {
        const appearance: WorkerAppearance = {
          gender: nextIdent.gender,
          helmetColor: nextIdent.helmetColor,
          vestColor: nextIdent.vestColor,
          skinColor: nextIdent.skinColor,
          gear: nextIdent.gear ?? 'none',
        };
        void syncPlayerAppearance(roomCode, user.uid, nextIdent.id, appearance);
      }
    },
    [customIdentity, roomCode, user]
  );

  const handleSelectCharacterRole = useCallback(
    (roleId: CrewRoleId) => {
      gameAudio.playClick();
      const preset = getIdentityById(roleId);
      const nextIdent: CrewIdentity = hasCustomizedRef.current
        ? {
            ...preset,
            gender: customIdentity.gender,
            helmetColor: customIdentity.helmetColor,
            vestColor: customIdentity.vestColor,
            skinColor: customIdentity.skinColor,
            gear: customIdentity.gear,
          }
        : preset;
      setCustomIdentity(nextIdent);

      const mappedRole = mapCharacterToContractRole(roleId);
      if (roomCode && roomDoc) {
        void updateSharedRoomState(roomCode, {
          contract: { ...roomDoc.contract, role: mappedRole },
        });
      } else {
        setSoloState((prev) => ({
          ...prev,
          contract: { ...prev.contract, role: mappedRole },
        }));
      }

      if (roomCode && user) {
        const appearance: WorkerAppearance = {
          gender: nextIdent.gender,
          helmetColor: nextIdent.helmetColor,
          vestColor: nextIdent.vestColor,
          skinColor: nextIdent.skinColor,
          gear: nextIdent.gear ?? 'none',
        };
        void syncPlayerAppearance(roomCode, user.uid, roleId, appearance);
      }
    },
    [customIdentity, roomCode, roomDoc, user]
  );

  const commitSharedChoice = useCallback(
    async (tag: ChoiceTag) => {
      if (!roomCode || !roomDoc || resolvingVoteRef.current) return;
      resolvingVoteRef.current = true;
      try {
        const next = applyChoice(effectiveGameState, tag);
        if (next === effectiveGameState) return;
        await updateSharedRoomState(roomCode, {
          meters: next.meters,
          lastReaction: next.lastReaction,
          lastChoiceTag: next.lastChoiceTag,
          siteVisuals: next.siteVisuals,
        });
      } catch (err) {
        setLobbyError(err instanceof Error ? err.message : 'Unable to save team choice.');
      } finally {
        resolvingVoteRef.current = false;
      }
    },
    [roomCode, roomDoc, effectiveGameState]
  );

  // Auto-resolve once all online players in room have voted
  useEffect(() => {
    if (!roomCode || !roomDoc || !user) return;
    if (
      roomDoc.phase !== 'playing' ||
      roomDoc.worldStage !== 'scenario' ||
      roomDoc.lastReaction !== null
    ) {
      return;
    }
    const summary = resolveTeamVotes(
      roomPlayers,
      roomDoc.stepIndex,
      roomDoc.voteRound ?? 0,
      roomDoc.hostId
    );
    const hostPresent = roomPlayers.some((p) => p.uid === roomDoc.hostId);
    const amCoordinator =
      roomDoc.hostId === user.uid || (!hostPresent && roomPlayers[0]?.uid === user.uid);
    if (summary.allVoted && summary.winningChoice && amCoordinator) {
      const t = window.setTimeout(() => {
        void commitSharedChoice(summary.winningChoice!);
      }, 280);
      return () => clearTimeout(t);
    }
  }, [roomCode, roomDoc, roomPlayers, user, commitSharedChoice]);

  // Auto-advance reaction timer (solo, or host in multiplayer)
  useEffect(() => {
    if (effectiveGameState.phase !== 'playing' || effectiveGameState.lastReaction === null) {
      return;
    }

    if (roomCode && roomDoc && user) {
      const hostPresent = roomPlayers.some((p) => p.uid === roomDoc.hostId);
      const amCoordinator =
        roomDoc.hostId === user.uid || (!hostPresent && roomPlayers[0]?.uid === user.uid);
      if (!amCoordinator) return;

      reactionTimerRef.current = window.setTimeout(() => {
        const next = advanceScenario(effectiveGameState, lang);
        void updateSharedRoomState(roomCode, {
          phase: next.phase === 'gameover' ? 'gameover' : 'playing',
          stepIndex: next.stepIndex,
          lastReaction: null,
          lastChoiceTag: null,
          endingId: next.ending ? next.ending.id : null,
        });
      }, 2800);
    } else {
      reactionTimerRef.current = window.setTimeout(() => {
        setSoloState((prev) => {
          if (prev.phase !== 'playing' || prev.lastReaction === null) return prev;
          const next = advanceScenario(prev, lang);
          if (next.phase === 'gameover' && next.ending) {
            gameAudio.playEnding(next.ending.id);
          }
          return next;
        });
      }, 2800);
    }

    return () => {
      if (reactionTimerRef.current !== null) {
        clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = null;
      }
    };
  }, [effectiveGameState, roomCode, roomDoc, roomPlayers, user, lang]);

  // Auth & Room Lobby Actions
  const handleGoogleSignIn = useCallback(async () => {
    setLobbyError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      gameAudio.playPositive();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setLobbyError('Google sign-in could not complete. Try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setLobbyError(null);
    setRoomCode(null);
    setRoomDoc(null);
    setRoomPlayers([]);
    await signOutGoogle();
  }, []);

  const handleCreateRoom = useCallback(async () => {
    if (!user) return;
    setLobbyError(null);
    setRoomBusy(true);
    try {
      const appearance: WorkerAppearance = {
        gender: customIdentity.gender,
        helmetColor: customIdentity.helmetColor,
        vestColor: customIdentity.vestColor,
        skinColor: customIdentity.skinColor,
        gear: customIdentity.gear ?? 'none',
      };
      const code = await createMultiplayerRoom(
        user.uid,
        user.displayName,
        user.email,
        customIdentity.id,
        appearance
      );
      gameAudio.playPositive();
      setLocalPaused(false);
      setLockerOpen(false);
      setRoomCode(code);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setRoomBusy(false);
    }
  }, [user, customIdentity]);

  const handleJoinRoom = useCallback(async () => {
    if (!user) return;
    setLobbyError(null);
    setRoomBusy(true);
    try {
      const appearance: WorkerAppearance = {
        gender: customIdentity.gender,
        helmetColor: customIdentity.helmetColor,
        vestColor: customIdentity.vestColor,
        skinColor: customIdentity.skinColor,
        gear: customIdentity.gear ?? 'none',
      };
      const code = await joinMultiplayerRoom(
        joinCodeInput,
        user.uid,
        user.displayName,
        user.email,
        appearance
      );
      gameAudio.playPositive();
      setLocalPaused(false);
      setLockerOpen(false);
      setRoomCode(code);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setRoomBusy(false);
    }
  }, [user, joinCodeInput, customIdentity]);

  const handleStartSolo = useCallback(() => {
    gameAudio.playClick();
    setLobbyError(null);
    setLockerOpen(false);
    setRoomCode(null);
    setRoomDoc(null);
    setRoomPlayers([]);
    setSoloState((prev) => ({
      ...prev,
      phase: 'playing',
      worldStage: 'prep',
    }));
  }, []);

  const handleUpdateContract = useCallback(
    (patch: Partial<JobContract>) => {
      gameAudio.playClick();
      if (roomCode && roomDoc) {
        const nextContract = { ...roomDoc.contract, ...patch };
        void updateSharedRoomState(roomCode, { contract: nextContract });
        return;
      }
      setSoloState((prev) => ({
        ...prev,
        contract: { ...prev.contract, ...patch },
      }));
    },
    [roomCode, roomDoc]
  );

  const handleConfirmContract = useCallback(() => {
    gameAudio.playPositive();
    if (roomCode && roomDoc) {
      const meters = getInitialMeters(roomDoc.contract);
      void updateSharedRoomState(roomCode, {
        worldStage: 'generator',
        meters,
        stepIndex: 0,
        lastReaction: null,
        lastChoiceTag: null,
        endingId: null,
      });
      return;
    }
    setSoloState((prev) => ({
      ...prev,
      worldStage: 'generator',
      steps: generateScenarioFromContract(prev.contract, undefined, lang),
      meters: getInitialMeters(prev.contract),
      stepIndex: 0,
      lastReaction: null,
      lastChoiceTag: null,
      ending: null,
    }));
  }, [roomCode, roomDoc, lang]);

  const handleAdvanceReaction = useCallback(() => {
    if (reactionTimerRef.current !== null) {
      clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    gameAudio.playClick();
    if (roomCode && roomDoc) {
      const next = advanceScenario(effectiveGameState, lang);
      void updateSharedRoomState(roomCode, {
        phase: next.phase === 'gameover' ? 'gameover' : 'playing',
        stepIndex: next.stepIndex,
        lastReaction: null,
        lastChoiceTag: null,
        endingId: next.ending ? next.ending.id : null,
      });
      return;
    }
    setSoloState((prev) => {
      const next = advanceScenario(prev, lang);
      if (next.phase === 'gameover' && next.ending) {
        gameAudio.playEnding(next.ending.id);
      }
      return next;
    });
  }, [roomCode, roomDoc, effectiveGameState, lang]);

  const handleLockTeamChoice = useCallback(() => {
    if (!roomCode || !roomDoc) return;
    const summary = resolveTeamVotes(
      roomPlayers,
      roomDoc.stepIndex,
      roomDoc.voteRound ?? 0,
      roomDoc.hostId
    );
    if (summary.winningChoice) {
      void commitSharedChoice(summary.winningChoice);
    }
  }, [roomCode, roomDoc, roomPlayers, commitSharedChoice]);

  const handleInteract = useCallback(() => {
    if (effectiveGameState.phase !== 'playing') return;

    if (effectiveGameState.lastReaction !== null) {
      handleAdvanceReaction();
      return;
    }

    if (!nearbyZone) return;

    if (nearbyZone.id === 'locker') {
      gameAudio.playClick();
      setLockerOpen(true);
      return;
    }

    if (roomCode && roomDoc && user) {
      if (nearbyZone.id === 'contract') {
        gameAudio.playClick();
        void updateSharedRoomState(roomCode, { worldStage: 'contract_open' });
      } else if (nearbyZone.id === 'generator') {
        gameAudio.playPositive();
        void updateSharedRoomState(roomCode, { worldStage: 'scenario' });
      } else if (nearbyZone.choiceTag) {
        gameAudio.playClick();
        void syncPlayerVote(
          roomCode,
          user.uid,
          nearbyZone.choiceTag,
          roomDoc.stepIndex,
          roomDoc.voteRound ?? 0
        );
      }
      return;
    }

    // Solo play interaction
    if (nearbyZone.id === 'contract') {
      gameAudio.playClick();
      setSoloState((prev) => ({
        ...prev,
        worldStage: 'contract_open',
      }));
    } else if (nearbyZone.id === 'generator') {
      gameAudio.playPositive();
      setSoloState((prev) => ({
        ...prev,
        worldStage: 'scenario',
      }));
    } else if (nearbyZone.choiceTag) {
      const tag = nearbyZone.choiceTag;
      setSoloState((prev) => {
        const next = applyChoice({ ...prev, steps: effectiveGameState.steps }, tag);
        if (next !== prev) {
          if (next.siteVisuals.crewMood === 'celebrate') gameAudio.playPositive();
          else if (next.siteVisuals.crewMood === 'steady') gameAudio.playSteady();
          else gameAudio.playWarning();
        }
        return next;
      });
    }
  }, [
    effectiveGameState.phase,
    effectiveGameState.lastReaction,
    effectiveGameState.steps,
    nearbyZone,
    roomCode,
    roomDoc,
    user,
    handleAdvanceReaction,
  ]);

  const handlePlayerTransform = useCallback(
    (pos: { x: number; z: number; yaw: number }) => {
      if (!roomCode || !user) return;
      void syncPlayerTransform(roomCode, user.uid, pos);
    },
    [roomCode, user]
  );

  const handleTogglePause = useCallback(() => {
    gameAudio.playClick();
    if (lockerOpen) {
      setLockerOpen(false);
      return;
    }
    if (roomCode) {
      setLocalPaused((p) => !p);
      return;
    }
    setSoloState((prev) => {
      if (prev.phase === 'playing') return { ...prev, phase: 'paused' };
      if (prev.phase === 'paused') return { ...prev, phase: 'playing' };
      return prev;
    });
  }, [roomCode, lockerOpen]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      gameAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    gameAudio.playClick();
    setNearbyZone(null);
    setLocalPaused(false);
    setLockerOpen(false);
    if (roomCode && roomDoc) {
      const resetMeters = getInitialMeters(DEFAULT_CONTRACT);
      const resetVisuals = createInitialSiteVisuals();
      void updateSharedRoomState(roomCode, {
        phase: 'playing',
        worldStage: 'prep',
        stepIndex: 0,
        voteRound: (roomDoc.voteRound ?? 0) + 1,
        contract: { ...DEFAULT_CONTRACT },
        meters: resetMeters,
        siteVisuals: resetVisuals,
        lastReaction: null,
        lastChoiceTag: null,
        endingId: null,
      });
      return;
    }
    setSoloState((prev) => ({
      ...createInitialGameState(false),
      phase: 'playing',
      worldStage: 'prep',
      identity: prev.identity,
    }));
  }, [roomCode, roomDoc, roomPlayers]);

  const handleBackToTitle = useCallback(() => {
    gameAudio.playClick();
    setNearbyZone(null);
    setLocalPaused(false);
    setLockerOpen(false);
    setRoomCode(null);
    setRoomDoc(null);
    setRoomPlayers([]);
    setSoloState(createInitialGameState(false));
  }, []);

  // Global keyboard bindings: Title Start, E/Space Interact, Esc/P Pause, M Mute
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = e.key.toLowerCase();

      if (key === 'm') {
        handleToggleMute();
        return;
      }

      if (key === 'escape' || key === 'p') {
        if (key === 'escape' && document.pointerLockElement) {
          return;
        }
        if (lockerOpen) {
          e.preventDefault();
          setLockerOpen(false);
          return;
        }
        if (
          effectiveGameState.phase === 'playing' &&
          effectiveGameState.worldStage === 'contract_open'
        ) {
          e.preventDefault();
          if (roomCode) {
            void updateSharedRoomState(roomCode, { worldStage: 'prep' });
          } else {
            setSoloState((prev) => ({ ...prev, worldStage: 'prep' }));
          }
          return;
        }
        if (effectiveGameState.phase === 'playing' || effectiveGameState.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (effectiveGameState.phase === 'title' && !lockerOpen && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        handleStartSolo();
        return;
      }

      if (
        effectiveGameState.phase === 'playing' &&
        !lockerOpen &&
        (key === 'e' || key === ' ' || key === 'enter')
      ) {
        if (effectiveGameState.worldStage === 'contract_open') return;
        e.preventDefault();
        handleInteract();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    effectiveGameState.phase,
    effectiveGameState.worldStage,
    lockerOpen,
    roomCode,
    handleInteract,
    handleStartSolo,
    handleToggleMute,
    handleTogglePause,
  ]);

  return (
    <main className="relative w-full h-full overflow-hidden">
      <ConstructionScene
        gameState={effectiveGameState}
        lang={lang}
        autostart={autostart}
        roomPlayers={roomPlayers}
        localUid={user?.uid ?? null}
        onNearbyZoneChange={setNearbyZone}
        onInteract={handleInteract}
        onPlayerTransform={roomCode ? handlePlayerTransform : undefined}
      />
      <GameHUD
        state={effectiveGameState}
        lang={lang}
        playerFirstName={playerFirstName}
        nearbyZone={nearbyZone}
        muted={muted}
        lockerOpen={lockerOpen}
        authReady={authReady}
        user={user}
        roomCode={roomCode}
        hostId={roomDoc?.hostId ?? null}
        voteRound={roomDoc?.voteRound ?? 0}
        roomPlayers={roomPlayers}
        joinCodeInput={joinCodeInput}
        authBusy={authBusy}
        roomBusy={roomBusy}
        lobbyError={lobbyError}
        onToggleLang={handleToggleLang}
        onOpenLocker={() => {
          gameAudio.playClick();
          setLockerOpen(true);
        }}
        onCloseLocker={() => {
          gameAudio.playPositive();
          setLockerOpen(false);
        }}
        onUpdateCustomization={handleUpdateCustomization}
        onSelectCharacterRole={handleSelectCharacterRole}
        onJoinCodeChange={setJoinCodeInput}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onSignOut={() => void handleSignOut()}
        onCreateRoom={() => void handleCreateRoom()}
        onJoinRoom={() => void handleJoinRoom()}
        onStartSolo={handleStartSolo}
        onUpdateContract={handleUpdateContract}
        onConfirmContract={handleConfirmContract}
        onInteract={handleInteract}
        onLockTeamChoice={handleLockTeamChoice}
        onAdvanceReaction={handleAdvanceReaction}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onRestart={handleRestart}
        onBackToTitle={handleBackToTitle}
      />
    </main>
  );
}

export default function App() {
  return (
    <GameErrorBoundary>
      <InclusionGame />
    </GameErrorBoundary>
  );
}
