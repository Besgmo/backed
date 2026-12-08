// The sample campaigns used by the local seed and by the testnet jury demo.
// Everything here is invented, and every story says so.

const NOTE = '\n\nDemo campaign with test GNOT. It is not a real fundraiser.';

/** price in GNOT, supply 0 = unlimited */
const tiers = (list) => list.map(([name, price, supply, perks]) => `${name}|${price * 1_000_000}|${supply}|${perks}`).join('\n');

export const CAMPAIGNS = [
  {
    key: 'tidewatch', by: 'maker', category: 'opensource', model: 'goal', goal: 600,
    title: 'Tidewatch',
    summary: 'Open flood sensors that river towns can build, fix and own.',
    story: 'A flood gauge should not need a service contract. Tidewatch is a solar sensor made from parts you can buy anywhere, with the board files, firmware and map all open.\n\nThe goal pays for sixty sensors on three rivers and a winter of testing. Backers get a numbered pass, the build notes as they are written, and TIDE, the project test token, when the network opens.' + NOTE,
    website: 'https://example.org/tidewatch', roadmap: 'https://example.org/tidewatch/roadmap',
    tiers: tiers([
      ['Supporter', 20, 0, 'Your name on the station map and every build note'],
      ['Backer', 50, 0, 'Board files two weeks early and the private build log'],
      ['Patron', 150, 40, 'A seat in the winter field test and a vote on station sites'],
      ['Founder', 400, 10, 'Name a station on the river and join the founding circle'],
    ]),
  },
  {
    key: 'night-shelf', by: 'shelter', category: 'charity', model: 'charity', goal: 1500,
    title: 'Night Shelf',
    summary: 'An evening reading room with 800 books for children who need a quiet place.',
    story: 'Two evenings a week turn into five. Night Shelf pays for books, lamps, shelving and a year of heating for one reading room.\n\nGive any amount, or take a thank-you pass. A pass is a keepsake: it carries no token, share or return.' + NOTE,
    website: 'https://example.org/night-shelf', roadmap: '',
    tiers: tiers([
      ['Paper star', 5, 0, 'A thank-you pass and the yearly report'],
      ['Bookmark', 20, 0, 'The report and your name inside the donated books'],
      ['Shelf', 80, 20, 'A shelf label with the words you choose'],
    ]),
  },
  {
    key: 'lanternfall', by: 'studio', category: 'games', model: 'goal', goal: 5000,
    title: 'Lanternfall',
    summary: 'A two-player climb where one of you carries the only light.',
    story: 'One player holds the lantern, the other cannot see without it. Lanternfall is a co-op roguelite about trusting someone in the dark.\n\nThe goal funds a year of a three-person studio to reach early access.' + NOTE,
    website: 'https://example.org/lanternfall', roadmap: 'https://example.org/lanternfall/roadmap',
    tiers: tiers([
      ['Spark', 25, 0, 'The soundtrack and your name in the credits'],
      ['Wick', 60, 0, 'A copy at early access plus the closed beta'],
      ['Flame', 180, 100, 'Two copies, the art book and a vote on the next biome'],
      ['Beacon', 500, 12, 'Design a lantern that ships in the game'],
    ]),
  },
  {
    key: 'kiln', by: 'press', category: 'community', model: 'flexible', goal: 900,
    title: 'Common Kiln',
    summary: 'A shared pottery studio with a kiln the whole street can book.',
    story: 'A second-hand kiln, six wheels and a room with a sink. Contributions go straight to the studio as they arrive, whether or not the goal is met.' + NOTE,
    website: 'https://example.org/kiln', roadmap: '',
    tiers: tiers([
      ['Pinch', 15, 0, 'One open evening and your initials on the wall'],
      ['Coil', 45, 0, 'A wheel class and two firings'],
      ['Throw', 120, 24, 'A season of booking, ten firings and glaze included'],
      ['Kiln key', 300, 6, 'A year of off-hours access'],
    ]),
  },
  {
    key: 'field-notes', by: 'studio', category: 'startup', model: 'goal', goal: 2400,
    title: 'Field Notes',
    summary: 'A solar pocket notebook for people who work where there is no signal.',
    story: 'An e-ink screen, a week of battery, a pencil-simple editor and sync when you are back. The goal pays for the first production run of two hundred.' + NOTE,
    website: 'https://example.org/field-notes', roadmap: 'https://example.org/field-notes/roadmap',
    tiers: tiers([
      ['Margin', 20, 0, 'The build diary and a printed field guide'],
      ['Page', 160, 150, 'One notebook from the first run'],
      ['Chapter', 300, 40, 'Two notebooks and the spare solar cover'],
      ['Spine', 600, 8, 'A numbered prototype and a call with the makers'],
    ]),
  },
  {
    key: 'paper-orchestra', by: 'press', category: 'creative', model: 'goal', goal: 3000,
    title: 'Paper Orchestra',
    summary: 'An album played entirely on instruments folded from card.',
    story: 'Nine instruments, no wood and no metal. The goal would pay for studio time and a short tour of the instruments themselves.' + NOTE,
    website: 'https://example.org/paper-orchestra', roadmap: '',
    tiers: tiers([
      ['Note', 15, 0, 'The album and the folding patterns'],
      ['Bar', 40, 0, 'The record on vinyl'],
      ['Movement', 110, 30, 'A workshop seat'],
      ['Overture', 260, 5, 'A playable paper violin'],
    ]),
  },
];
