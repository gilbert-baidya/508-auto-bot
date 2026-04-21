/**
 * overlay.js — Live Progress Panel
 * Fixed-position overlay showing bot status, current module,
 * progress bar, and a stop button.
 */

function createOverlay() {
  if (document.getElementById('dhs-bot-overlay')) return;

  const div = document.createElement('div');
  div.id = 'dhs-bot-overlay';
  div.setAttribute('role', 'status');
  div.setAttribute('aria-live', 'polite');
  div.innerHTML = `
    <div id="bot-title">🤖 DHS 508 Bot</div>
    <div id="bot-module"></div>
    <div id="bot-status">Initializing...</div>
    <div id="bot-progress">0 / 0 modules</div>
    <div id="bot-bar-wrap">
      <div id="bot-bar-fill"></div>
    </div>
    <button id="bot-stop-btn" aria-label="Stop the bot">⏹ Stop</button>
  `;
  document.body.appendChild(div);

  document.getElementById('bot-stop-btn').addEventListener('click', () => {
    BOT.running = false;
    updateOverlay('⏹ Stopped by user');
  });
}

function updateOverlay(statusMsg) {
  const statusEl   = document.getElementById('bot-status');
  const progressEl = document.getElementById('bot-progress');
  const fillEl     = document.getElementById('bot-bar-fill');
  const moduleEl   = document.getElementById('bot-module');

  if (statusEl)   statusEl.innerText   = statusMsg;
  if (moduleEl)   moduleEl.innerText   = BOT.currentModule ? `📂 ${BOT.currentModule.substring(0, 35)}` : '';
  if (progressEl) progressEl.innerText = `${BOT.completed} / ${BOT.total} modules complete`;
  if (fillEl)     fillEl.style.width   = BOT.total > 0
    ? `${Math.round((BOT.completed / BOT.total) * 100)}%`
    : '0%';
}
