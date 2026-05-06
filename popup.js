document.addEventListener('DOMContentLoaded', () => {
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const fileListContainer = document.getElementById('file-list');
  const fileCountText = document.getElementById('file-count');
  const storageUsedText = document.getElementById('storage-used');

  let storedFiles = [];

  chrome.storage.local.get(['dockerFiles'], (result) => {
    storedFiles = result.dockerFiles || [];
    renderFiles();
  });

  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });

  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) handleFiles(e.dataTransfer.files);
  });

  document.addEventListener('paste', (e) => {
    if (e.clipboardData.files.length > 0) handleFiles(e.clipboardData.files);
  });

  async function handleFiles(files) {
    const newFiles = Array.from(files);
    dropZone.querySelector('p').innerHTML = 'Loading...';
    
    for (let file of newFiles) {
      const base64 = await convertToBase64(file);
      const fileData = {
        id: Date.now().toString() + Math.random().toString(36).substring(2, 5),
        name: file.name,
        size: formatBytes(file.size),
        rawSize: file.size,
        type: file.type,
        data: base64
      };
      storedFiles.unshift(fileData);
    }
    
    dropZone.querySelector('p').innerHTML = 'Drag & Drop, Paste, or <span class="browse-text">Browse</span>';
    saveAndRender();
  }

  function convertToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  }

  function deleteFile(id) {
    storedFiles = storedFiles.filter(f => f.id !== id);
    saveAndRender();
  }

  function saveAndRender() {
    chrome.storage.local.set({ dockerFiles: storedFiles }, () => renderFiles());
  }

  function calculateTotalStorage() {
    let totalBytes = 0;
    storedFiles.forEach(file => {
      if (file.rawSize) totalBytes += file.rawSize;
      else if (file.data) totalBytes += Math.round(file.data.length * 0.75);
    });
    return formatBytes(totalBytes);
  }

  // --- NEW: Trigger the Magic Injector ---
  async function triggerInjection(file) {
    // Find the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;

    // Inject the content script into the page
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    }, () => {
      // Send the file data to the content script
      chrome.tabs.sendMessage(tab.id, {
        action: "START_INJECT",
        fileData: file.data,
        fileName: file.name,
        fileType: file.type
      });
      // Close the popup so the user can interact with the website
      window.close(); 
    });
  }

  function renderFiles() {
    fileListContainer.innerHTML = '';
    fileCountText.textContent = `${storedFiles.length} file${storedFiles.length === 1 ? '' : 's'}`;
    storageUsedText.textContent = calculateTotalStorage();

    if(storedFiles.length === 0) {
      fileListContainer.innerHTML = '<div class="empty-state">No files docked yet. Drag some in!</div>';
      return;
    }

    storedFiles.forEach(file => {
      const item = document.createElement('div');
      item.className = 'file-item';
      
      const isImage = file.type.startsWith('image/');
      const extension = file.name.split('.').pop().toUpperCase().substring(0,3);
      const previewHtml = isImage 
        ? `<img src="${file.data}" class="file-icon" alt="preview">`
        : `<div class="file-icon">${extension}</div>`;

      item.innerHTML = `
        ${previewHtml}
        <div class="file-info">
          <div class="file-name" title="${file.name}">${file.name}</div>
          <div class="file-size">${file.size}</div>
        </div>
        <div class="file-actions">
          <button class="action-btn inject-btn" title="Inject into webpage">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="22" y1="12" x2="18" y2="12"></line><line x1="6" y1="12" x2="2" y2="12"></line><line x1="12" y1="6" x2="12" y2="2"></line><line x1="12" y1="22" x2="12" y2="18"></line></svg>
          </button>
          <button class="action-btn delete" title="Delete">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      `;

      item.querySelector('.inject-btn').addEventListener('click', () => triggerInjection(file));
      item.querySelector('.delete').addEventListener('click', () => deleteFile(file.id));
      fileListContainer.appendChild(item);
    });
  }

  function formatBytes(bytes, decimals = 1) {
    if (!+bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
  }
});