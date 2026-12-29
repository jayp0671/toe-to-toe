/** Plain-English lines for the season's public audit log. */
const LABELS: Record<string, string> = {
  'season.open': 'Sign-ups opened',
  'season.signup': 'Signed up',
  'season.settings': 'Settings changed',
  'season.rosters_locked': 'Rosters locked',
  'season.scheduled': 'Schedule published',
  'season.live': 'Season started',
  'season.leave': 'Left the season',
  'season.remove_player': 'Removed a player',
  'season.cancelled': 'Season cancelled',
  'season.rest': 'Regular season ended',
  'season.playoffs': 'Playoffs started',
  'season.champion': 'Champion decided',
  'season.final': 'Season finished',
  'series.updated': 'Series updated',
  'game.final': 'Game final',
};

export const auditLabel = (action: string) => LABELS[action] ?? action;
