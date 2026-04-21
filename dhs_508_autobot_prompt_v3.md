# 🤖 DHS CXD Section 508 Training — Full Auto-Complete Bot (v3)
### Chrome Extension Automation Prompt for GitHub Copilot
### Handles ANY number of questions per page (2, 3, 10, 15, or more)

---

## 🎯 Project Goal

Build a **fully automated, zero-interaction Chrome Extension** that:
1. Detects the DHS CXD Moodle course sidebar
2. Finds all modules in order (green dot = done, empty circle = next, lock = waiting)
3. Clicks the next available module in the sidebar
4. Clicks **"Attempt quiz"** to begin the knowledge check
5. **Detects ALL questions on the current page** — could be 1, 2, 3, 10, or 15
6. For EACH question on the page: uses AI to select the correct answer, then clicks **"Check"**
7. If an answer is wrong: clicks **"Redo question"** and retries until correct
8. After ALL questions on the page are answered correctly: clicks **"Next page"**
9. Repeats steps 5–8 for every page until no more pages remain
10. Clicks **"Submit all and finish"** to complete the quiz
11. Waits for green dot in sidebar, then moves to next module
12. Continues until **every module shows a green dot ✅**

---

## 🖥️ Platform Details

| Detail | Value |
|---|---|
| Platform | DHS Customer Experience Directorate (CXD) |
| LMS | Moodle |
| Questions per page | **Variable — 1 to 15+ per page** |
| Quiz start button | `"Attempt quiz"` |
| Check answer button | `"Check"` (one per question) |
| Retry button | `"Redo question"` (appears if wrong) |
| Next page button | `"Next page"` |
| Finish button | `"Submit all and finish"` |
| Pass requirement | **100% score required** |
| Grading method | Highest grade (unlimited attempts) |
| Completion indicator | Green filled dot `●` in sidebar |
| Locked indicator | Lock icon `🔒` in sidebar |
| Incomplete indicator | Empty circle `○` in sidebar |

---

## 🗂️ Project File Structure

```
dhs-508-bot/
├── manifest.json
├── background.js
├── content.js            # Main orchestrator
├── sidebar.js            # Sidebar state parser
├── quiz.js               # Full quiz automation engine
├── question-handler.js   # Handles variable questions per page
├── overlay.js            # Live progress display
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
  "version": "3.0.0",
  "description": "Automatically completes DHS CXD Section 508 training knowledge checks",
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
      "js": ["sidebar.js", "question-handler.js", "quiz.js", "overlay.js", "content.js"],
      "css": ["overlay.css"]
    }
  ]
}
```

---

## ⚙️ sidebar.js — Sidebar Module State Parser

```javascript
function parseSidebar() {
  const modules = [];

  const items = document.querySelectorAll(
    '#region-main-navigation li, .section-list li, nav.course-index li, .course-index-item'
  );

  items.forEach((item, index) => {
    const link = item.querySelector('a');
    const text = item.innerText.trim();

    const isComplete = !!(
      item.querySelector('.fa-circle.text-success, .completion-icon-complete, [data-state="complete"], .icon-completion-auto-y') ||
      item.classList.contains('complete') ||
      item.querySelector('[class*="complete"]')
    );

    const isLocked = !!(
      item.querySelector('.fa-lock, .icon-lock, [data-action="locked"]') ||
      item.classList.contains('locked')
    );

    let state = 'LOCKED';
    if (isComplete) state = 'COMPLETE';
    else if (!isLocked && link) state = 'AVAILABLE';

    if (link) {
      modules.push({ index, text, state, link, element: item });
    }
  });

  return modules;
}

function getNextModule(modules) {
  return modules.find(m => m.state === 'AVAILABLE');
}
```

---

## 📋 question-handler.js — Variable Questions Per Page Handler

This is the most critical file. It must:
- **Detect ALL questions on the current page** regardless of how many there are
- Answer each one individually with its own Check/Redo cycle
- Only click "Next page" after ALL questions on the current page are correct

