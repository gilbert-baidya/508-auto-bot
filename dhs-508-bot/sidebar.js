/**
 * sidebar.js — Sidebar Module State Parser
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
  return modules.find(m => m.state === 'AVAILABLE');
}

function countCompleted(modules) {
  return modules.filter(m => m.state === 'COMPLETE').length;
}
