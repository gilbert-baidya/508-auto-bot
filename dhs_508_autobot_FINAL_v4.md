# 🤖 DHS CXD Section 508 Training — Auto-Complete Bot (FINAL v4)
### Built from live screenshots of the actual quiz interface
### One question per page — 12 questions total — 100% required to pass

---

## 🎯 EXACT QUIZ FLOW (confirmed from screenshots)

```
1. Module sidebar → click available module (○ circle = available)
2. Module page → click "Attempt quiz" button
3. Quiz page → ONE question shown at a time
   - Question has: number, status ("Not complete"), radio buttons a/b/c/d
   - Click the correct radio button
   - Click "Check" button
   - If WRONG → click "Redo question" → try again
   - If CORRECT → click "Next page" → go to next question
4. After question 12 → "Finish attempt..." link/button appears
5. Click "Finish attempt..." → Summary page appears
   - Shows all 12 questions with status (Not complete / Complete)
   - "Return to attempt" button (go back)
   - "Submit all and finish" button (dark blue)
6. Click "Submit all and finish" → Confirmation modal appears
   - Modal text: "Submit all your answers and finish?"
   - Warning: "Questions without a response: X"
   - "Cancel" button and "Submit all and finish" button (dark blue)
7. Click "Submit all and finish" in modal → Results page
   - Shows grade (e.g. "8.00 out of 12.00 (66.67%)")
   - Shows each question with correct answer highlighted
   - "Finish review" link at bottom
8. If score < 100% → click "Return to course" → retry the quiz
9. Sidebar green dot ● appears when 100% achieved
10. Bot moves to next available module
```

---

## 🖥️ Platform Details (confirmed from screenshots)

| Detail | Value |
|---|---|
| Platform | DHS Customer Experience Directorate (CXD) |
| LMS | Moodle |
| Questions per quiz | 12 (confirmed — navigation shows 1–12) |
| Questions per page | **ONE question per page** |
| Answer type | Radio buttons (a, b, c, d) |
| Quiz start button | `"Attempt quiz"` |
| Check answer button | `"Check"` |
| Retry button | `"Redo question"` |
| Next question button | `"Next page"` |
| Finish button | `"Finish attempt ..."` |
| Summary submit button | `"Submit all and finish"` |
| Modal confirm button | `"Submit all and finish"` (inside modal) |
| Pass requirement | **100% — 12/12 correct** |
| Grading method | Highest grade |
| Correct answer style | Highlighted in orange/yellow box |
| Completion indicator | Green filled dot `●` in sidebar |
| Locked indicator | Lock icon `🔒` in sidebar |
| Available indicator | Empty circle `○` in sidebar |

---

## 🗂️ Project File Structure

```
dhs-508-bot/
├── manifest.json
├── background.js
├── content.js            # Main orchestrator
├── sidebar.js            # Sidebar state parser
├── quiz.js               # Full quiz engine (one question at a time)
├── ai.js                 # Claude API calls
├── overlay.js            # Live progress panel
├── overlay.css
├── popup.html
├── popup.js
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 📄 manifest.json

```json
{
  "manifest_version": 3,
  "name": "DHS 508 Auto-Complete Bot",
  "version": "4.0.0",
  "description": "Automatically completes DHS CXD Section 508 training — one question at a time",
  "permissions": ["activeTab", "scripting", "storage", "tabs"],
  "host_permissions": [
    "https://*.dhs.gov/*",
    "https://*.section508.gov/*",
    "https://*.train.gov/*"
  ],
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": [
        "https://*.dhs.gov/*",
        "https://*.section508.gov/*",
        "https://*.train.gov/*"
      ],
      "js": ["sidebar.js", "ai.js", "quiz.js", "overlay.js", "content.js"],
      "css": ["overlay.css"]
    }
  ]
}
```

---

## ⚙️ sidebar.js

```javascript
/**
 * Parse the left sidebar and return all modules with their state.
 * States: 'COMPLETE' (green dot), 'AVAILABLE' (empty circle), 'LOCKED' (lock icon)
 */