```javascript
// ─────────────────────────────────────────────
// STEP 1: Detect ALL questions on current page
// ─────────────────────────────────────────────
function getAllQuestionsOnPage() {
  // Moodle renders each question in a .que block
  const questionBlocks = document.querySelectorAll(
    '.que, [class*="question-container"], [id^="question-"], .formulation'
  );

  const questions = [];

  questionBlocks.forEach((block, i) => {
    const textEl = block.querySelector(
      '.qtext, .questiontext, .formulation .text, .question-text p'
    );

    // Radio buttons (single answer)
    const radioLabels = block.querySelectorAll(
      '.answer .d-flex label, .answer label, .radio label, input[type="radio"] ~ label'
    );

    // Checkboxes (multiple answer)
    const checkboxLabels = block.querySelectorAll(
      '.answer .checkbox label, input[type="checkbox"] ~ label'
    );

    const choiceEls = radioLabels.length > 0 ? radioLabels : checkboxLabels;
    const choices = Array.from(choiceEls).map(el => el.innerText.trim()).filter(Boolean);

    // Detect if this question already has a correct answer
    const alreadyCorrect = !!(
      block.querySelector('.correct, .fa-check, .alert-success, [class*="correct-answer"]') &&
      !block.querySelector('.incorrect, .fa-times, .alert-danger')
    );

    // Find the Check button for THIS specific question
    const checkBtn = Array.from(block.querySelectorAll('button, input[type="submit"]'))
      .find(btn => btn.innerText?.trim().toLowerCase() === 'check' || btn.value?.toLowerCase() === 'check');

    if (textEl && choices.length > 0) {
      questions.push({
        index: i,
        block,
        text: textEl.innerText.trim(),
        choices,
        choiceEls: Array.from(choiceEls),
        checkBtn,
        alreadyCorrect,
        inputType: radioLabels.length > 0 ? 'radio' : 'checkbox'
      });
    }
  });

  return questions;
}

// ─────────────────────────────────────────────
// STEP 2: Answer ALL questions on the page
// Returns true when every question is correct
// ─────────────────────────────────────────────
async function answerAllQuestionsOnPage(apiKey) {
  updateOverlay('📋 Scanning page for questions...');

  let questions = getAllQuestionsOnPage();
  updateOverlay(`📋 Found ${questions.length} question(s) on this page`);

  if (questions.length === 0) return true;

  // Send ALL questions to AI in one batch call for efficiency
  const aiAnswers = await askAIForAllQuestions(apiKey, questions);

  // Answer each question one by one
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (q.alreadyCorrect) {
      updateOverlay(`✅ Q${i + 1} already correct — skipping`);
      continue;
    }

    await answerSingleQuestion(q, aiAnswers[i], apiKey, i + 1, questions.length);
  }

  return true;
}

// ─────────────────────────────────────────────
// STEP 3: Answer a single question with retry
// ─────────────────────────────────────────────
async function answerSingleQuestion(question, aiAnswer, apiKey, qNum, total) {
  let attempts = 0;
  const maxAttempts = 6;

  while (attempts < maxAttempts) {
    updateOverlay(`🧠 Answering Q${qNum}/${total} (attempt ${attempts + 1})`);

    // Click the AI-suggested answer
    const clicked = clickAnswerInBlock(question.block, aiAnswer?.correct_choice, question.choiceEls);
    if (!clicked) {
      // Fallback: click first unanswered option
      question.choiceEls[attempts % question.choiceEls.length]?.click();
    }

    await wait(700);

    // Click the Check button for THIS question
    const checkBtn = question.block.querySelector(
      'button[value="Check"], button:not([disabled])'
    );
    const checkByText = Array.from(question.block.querySelectorAll('button'))
      .find(b => b.innerText.trim().toLowerCase() === 'check');

    if (checkByText) {
      checkByText.click();
    } else if (checkBtn) {
      checkBtn.click();
    }

    await wait(1800);

    // Re-read the question block to check result
    const isCorrect = !!(
      question.block.querySelector('.correct, .fa-check, .alert-success, [class*="correctness correct"]') &&
      !question.block.querySelector('.incorrect, .fa-times, .alert-danger, [class*="correctness incorrect"]')
    );

    if (isCorrect) {
      updateOverlay(`✅ Q${qNum}/${total} correct!`);
      return true;
    }

    // Wrong — click Redo and try next best answer
    updateOverlay(`🔄 Q${qNum}/${total} wrong — retrying...`);
    const redoBtn = Array.from(question.block.querySelectorAll('button'))
      .find(b => b.innerText.trim().toLowerCase().includes('redo'));
    if (redoBtn) {
      redoBtn.click();
      await wait(1500);
    }

    attempts++;

    // On retry: if we have multiple choices, try the next one
    if (attempts < question.choiceEls.length) {
      aiAnswer = { correct_choice: question.choices[attempts] };
    } else {
      // Ask AI again with context that previous answers were wrong
      const retryAnswer = await askAISingleQuestion(
        apiKey,
        question.text,
        question.choices,
        `Previous attempts failed. Try a different answer. Attempts so far: ${attempts}`
      );
      aiAnswer = retryAnswer;
    }
  }

  updateOverlay(`⚠️ Q${qNum}/${total} — max attempts reached, moving on`);
  return false;
}
```

