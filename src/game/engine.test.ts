import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceScenario,
  applyChoice,
  clampMeter,
  computeEnding,
  createInitialGameState,
  cycleIdentity,
  extractFirstName,
  generateScenarioFromContract,
  getInitialMeters,
  pickAvailableCrewRole,
  resolveTeamVotes,
} from './engine';

test('clampMeter bounds values strictly between 0 and 100', () => {
  assert.equal(clampMeter(-12), 0);
  assert.equal(clampMeter(42.6), 43);
  assert.equal(clampMeter(140), 100);
});

test('extractFirstName extracts Google first name cleanly with email fallback', () => {
  assert.equal(extractFirstName('Omar Salhaoui', 'omar.salhaoui@gmail.com'), 'Omar');
  assert.equal(extractFirstName('', 'omar.salhaoui.mc@gmail.com'), 'Omar');
  assert.equal(extractFirstName(null, null), '');
});

test('scenario steps involve all 4 crew roles, never personal names, and support Arabic', () => {
  const pledgedMeters = getInitialMeters({
    role: 'Crew Lead',
    accommodation: 'Visual Briefings',
    teamPreference: 'Mixed-Skill Crew',
    inclusionPledge: true,
  });
  const unpledgedMeters = getInitialMeters({
    role: 'Site Crew',
    accommodation: 'Accessible Ramps',
    teamPreference: 'Standard Squad',
    inclusionPledge: false,
  });

  assert.ok(pledgedMeters.inclusion > unpledgedMeters.inclusion);
  assert.ok(pledgedMeters.trust > unpledgedMeters.trust);

  const steps = generateScenarioFromContract(
    {
      role: 'Crew Lead',
      accommodation: 'Visual Briefings',
      teamPreference: 'Mixed-Skill Crew',
      inclusionPledge: true,
    },
    { maya: 'Omar', devon: 'Sam' },
    'en'
  );
  assert.equal(steps.length, 4);
  assert.equal(steps[0].voices.length, 4);
  assert.match(steps[0].dilemma, /Tools & Access/);
  assert.match(steps[0].dilemma, /clear picture signs/);
  assert.doesNotMatch(steps[0].dilemma, /Sam|Omar|Devon|Maya/);
  assert.ok(steps[1].voices.some((v) => v.crewId === 'maya'));

  const arSteps = generateScenarioFromContract(
    {
      role: 'Crew Lead',
      accommodation: 'Accessible Ramps',
      teamPreference: 'Mixed-Skill Crew',
      inclusionPledge: true,
    },
    { maya: 'عمر' },
    'ar'
  );
  assert.equal(arSteps.length, 4);
  assert.match(arSteps[0].dilemma, /منحدرات واسعة/);
  assert.match(arSteps[0].dilemma, /الأدوات والوصول/);
  assert.doesNotMatch(arSteps[0].dilemma, /عمر|ديفون|مايا/);
});

test('all-inclusive path yields Inclusive Champion ending and unlocks 3D site upgrades', () => {
  let state = createInitialGameState(true);
  for (let i = 0; i < 4; i++) {
    state = applyChoice(state, 'A');
    assert.ok(state.lastReaction !== null);
    state = advanceScenario(state);
  }

  assert.equal(state.phase, 'gameover');
  assert.equal(state.ending?.id, 'champion');
  assert.equal(state.siteVisuals.rampInstalled, true);
  assert.equal(state.siteVisuals.briefingBoardInstalled, true);
  assert.equal(state.siteVisuals.mentorActive, true);
  assert.equal(state.siteVisuals.safetyRailsInstalled, true);
  assert.equal(state.siteVisuals.activeWorkers, 4);
});

test('dismissive choices drop meters, reduce active workers, and trigger Exclusion / Turnover', () => {
  let state = createInitialGameState(true);
  for (let i = 0; i < 4; i++) {
    state = applyChoice(state, 'C');
    state = advanceScenario(state);
  }

  assert.equal(state.phase, 'gameover');
  assert.equal(state.ending?.id, 'turnover');
  assert.equal(state.siteVisuals.activeWorkers, 1);
  assert.ok(state.meters.inclusion < 45);
  assert.ok(state.meters.trust < 45);
});

test('mixed choices yield Learning Progress ending and cycleIdentity wraps cleanly', () => {
  const ending = computeEnding({ inclusion: 62, trust: 58, completion: 76 });
  assert.equal(ending.id, 'progress');

  const first = createInitialGameState(false).identity;
  const second = cycleIdentity(first);
  assert.notEqual(first.id, second.id);
});

test('pickAvailableCrewRole assigns open roles and resolveTeamVotes resolves majority & host ties', () => {
  assert.equal(pickAvailableCrewRole(['maya', 'devon']), 'tariq');

  const split = resolveTeamVotes(
    [
      { uid: 'u1', selectedVote: 'A', voteStepIndex: 1, voteRound: 0 },
      { uid: 'u2', selectedVote: 'C', voteStepIndex: 1, voteRound: 0 },
    ],
    1,
    0,
    'u2'
  );
  assert.equal(split.allVoted, true);
  assert.equal(split.winningChoice, 'C');

  const majority = resolveTeamVotes(
    [
      { uid: 'u1', selectedVote: 'B', voteStepIndex: 2, voteRound: 0 },
      { uid: 'u2', selectedVote: 'B', voteStepIndex: 2, voteRound: 0 },
      { uid: 'u3', selectedVote: 'A', voteStepIndex: 2, voteRound: 0 },
    ],
    2,
    0
  );
  assert.equal(majority.winningChoice, 'B');
});

test('resolveTeamVotes ignores votes from previous steps and game rounds', () => {
  const previousVotes = [
    { uid: 'u1', selectedVote: 'A' as const, voteStepIndex: 0, voteRound: 0 },
    { uid: 'u2', selectedVote: 'A' as const, voteStepIndex: 0, voteRound: 0 },
  ];

  const nextStep = resolveTeamVotes(previousVotes, 1, 0);
  assert.equal(nextStep.votedCount, 0);
  assert.equal(nextStep.allVoted, false);
  assert.equal(nextStep.winningChoice, null);

  const restartedRound = resolveTeamVotes(previousVotes, 0, 1);
  assert.equal(restartedRound.votedCount, 0);
  assert.equal(restartedRound.allVoted, false);
  assert.equal(restartedRound.winningChoice, null);
});
