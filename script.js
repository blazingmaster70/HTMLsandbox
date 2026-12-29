const defaultProjectFiles = {
    "index.html": `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>My Website</title>
</head>
<body>
</body>
</html>
`,
    "style.css": "",
    "script.js": ""
};

const defaultFileNames = new Set(Object.keys(defaultProjectFiles));
const projectFiles = { ...defaultProjectFiles };
const editor = document.querySelector("#code-editor");
const codeHighlight = document.querySelector("#code-highlight");
const fileList = document.querySelector("#file-list");
const activeFileLabel = document.querySelector("#active-file-label");
const preview = document.querySelector("#website-preview");
const addFileButton = document.querySelector("#add-file-button");
const addFileMenu = document.querySelector("#add-file-menu");
const voidHtmlElements = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr"
]);
let activeFile = "index.html";
let previewHtmlFile = "index.html";

function isHtmlFile(fileName) {
    return fileName.toLowerCase().endsWith(".html");
}

function isCssFile(fileName) {
    return fileName.toLowerCase().endsWith(".css");
}

function isJsFile(fileName) {
    return fileName.toLowerCase().endsWith(".js");
}

function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function highlightHtmlTag(tag) {
    const parts = tag.match(/^<(\/?)([A-Za-z][\w:-]*)([\s\S]*?)(\/?)>$/);
    if (!parts) {
        return `<span class="syntax-tag-name">${escapeHtml(tag)}</span>`;
    }

    let highlighted = `<span class="syntax-bracket">&lt;${parts[1]}</span><span class="syntax-tag-name">${escapeHtml(parts[2])}</span>`;
    const attributes = parts[3];
    const attributePattern = /([^\s=/>]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)?/g;
    let previousIndex = 0;
    let attribute;

    while ((attribute = attributePattern.exec(attributes)) !== null) {
        highlighted += escapeHtml(attributes.slice(previousIndex, attribute.index));
        highlighted += `<span class="syntax-attribute">${escapeHtml(attribute[1])}</span>`;
        highlighted += escapeHtml(attribute[2] || "");

        if (attribute[3]) {
            highlighted += `<span class="syntax-string">${escapeHtml(attribute[3])}</span>`;
        }

        previousIndex = attributePattern.lastIndex;
    }

    highlighted += escapeHtml(attributes.slice(previousIndex));
    highlighted += `<span class="syntax-bracket">${parts[4]}&gt;</span>`;
    return highlighted;
}

function updateCodeHighlight() {
    const lineCommentPattern = isJsFile(activeFile) ? /\/\/[^\r\n]*/ : /(?!)/;
    const tagPattern = isHtmlFile(activeFile)
        ? /<\/?[A-Za-z][^>]*>|<!doctype[^>]*>/i
        : /(?!)/;
    const propertyPattern = isCssFile(activeFile)
        ? /[A-Za-z_-][\w-]*(?=\s*:)/
        : /(?!)/;
    const keywordPattern = isJsFile(activeFile)
        ? /\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|this|try|catch|finally|throw|async|await|import|export|from|true|false|null|undefined|of|in)\b/
        : /(?!)/;
    const tokenPattern = new RegExp([
        /<!--[\s\S]*?-->/.source,
        /\/\*[\s\S]*?\*\//.source,
        lineCommentPattern.source,
        /"(?:\\.|[^"\\])*"/.source,
        /'(?:\\.|[^'\\])*'/.source,
        /`(?:\\.|[^`\\])*`/.source,
        tagPattern.source,
        propertyPattern.source,
        keywordPattern.source,
        /#[\da-fA-F]{3,8}\b/.source,
        /\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw)?\b/.source
    ].join("|"), "gi");

    const source = editor.value;
    let highlighted = "";
    let previousIndex = 0;
    let match;

    while ((match = tokenPattern.exec(source)) !== null) {
        const token = match[0];
        let className = "";

        if (/^(<!--|\/\*|\/\/)/.test(token)) {
            className = "syntax-comment";
        } else if (isHtmlFile(activeFile) && token.startsWith("<")) {
            highlighted += escapeHtml(source.slice(previousIndex, match.index));
            highlighted += highlightHtmlTag(token);
            previousIndex = tokenPattern.lastIndex;
            continue;
        } else if (/^["'`]/.test(token)) {
            className = "syntax-string";
        } else if (isCssFile(activeFile) && propertyPattern.test(source.slice(match.index))) {
            className = "syntax-property";
        } else if (isJsFile(activeFile) && keywordPattern.test(token)) {
            className = "syntax-keyword";
        } else if (/^#[\da-f]{3,8}$/i.test(token)) {
            className = "syntax-color";
        } else if (/^\d/.test(token)) {
            className = "syntax-number";
        }

        highlighted += escapeHtml(source.slice(previousIndex, match.index));
        highlighted += className
            ? `<span class="${className}">${escapeHtml(token)}</span>`
            : escapeHtml(token);
        previousIndex = tokenPattern.lastIndex;
    }

    codeHighlight.innerHTML = highlighted + escapeHtml(source.slice(previousIndex));
    syncCodeHighlight();
}