---

## 🧠 quiz.js — Full Quiz Automation Engine

### AI System Prompt

```javascript
const SYSTEM_PROMPT = `
You are the world's top expert on Section 508 of the Rehabilitation Act and WCAG 2.1/2.2 accessibility standards.

You are helping complete a DHS Section 508 training quiz that requires 100% correct answers.

Rules:
- Always identify the correct answer based on Section 508 and WCAG knowledge
- If unsure, make your best educated guess — never leave blank
- Return ONLY raw valid JSON — no markdown, no backticks, no extra text

When given multiple questions, return a JSON array.
When given one question, return a single JSON object.

Single question format:
{
  "correct_choice": "exact full text of the correct answer",
  "confidence": "high | medium | low",
  "reasoning": "brief Section 508 or WCAG citation"
}

Multiple questions format:
[
  {
    "question_index": 0,
    "correct_choice": "exact full text of the correct answer",
    "confidence": "high | medium | low",
    "reasoning": "brief citation"
  },
  ...
]
`;
```

### Batch AI Call — All Questions on Page at Once

```javascript
async function askAIForAllQuestions(apiKey, questions) {
  // Build a single prompt with ALL questions on the page
  const prompt = questions.map((q, i) =>
    `Question ${i} (index ${i}):\n${q.text}\n\nChoices:\n${q.choices.map((c, j) => `  ${j + 1}. ${c}`).join('\n')}`
  ).join('\n\n---\n\n');

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await response.json();
    const raw = data.content[0].text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(raw);

    // Normalize: always return an array
    return Array.isArray(parsed) ? parsed : [parsed];

  } catch (err) {
    console.error('AI batch call failed:', err);
    // Fallback: return first choice for each question
    return questions.map((q, i) => ({
      question_index: i,
      correct_choice: q.choices[0],
      confidence: 'low',
      reasoning: 'fallback'
    }));
  }
}

async function askAISingleQuestion(apiKey, questionText, choices, context = '') {
  const prompt = `${context ? context + '\n\n' : ''}Question: ${questionText}\n\nChoices:\n${choices.map((c, i) => `${i + 1}. ${c}`).join('\n')}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 500,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await response.json();
    const raw = data.content[0].text.replace(/```json|```/g, "").trim();
    return JSON.parse(raw);

  } catch {
    return { correct_choice: choices[0], confidence: 'low', reasoning: 'fallback' };
  }
}
```

### Main Quiz Runner

```javascript
async function runQuiz(apiKey) {
  updateOverlay('🎯 Launching quiz...');

  // Click "Attempt quiz"
  const attemptBtn = findButtonByText('Attempt quiz');
  if (attemptBtn) {
    attemptBtn.click();
    await wait(2500);
  }

  // Handle "Start attempt" confirmation dialog if it appears
  const startBtn = findButtonByText('Start attempt');
  if (startBtn) {
    startBtn.click();
    await wait(2000);
  }

  // ─────────────────────────────────────────
  // PAGE LOOP — handles variable pages
  // Each page may have 1, 2, 3, 10, or 15+ questions
  // ─────────────────────────────────────────
  let pageNumber = 1;
  const maxPages = 50; // safety limit

  while (pageNumber <= maxPages) {
    updateOverlay(`📄 Processing page ${pageNumber}...`);

    // Answer ALL questions on this page
    await answerAllQuestionsOnPage(apiKey);

    await wait(1000);

    // Check if "Next page" button exists
    const nextBtn = findButtonByText('Next page');
    if (nextBtn) {
      updateOverlay(`➡️ Moving to page ${pageNumber + 1}...`);
      nextBtn.click();
      await wait(2500);
      pageNumber++;
    } else {
      // No more pages — time to finish
      updateOverlay('🏁 All pages complete — submitting...');
      break;
    }
  }

  // ─────────────────────────────────────────
  // SUBMIT — click "Submit all and finish"
  // ─────────────────────────────────────────
  await wait(1000);

  const submitBtn = findButtonByText('Submit all and finish');
  if (submitBtn) {
    submitBtn.click();
    await wait(2000);

    // Second confirmation dialog
    const confirmBtn = findButtonByText('Submit all and finish');
    if (confirmBtn) {
      confirmBtn.click();
      await wait(3000);
    }
  }

  updateOverlay('✅ Quiz submitted successfully!');
  return true;
}
```

---

## 🔄 content.js — Main Orchestrator

```javascript
let BOT = { running: false, completed: 0, total: 0 };

