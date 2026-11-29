// Mini Games mode (MIC-68 / MIC-70). Boots after the main game script has set up window.DW.
import { createRunner } from './runner.js';

function boot() {
  const DW = window.DW;
  if (!DW) { setTimeout(boot, 50); return; }
  const runner = createRunner(DW);
  window.__mgTick = dt => runner.tick(dt);
  window.__mg = runner; // for tests and UAT

  // A "Mini Games" entry in the Explore menu.
  const menu = document.getElementById('menu');
  if (menu && !document.getElementById('mgMenuBtn')) {
    const b = document.createElement('button');
    b.className = 'b'; b.id = 'mgMenuBtn'; b.textContent = '🏆 MINI GAMES';
    b.addEventListener('click', () => {
      menu.style.display = 'none';
      const mb = document.getElementById('menuBtn'); if (mb) mb.textContent = '☰ MENU';
      runner.openPicker('explore');
    });
    menu.insertBefore(b, menu.firstChild);
  }

  // ?mg=<game id> jumps straight into a game (handy for UAT links). Otherwise show the title screen.
  const direct = /[?&]mg=([\w-]+)/.exec(location.search);
  if (direct) runner.start(direct[1]);
  else if (!DW.skipTitle) runner.showTitle();
}
boot();
