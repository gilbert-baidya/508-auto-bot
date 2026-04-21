/**
 * background.js — Service Worker
 * Keeps the extension alive during long quiz sessions
 * and handles tab navigation events.
 */

// Keep service worker alive
chrome.alarms.create('keepAlive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    // No-op — prevents service worker termination
  }
});

chrome.runtime.onInstalled.addListener(() => {
  console.log('[DHS 508 Bot] Extension installed/updated — v4.0.0');
});

// Log target site navigations (content scripts auto-resume via loadState)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    const isTarget =
      tab.url.includes('.dhs.gov') ||
      tab.url.includes('.section508.gov') ||
      tab.url.includes('.train.gov');
    if (isTarget) {
      console.log('[DHS 508 Bot] Target page loaded:', tab.url);
    }
  }
});
