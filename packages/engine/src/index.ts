export { formatPoints } from './format.ts';
export { FakeClock, systemClock, type Clock } from './clock.ts';
export {
  dayWindow,
  isLocked,
  localDateOf,
  lockInstant,
  minutesOf,
  splitIntervalByLocalDay,
  toInstant,
  type DayPiece,
  type InstantInput,
  type LocalDate,
  type Span,
} from './time.ts';
export {
  dailyTotals,
  dedup,
  MANUAL_SOURCE,
  METRICS,
  type DayTotals,
  type DedupInput,
  type DedupResult,
  type HourSample,
  type HourTotals,
  type Metric,
  type Sample,
  type SourceHourTotals,
  type Totals,
} from './dedup.ts';
export {
  dayStatus,
  mergeHours,
  planSync,
  screenSync,
  sourcesByDate,
  type DatedHour,
  type DatedSourceHour,
  type DayStatus,
  type ScreenedSync,
  type SyncIgnored,
  type SyncPlan,
} from './sync.ts';
export * from './schemas/index.ts';
export {
  ERROR_TARGET_PERCENT,
  ERROR_TOLERANCE_PERCENT,
  evaluateDay,
  formatPercentError,
  GROUP_LABELS,
  percentError,
  reportDates,
  summarize,
  SYNC_TARGET_PERCENT,
  syncedByLock,
  testerGroup,
  withinTolerance,
  type DayError,
  type DayInput,
  type EvaluatedDay,
  type GroupSummary,
  type Summary,
  type TesterGroup,
  type Verdict,
} from './sync-report.ts';
export {
  periodRange,
  rankLeaderboard,
  type Period,
  type Player,
  type Ranked,
  type StepDay,
} from './leaderboard.ts';
export {
  BONUS_STEPS,
  MODIFIERS,
  scoreDay,
  scoreTotals,
  STEP_CAP,
  type DayScore,
  type ModifierId,
  type ScoreLineKind,
  type ScoringInput,
} from './scoring.ts';
export { crewGame, type CrewGameResult, type Result } from './crew-game.ts';
export {
  computeStandings,
  gameResult,
  type InactiveFrom,
  type Pairing,
  type PlayerDay,
  type Record3,
  type Standings,
  type StandingsInput,
  type StandingsRow,
} from './standings.ts';
export {
  buildSeason,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_REGULAR_DAYS,
  seasonShape,
  shortSeasonWindow,
  type Season,
  type SeasonDay,
  type SeasonInput,
  type SeasonShape,
} from './scheduler.ts';
export { drawModifiers, type DrawInput } from './modifiers.ts';
export {
  computeSeasonResults,
  toResultsInput,
  type TickData,
  type GameOutcome,
  type LockedDay,
  type SeasonResults,
  type SeasonResultsInput,
} from './season-results.ts';
export { checkInvariants, checkModifierExposure, type StoredSeason } from './invariants.ts';
export {
  computePlayoffs,
  playoffDates,
  seedPlayoffs,
  type FinalPlayoffGame,
  type PlayoffInput,
  type Playoffs,
  type Ranked as PlayoffRanked,
  type Seed,
  type Series,
  type SeriesGame,
} from './playoffs.ts';
export { stepsToLead } from './matchup.ts';
export { flagReasons, voidsDay, type FlagReason } from './flags.ts';
export { MODIFIER_INFO } from './modifier-text.ts';
export {
  planNotifications,
  type NotificationPlan,
  type NotifyDay,
  type NotifyGame,
  type NotifyInput,
  type NotifyPlayer,
  type PlannedNotification,
} from './notifications.ts';
export {
  CHALLENGE_MAX_DAYS,
  challengeDates,
  personalBaseline,
  computeChallenge,
  type ChallengeEntry,
  type ChallengeInput,
  type ChallengeResult,
  type ChallengeStanding,
  type ChallengeType,
} from './challenges.ts';
export {
  journeyProgress,
  METERS_PER_MILE,
  routeLine,
  routePoint,
  type JourneyProgress,
} from './journey.ts';
export { ROUTES, type Route, type Waypoint } from './routes.ts';