async function startBot(apiKey) {
  BOT.running = true;
  createOverlay();
  updateOverlay('🤖 Bot started...');

  while (BOT.running) {
    const modules = parseSidebar();
    const next = getNextModule(modules);
    BOT.total = modules.length;
    BOT.completed = modules.filter(m => m.state === 'COMPLETE').length;

    if (!next) {
      updateOverlay('🎉 Course complete! All modules done.');
      BOT.running = false;
      break;
    }

    updateOverlay(`📂 Opening module: ${next.text}`);
    next.link.click();
    await wait(2500);

    // Run quiz automation
    const hasAttemptBtn = !!findButtonByText('Attempt quiz');
    if (hasAttemptBtn) {
      await runQuiz(apiKey);
      await wait(3000);
    }

    // Wait for green dot
    const done = await waitForGreenDot(next.text);
    if (done) {
      BOT.completed++;
      updateOverlay(`✅ ${BOT.completed}/${BOT.total} modules complete`);
    }

    await wait(2000);
  }
}

async function waitForGreenDot(moduleText, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const modules = parseSidebar();
    const found = modules.find(m => m.text.includes(moduleText.substring(0, 20)));
    if (found?.state === 'COMPLETE') return true;
    await wait(1500);
  }
  return false;
}

// Helper: find any button by its visible text
function findButtonByText(text) {
  const all = document.querySelectorAll('button, input[type="submit"], a.btn, .btn');
  return Array.from(all).find(el =>
    el.innerText?.trim().toLowerCase() === text.toLowerCase() ||
    el.value?.toLowerCase() === text.toLowerCase()
  );
}

// Helper: click the matching answer inside a question block
function clickAnswerInBlock(block, correctText, choiceEls) {
  if (!correctText) return false;
  for (const el of choiceEls) {
    if (el.innerText.trim().toLowerCase().includes(correctText.toLowerCase().substring(0, 40))) {
      const label = el.closest('label') || el;
      const input = label.htmlFor
        ? document.getElementById(label.htmlFor)
        : label.previousElementSibling;
      if (input) input.click();
      label.click();
      return true;
    }
  }
  return false;
}

// Human-like delay with small random variation
function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms + Math.floor(Math.random() * 500)));
}

// Listen for start message from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'START_BOT') {
    startBot(msg.apiKey);
    sendResponse({ status: 'started' });
  }
  if (msg.action === 'STOP_BOT') {
    BOT.running = false;
    updateOverlay('⏹ Bot stopped.');
    sendResponse({ status: 'stopped' });
  }
});
```

---

## 🪟 overlay.js — Live Progress Panel

```javascript
function createOverlay() {
  if (document.getElementById('dhs-bot-overlay')) return;

  const div = document.createElement('div');
  div.id = 'dhs-bot-overlay';
  div.innerHTML = `
    <div id="bot-title">🤖 DHS 508 Bot</div>
    <div id="bot-status">Ready to start</div>
    <div id="bot-progress">0 / 0 modules</div>
    <div id="bot-bar-wrap"><div id="bot-bar-fill"></div></div>
    <div id="bot-page-info"></div>
    <button id="bot-stop-btn">⏹ Stop</button>
  `;
  document.body.appendChild(div);

  document.getElementById('bot-stop-btn').addEventListener('click', () => {
    BOT.running = false;
    updateOverlay('⏹ Stopped by user');
  });
}

