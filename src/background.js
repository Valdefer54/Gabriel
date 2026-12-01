chrome.action.onClicked.addListener(tab => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
  chrome.runtime.sendMessage({ type: 'read-tab', tabId: tab.id }).catch(() => {});
});
