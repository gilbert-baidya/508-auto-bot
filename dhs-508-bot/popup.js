// popup.js — Extension Popup Controller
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
