// Screens for Mini Games mode: title, picker, in-game HUD, countdown, results, quit confirm.
// Plain DOM, one injected stylesheet. Everything sits above the 3D canvas and the Explore HUD.
import { GAMES } from './registry.js';
import { getScore, medalCount } from './scores.js';

const MEDAL = { gold: '🥇', silver: '🥈', bronze: '🥉' };

const CSS = `
.mg-ov{position:fixed;inset:0;z-index:45;display:none;flex-direction:column;align-items:center;justify-content:center;
  padding:calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px);box-sizing:border-box;
  font-family:inherit;color:#f4f1e8;-webkit-user-select:none;user-select:none}
.mg-ov.on{display:flex}
.mg-dim{background:radial-gradient(ellipse at 50% 30%,#18383aeb 0%,#0c2026f7 70%)}
.mg-logo{font-size:64px;line-height:1;filter:drop-shadow(0 8px 18px #061619)}
.mg-h1{font-weight:900;letter-spacing:.14em;font-size:30px;margin:8px 0 2px;text-align:center}
.mg-sub{opacity:.75;font-size:13px;letter-spacing:.06em;margin-bottom:22px;text-align:center}
.mg-big{display:flex;flex-direction:column;gap:12px;width:min(340px,100%)}
.mg-btn{appearance:none;border:1px solid #ffffff40;border-radius:16px;background:#ffffff18;color:#f4f1e8;font:inherit;
  font-weight:900;letter-spacing:.06em;padding:14px 16px;text-align:left;display:flex;align-items:center;gap:12px;cursor:pointer}
.mg-btn:active{transform:scale(.98);background:#ffffff28}
.mg-btn .i{font-size:30px}.mg-btn small{display:block;font-weight:600;letter-spacing:.02em;opacity:.75;margin-top:2px}
.mg-btn.pri{background:#d6bd83;color:#1b2b22;border-color:#d6bd83}
.mg-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px}
.mg-row .mg-btn{justify-content:center;text-align:center;padding:12px 16px}
.mg-pick{justify-content:flex-start;overflow-y:auto}
.mg-head{width:min(720px,100%);display:flex;align-items:center;gap:10px;margin-bottom:12px}
.mg-head .t{flex:1;font-weight:900;letter-spacing:.12em;font-size:18px}
.mg-back{appearance:none;border:1px solid #ffffff40;background:#ffffff18;color:inherit;font:inherit;font-weight:800;border-radius:12px;padding:8px 12px}
.mg-grid{width:min(720px,100%);display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.mg-card{position:relative;border:1px solid #ffffff30;border-radius:16px;background:#ffffff14;padding:12px;text-align:left;color:inherit;font:inherit;cursor:pointer;appearance:none}
.mg-card:active{transform:scale(.98)}
.mg-card .e{font-size:34px}.mg-card .n{font-weight:900;margin-top:4px;letter-spacing:.03em}
.mg-card .p{font-size:12px;opacity:.78;margin-top:4px;line-height:1.3}
.mg-card .s{font-size:12px;font-weight:800;margin-top:8px;color:#d6bd83}
.mg-card.soon{opacity:.45;cursor:default}
.mg-card .tag{position:absolute;top:8px;right:8px;font-size:10px;font-weight:900;letter-spacing:.08em;background:#00000055;border-radius:8px;padding:2px 6px}
.mg-hud{position:fixed;z-index:44;left:50%;top:calc(env(safe-area-inset-top) + 8px);transform:translateX(-50%);display:none;
  background:#0c2026cc;color:#f4f1e8;border-radius:14px;padding:6px 14px;text-align:center;pointer-events:none;max-width:80vw}
.mg-hud.on{display:block}
.mg-hud .tm{font:900 20px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.04em}
.mg-hud .tx{font-size:13px;font-weight:800;margin-top:2px}
.mg-arrow{display:inline-block;transition:transform .12s linear}
.mg-quit{position:fixed;z-index:44;left:calc(env(safe-area-inset-left) + 10px);top:calc(env(safe-area-inset-top) + 8px);display:none;
  appearance:none;border:1px solid #ffffff50;background:#0c2026cc;color:#f4f1e8;font:inherit;font-weight:900;border-radius:12px;padding:8px 12px}
.mg-quit.on{display:block}
.mg-act{position:fixed;z-index:44;right:calc(env(safe-area-inset-right) + 18px);bottom:calc(env(safe-area-inset-bottom) + 28px);display:none;
  width:86px;height:86px;border-radius:50%;border:2px solid #ffffff80;background:#d6bd83e6;color:#1b2b22;font:inherit;font-weight:900;font-size:13px}
.mg-act.on{display:block}.mg-act:active{transform:scale(.94)}
.mg-cd{position:fixed;inset:0;z-index:46;display:none;align-items:center;justify-content:center;pointer-events:none;
  font-weight:900;font-size:120px;color:#fff;text-shadow:0 6px 30px #000a}
.mg-cd.on{display:flex}.mg-cd span{animation:mgpop .8s ease-out both}
@keyframes mgpop{from{transform:scale(1.8);opacity:0}25%{opacity:1}to{transform:scale(.9);opacity:.9}}
.mg-res .medal{font-size:84px;line-height:1}
.mg-res .big{font:900 34px ui-monospace,Menlo,monospace;margin:8px 0}
.mg-res .line{opacity:.85;font-size:14px;margin:2px 0;text-align:center}
.mg-res .nb{display:inline-block;margin-top:8px;background:#d6bd83;color:#1b2b22;font-weight:900;border-radius:10px;padding:4px 10px;letter-spacing:.06em}
body.mg-on #top,body.mg-on #menuBtn,body.mg-on #menu,body.mg-on #mm,body.mg-on #acts,body.mg-on #hint,
body.mg-on #tray,body.mg-on #pauseBtn,body.mg-on #oxy,body.mg-on #tag,body.mg-on #hud19,body.mg-on #cam20,
body.mg-on #panel,body.mg-on #shade,body.mg-on #photoX{display:none!important}
`;

