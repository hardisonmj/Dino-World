// Every mini game on the picker. A game with `load` is playable; the rest show as "Coming soon".
// Each playable game lives in ./games/<id>.js and exports the interface described in runner.js.
export const GAMES = [
  {
    id: 'totem-dash', emoji: '🗿', name: 'Totem Dash', ticket: 'MIC-70',
    pitch: 'Warm-up: touch 5 glowing totems on Emerald Forest as fast as you can.',
    load: () => import('./games/totem-dash.js'),
  },
  { id: 'trike-rally', emoji: '🦏', name: 'Triceratops Rally', ticket: 'MIC-71',
    pitch: 'Race the villagers on triceratops. Touch a totem on every island first to win.',
    load: () => import('./games/trike-rally.js') },
  { id: 'egg-hunt', emoji: '🥚', name: 'Egg Hunt', ticket: 'MIC-72',
    pitch: 'Two eggs and a baby dino are hidden. Follow the hot/cold glow to find them.',
    load: () => import('./games/egg-hunt.js') },
  { id: 'sky-rings', emoji: '🪽', name: 'Sky Rings', ticket: 'MIC-73',
    pitch: 'Fly a pteranodon through rings over the sea, mountains and volcano.',
    load: () => import('./games/sky-rings.js') },
  { id: 'volcano-escape', emoji: '🌋', name: 'Volcano Escape', ticket: 'MIC-75',
    pitch: 'The volcano is erupting. Reach the beach before the lava does.' },
  { id: 'pearl-dive', emoji: '🦪', name: 'Pearl Dive', ticket: 'MIC-76',
    pitch: 'Grab glowing pearls from the reef before your air runs out.' },
  { id: 'raptor-roundup', emoji: '🦖', name: 'Raptor Round-Up', ticket: 'MIC-77',
    pitch: 'Ride a raptor and herd 8 parasaurolophus into the pen by sunset.' },
  { id: 'ankylo-ball', emoji: '⚽', name: 'Ankylo Ball', ticket: 'MIC-78',
    pitch: 'Dino soccer, 3 against 3. Tail-swing the giant ball into the goal.' },
  { id: 'stomp-tag', emoji: '👣', name: 'Stomp Tag', ticket: 'MIC-79',
    pitch: 'T. rex tag. Chase, then run. Most points in 90 seconds wins.' },
];
