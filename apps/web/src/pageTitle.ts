// The browser tab's name for each address, so tabs, history and a screen reader's page name tell screens apart. From the
// path alone (a sheet's own words, like a climb's grade, load later): "Climb · VEKT", "Assignment · VEKT setter".
// Setter words are the screens' own SetterShell titles.

const CLIMBER: Record<string, string> = {
  stack: 'Divisions',
  feed: 'Feed',
  profile: 'Profile',
  you: 'You',
  session: 'Session',
  climber: 'Climber',
  climb: 'Climb',
  inbox: 'Inbox',
  projects: 'Projects',
  lists: 'Lists',
  gym: 'Gym',
  spray: 'Spray wall',
  settings: 'Settings',
  restore: 'Restore account',
  onboarding: 'Sign in',
  welcome: 'Welcome',
  'link-kaya': 'Kaya',
  admin: 'Reports',
  privacy: 'Privacy policy',
  terms: 'Terms',
  agree: 'Terms',
  tv: 'Wall display',
};

const SETTER: Record<string, string> = {
  users: 'Users',
  colors: 'Colors',
  tags: 'Tags',
  targets: 'Targets',
  tasks: 'Tasks',
  walls: 'Walls',
  settings: 'Gym settings',
  export: 'Export',
  'climber-view': 'What climbers see',
  'gym-menu': 'Gym info menu',
  contacts: 'Contacts',
  'auto-reports': 'Automated reports',
  manage: 'Settings',
  wall: 'Wall',
  climb: 'Climb',
  setters: 'Setters',
  plan: 'Plan a day',
  day: 'Board',
  assignment: 'Assignment',
  calendar: 'Calendar',
  reports: 'Reports',
  cards: 'Print tags',
  fix: 'Fix list',
  plastic: 'Send to Plastic',
};

const wordIn = (table: Record<string, string>, key: string | undefined) => (key && Object.hasOwn(table, key) ? table[key] : undefined);

export function pageTitle(pathname: string): string {
  const p = pathname.split('/').filter(Boolean);
  if (p[0] === 'setter') {
    // /setter/$gym/<page>…; a few pages one step deeper have their own word.
    const deeper = p[2] === 'walls' && p[3] === 'new' ? 'Add a wall' : p[2] === 'walls' && p[4] === 'line' ? 'Edit wall line' : p[2] === 'wall' && p[4] === 'reset' ? 'Reset' : undefined;
    const word = deeper ?? wordIn(SETTER, p[2]);
    return word ? `${word} · VEKT setter` : 'VEKT setter';
  }
  const word = p[0] === 'lists' && p[1] ? 'List' : p[0] === 'settings' && p[1] === 'delete' ? 'Delete account' : wordIn(CLIMBER, p[0]);
  return word ? `${word} · VEKT` : 'VEKT';
}