const $ = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createUI(handlers) {
  const st = document.createElement('style'); st.id = 'mg-css'; st.textContent = CSS; document.head.appendChild(st);

  // ---- title ----
  const title = $('div', 'mg-ov mg-dim'); title.id = 'mgTitle';
  title.append($('div', 'mg-logo', '🦖'), $('div', 'mg-h1', 'DINO WORLD'), $('div', 'mg-sub', 'Choose how to play'));
  const big = $('div', 'mg-big');
  const bExplore = $('button', 'mg-btn pri', '<span class="i">🌴</span><span>EXPLORE<small>Roam the islands, ride and befriend dinosaurs</small></span>');
  bExplore.id = 'mgExplore';
  const bMini = $('button', 'mg-btn', '<span class="i">🏆</span><span>MINI GAMES<small id="mgMiniSub"></small></span>');
  bMini.id = 'mgMini';
  big.append(bExplore, bMini); title.append(big);
  bExplore.onclick = () => handlers.explore();
  bMini.onclick = () => handlers.openPicker();

  // ---- picker ----
  const pick = $('div', 'mg-ov mg-dim mg-pick'); pick.id = 'mgPicker';
  const head = $('div', 'mg-head');
  const back = $('button', 'mg-back', '← Back'); back.onclick = () => handlers.backFromPicker();
  head.append(back, $('div', 't', '🏆 MINI GAMES'));
  const grid = $('div', 'mg-grid');
  pick.append(head, grid);

  // ---- in game ----
  const hud = $('div', 'mg-hud', '<div class="tm">0:00.0</div><div class="tx"></div>'); hud.id = 'mgHud';
  const quit = $('button', 'mg-quit', '✕ Quit'); quit.id = 'mgQuit'; quit.onclick = () => handlers.askQuit();
  const act = $('button', 'mg-act'); act.id = 'mgAct';
  act.addEventListener('pointerdown', e => { e.preventDefault(); handlers.action(); });
  const cd = $('div', 'mg-cd'); cd.id = 'mgCount';

  // ---- results ----
  const res = $('div', 'mg-ov mg-dim mg-res'); res.id = 'mgResults';

  // ---- quit confirm ----
  const qc = $('div', 'mg-ov mg-dim'); qc.id = 'mgQuitAsk';
  qc.append($('div', 'mg-h1', 'QUIT THIS GAME?'), $('div', 'mg-sub', 'This round won’t count.'));
  const qr = $('div', 'mg-row');
  const keep = $('button', 'mg-btn pri', 'KEEP PLAYING'), q2 = $('button', 'mg-btn', 'QUIT');
  keep.onclick = () => handlers.resume(); q2.onclick = () => handlers.quit();
  qr.append(keep, q2); qc.append(qr);

  document.body.append(title, pick, res, qc, hud, quit, act, cd);

  const show = (el, on) => el.classList.toggle('on', !!on);

  function renderGrid() {
    grid.innerHTML = '';
    for (const g of GAMES) {
      const sc = getScore(g.id), ready = !!g.load;
      const c = $('button', 'mg-card' + (ready ? '' : ' soon'));
      c.dataset.game = g.id;
      c.innerHTML = `<div class="e">${g.emoji}</div><div class="n">${esc(g.name)}</div><div class="p">${esc(g.pitch)}</div>` +
        (ready ? `<div class="s">${sc && sc.best != null ? (MEDAL[sc.medal] || '') + ' Best ' + esc(handlers.format(g.id, sc.best)) : 'Not played yet'}</div>`
               : '<span class="tag">SOON</span>');
      if (ready) c.onclick = () => handlers.start(g.id);
      grid.append(c);
    }
  }

  return {
    showTitle(on) {
      if (on) {
        const m = medalCount(), n = GAMES.filter(g => g.load).length, tot = m.gold + m.silver + m.bronze;
        title.querySelector('#mgMiniSub').textContent = `${n} ready, ${GAMES.length - n} coming soon` + (tot ? ` · 🥇${m.gold} 🥈${m.silver} 🥉${m.bronze}` : '');
      }
      show(title, on);
    },
    showPicker(on) { if (on) renderGrid(); show(pick, on); },
    showGameChrome(on, actionLabel) {
      show(hud, on); show(quit, on);
      act.textContent = actionLabel || ''; act.style.opacity = 1; show(act, on && !!actionLabel);
      document.body.classList.toggle('mg-on', !!on);
    },
    setTimer(text) { hud.querySelector('.tm').textContent = text; },
    setText(html) { hud.querySelector('.tx').innerHTML = html; },
    setAction(label, enabled = true) { act.textContent = label; act.style.opacity = enabled ? 1 : .45; },
    countdown(step) { // step: '3','2','1','GO!' or null to hide
      if (step == null) { show(cd, false); cd.innerHTML = ''; return; }
      cd.innerHTML = `<span>${step}</span>`; show(cd, true);
    },
    showQuitAsk(on) { show(qc, on); },
    showResults(r) {
      if (!r) { show(res, false); return; }
      res.innerHTML = '';
      res.append($('div', 'medal', r.counts ? (MEDAL[r.medal] || '🏁') : '⏱️'));
      res.append($('div', 'mg-h1', esc(r.headline)));
      res.append($('div', 'big', esc(r.scoreText)));
      if (r.summary) res.append($('div', 'line', esc(r.summary)));
      if (r.bestText) res.append($('div', 'line', esc(r.bestText)));
      if (r.newBest) res.append($('div', 'nb', 'NEW BEST!'));
      if (r.goal) res.append($('div', 'line', esc(r.goal)));
      const row = $('div', 'mg-row');
      const again = $('button', 'mg-btn pri', '↻ PLAY AGAIN'); again.id = 'mgAgain'; again.onclick = () => handlers.again();
      const other = $('button', 'mg-btn', '🏆 OTHER GAMES'); other.id = 'mgOther'; other.onclick = () => handlers.openPicker();
      const ex = $('button', 'mg-btn', '🌴 EXPLORE'); ex.onclick = () => handlers.explore();
      row.append(again, other, ex); res.append(row);
      show(res, true);
    },
  };
}