function syncCodeHighlight() {
    codeHighlight.style.transform = `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
}

function addStyles(documentText, styles) {
    const css = styles.filter((style) => style.trim()).join("\n");
    if (!css) {
        return documentText;
    }

    const styleTag = `<style>\n${css}\n</style>`;
    const headClose = /<\/head\s*>/i;
    const headOpen = /<head(?:\s[^>]*)?>/i;
    const doctype = /<!doctype[^>]*>/i;

    if (headClose.test(documentText)) {
        return documentText.replace(headClose, () => `${styleTag}\n</head>`);
    }

    if (headOpen.test(documentText)) {
        return documentText.replace(headOpen, (match) => `${match}\n${styleTag}`);
    }

    if (doctype.test(documentText)) {
        return documentText.replace(doctype, (match) => `${match}\n<head>\n${styleTag}\n</head>`);
    }

    return `<head>\n${styleTag}\n</head>\n${documentText}`;
}

function addScripts(documentText, scripts) {
    const scriptTags = scripts
        .filter((script) => script.trim())
        .map((script) => `<script>\n${script.replace(/<\/script/gi, "<\\/script")}\n</script>`)
        .join("\n");

    if (!scriptTags) {
        return documentText;
    }

    const bodyClose = /<\/body\s*>/i;
    const htmlClose = /<\/html\s*>/i;

    if (bodyClose.test(documentText)) {
        return documentText.replace(bodyClose, () => `${scriptTags}\n</body>`);
    }

    if (htmlClose.test(documentText)) {
        return documentText.replace(htmlClose, () => `${scriptTags}\n</html>`);
    }

    return `${documentText}\n${scriptTags}`;
}

function updatePreview() {
    const html = projectFiles[previewHtmlFile];
    const styles = Object.keys(projectFiles)
        .filter(isCssFile)
        .map((fileName) => projectFiles[fileName]);
    const scripts = Object.keys(projectFiles)
        .filter(isJsFile)
        .map((fileName) => projectFiles[fileName]);

    preview.srcdoc = addScripts(addStyles(html, styles), scripts);
}

function createActionButton(action, fileName) {
    const button = document.createElement("button");
    const label = action === "rename" ? "Rename" : "Delete";

    button.type = "button";
    button.className = "file-action";
    button.dataset.fileAction = action;
    button.dataset.file = fileName;
    button.setAttribute("aria-label", `${label} ${fileName}`);
    button.title = `${label} ${fileName}`;
    button.innerHTML = action === "rename"
        ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg>'
        : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="m19 6-1 14H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>';
    return button;
}

function renderFileList() {
    fileList.replaceChildren();

    Object.keys(projectFiles).forEach((fileName, index) => {
        const row = document.createElement("div");
        const tab = document.createElement("button");

        row.className = "file-row";
        row.setAttribute("role", "presentation");

        tab.type = "button";
        tab.id = `file-tab-${index}`;
        tab.className = "file-tab";
        tab.dataset.fileTab = fileName;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-controls", "code-editor");
        tab.textContent = fileName;
        row.append(tab);

        if (!defaultFileNames.has(fileName)) {
            const actions = document.createElement("div");
            actions.className = "file-actions";
            row.classList.add("has-actions");
            actions.append(createActionButton("rename", fileName));
            actions.append(createActionButton("delete", fileName));
            row.append(actions);
        }

        fileList.append(row);
    });
}

function displayFile(fileName) {
    activeFile = fileName;
    editor.value = projectFiles[activeFile];
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    activeFileLabel.textContent = activeFile;
    updateCodeHighlight();

    const tabs = Array.from(fileList.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab) => {
        const isSelected = tab.dataset.fileTab === activeFile;
        tab.classList.toggle("is-active", isSelected);
        tab.setAttribute("aria-selected", String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
        tab.parentElement.classList.toggle("is-active", isSelected);
    });

    const selectedTab = tabs.find((tab) => tab.dataset.fileTab === activeFile);
    editor.setAttribute("aria-labelledby", selectedTab.id);

    if (isHtmlFile(fileName)) {
        previewHtmlFile = fileName;
    }
}

function selectFile(fileName) {
    projectFiles[activeFile] = editor.value;
    displayFile(fileName);

    if (isHtmlFile(fileName)) {
        updatePreview();
    }
}

function setAddFileMenuOpen(isOpen) {
    addFileMenu.hidden = !isOpen;
    addFileButton.setAttribute("aria-expanded", String(isOpen));
}

function createNewFileName(extension) {
    let suffix = 1;
    let fileName = `new-file.${extension}`;
    const existingNames = Object.keys(projectFiles).map((name) => name.toLowerCase());

    while (existingNames.includes(fileName.toLowerCase())) {
        suffix += 1;
        fileName = `new-file-${suffix}.${extension}`;
    }

    return fileName;
}

function addProjectFile(extension) {
    if (!["html", "css", "js"].includes(extension)) {
        return;
    }

    const fileName = createNewFileName(extension);
    projectFiles[fileName] = "";
    setAddFileMenuOpen(false);
    renderFileList();
    displayFile(fileName);
    updatePreview();
}

function renameProjectFile(oldName) {
    if (defaultFileNames.has(oldName)) {
        return;
    }

    const requestedName = window.prompt("Enter a new file name:", oldName);
    if (requestedName === null) {
        return;
    }

    let newName = requestedName.trim();
    const extension = oldName.slice(oldName.lastIndexOf("."));

    if (newName && !newName.includes(".")) {
        newName += extension;
    }

    const invalidName = !newName
        || /[\\/]/.test(newName)
        || !/\.(html|css|js)$/i.test(newName);
    const nameExists = Object.keys(projectFiles).some(
        (fileName) => fileName !== oldName && fileName.toLowerCase() === newName.toLowerCase()
    );

    if (invalidName || nameExists) {
        window.alert("Choose a unique file name ending in .html, .css, or .js.");
        return;
    }

    if (newName === oldName) {
        return;
    }

    projectFiles[newName] = projectFiles[oldName];
    delete projectFiles[oldName];

    if (previewHtmlFile === oldName) {
        previewHtmlFile = isHtmlFile(newName) ? newName : "index.html";
    }

    if (activeFile === oldName) {
        activeFile = newName;
    }

    renderFileList();
    displayFile(activeFile);
    updatePreview();
}

function deleteProjectFile(fileName) {
    if (defaultFileNames.has(fileName) || !window.confirm(`Delete ${fileName}?`)) {
        return;
    }

    delete projectFiles[fileName];

    if (previewHtmlFile === fileName) {
        previewHtmlFile = "index.html";
    }

    if (activeFile === fileName) {
        activeFile = previewHtmlFile;
    }

    renderFileList();
    displayFile(activeFile);
    updatePreview();
}

function resetProject() {
    Object.keys(projectFiles).forEach((fileName) => {
        if (!defaultFileNames.has(fileName)) {
            delete projectFiles[fileName];
        }
    });
    Object.assign(projectFiles, defaultProjectFiles);
    previewHtmlFile = "index.html";
    setAddFileMenuOpen(false);
    renderFileList();
    displayFile("index.html");
    updatePreview();
}

fileList.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) {
        return;
    }

    if (button.dataset.fileTab) {
        selectFile(button.dataset.fileTab);
    } else if (button.dataset.fileAction === "rename") {
        renameProjectFile(button.dataset.file);
    } else if (button.dataset.fileAction === "delete") {
        deleteProjectFile(button.dataset.file);
    }
});

fileList.addEventListener("keydown", (event) => {
    const tabs = Array.from(fileList.querySelectorAll('[role="tab"]'));
    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex === -1) {
        return;
    }

    let nextIndex = currentIndex;

    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
        nextIndex = 0;
    } else if (event.key === "End") {
        nextIndex = tabs.length - 1;
    } else {
        return;
    }

    event.preventDefault();
    tabs[nextIndex].focus();
    selectFile(tabs[nextIndex].dataset.fileTab);
});

document.querySelector("#add-file-button").addEventListener("click", () => {
    setAddFileMenuOpen(addFileMenu.hidden);
});

addFileMenu.addEventListener("click", (event) => {
    const button = event.target.closest("[data-add-type]");
    if (button) {
        addProjectFile(button.dataset.addType);
    }
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".add-file-control")) {
        setAddFileMenuOpen(false);
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !addFileMenu.hidden) {
        setAddFileMenuOpen(false);
        addFileButton.focus();
    }
});

editor.addEventListener("input", () => {
    projectFiles[activeFile] = editor.value;
    updateCodeHighlight();
    updatePreview();
});

editor.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
        event.preventDefault();
        editor.setRangeText("    ", editor.selectionStart, editor.selectionEnd, "end");
        editor.dispatchEvent(new Event("input", { bubbles: true }));
        return;
    }

    if (event.key !== "Enter") {
        return;
    }

    event.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const value = editor.value;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const linePrefix = value.slice(lineStart, start);
    const baseIndent = linePrefix.match(/^[\t ]*/)[0];
    const indentUnit = isHtmlFile(activeFile) ? "  " : "    ";
    const nextText = value.slice(end);
    const opensCodeBlock = /(?:\{|\[|\()\s*$/.test(linePrefix);
    const htmlTag = isHtmlFile(activeFile)
        ? linePrefix.match(/<([a-z][\w:-]*)\b[^<>]*>\s*$/i)
        : null;
    const opensHtmlBlock = htmlTag
        && !voidHtmlElements.has(htmlTag[1].toLowerCase())
        && !/\/\s*>$/.test(htmlTag[0]);
    const opensBlock = opensCodeBlock || opensHtmlBlock;
    const closingAhead = /^[ \t]*(?:[}\])]|<\/[a-z][^>]*>)/i.test(nextText);
    const closingOnNextLine = /^[ \t]*\r?\n[ \t]*(?:[}\])]|<\/[a-z][^>]*>)/i.test(nextText);
    const outdentBeforeCloser = /^[\t ]*$/.test(linePrefix) && (closingAhead || closingOnNextLine);
    let indentation = baseIndent;
    let insertion;

    if (opensBlock) {
        insertion = `\n${baseIndent}${indentUnit}`;

        if (closingAhead && !closingOnNextLine) {
            insertion += `\n${baseIndent}`;
        }
    } else {
        if (outdentBeforeCloser) {
            indentation = indentation.endsWith("\t")
                ? indentation.slice(0, -1)
                : indentation.endsWith(indentUnit)
                    ? indentation.slice(0, -indentUnit.length)
                    : indentation.replace(/ {1,4}$/, "");
        }

        insertion = `\n${indentation}`;
    }

    const caretPosition = start + (opensBlock ? `\n${baseIndent}${indentUnit}`.length : insertion.length);
    editor.setRangeText(insertion, start, end, "end");
    editor.setSelectionRange(caretPosition, caretPosition);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
});

editor.addEventListener("scroll", syncCodeHighlight);

document.querySelector("#start-fresh").addEventListener("click", () => {
    const shouldReset = window.confirm(
        "Warning\n\nAre you sure you want to reset? All unsaved changes may be lost."
    );

    if (shouldReset) {
        resetProject();
    }
});

renderFileList();
displayFile(activeFile);
updatePreview();
