/**
 * content.js — Main Orchestrator
 * Loops through sidebar modules, runs quiz automation,
 * and persists state across page navigations.
 */

let BOT = {
  running: false,
  completed: 0,
  total: 0,
  currentModule: ''
};

// ── State persistence across page loads ────────────────────────────────────────
async function saveState() {
  await chrome.storage.session.set({
    botState: {
      running: BOT.running,
      completed: BOT.completed,
      total: BOT.total,
      currentModule: BOT.currentModule,
      timestamp: Date.now()
    }
  });
}

async function loadState() {
  try {
    const result = await chrome.storage.session.get('botState');
    if (result.botState && Date.now() - result.botState.timestamp < 5 * 60 * 1000) {
      BOT.running = result.botState.running;
      BOT.completed = result.botState.completed;
      BOT.total = result.botState.total;
      BOT.currentModule = result.botState.currentModule || '';
      return true;
    }
  } catch (e) {
    console.warn('[DHS Bot] Could not load state:', e);
  }
  return false;
}

async function clearState() {
  try { await chrome.storage.session.remove('botState'); } catch {}
}

// ── Main bot loop ──────────────────────────────────────────────────────────────
async function startBot(apiKey) {
  BOT.running = true;
  createOverlay();
  updateOverlay('🤖 Bot started — scanning course...');

  while (BOT.running) {
    // Parse current sidebar state
    const modules = parseSidebar();
    BOT.total = modules.length;
    BOT.completed = countCompleted(modules);

    const next = getNextModule(modules);

    if (!next) {
      updateOverlay('🎉 ALL MODULES COMPLETE! Course finished.');
      BOT.running = false;
      await clearState();
      break;
    }

    BOT.currentModule = next.text;
    updateOverlay(`📂 Opening: ${next.text}`);
    await saveState();

    // Click the sidebar link for this module
    next.link.click();
    await wait(3000);

    // Detect page type and act accordingly
    const pageType = detectPageType();

    if (pageType === 'QUIZ_LANDING') {
      updateOverlay(`📝 Running quiz: ${next.text}`);
      await runQuiz(apiKey);
      await wait(3000);

    } else if (pageType === 'LESSON') {
      updateOverlay(`📖 Reading lesson: ${next.text}`);
      await completeLesson();

    } else if (pageType === 'ALREADY_COMPLETE') {
      updateOverlay(`✅ Already complete: ${next.text}`);
      await wait(1000);
      continue;
    }

    // Wait for green dot to appear in sidebar
    updateOverlay(`⏳ Waiting for completion: ${next.text}`);
    const completed = await waitForGreenDot(next.text);

    if (completed) {
      BOT.completed++;
      updateOverlay(`✅ ${BOT.completed}/${BOT.total} done — ${next.text}`);
    } else {
      updateOverlay(`⚠️ Timeout waiting for: ${next.text} — moving on`);
    }

    await saveState();
    await wait(2000);
  }
}

function detectPageType() {
  if (findButtonByText('Attempt quiz')) return 'QUIZ_LANDING';
  if (document.querySelector('.qtext, .que, [class*="question"]')) return 'QUIZ_IN_PROGRESS';
  if (document.querySelector('.activity-description, .course-description, [class*="lesson"]')) return 'LESSON';
  return 'UNKNOWN';
}

async function completeLesson() {
  // Scroll to bottom of lesson to trigger completion
  window.scrollTo(0, document.body.scrollHeight);
  await wait(2000);

  const nextBtn = findButtonByText('Continue') ||
                  findButtonByText('Next') ||
                  findButtonByText('Mark as done');
  if (nextBtn) {
    nextBtn.click();
    await wait(2000);
  }
}

async function waitForGreenDot(moduleText, timeout = 30000) {
  const start = Date.now();
  const shortName = moduleText.substring(0, 25);

  while (Date.now() - start < timeout) {
    const modules = parseSidebar();
    const found = modules.find(m => m.text.includes(shortName));
    if (found?.state === 'COMPLETE') return true;
    await wait(1500);
  }
  return false;
}

// ── Shared helpers ─────────────────────────────────────────────────────────────

function findButtonByText(text) {
  const all = document.querySelectorAll(
    'button, input[type="submit"], a.btn, .btn, a[role="button"]'
  );
  return Array.from(all).find(el => {
    const t = (el.innerText || el.value || el.textContent || '').trim().toLowerCase();
    return t === text.toLowerCase() || t.startsWith(text.toLowerCase());
  });
}

function findLinkByText(text) {
  const all = document.querySelectorAll('a');
  return Array.from(all).find(el =>
    el.innerText.trim().toLowerCase().startsWith(text.toLowerCase())
  );
}

function wait(ms) {
  return new Promise(resolve =>
    setTimeout(resolve, ms + Math.floor(Math.random() * 400))
  );
}

// ── Message listener from popup ────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'START_BOT') {
    startBot(msg.apiKey);
    sendResponse({ status: 'started' });
  }
  if (msg.action === 'STOP_BOT') {
    BOT.running = false;
    clearState();
    updateOverlay('⏹ Bot stopped by user');
    sendResponse({ status: 'stopped' });
  }
  return true;
});

// ── Auto-resume after page navigation ──────────────────────────────────────────
(async () => {
  const restored = await loadState();
  if (restored && BOT.running) {
    const { apiKey } = await chrome.storage.local.get('apiKey');
    if (apiKey) {
      console.log('[DHS 508 Bot] Resuming after page load...');
      createOverlay();
      updateOverlay('🔄 Resuming after page navigation...');
      await wait(1500);
      startBot(apiKey);
    }
  }
})();