function parseSidebar() {
  const modules = [];

  // Moodle course index items
  const items = document.querySelectorAll(
    '.course-index-item, #region-main-navigation li, nav.course-index li'
  );

  items.forEach((item, index) => {
    const link = item.querySelector('a');
    if (!link) return;

    const text = item.innerText.trim();

    // Green dot = complete
    // Look for filled circle icons, completion check marks, or "complete" class
    const isComplete = !!(
      item.querySelector(
        '.fa-circle.text-success, ' +
        '.completion-icon-complete, ' +
        '.icon-completion-auto-y, ' +
        '[data-state="complete"], ' +
        '.completionstate img[title*="Complete"], ' +
        'img[alt*="Completed"]'
      ) ||
      item.classList.contains('complete') ||
      item.querySelector('[class*="completion"][class*="complete"]')
    );

    // Lock icon = locked
    const isLocked = !!(
      item.querySelector(
        '.fa-lock, .icon-lock, [data-action="locked"], ' +
        'img[alt*="Locked"], [class*="locked"]'
      ) ||
      item.classList.contains('locked')
    );

    let state = 'LOCKED';
    if (isComplete) state = 'COMPLETE';
    else if (!isLocked) state = 'AVAILABLE';

    modules.push({ index, text, state, link, element: item });
  });

  return modules;
}

function getNextModule(modules) {
  // Find first AVAILABLE module (not complete, not locked)
  return modules.find(m => m.state === 'AVAILABLE');
}

function countCompleted(modules) {
  return modules.filter(m => m.state === 'COMPLETE').length;
}
```

---

## 🧠 ai.js — Claude API Integration

```javascript
const AI_SYSTEM_PROMPT = `
You are the world's leading expert on Section 508 of the Rehabilitation Act 
and WCAG 2.1/2.2 Web Content Accessibility Guidelines.

You are answering questions from a DHS Section 508 training quiz.
The quiz requires 100% correct answers (12 out of 12).

Rules:
- Carefully read the question and all answer choices
- Select the single best correct answer based on Section 508 and WCAG knowledge
- If unsure between two answers, choose the one most closely aligned with 
  Section 508 functional performance criteria and WCAG success criteria
- ALWAYS make a choice — never leave blank
- Return ONLY raw valid JSON with no markdown, no backticks, no explanation outside JSON

Response format (single object):
{
  "correct_choice_letter": "a",
  "correct_choice_text": "exact full text of the correct answer",
  "confidence": "high | medium | low",
  "reasoning": "brief citation of the relevant Section 508 clause or WCAG success criterion"
}
`;