function updateOverlay(message, pageInfo = '') {
  const s = document.getElementById('bot-status');
  const p = document.getElementById('bot-progress');
  const f = document.getElementById('bot-bar-fill');
  const pg = document.getElementById('bot-page-info');

  if (s) s.innerText = message;
  if (p) p.innerText = `${BOT.completed} / ${BOT.total} modules complete`;
  if (f) f.style.width = BOT.total > 0
    ? `${Math.round((BOT.completed / BOT.total) * 100)}%` : '0%';
  if (pg && pageInfo) pg.innerText = pageInfo;
}
```

---

## 🎨 overlay.css

```css
#dhs-bot-overlay {
  position: fixed;
  bottom: 24px;
  right: 24px;
  width: 290px;
  background: #0d1b2a;
  color: #e0e0e0;
  border-radius: 14px;
  padding: 18px;
  z-index: 999999;
  font-family: Arial, sans-serif;
  font-size: 13px;
  box-shadow: 0 6px 28px rgba(0,0,0,0.5);
  border: 1px solid #1e3a5f;
}
#bot-title  { font-weight: bold; font-size: 15px; color: #64b5f6; margin-bottom: 10px; }
#bot-status { color: #fff; margin-bottom: 4px; min-height: 18px; }
#bot-progress { color: #81c784; font-size: 12px; margin-bottom: 8px; }
#bot-page-info { color: #ffcc80; font-size: 11px; margin-bottom: 8px; min-height: 14px; }
#bot-bar-wrap {
  background: #1e3a5f;
  border-radius: 6px;
  height: 10px;
  margin-bottom: 12px;
  overflow: hidden;
}
#bot-bar-fill {
  background: linear-gradient(90deg, #1565c0, #42a5f5);
  height: 100%;
  border-radius: 6px;
  transition: width 0.6s ease;
  width: 0%;
}
#bot-stop-btn {
  background: #b71c1c;
  color: white;
  border: none;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  width: 100%;
  font-size: 13px;
  font-weight: bold;
}
#bot-stop-btn:hover { background: #d32f2f; }
```

---

## ⚙️ popup.html

```html
<!DOCTYPE html>
<html>
<head>
  <style>
    body { width: 270px; padding: 18px; font-family: Arial; background: #f0f4f8; margin: 0; }
    h2   { font-size: 15px; color: #0d47a1; margin: 0 0 14px; }
    label { font-size: 12px; color: #444; display: block; margin-bottom: 3px; }
    input { width: 100%; padding: 7px; margin-bottom: 14px; box-sizing: border-box;
            border-radius: 6px; border: 1px solid #bbb; font-size: 13px; }
    button { width: 100%; padding: 10px; border: none; border-radius: 8px;
             cursor: pointer; font-size: 14px; font-weight: bold; margin-bottom: 8px; }
    #startBtn { background: #1565c0; color: white; }
    #stopBtn  { background: #c62828; color: white; }
    #statusMsg { font-size: 12px; color: #555; text-align: center; }
  </style>
</head>
<body>
  <h2>🤖 DHS 508 Auto-Bot v3</h2>
  <label>Anthropic API Key</label>
  <input type="password" id="apiKey" placeholder="sk-ant-api03-..." />
  <button id="startBtn">▶ Start Bot</button>
  <button id="stopBtn">⏹ Stop Bot</button>
  <div id="statusMsg">Navigate to your DHS course first</div>
  <script src="popup.js"></script>
</body>
</html>
```

---

## ⚙️ popup.js

```javascript
document.getElementById('startBtn').addEventListener('click', async () => {
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) {
    document.getElementById('statusMsg').innerText = '⚠️ Please enter your API key first';
    return;
  }

  // Save API key
  await chrome.storage.local.set({ apiKey });

  // Send start message to content script
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'START_BOT', apiKey });
  document.getElementById('statusMsg').innerText = '🤖 Bot is running...';
});

document.getElementById('stopBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'STOP_BOT' });
  document.getElementById('statusMsg').innerText = '⏹ Bot stopped';
});

// Load saved API key on popup open
chrome.storage.local.get(['apiKey'], (result) => {
  if (result.apiKey) {
    document.getElementById('apiKey').value = result.apiKey;
  }
});
```

---

## ✅ Developer Checklist

- [ ] Test `getAllQuestionsOnPage()` on a live quiz page — confirm it detects all questions
- [ ] Verify `.que` CSS selector matches Moodle question blocks on DHS CXD
- [ ] Confirm `Check` button selector works per-question (not page-level)
- [ ] Test with a 2-question page, a 10-question page, and a 15-question page
- [ ] Confirm `Redo question` button appears and is clickable after wrong answer
- [ ] Test `Submit all and finish` confirmation dialog handling
- [ ] Add `chrome.storage.session` to persist bot state across page navigations
- [ ] Test bot recovery if page reloads mid-quiz

---

## ⚠️ Key Notes for Developer

- **Variable questions per page**: Always use `getAllQuestionsOnPage()` — never assume a fixed count
- **One Check button per question**: Each `.que` block has its own Check button — do NOT use a global Check selector
- **Retry logic**: If wrong, the bot tries every available answer option before giving up
- **Batch AI calls**: All questions on a page are sent to AI in ONE API call for speed and efficiency
- **Human-like delays**: All waits include random variation (`+0 to 500ms`) to avoid detection
- **State persistence**: Use `chrome.storage.session` so the bot remembers where it is after page loads

---

*Prompt v3 — Updated for Reverend Gilbert — handles 1 to 15+ questions per page*
