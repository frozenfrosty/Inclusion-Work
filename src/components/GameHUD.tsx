import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Globe,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CREW_IDENTITIES,
  GEAR_OPTIONS,
  HELMET_COLOR_OPTIONS,
  resolveTeamVotes,
  ROLE_COLORS,
  SKIN_COLOR_OPTIONS,
  VEST_COLOR_OPTIONS,
} from '../game/engine';
import { UI_COPY } from '../game/i18n';
import type { InteractiveZone } from '../game/thirdPerson';
import type {
  AccommodationType,
  CharacterGender,
  CrewIdentity,
  CrewRoleId,
  GameState,
  JobContract,
  Language,
  RoomPlayer,
} from '../game/types';
import { WorkerPreview3D } from '../three/WorkerPreview3D';

interface GameHUDProps {
  state: GameState;
  lang: Language;
  playerFirstName: string;
  nearbyZone: InteractiveZone | null;
  muted: boolean;
  lockerOpen: boolean;
  authReady: boolean;
  user: User | null;
  roomCode: string | null;
  hostId: string | null;
  voteRound: number;
  roomPlayers: RoomPlayer[];
  joinCodeInput: string;
  authBusy: boolean;
  roomBusy: boolean;
  lobbyError: string | null;
  onToggleLang: () => void;
  onOpenLocker: () => void;
  onCloseLocker: () => void;
  onUpdateCustomization: (patch: Partial<CrewIdentity>) => void;
  onSelectCharacterRole: (roleId: CrewRoleId) => void;
  onJoinCodeChange: (value: string) => void;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onStartSolo: () => void;
  onUpdateContract: (patch: Partial<JobContract>) => void;
  onConfirmContract: () => void;
  onInteract: () => void;
  onLockTeamChoice: () => void;
  onAdvanceReaction: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

const ACCOMMODATIONS: AccommodationType[] = [
  'Accessible Ramps',
  'Visual Briefings',
  'Buddy Mentorship',
];

function RoleColoredText({ text, lang }: { text: string; lang: Language }) {
  const roleEntries: { label: string; roleId: CrewRoleId }[] = (
    ['maya', 'devon', 'tariq', 'elena'] as CrewRoleId[]
  ).map((roleId) => ({
    roleId,
    label: UI_COPY[lang].crewNames[roleId],
  }));

  const escaped = roleEntries
    .map((r) => r.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const match = roleEntries.find((r) => r.label === part);
        if (!match) {
          return <span key={idx}>{part}</span>;
        }
        return (
          <span
            key={idx}
            className="font-extrabold underline decoration-2 underline-offset-2"
            style={{ color: ROLE_COLORS[match.roleId].text }}
          >
            {part}
          </span>
        );
      })}
    </>
  );
}

function ClipboardClasp() {
  return (
    <div
      className="mx-auto -mt-3.5 mb-1 w-20 h-4 bg-slate-300 border-2 border-slate-900 rounded-t-sm flex items-center justify-between px-2 shadow-[0_2px_0_#1e293b]"
      aria-hidden="true"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
      <span className="w-8 h-1 bg-slate-500 rounded-xs" />
      <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
    </div>
  );
}

function TapeMeterBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.round(value);
  return (
    <div className="w-48 sm:w-56">
      <div className="flex items-baseline justify-between text-sm sm:text-base font-extrabold text-slate-950 mb-1 drop-shadow-[0_1.5px_0_rgba(255,255,255,0.95)]">
        <span>{label}</span>
        <span className="tabular-nums font-extrabold">{pct}%</span>
      </div>
      <div className="relative h-4 w-full rounded-sm bg-[#fefce8] tape-ticks overflow-hidden border-2 border-slate-900 shadow-[2px_2px_0px_#1e293b]">
        <div
          className="h-full transition-all duration-500 ease-out border-r-2 border-slate-900/50"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function ColorSwatchRow({
  colors,
  activeColor,
  onSelect,
  label,
}: {
  colors: string[];
  activeColor: string;
  onSelect: (c: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {colors.map((c) => {
        const selected = c.toLowerCase() === activeColor.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            aria-pressed={selected}
            aria-label={c}
            onClick={() => onSelect(c)}
            className={`w-7 h-7 rounded-xs border-2 flex items-center justify-center cursor-pointer transition-transform ${
              selected
                ? 'border-slate-950 scale-110 shadow-[2px_2px_0px_#1e293b]'
                : 'border-slate-900/40 hover:border-slate-900'
            }`}
            style={{ backgroundColor: c }}
          >
            {selected && (
              <Check
                className={`w-3.5 h-3.5 ${
                  c === '#F8FAFC' || c === '#F59E0B' || c === '#F1C27D' || c === '#84CC16'
                    ? 'text-slate-900'
                    : 'text-white'
                }`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function GameHUD({
  state,
  lang,
  playerFirstName,
  nearbyZone,
  muted,
  lockerOpen,
  authReady,
  user,
  roomCode,
  hostId,
  voteRound,
  roomPlayers,
  joinCodeInput,
  authBusy,
  roomBusy,
  lobbyError,
  onToggleLang,
  onOpenLocker,
  onCloseLocker,
  onUpdateCustomization,
  onSelectCharacterRole,
  onJoinCodeChange,
  onGoogleSignIn,
  onSignOut,
  onCreateRoom,
  onJoinRoom,
  onStartSolo,
  onUpdateContract,
  onConfirmContract,
  onInteract,
  onLockTeamChoice,
  onAdvanceReaction,
  onTogglePause,
  onToggleMute,
  onRestart,
  onBackToTitle,
}: GameHUDProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const t = UI_COPY[lang];

  const isMultiplayer = Boolean(roomCode);
  const isHost = Boolean(user && hostId && user.uid === hostId);
  const myPlayer = user ? roomPlayers.find((p) => p.uid === user.uid) : undefined;
  const voteSummary = isMultiplayer
    ? resolveTeamVotes(roomPlayers, state.stepIndex, voteRound, hostId ?? undefined)
    : { votedCount: 0, totalCount: 0, allVoted: false, winningChoice: null };

  const step = state.steps[state.stepIndex];
  const nearbyChoice =
    nearbyZone?.choiceTag && step
      ? step.choices.find((c) => c.tag === nearbyZone.choiceTag)
      : undefined;

  let objectiveText = '';
  if (state.phase === 'playing') {
    if (state.worldStage === 'prep' || state.worldStage === 'locker_open') {
      objectiveText = t.prepObjective;
    } else if (state.worldStage === 'generator') {
      objectiveText = t.generatorObjective;
    } else if (state.worldStage === 'scenario' && step) {
      objectiveText = state.lastReaction ?? step.dilemma;
    }
  }

  const takenRolesByOthers = new Set<CrewRoleId>(
    isMultiplayer && user
      ? roomPlayers.filter((p) => p.uid !== user.uid).map((p) => p.crewRoleId)
      : []
  );

  const handleCopyInvite = () => {
    if (!roomCode) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const myRoleLabel = t.crewNames[state.identity.id];
  const myDisplayBadge = playerFirstName ? `${myRoleLabel}` : myRoleLabel;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
      {/* TITLE SCREEN */}
      {state.phase === 'title' && (
        <>
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl pointer-events-auto mt-3 sm:mt-5 animate-ui-pop">
              <h1
                key={`title-${lang}`}
                className={`animate-text-slide font-display text-5xl sm:text-7xl font-bold tracking-tight text-slate-900 mb-4 drop-shadow-[0_2px_0_rgba(250,246,238,0.95)] ${
                  lang === 'ar' ? 'leading-[1.2]' : 'leading-none'
                }`}
                style={{ textWrap: 'balance' }}
              >
                {t.gameTitle}
              </h1>

              <div className="w-fit max-w-xl blueprint-grid border-2 border-slate-900 rounded-md overflow-hidden shadow-[5px_5px_0px_#1e293b]">
                <div className="h-2.5 hazard-stripe border-b-2 border-slate-900" aria-hidden="true" />
                <div className="p-4 space-y-3">
                  {!authReady && (
                    <div className="text-sm font-semibold text-slate-700 py-1">
                      {t.checkingSession}
                    </div>
                  )}

                  {authReady && !user && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onGoogleSignIn();
                        }}
                        className="px-4 py-2.5 bg-slate-900 text-[#FAF6EE] font-semibold text-base rounded-sm border-2 border-slate-900 shadow-[3px_3px_0px_#E09F3E] hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                      >
                        {authBusy ? t.signingIn : t.signInGoogle}
                      </button>
                      <button
                        type="button"
                        data-start="true"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onStartSolo();
                        }}
                        className="px-5 py-2.5 bg-amber-400 text-slate-950 font-bold text-base rounded-sm border-2 border-slate-900 hover:bg-amber-300 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                      >
                        {t.soloPlay}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onOpenLocker();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white text-slate-900 font-semibold text-base rounded-sm border-2 border-slate-900 hover:bg-amber-50 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                        {t.customizeBtn}
                      </button>
                    </div>
                  )}

                  {authReady && user && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-800">
                        <span className="truncate font-bold text-base text-slate-900 inline-flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-xs border border-slate-900 shrink-0"
                            style={{ backgroundColor: ROLE_COLORS[state.identity.id].bg }}
                          />
                          {myDisplayBadge}
                        </span>
                        <button
                          type="button"
                          onClick={onSignOut}
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-950 cursor-pointer shrink-0"
                        >
                          <LogOut className="w-4 h-4" />
                          {t.signOut}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={roomBusy}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onCreateRoom();
                          }}
                          className="px-4 py-2 bg-amber-400 text-slate-950 font-bold text-base rounded-sm border-2 border-slate-900 hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                        >
                          {roomBusy ? t.startingRoom : t.createRoom}
                        </button>
                        <button
                          type="button"
                          data-start="true"
                          disabled={roomBusy}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onStartSolo();
                          }}
                          className="px-4 py-2 bg-[#fefce8] text-slate-900 font-semibold text-base rounded-sm border-2 border-slate-900 hover:bg-amber-100 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                        >
                          {t.soloPlay}
                        </button>
                        <button
                          type="button"
                          disabled={roomBusy}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onOpenLocker();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-slate-900 font-semibold text-base rounded-sm border-2 border-slate-900 hover:bg-amber-50 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                          {t.customizeBtn}
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          onJoinRoom();
                        }}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          dir="ltr"
                          value={joinCodeInput}
                          onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
                          placeholder={t.joinRoomPlaceholder}
                          maxLength={12}
                          className="w-44 px-3 py-2 bg-white border-2 border-slate-900 rounded-sm text-sm font-bold tracking-wider uppercase text-slate-900 placeholder:normal-case placeholder:font-normal"
                        />
                        <button
                          type="submit"
                          disabled={roomBusy || joinCodeInput.trim().length < 4}
                          className="px-4 py-2 bg-slate-900 text-[#FAF6EE] text-sm font-bold rounded-sm border-2 border-slate-900 hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                        >
                          {t.joinBtn}
                        </button>
                      </form>
                    </div>
                  )}

                  {lobbyError && (
                    <div className="text-sm font-semibold text-red-700">{lobbyError}</div>
                  )}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto mt-3">
              <button
                type="button"
                aria-label={t.langToggleLabel}
                data-lang-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLang();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 h-11 bg-[#faf6ee] border-2 border-slate-900 rounded-sm shadow-[3px_3px_0px_#1e293b] text-sm font-bold text-slate-900 hover:bg-amber-200 cursor-pointer whitespace-nowrap transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                <Globe className="w-4 h-4" />
                {t.langButtonText}
              </button>
            </div>
          </div>

          <div className="text-center text-sm font-semibold text-slate-700 pb-1">
            {t.controlsHint}
          </div>
        </>
      )}

      {/* LIVE PLAYING HUD */}
      {(state.phase === 'playing' || state.phase === 'paused') && (
        <>
          <div className="flex items-start justify-between gap-3">
            {/* Floating Progress Bars Only */}
            <div className="pointer-events-none space-y-2.5 shrink-0 animate-ui-pop pt-0.5">
              <TapeMeterBar label={t.inclusionMeter} value={state.meters.inclusion} color="#2563EB" />
              <TapeMeterBar label={t.trustMeter} value={state.meters.trust} color="#16A34A" />
              <TapeMeterBar
                label={t.completionMeter}
                value={state.meters.completion}
                color="#E09F3E"
              />
            </div>

            {/* Top-center: Hardboard Clipboard (Objective / Outcome ONLY — crew dialogue floats above players) */}
            {state.phase === 'playing' &&
              state.worldStage !== 'contract_open' &&
              state.worldStage !== 'locker_open' &&
              objectiveText && (
                <div className="hidden md:block max-w-[560px] mx-auto mt-1.5 bg-[#b87b48] border-2 border-slate-900 rounded-md p-2 pt-0.5 shadow-[4px_4px_0px_#1e293b] animate-ui-pop">
                  <ClipboardClasp />
                  <div className="clipboard-paper border border-slate-900/60 rounded-xs px-4 py-2.5 text-center">
                    <p
                      key={objectiveText}
                      className={`animate-text-slide font-hand font-bold text-slate-900 leading-tight ${
                        lang === 'ar' ? 'text-[20px] sm:text-[22px]' : 'text-[24px] sm:text-[26px]'
                      }`}
                    >
                      <RoleColoredText text={objectiveText} lang={lang} />
                    </p>
                  </div>
                </div>
              )}

            {/* Top-end: Tool Switches */}
            <div className="pointer-events-auto flex items-center gap-2 shrink-0 animate-ui-pop">
              {isMultiplayer && roomCode && (
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-3 h-11 bg-[#fefce8] border-2 border-slate-900 rounded-sm shadow-[2px_2px_0px_#1e293b] text-sm font-bold text-slate-900 hover:bg-amber-200 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                  title={t.copyInviteTitle}
                >
                  <Users className="w-4 h-4" />
                  <span dir="ltr" className="tabular-nums">
                    {roomCode}
                  </span>
                  {copiedCode ? (
                    <Check className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                aria-label={t.langToggleLabel}
                data-lang-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLang();
                }}
                className="px-3 h-11 flex items-center justify-center bg-[#faf6ee] border-2 border-slate-900 rounded-sm shadow-[2px_2px_0px_#1e293b] text-sm font-bold text-slate-900 hover:bg-amber-200 cursor-pointer whitespace-nowrap transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                {t.langButtonText}
              </button>
              <button
                type="button"
                aria-label={t.customizeBtn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenLocker();
                }}
                className="w-11 h-11 flex items-center justify-center bg-[#faf6ee] border-2 border-slate-900 rounded-sm shadow-[2px_2px_0px_#1e293b] text-slate-900 hover:bg-amber-200 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                title={t.customizeBtn}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={muted ? t.unmuteLabel : t.muteLabel}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="w-11 h-11 flex items-center justify-center bg-[#faf6ee] border-2 border-slate-900 rounded-sm shadow-[2px_2px_0px_#1e293b] text-slate-900 hover:bg-amber-200 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label={t.pauseLabel}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                className="w-11 h-11 flex items-center justify-center bg-amber-400 border-2 border-slate-900 rounded-sm shadow-[2px_2px_0px_#1e293b] text-slate-900 hover:bg-amber-300 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                {state.phase === 'paused' ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile compact clipboard */}
          {state.phase === 'playing' &&
            state.worldStage !== 'contract_open' &&
            state.worldStage !== 'locker_open' &&
            objectiveText && (
              <div className="md:hidden mx-auto mt-3 max-w-md bg-[#b87b48] border-2 border-slate-900 rounded-md p-1.5 pt-0.5 shadow-[3px_3px_0px_#1e293b] animate-ui-pop">
                <ClipboardClasp />
                <div className="clipboard-paper border border-slate-900/50 rounded-xs px-3.5 py-2 text-center">
                  <p
                    key={`m-${objectiveText}`}
                    className="animate-text-slide font-hand text-xl leading-tight font-bold text-slate-900"
                  >
                    <RoleColoredText text={objectiveText} lang={lang} />
                  </p>
                </div>
              </div>
            )}

          {/* Bottom-center: Action Prompt (only when interactive or voting) */}
          <div className="mt-auto mx-auto pointer-events-auto flex flex-col items-center gap-2.5">
            {isMultiplayer &&
              state.phase === 'playing' &&
              state.worldStage === 'scenario' &&
              state.lastReaction === null &&
              voteSummary.votedCount > 0 &&
              !voteSummary.allVoted && (
                <div className="animate-ui-pop flex items-center gap-2.5 bg-[#fefce8] border-2 border-slate-900 rounded-sm px-3.5 py-2 shadow-[3px_3px_0px_#1e293b] text-sm font-bold text-slate-900">
                  <span>
                    {t.crewVotes}: {voteSummary.votedCount}/{voteSummary.totalCount}
                    {myPlayer?.selectedVote ? ` (${myPlayer.selectedVote})` : ''}
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onLockTeamChoice();
                      }}
                      className="px-2.5 py-1 bg-amber-400 text-slate-950 rounded-xs border border-slate-900 hover:bg-amber-300 cursor-pointer"
                    >
                      {t.lockChoice}
                    </button>
                  )}
                </div>
              )}

            {state.phase === 'playing' && state.lastReaction !== null && (
              <button
                key={`next-${state.stepIndex}`}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onAdvanceReaction();
                }}
                className="animate-ui-pop px-7 py-3 bg-slate-900 text-[#FAF6EE] text-base sm:text-lg font-bold rounded-sm border-2 border-slate-900 shadow-[4px_4px_0px_#F59E0B] hover:bg-slate-800 cursor-pointer whitespace-nowrap transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                {state.stepIndex + 1 >= state.steps.length ? t.viewOutcome : t.nextDilemma}
              </button>
            )}

            {state.phase === 'playing' &&
              state.lastReaction === null &&
              state.worldStage !== 'contract_open' &&
              state.worldStage !== 'locker_open' &&
              nearbyZone && (
                <button
                  key={`zone-${nearbyZone.id}`}
                  type="button"
                  data-interact="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onInteract();
                  }}
                  className="animate-ui-pop flex items-center gap-3.5 px-5 py-3 bg-[#fefce8] text-slate-900 rounded-sm border-2 border-slate-900 shadow-[4px_4px_0px_#1e293b] hover:bg-amber-100 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-xs bg-amber-400 border-2 border-slate-900 text-slate-950 text-base font-extrabold flex items-center justify-center shrink-0">
                    E
                  </span>
                  <div className={lang === 'ar' ? 'text-right' : 'text-left'}>
                    <div className="text-base sm:text-lg font-extrabold leading-tight">
                      {isMultiplayer && nearbyZone.choiceTag
                        ? `${t.votePrefix} ${nearbyZone.choiceTag} · ${nearbyZone.label}`
                        : nearbyZone.label}
                    </div>
                    {nearbyChoice && (
                      <div className="text-sm sm:text-[15px] font-medium text-slate-700">
                        <RoleColoredText text={nearbyChoice.label} lang={lang} />
                      </div>
                    )}
                  </div>
                </button>
              )}
          </div>
        </>
      )}

      {/* CHARACTER CUSTOMIZATION MODAL WITH LIVE 3D PREVIEW */}
      {lockerOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/25 pointer-events-auto p-4 z-20">
          <div className="animate-ui-pop w-full max-w-2xl bg-[#faf6ee] border-2 border-slate-900 rounded-md overflow-hidden shadow-[7px_7px_0px_#1e293b]">
            <div className="bg-blue-700 text-white border-b-2 border-slate-900 px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-3xl font-bold leading-none">{t.lockerTitle}</h2>
                <span
                  className="text-sm font-bold px-2.5 py-0.5 rounded-xs border border-slate-900 text-white"
                  style={{ backgroundColor: ROLE_COLORS[state.identity.id].bg }}
                >
                  {myRoleLabel}
                </span>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-5 items-center">
              <WorkerPreview3D identity={state.identity} hintText={t.dragRotateHint} />

              <div className="space-y-3.5">
                <div>
                  <div className="text-sm font-bold text-slate-800 mb-1.5">
                    {t.characterGenderLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['male', 'female'] as CharacterGender[]).map((gender) => {
                      const active = state.identity.gender === gender;
                      return (
                        <button
                          key={gender}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onUpdateCustomization({ gender })}
                          className={`px-2.5 py-2 text-sm font-semibold rounded-sm border-2 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 ${
                            active
                              ? 'bg-amber-400 text-slate-950 border-slate-900 font-bold'
                              : 'bg-white text-slate-800 border-slate-900/25 hover:border-slate-900'
                          }`}
                        >
                          {t.characterGenders[gender]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800 mb-1.5">{t.hardhatLabel}</div>
                    <ColorSwatchRow
                      colors={HELMET_COLOR_OPTIONS}
                      activeColor={state.identity.helmetColor}
                      onSelect={(helmetColor) => onUpdateCustomization({ helmetColor })}
                      label={t.hardhatLabel}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-800 mb-1.5">{t.vestLabel}</div>
                    <ColorSwatchRow
                      colors={VEST_COLOR_OPTIONS}
                      activeColor={state.identity.vestColor}
                      onSelect={(vestColor) => onUpdateCustomization({ vestColor })}
                      label={t.vestLabel}
                    />
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-800 mb-1.5">{t.skinLabel}</div>
                  <ColorSwatchRow
                    colors={SKIN_COLOR_OPTIONS}
                    activeColor={state.identity.skinColor}
                    onSelect={(skinColor) => onUpdateCustomization({ skinColor })}
                    label={t.skinLabel}
                  />
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-800 mb-1.5">{t.gearLabel}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GEAR_OPTIONS.map((gear) => {
                      const active = (state.identity.gear ?? 'none') === gear;
                      return (
                        <button
                          key={gear}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onUpdateCustomization({ gear })}
                          className={`px-2.5 py-2 text-xs sm:text-sm font-semibold rounded-sm border-2 cursor-pointer whitespace-nowrap transition-transform duration-150 hover:-translate-y-0.5 ${
                            active
                              ? 'bg-amber-400 text-slate-950 border-slate-900 font-bold'
                              : 'bg-white text-slate-800 border-slate-900/25 hover:border-slate-900'
                          }`}
                        >
                          {t.gearNames[gear]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCloseLocker}
                  className="w-full py-2.5 bg-amber-400 text-slate-950 font-bold text-base rounded-sm border-2 border-slate-900 shadow-[3px_3px_0px_#1e293b] hover:bg-amber-300 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  {t.doneBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JOB CONTRACT CLIPBOARD MODAL (Character Role Chosen Here) */}
      {state.phase === 'playing' && state.worldStage === 'contract_open' && !lockerOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/25 pointer-events-auto p-4">
          <div className="animate-ui-pop w-full max-w-xl bg-[#b87b48] border-2 border-slate-900 rounded-md p-2 pt-0.5 shadow-[7px_7px_0px_#1e293b]">
            <ClipboardClasp />
            <div className="clipboard-paper border border-slate-900/70 rounded-xs p-5">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-blue-900/20">
                <h2 className="font-display text-3xl font-bold text-slate-900">{t.contractTitle}</h2>
                <span className="font-hand text-xl font-bold text-slate-700">
                  {isMultiplayer ? roomCode : myDisplayBadge}
                </span>
              </div>

              <div className="space-y-4 mb-5">
                {/* Character Role Selector */}
                <div>
                  <div className="text-sm font-bold text-slate-800 mb-2">
                    {t.chooseCharacterLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {CREW_IDENTITIES.map((role) => {
                      const active = state.identity.id === role.id;
                      const taken = takenRolesByOthers.has(role.id);
                      const roleColor = ROLE_COLORS[role.id];
                      return (
                        <button
                          key={role.id}
                          type="button"
                          disabled={taken}
                          aria-pressed={active}
                          onClick={() => onSelectCharacterRole(role.id)}
                          className={`px-3.5 py-2.5 text-sm rounded-sm border-2 flex items-center gap-2.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-transform duration-150 hover:-translate-y-0.5 ${
                            active
                              ? 'bg-slate-900 text-[#fefce8] border-slate-900 font-bold'
                              : 'bg-white text-slate-800 border-slate-900/30 hover:border-slate-900 font-semibold'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-slate-900 shrink-0"
                            style={{ backgroundColor: roleColor.bg }}
                          />
                          <span
                            className="truncate font-bold"
                            style={{ color: active ? '#FEFCE8' : roleColor.text }}
                          >
                            {t.crewNames[role.id]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Team Support Choice */}
                <div>
                  <div className="text-sm font-bold text-slate-800 mb-2">
                    {t.accommodationLabel}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {ACCOMMODATIONS.map((acc) => (
                      <button
                        key={acc}
                        type="button"
                        aria-pressed={state.contract.accommodation === acc}
                        onClick={() => onUpdateContract({ accommodation: acc })}
                        className={`px-2.5 py-2.5 text-sm font-semibold rounded-sm border-2 transition-all duration-150 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer ${
                          state.contract.accommodation === acc
                            ? 'bg-slate-900 text-[#fefce8] border-slate-900'
                            : 'bg-white text-slate-800 border-slate-900/30 hover:border-slate-900'
                        }`}
                      >
                        {t.accommodations[acc]}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-3 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.contract.inclusionPledge}
                    onChange={(e) => onUpdateContract({ inclusionPledge: e.target.checked })}
                    className="w-5 h-5 accent-slate-900 cursor-pointer"
                  />
                  <span className="font-hand text-xl font-bold text-slate-900">
                    {t.pledgeLabel}
                  </span>
                </label>
              </div>

              <button
                type="button"
                onClick={onConfirmContract}
                className="w-full py-3 bg-amber-400 text-slate-950 font-bold text-base rounded-sm border-2 border-slate-900 shadow-[3px_3px_0px_#1e293b] hover:bg-amber-300 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
              >
                {t.signContractBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSED MODAL */}
      {state.phase === 'paused' && !lockerOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/35 pointer-events-auto p-4">
          <div className="animate-ui-pop w-full max-w-sm bg-[#faf6ee] border-2 border-slate-900 rounded-md overflow-hidden shadow-[6px_6px_0px_#1e293b] text-center">
            <div className="h-3 hazard-stripe border-b-2 border-slate-900" aria-hidden="true" />
            <div className="p-6">
              <h2 className="font-display text-4xl font-bold text-slate-900 mb-5">
                {t.pausedTitle}
              </h2>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="w-full py-3 bg-amber-400 text-slate-950 text-base font-bold rounded-sm border-2 border-slate-900 hover:bg-amber-300 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  {t.resumeBtn}
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full py-3 bg-white text-slate-900 text-base font-semibold rounded-sm border-2 border-slate-900 hover:bg-amber-50 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  {t.restartBtn}
                </button>
                <button
                  type="button"
                  onClick={onBackToTitle}
                  className="w-full py-2.5 text-slate-700 text-base font-semibold hover:text-slate-950 cursor-pointer"
                >
                  {isMultiplayer ? t.leaveRoomBtn : t.titleBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ENDING SIGN-OFF SHEET */}
      {state.phase === 'gameover' && state.ending && (
        <div className="animate-ui-pop mt-auto mx-auto w-full max-w-2xl pointer-events-auto bg-[#b87b48] border-2 border-slate-900 rounded-md p-2 pt-0.5 shadow-[6px_6px_0px_#1e293b]">
          <ClipboardClasp />
          <div className="blueprint-grid border border-slate-900/70 rounded-xs p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <div className="text-xs font-bold tracking-wider uppercase text-blue-800 mb-0.5">
                  {state.ending.id === 'champion'
                    ? t.inspectionApproved
                    : state.ending.id === 'progress'
                      ? t.inspectionProgress
                      : t.inspectionHalted}
                </div>
                <h2 className="animate-text-slide font-display text-4xl font-bold text-slate-900">
                  {state.ending.title}
                </h2>
                <p className="animate-text-slide font-hand text-2xl leading-snug font-bold text-slate-800">
                  {state.ending.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-400 text-slate-950 text-base font-bold rounded-sm border-2 border-slate-900 shadow-[3px_3px_0px_#1e293b] hover:bg-amber-300 whitespace-nowrap cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t.playAgainBtn}
                </button>
                {isMultiplayer && (
                  <button
                    type="button"
                    onClick={onBackToTitle}
                    className="px-4 py-3 bg-white text-slate-900 text-base font-semibold rounded-sm border-2 border-slate-900 hover:bg-amber-50 whitespace-nowrap cursor-pointer"
                  >
                    {t.leaveBtn}
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-blue-900/20">
              <div>
                <div className="text-sm font-semibold text-slate-700">{t.inclusionMeter}</div>
                <div className="text-2xl sm:text-3xl font-bold tabular-nums text-blue-700">
                  {Math.round(state.meters.inclusion)}%
                </div>
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-700">{t.trustMeter}</div>
                <div className="text-2xl sm:text-3xl font-bold tabular-nums text-emerald-700">
                  {Math.round(state.meters.trust)}%
                </div>
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-700">{t.completionMeter}</div>
                <div className="text-2xl sm:text-3xl font-bold tabular-nums text-amber-700">
                  {Math.round(state.meters.completion)}%
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