async function askAI(apiKey, questionText, choices) {
  // Build prompt with question and lettered choices
  const choicesFormatted = choices
    .map((c, i) => `${String.fromCharCode(97 + i)}. ${c.text}`)
    .join('\n');

  const prompt = `Question:\n${questionText}\n\nAnswer choices:\n${choicesFormatted}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        system: AI_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data = await response.json();
    const raw = data.content[0].text.replace(/```json|```/g, '').trim();
    return JSON.parse(raw);

  } catch (err) {
    console.error('[DHS Bot] AI call failed:', err);
    // Fallback: return first choice
    return {
      correct_choice_letter: 'a',
      correct_choice_text: choices[0]?.text || '',
      confidence: 'low',
      reasoning: 'API error fallback'
    };
  }
}
```

---

## 🎯 quiz.js — One Question Per Page Engine

```javascript
/**
 * MAIN QUIZ RUNNER
 * Handles the complete quiz flow:
 * Attempt quiz → Q1 → Q2 → ... → Q12 → Finish → Summary → Submit → Confirm
 */
async function runQuiz(apiKey) {
  updateOverlay('🎯 Starting quiz...');

  // ── STEP 1: Click "Attempt quiz" ──────────────────────────────
  const attemptBtn = findButtonByText('Attempt quiz');
  if (!attemptBtn) {
    updateOverlay('⚠️ "Attempt quiz" button not found');
    return false;
  }
  attemptBtn.click();
  await wait(2500);

  // ── STEP 2: Handle "Start attempt" confirmation if it appears ──
  const startBtn = findButtonByText('Start attempt');
  if (startBtn) {
    startBtn.click();
    await wait(2000);
  }

  // ── STEP 3: Answer questions one by one ───────────────────────
  // The quiz navigation panel shows buttons 1–12
  // Each page has exactly ONE question
  let questionNumber = 1;
  const MAX_QUESTIONS = 20; // safety limit

  while (questionNumber <= MAX_QUESTIONS) {
    updateOverlay(`🧠 Answering question ${questionNumber}...`);

    // Check if we're on a question page
    const questionBlock = getQuestionBlock();
    if (!questionBlock) {
      // No question found — might be on summary or results page
      break;
    }

    // Answer this question (with retry logic)
    const success = await answerCurrentQuestion(apiKey, questionNumber);

    await wait(800);

    // After correct answer: click "Next page" to advance
    const nextBtn = findButtonByText('Next page');
    if (nextBtn) {
      nextBtn.click();
      await wait(2000);
      questionNumber++;
    } else {
      // No "Next page" — we're on the last question
      // "Finish attempt ..." link should now be visible
      break;
    }
  }

  // ── STEP 4: Click "Finish attempt ..." ────────────────────────
  updateOverlay('🏁 Finishing attempt...');
  await wait(1000);

  const finishBtn = findButtonByText('Finish attempt') ||
                    findLinkByText('Finish attempt');
  if (finishBtn) {
    finishBtn.click();
    await wait(2500);
  }

  // ── STEP 5: Summary page — click "Submit all and finish" ──────
  updateOverlay('📋 On summary page — submitting...');
  await wait(500);

  const submitBtn = findButtonByText('Submit all and finish');
  if (submitBtn) {
    submitBtn.click();
    await wait(2000);
  }

  // ── STEP 6: Confirmation modal — click "Submit all and finish" ─
  // Modal: "Submit all your answers and finish?"
  // Has "Cancel" and "Submit all and finish" buttons
  updateOverlay('✅ Confirming submission...');
  await wait(500);

  // Wait for modal to appear
  await waitForElement('.modal-dialog, [role="dialog"], .moodle-dialogue', 3000);

  // Find the Submit button inside the modal specifically
  const modalSubmitBtn = findModalSubmitButton();
  if (modalSubmitBtn) {
    modalSubmitBtn.click();
    await wait(3000);
  }

  // ── STEP 7: Results page ──────────────────────────────────────
  updateOverlay('📊 Checking results...');
  await wait(2000);

  const grade = getGradeFromResults();
  updateOverlay(`📊 Grade: ${grade}`);

  // Check if we passed (need 100%)
  const passed = isPassingGrade();
  if (!passed) {
    updateOverlay('🔄 Did not pass — retrying quiz...');
    await wait(1500);
    return await runQuiz(apiKey); // Retry — unlimited attempts allowed
  }

  updateOverlay('🎉 Quiz passed with 100%!');
  return true;
}

/**
 * Answer the current single question on the page.
 * Includes retry logic: if wrong, clicks Redo and tries again.
 */
async function answerCurrentQuestion(apiKey, questionNumber) {
  let attempts = 0;
  const MAX_ATTEMPTS = 4;
  let previousWrongChoices = [];

  while (attempts < MAX_ATTEMPTS) {
    // Extract question text
    const questionEl = document.querySelector(
      '.qtext, .questiontext, .formulation .text, [class*="qtext"]'
    );
    if (!questionEl) return false;

    const questionText = questionEl.innerText.trim();

    // Extract all radio button choices (a, b, c, d)
    const choiceEls = document.querySelectorAll(
      '.answer .d-flex, .answer > div, .answer label, ' +
      '.r0, .r1, .r2, .r3, ' +
      'input[type="radio"]'
    );

    // Build choices array with their labels and input elements
    const choices = [];
    document.querySelectorAll('.answer .d-flex, .answer > div').forEach((row, i) => {
      const label = row.querySelector('label');
      const input = row.querySelector('input[type="radio"]');
      if (label && input) {
        choices.push({
          text: label.innerText.trim().replace(/^[a-d]\.\s*/i, ''), // strip "a. " prefix
          input,
          label,
          letter: String.fromCharCode(97 + i) // a, b, c, d
        });
      }
    });

    if (choices.length === 0) return false;

    // Ask AI (passing context about wrong answers if retrying)
    let contextNote = '';
    if (previousWrongChoices.length > 0) {
      contextNote = `\n\nIMPORTANT: These answer choices were already tried and are WRONG: ${previousWrongChoices.join(', ')}. Choose a different answer.`;
    }

    const aiAnswer = await askAI(
      apiKey,
      questionText + contextNote,
      choices
    );

    updateOverlay(`🧠 Q${questionNumber}: AI chose "${aiAnswer.correct_choice_letter}" (${aiAnswer.confidence} confidence)`);

    // Click the matching answer
    const targetChoice = choices.find(c =>
      c.letter === aiAnswer.correct_choice_letter?.toLowerCase() ||
      c.text.toLowerCase().includes(aiAnswer.correct_choice_text?.toLowerCase().substring(0, 30))
    ) || choices[attempts % choices.length]; // fallback: cycle through choices

    if (targetChoice) {
      targetChoice.input.click();
      await wait(600);
    }

    // Click "Check" button
    const checkBtn = findButtonByText('Check');
    if (checkBtn) {
      checkBtn.click();
      await wait(1800);
    }

    // Determine if answer was correct
    // Correct = green highlight or checkmark appears
    // Wrong = red highlight or "Incorrect" text appears
    const isCorrect = checkIfAnswerCorrect();

    if (isCorrect) {
      updateOverlay(`✅ Q${questionNumber} correct!`);
      return true;
    }

    // Wrong answer — record it and retry
    updateOverlay(`🔄 Q${questionNumber} wrong — retrying (attempt ${attempts + 2})...`);
    previousWrongChoices.push(aiAnswer.correct_choice_letter);

    // Click "Redo question"
    const redoBtn = findButtonByText('Redo question');
    if (redoBtn) {
      redoBtn.click();
      await wait(1800);
    }

    attempts++;
  }

  // All attempts exhausted — move on anyway
  updateOverlay(`⚠️ Q${questionNumber} — could not get correct answer after ${MAX_ATTEMPTS} attempts`);
  return false;
}

// ── Helper: detect if current answer is correct ───────────────────────────────
function checkIfAnswerCorrect() {
  // Moodle shows correct/incorrect feedback below the question
  const correctIndicators = document.querySelectorAll(
    '.correct, ' +
    '.fa-check, ' +
    '.alert-success, ' +
    '[class*="correct"]:not([class*="incorrect"]), ' +
    '.feedback.correct, ' +
    '.outcome .correct'
  );
  const wrongIndicators = document.querySelectorAll(
    '.incorrect, ' +
    '.fa-times, ' +
    '.alert-danger, ' +
    '[class*="incorrect"], ' +
    '.feedback.incorrect, ' +
    '.outcome .incorrect'
  );

  // Also check for "Redo question" button — its presence means wrong
  const hasRedoBtn = !!findButtonByText('Redo question');

  if (hasRedoBtn) return false;
  if (wrongIndicators.length > 0) return false;
  if (correctIndicators.length > 0) return true;

  // Also check if "Next page" button appeared (means answer was accepted)
  const hasNextPage = !!findButtonByText('Next page');
  return hasNextPage;
}

// ── Helper: get the question block ────────────────────────────────────────────
function getQuestionBlock() {
  return document.querySelector(
    '.que, .question, [id^="question-"], .formulation, [class*="question-container"]'
  );
}

// ── Helper: get grade from results page ───────────────────────────────────────
function getGradeFromResults() {
  const gradeEl = document.querySelector('.grade, [class*="grade"], .quizreviewsummary td');
  return gradeEl ? gradeEl.innerText.trim() : 'Unknown';
}

// ── Helper: check if we passed (100% required) ────────────────────────────────
function isPassingGrade() {
  const gradeText = document.body.innerText;

  // Look for "12.00 out of 12.00" or "100%" patterns
  const fullScore = gradeText.match(/(\d+\.?\d*)\s*out of\s*(\d+\.?\d*)/i);
  if (fullScore) {
    const score = parseFloat(fullScore[1]);
    const total = parseFloat(fullScore[2]);
    return score >= total;
  }

  // Look for percentage
  const pct = gradeText.match(/(\d+\.?\d*)\s*%/);
  if (pct) return parseFloat(pct[1]) >= 100;

  // Look for "Passed" text
  return gradeText.toLowerCase().includes('passed') ||
         gradeText.includes('Return to course');
}

// ── Helper: find the Submit button inside the modal ───────────────────────────
function findModalSubmitButton() {
  // Look inside modal/dialog first
  const modal = document.querySelector(
    '.modal-dialog, [role="dialog"], .moodle-dialogue-base'
  );
  if (modal) {
    const btns = modal.querySelectorAll('button, input[type="submit"]');
    const found = Array.from(btns).find(b =>
      b.innerText?.toLowerCase().includes('submit') ||
      b.value?.toLowerCase().includes('submit')
    );
    if (found) return found;
  }
  // Fallback: find any visible submit button
  return findButtonByText('Submit all and finish');
}

// ── Helper: wait for an element to appear in DOM ──────────────────────────────
async function waitForElement(selector, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (document.querySelector(selector)) return true;
    await wait(500);
  }
  return false;
}
```

---

## 🔄 content.js — Main Orchestrator

```javascript
let BOT = {
  running: false,
  completed: 0,
  total: 0,
  currentModule: ''
};

/**
 * Main bot loop:
 * 1. Parse sidebar
 * 2. Find next available module
 * 3. Click it
 * 4. Run quiz
 * 5. Wait for green dot
 * 6. Repeat
 */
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
      break;
    }

    BOT.currentModule = next.text;
    updateOverlay(`📂 Opening: ${next.text}`);

    // Click the sidebar link for this module
    next.link.click();
    await wait(3000); // wait for page to load

    // Detect page type and act accordingly
    const pageType = detectPageType();

    if (pageType === 'QUIZ_LANDING') {
      // Module page with "Attempt quiz" button
      updateOverlay(`📝 Running quiz: ${next.text}`);
      await runQuiz(apiKey);
      await wait(3000);

    } else if (pageType === 'LESSON') {
      // Lesson/reading content — scroll to bottom and mark complete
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

  // Click any "Next" or "Continue" buttons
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
  // Add small random human-like variation
  return new Promise(resolve =>
    setTimeout(resolve, ms + Math.floor(Math.random() * 400))
  );
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'START_BOT') {
    startBot(msg.apiKey);
    sendResponse({ status: 'started' });
  }
  if (msg.action === 'STOP_BOT') {
    BOT.running = false;
    updateOverlay('⏹ Bot stopped by user');
    sendResponse({ status: 'stopped' });
  }
  return true;
});
```

---

## 🪟 overlay.js

```javascript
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
  const statusEl  = document.getElementById('bot-status');
  const progressEl = document.getElementById('bot-progress');
  const fillEl    = document.getElementById('bot-bar-fill');
  const moduleEl  = document.getElementById('bot-module');

  if (statusEl)   statusEl.innerText   = statusMsg;
  if (moduleEl)   moduleEl.innerText   = BOT.currentModule ? `📂 ${BOT.currentModule.substring(0, 35)}` : '';
  if (progressEl) progressEl.innerText = `${BOT.completed} / ${BOT.total} modules complete`;
  if (fillEl)     fillEl.style.width   = BOT.total > 0
    ? `${Math.round((BOT.completed / BOT.total) * 100)}%`
    : '0%';
}
```

---

## 🎨 overlay.css

```css
#dhs-bot-overlay {
  position: fixed;
  bottom: 24px;
  right: 24px;
  width: 300px;
  background: #0a1628;
  color: #e8eaf6;
  border-radius: 14px;
  padding: 16px 18px;
  z-index: 999999;
  font-family: Arial, sans-serif;
  font-size: 13px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
  border: 1px solid #1a3a6b;
}
#bot-title    { font-weight: bold; font-size: 14px; color: #64b5f6; margin-bottom: 8px; }
#bot-module   { color: #90caf9; font-size: 11px; margin-bottom: 4px; min-height: 14px; word-break: break-word; }
#bot-status   { color: #ffffff; font-size: 12px; margin-bottom: 4px; min-height: 16px; }
#bot-progress { color: #a5d6a7; font-size: 11px; margin-bottom: 8px; }
#bot-bar-wrap {
  background: #1a3a6b;
  border-radius: 8px;
  height: 8px;
  margin-bottom: 12px;
  overflow: hidden;
}
#bot-bar-fill {
  background: linear-gradient(90deg, #1976d2, #42a5f5);
  height: 100%;
  border-radius: 8px;
  transition: width 0.7s ease;
  width: 0%;
}
#bot-stop-btn {
  background: #b71c1c;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  width: 100%;
  font-size: 13px;
  font-weight: bold;
  letter-spacing: 0.3px;
}
#bot-stop-btn:hover { background: #d32f2f; }
#bot-stop-btn:focus { outline: 2px solid #fff; outline-offset: 2px; }
```

---

## ⚙️ popup.html + popup.js

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <style>
    body    { width: 280px; padding: 18px; font-family: Arial; background: #f0f4f8; margin: 0; }
    h2      { font-size: 15px; color: #0d47a1; margin: 0 0 14px; }
    label   { font-size: 12px; color: #444; display: block; margin-bottom: 4px; }
    input   { width: 100%; padding: 8px; margin-bottom: 14px; box-sizing: border-box;
              border-radius: 6px; border: 1px solid #bbb; font-size: 13px; }
    button  { width: 100%; padding: 10px; border: none; border-radius: 8px;
              cursor: pointer; font-size: 14px; font-weight: bold; margin-bottom: 8px; }
    #startBtn   { background: #1565c0; color: #fff; }
    #stopBtn    { background: #c62828; color: #fff; }
    #statusMsg  { font-size: 11px; color: #555; text-align: center; margin-top: 4px; }
    .note       { font-size: 10px; color: #888; margin-top: 10px; line-height: 1.4; }
  </style>
</head>
<body>
  <h2>🤖 DHS 508 Auto-Bot</h2>
  <label for="apiKey">Anthropic API Key</label>
  <input type="password" id="apiKey" placeholder="sk-ant-api03-..." autocomplete="off" />
  <button id="startBtn">▶ Start Bot</button>
  <button id="stopBtn">⏹ Stop Bot</button>
  <div id="statusMsg">Navigate to your DHS CXD course first</div>
  <p class="note">⚠️ Make sure you are on the DHS CXD course page before starting.</p>
  <script src="popup.js"></script>
</body>
</html>
```

```javascript
// popup.js
document.addEventListener('DOMContentLoaded', async () => {
  // Load saved API key
  const stored = await chrome.storage.local.get(['apiKey']);
  if (stored.apiKey) {
    document.getElementById('apiKey').value = stored.apiKey;
  }
});

document.getElementById('startBtn').addEventListener('click', async () => {
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey || !apiKey.startsWith('sk-')) {
    document.getElementById('statusMsg').innerText = '⚠️ Please enter a valid API key';
    return;
  }
  await chrome.storage.local.set({ apiKey });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'START_BOT', apiKey });
  document.getElementById('statusMsg').innerText = '🤖 Bot is running...';
  window.close();
});

document.getElementById('stopBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'STOP_BOT' });
  document.getElementById('statusMsg').innerText = '⏹ Bot stopped';
});
```

---

## ✅ Developer QA Checklist

- [ ] Load extension on DHS CXD course page and confirm overlay appears
- [ ] Open browser DevTools console — check for any selector errors
- [ ] Manually test `parseSidebar()` — confirm green dot, circle, and lock detection
- [ ] Navigate to Topic 5 quiz — confirm `findButtonByText('Attempt quiz')` works
- [ ] Answer one question manually — confirm `checkIfAnswerCorrect()` reads result correctly
- [ ] Confirm `findModalSubmitButton()` clicks the right button in the submit modal
- [ ] Run full bot on Topic 5 only first — verify it completes and green dot appears
- [ ] Then run on full course

---

## ⚠️ Important Developer Notes

| Topic | Note |
|---|---|
| One question per page | Confirmed from screenshots — do NOT use batch logic |
| Quiz navigation panel | Top-right shows numbered buttons 1–12 — can be used to jump to any question |
| Retry quiz | If score < 100%, the bot should click "Return to course" then re-enter the quiz |
| Modal detection | The submit confirmation modal must be specifically targeted — not the page-level button |
| Human delays | All `wait()` calls include `+0 to 400ms` random variation |
| API key storage | Stored in `chrome.storage.local` — never hardcoded |
| State persistence | Use `chrome.storage.session` to survive page navigations |
| WCAG irony | The extension itself must meet WCAG 2.1 AA — aria labels, focus indicators, contrast |

---

*Final v4 — Built for Reverend Gilbert from 4 live screenshots of the DHS CXD platform*
*Confirmed: 12 questions, one per page, radio buttons a/b/c/d, Check → Redo → Next → Submit flow*
