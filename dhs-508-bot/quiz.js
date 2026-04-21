/**
 * quiz.js — One Question Per Page Engine
 *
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

    // Navigate back to course to retry
    const returnBtn = findButtonByText('Return to course') ||
                      findLinkByText('Return to course') ||
                      findLinkByText('Finish review');
    if (returnBtn) {
      returnBtn.click();
      await wait(3000);
    }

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

  // "Redo question" button presence means wrong
  const hasRedoBtn = !!findButtonByText('Redo question');

  if (hasRedoBtn) return false;
  if (wrongIndicators.length > 0) return false;
  if (correctIndicators.length > 0) return true;

  // "Next page" button appeared means answer was accepted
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

  // Look for "12.00 out of 12.00" pattern
  const fullScore = gradeText.match(/(\d+\.?\d*)\s*out of\s*(\d+\.?\d*)/i);
  if (fullScore) {
    const score = parseFloat(fullScore[1]);
    const total = parseFloat(fullScore[2]);
    return score >= total;
  }

  // Look for percentage
  const pct = gradeText.match(/(\d+\.?\d*)\s*%/);
  if (pct) return parseFloat(pct[1]) >= 100;

  return false;
}

// ── Helper: find the Submit button inside the modal ───────────────────────────
function findModalSubmitButton() {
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
