// Listen for the signal from the popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "START_INJECT") {
        enableTargetMode(request.fileData, request.fileName, request.fileType);
    }
});

function enableTargetMode(base64Data, fileName, fileType) {
    // 1. Crosshair UI
    const style = document.createElement('style');
    style.id = 'docker-target-style';
    style.textContent = `
        * { cursor: crosshair !important; }
        body::after {
            content: "Click on the 'Browse files' button or drop zone";
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: #6366f1;
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-family: sans-serif;
            font-size: 14px;
            z-index: 999999;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            pointer-events: none;
        }
    `;
    document.head.appendChild(style);

    const clickHandler = async (e) => {
        // Stop the website's normal click actions (like opening a file browser)
        e.preventDefault();
        e.stopPropagation();

        document.head.removeChild(style);
        document.removeEventListener('click', clickHandler, true);

        try {
            // Rebuild the file
            const res = await fetch(base64Data);
            const blob = await res.blob();
            const file = new File([blob], fileName, { type: fileType });

            const dt = new DataTransfer();
            dt.items.add(file);
            const target = e.target;
            
            // --- STRATEGY 1: The Hidden Input Hunter (Best for PDF sites) ---
            let fileInput = null;
            
            if (target.tagName.toLowerCase() === 'input' && target.type === 'file') {
                fileInput = target;
            } else if (target.tagName.toLowerCase() === 'label' && target.getAttribute('for')) {
                fileInput = document.getElementById(target.getAttribute('for'));
            } else {
                // Search upwards through the HTML to find the wrapper containing the input
                let current = target;
                while (current && current !== document.body) {
                    const input = current.querySelector('input[type="file"]');
                    if (input) {
                        fileInput = input;
                        break;
                    }
                    current = current.parentElement;
                }
                
                // Last Resort: If no local input is found, aggressively grab the first file input on the entire page
                if (!fileInput) {
                    const allInputs = document.querySelectorAll('input[type="file"]');
                    if (allInputs.length > 0) {
                        fileInput = allInputs[0];
                    }
                }
            }

            // If we captured an input, forcefully push the file into it
            if (fileInput) {
                fileInput.files = dt.files;
                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
            }

            // --- STRATEGY 2: The Ghost Drop (Fallback for React/Vue sites) ---
            const dropEventConfig = {
                bubbles: true,
                cancelable: true,
                dataTransfer: dt,
                clientX: e.clientX,
                clientY: e.clientY
            };

            target.dispatchEvent(new DragEvent('dragenter', dropEventConfig));
            target.dispatchEvent(new DragEvent('dragover', dropEventConfig));
            target.dispatchEvent(new DragEvent('drop', dropEventConfig));

        } catch (err) {
            console.error("Docker Injection Failed:", err);
            alert("Injection failed. Try clicking directly on the 'Browse' or 'Upload' button text.");
        }
    };

    // 'true' ensures we capture the click before the website's code sees it
    document.addEventListener('click', clickHandler, true);
}