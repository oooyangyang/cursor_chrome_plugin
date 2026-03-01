// contentScript.js
// 注入到网页中的脚本，负责：
// 1. 在用户选中文本时展示悬浮工具条（解释 / 翻译 / 朗读 / 润色）。
// 2. 将解释 / 翻译 / 润色请求发送给 background，再显示结果面板。
// 3. 使用浏览器内置朗读能力朗读选中文本。
// 4. 在可编辑区域中执行“一键替换原文”功能。

// 悬浮工具条和结果面板的根容器
let toolbarContainer = null;
let resultPanel = null;

// 当前选中的文本与 Range，用于后续替换
let currentSelectionText = "";
let currentRange = null;

// 当前翻译目标语言（zh / en），默认中文
let currentTranslateTarget = "zh";

// 朗读相关状态
let isReading = false;

// 工具条按钮枚举
const TOOL_TYPES = {
  EXPLAIN: "EXPLAIN",
  TRANSLATE: "TRANSLATE",
  READ: "READ",
  POLISH: "POLISH"
};

// 初始化：创建样式与 DOM
function initFloatingUI() {
  if (toolbarContainer) return;

  // 创建全局样式，统一控制外观
  const style = document.createElement("style");
  style.textContent = `
    .st-helper-toolbar {
      position: absolute;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      background: #ffffff;
      border-radius: 999px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      font-size: 12px;
      color: #222;
      user-select: none;
    }
    .st-helper-toolbar button {
      border: none;
      padding: 2px 8px;
      background: transparent;
      border-radius: 999px;
      cursor: pointer;
      font-size: 12px;
      color: #333;
      transition: background 0.2s, color 0.2s;
    }
    .st-helper-toolbar button:hover {
      background: #f2f3f5;
    }
    .st-helper-panel {
      position: absolute;
      z-index: 2147483647;
      min-width: 260px;
      max-width: 360px;
      background: #ffffff;
      border-radius: 10px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
      font-size: 12px;
      color: #222;
      padding: 8px 10px 10px;
      box-sizing: border-box;
    }
    .st-helper-panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .st-helper-panel-close {
      cursor: pointer;
      padding: 0 4px;
      font-size: 14px;
      color: #666;
    }
    .st-helper-panel-close:hover {
      color: #222;
    }
    .st-helper-panel-body {
      max-height: 220px;
      overflow-y: auto;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .st-helper-panel-footer {
      margin-top: 8px;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .st-helper-btn {
      border-radius: 4px;
      padding: 4px 10px;
      border: 1px solid #d0d3d8;
      background: #f7f8fa;
      cursor: pointer;
      font-size: 12px;
      color: #333;
      transition: background 0.2s, border-color 0.2s;
    }
    .st-helper-btn:hover {
      background: #e9ebf0;
      border-color: #c2c6cf;
    }
    .st-helper-label {
      font-size: 12px;
      color: #555;
      margin-right: 4px;
    }
    .st-helper-select {
      font-size: 12px;
      padding: 2px 4px;
    }
    .st-helper-textarea {
      width: 100%;
      min-height: 80px;
      max-height: 220px;
      resize: vertical;
      font-size: 12px;
      padding: 6px;
      box-sizing: border-box;
      border-radius: 4px;
      border: 1px solid #d0d3d8;
      outline: none;
    }
    .st-helper-textarea:focus {
      border-color: #4a7afe;
      box-shadow: 0 0 0 1px rgba(74, 122, 254, 0.2);
    }
    .st-helper-original {
      font-size: 12px;
      color: #555;
      background: #f7f8fa;
      border-radius: 4px;
      padding: 4px 6px;
      margin-bottom: 6px;
      max-height: 80px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
  `;
  document.documentElement.appendChild(style);

  // 悬浮工具条
  toolbarContainer = document.createElement("div");
  toolbarContainer.className = "st-helper-toolbar";
  toolbarContainer.style.display = "none";

  const explainBtn = document.createElement("button");
  explainBtn.textContent = "解释";
  explainBtn.title = "使用 AI 对选中文本进行解释";
  explainBtn.addEventListener("click", () => handleToolClick(TOOL_TYPES.EXPLAIN));

  const translateBtn = document.createElement("button");
  translateBtn.textContent = "翻译";
  translateBtn.title = "将选中文本翻译为中文或英文";
  translateBtn.addEventListener("click", () => handleToolClick(TOOL_TYPES.TRANSLATE));

  const readBtn = document.createElement("button");
  readBtn.textContent = "朗读";
  readBtn.title = "使用浏览器朗读选中文本";
  readBtn.addEventListener("click", () => handleToolClick(TOOL_TYPES.READ));

  const polishBtn = document.createElement("button");
  polishBtn.textContent = "润色";
  polishBtn.title = "对选中文本进行润色和优化";
  polishBtn.addEventListener("click", () => handleToolClick(TOOL_TYPES.POLISH));

  toolbarContainer.appendChild(explainBtn);
  toolbarContainer.appendChild(translateBtn);
  toolbarContainer.appendChild(readBtn);
  toolbarContainer.appendChild(polishBtn);

  document.documentElement.appendChild(toolbarContainer);

  // 结果面板
  resultPanel = document.createElement("div");
  resultPanel.className = "st-helper-panel";
  resultPanel.style.display = "none";

  const header = document.createElement("div");
  header.className = "st-helper-panel-header";

  const titleEl = document.createElement("div");
  titleEl.textContent = "";
  titleEl.className = "st-helper-panel-title";

  const closeEl = document.createElement("div");
  closeEl.textContent = "×";
  closeEl.className = "st-helper-panel-close";
  closeEl.title = "关闭";
  closeEl.addEventListener("click", () => {
    resultPanel.style.display = "none";
  });

  header.appendChild(titleEl);
  header.appendChild(closeEl);

  const body = document.createElement("div");
  body.className = "st-helper-panel-body";

  const footer = document.createElement("div");
  footer.className = "st-helper-panel-footer";

  resultPanel.appendChild(header);
  resultPanel.appendChild(body);
  resultPanel.appendChild(footer);

  document.documentElement.appendChild(resultPanel);
}

// 监听文本选择变化，在 mouseup / keyup 时触发
function handleSelectionChange() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    hideToolbarAndPanel();
    return;
  }

  const text = selection.toString().trim();
  if (!text) {
    hideToolbarAndPanel();
    return;
  }

  // 记录当前文本和 Range
  currentSelectionText = text;
  currentRange = selection.getRangeAt(0).cloneRange();

  // 计算选区位置，决定工具条位置
  const rect = currentRange.getBoundingClientRect();
  if (!rect || (rect.x === 0 && rect.y === 0 && rect.width === 0 && rect.height === 0)) {
    hideToolbarAndPanel();
    return;
  }

  initFloatingUI();

  const toolbarTop = rect.bottom + window.scrollY + 6;
  const toolbarLeft = rect.left + window.scrollX;

  toolbarContainer.style.top = `${toolbarTop}px`;
  toolbarContainer.style.left = `${toolbarLeft}px`;
  toolbarContainer.style.display = "flex";

  // 结果面板默认显示在工具条下方
  resultPanel.style.top = `${toolbarTop + toolbarContainer.offsetHeight + 6}px`;
  resultPanel.style.left = `${toolbarLeft}px`;
}

// 隐藏工具条和结果面板
function hideToolbarAndPanel() {
  if (toolbarContainer) {
    toolbarContainer.style.display = "none";
  }
  if (resultPanel) {
    resultPanel.style.display = "none";
  }
  currentSelectionText = "";
  currentRange = null;
}

// 工具按钮点击处理
function handleToolClick(type) {
  if (!currentSelectionText) {
    showQuickMessage("未获取到有效文本，请重新选择后再试。");
    return;
  }

  initFloatingUI();
  const titleEl = resultPanel.querySelector(".st-helper-panel-title");
  const body = resultPanel.querySelector(".st-helper-panel-body");
  const footer = resultPanel.querySelector(".st-helper-panel-footer");

  footer.innerHTML = "";

  // 根据类型调整标题和加载中文案
  if (type === TOOL_TYPES.EXPLAIN) {
    titleEl.textContent = "解释";
    body.textContent = "正在解释中…";
    showResultPanel();
    requestExplain(currentSelectionText);
  } else if (type === TOOL_TYPES.TRANSLATE) {
    titleEl.textContent = "翻译";
    body.innerHTML = "";

    // 语言选择行
    const langRow = document.createElement("div");
    const label = document.createElement("span");
    label.className = "st-helper-label";
    label.textContent = "翻译成";
    const select = document.createElement("select");
    select.className = "st-helper-select";
    const optZh = document.createElement("option");
    optZh.value = "zh";
    optZh.textContent = "中文";
    const optEn = document.createElement("option");
    optEn.value = "en";
    optEn.textContent = "英文";
    select.appendChild(optZh);
    select.appendChild(optEn);
    select.value = currentTranslateTarget;
    select.addEventListener("change", () => {
      currentTranslateTarget = select.value;
    });

    langRow.appendChild(label);
    langRow.appendChild(select);
    body.appendChild(langRow);

    const resultDiv = document.createElement("div");
    resultDiv.style.marginTop = "6px";
    resultDiv.textContent = "正在翻译中…";
    body.appendChild(resultDiv);

    showResultPanel();
    requestTranslate(currentSelectionText, currentTranslateTarget, resultDiv);

    const copyBtn = document.createElement("button");
    copyBtn.className = "st-helper-btn";
    copyBtn.textContent = "复制翻译";
    copyBtn.addEventListener("click", () => {
      copyText(resultDiv.textContent || "");
    });
    footer.appendChild(copyBtn);
  } else if (type === TOOL_TYPES.READ) {
    titleEl.textContent = "朗读";
    body.textContent = "";
    showResultPanel();
    handleReadAloud(currentSelectionText, body);
  } else if (type === TOOL_TYPES.POLISH) {
    titleEl.textContent = "润色";
    body.innerHTML = "";

    // 原文预览
    const originalLabel = document.createElement("div");
    originalLabel.className = "st-helper-label";
    originalLabel.textContent = "原文";
    const originalBox = document.createElement("div");
    originalBox.className = "st-helper-original";
    originalBox.textContent = currentSelectionText;

    body.appendChild(originalLabel);
    body.appendChild(originalBox);

    // 润色结果编辑区
    const resultLabel = document.createElement("div");
    resultLabel.className = "st-helper-label";
    resultLabel.textContent = "润色结果（可编辑）";

    const textarea = document.createElement("textarea");
    textarea.className = "st-helper-textarea";
    textarea.placeholder = "润色结果将显示在这里，可根据需要自行修改。";
    textarea.value = "";

    body.appendChild(resultLabel);
    body.appendChild(textarea);

    textarea.value = "正在润色中…";
    textarea.readOnly = true;

    showResultPanel();
    requestPolish(currentSelectionText, textarea);

    // 底部按钮：复制结果 / 一键替换原文 / 应用并关闭
    const copyBtn = document.createElement("button");
    copyBtn.className = "st-helper-btn";
    copyBtn.textContent = "复制结果";
    copyBtn.addEventListener("click", () => {
      copyText(textarea.value || "");
    });

    const replaceBtn = document.createElement("button");
    replaceBtn.className = "st-helper-btn";
    replaceBtn.textContent = "一键替换原文";
    replaceBtn.addEventListener("click", () => {
      replaceOriginalText(textarea.value || "");
    });

    const applyCloseBtn = document.createElement("button");
    applyCloseBtn.className = "st-helper-btn";
    applyCloseBtn.textContent = "应用并关闭";
    applyCloseBtn.addEventListener("click", () => {
      replaceOriginalText(textarea.value || "", true);
    });

    footer.appendChild(copyBtn);
    footer.appendChild(replaceBtn);
    footer.appendChild(applyCloseBtn);
  }
}

// 展示结果面板并定位到工具条下方
function showResultPanel() {
  if (!toolbarContainer || !resultPanel) return;
  const rect = toolbarContainer.getBoundingClientRect();
  resultPanel.style.top = `${rect.bottom + window.scrollY + 6}px`;
  resultPanel.style.left = `${rect.left + window.scrollX}px`;
  resultPanel.style.display = "block";
}

// 发送解释请求
function requestExplain(text) {
  safeSendMessage(
    {
      type: "EXPLAIN",
      text
    },
    (response) => {
      const body = resultPanel.querySelector(".st-helper-panel-body");
      const footer = resultPanel.querySelector(".st-helper-panel-footer");
      if (!response || !response.success) {
        body.textContent = (response && response.message) || "请求失败，请稍后重试。";
        return;
      }
      body.textContent = response.data || "";

      footer.innerHTML = "";
      const copyBtn = document.createElement("button");
      copyBtn.className = "st-helper-btn";
      copyBtn.textContent = "复制解释";
      copyBtn.addEventListener("click", () => {
        copyText(body.textContent || "");
      });
      footer.appendChild(copyBtn);
    }
  );
}

// 发送翻译请求
function requestTranslate(text, targetLang, resultDiv) {
  safeSendMessage(
    {
      type: "TRANSLATE",
      text,
      targetLang
    },
    (response) => {
      if (!response || !response.success) {
        resultDiv.textContent = (response && response.message) || "请求失败，请稍后重试。";
        return;
      }
      resultDiv.textContent = response.data || "";
    }
  );
}

// 发送润色请求
function requestPolish(text, textarea) {
  safeSendMessage(
    {
      type: "POLISH",
      text
    },
    (response) => {
      if (!textarea) return;
      textarea.readOnly = false;
      if (!response || !response.success) {
        textarea.value = (response && response.message) || "润色失败，请稍后重试。";
        return;
      }
      textarea.value = response.data || "";
    }
  );
}

// 统一封装 chrome.runtime.sendMessage，防止扩展上下文失效时报错
function safeSendMessage(message, callback) {
  try {
    // 当扩展被重新加载或卸载后，旧的 content script 还在页面中运行时，
    // 直接访问 chrome.runtime 可能抛出 “Extension context invalidated” 错误。
    if (!chrome.runtime || !chrome.runtime.id) {
      callback &&
        callback({
          success: false,
          message: "插件上下文已失效，请刷新页面后重试。"
        });
      return;
    }

    chrome.runtime.sendMessage(message, (response) => {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        // 例如：Receiving end does not exist / Extension context invalidated 等
        console.warn("[智能文本助手] sendMessage error:", lastError);
        callback &&
          callback({
            success: false,
            message: "插件通信失败，请刷新页面后重试。"
          });
        return;
      }

      callback && callback(response);
    });
  } catch (e) {
    console.warn("[智能文本助手] sendMessage exception:", e);
    callback &&
      callback({
        success: false,
        message: "插件上下文已失效，请刷新页面后重试。"
      });
  }
}

// 使用浏览器内置朗读能力（Web Speech API）
function handleReadAloud(text, container) {
  if (!window.speechSynthesis) {
    container.textContent = "当前浏览器暂不支持朗读功能。";
    return;
  }

  // 若正在朗读，则停止
  if (isReading) {
    window.speechSynthesis.cancel();
    isReading = false;
    container.textContent = "已停止朗读";
    return;
  }

  container.textContent = "开始朗读选中文本";

  const utter = new SpeechSynthesisUtterance(text);

  // 简单判断语言（包含中文字符则按中文，否则按英文）
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  utter.lang = hasChinese ? "zh-CN" : "en-US";

  // 播放结束与错误回调
  utter.onend = () => {
    isReading = false;
    container.textContent = "已完成朗读";
  };
  utter.onerror = () => {
    isReading = false;
    container.textContent = "朗读失败，请稍后重试。";
  };

  isReading = true;
  window.speechSynthesis.speak(utter);
}

// 一键替换原文
// 当 onlyClose 为 true 时，替换成功后关闭结果面板
function replaceOriginalText(newText, onlyClose) {
  if (!currentRange || !currentSelectionText) {
    showQuickMessage("未获取到有效文本，请重新选择后再试。");
    return;
  }

  if (!newText || !newText.trim()) {
    showQuickMessage("润色结果为空，无法替换。");
    return;
  }

  // 判断当前 Range 是否在可编辑元素中
  const editable = findEditableAncestor(currentRange.commonAncestorContainer);
  if (!editable) {
    showQuickMessage("当前内容不可编辑，无法自动替换。");
    return;
  }

  // input / textarea 的替换逻辑：简单查找并替换一次
  if (editable.tagName === "TEXTAREA" || (editable.tagName === "INPUT" && editable.type === "text")) {
    const value = editable.value;
    const index = value.indexOf(currentSelectionText);
    if (index === -1) {
      showQuickMessage("未在输入框中找到选中的原文。");
      return;
    }
    editable.value = value.slice(0, index) + newText + value.slice(index + currentSelectionText.length);
  } else if (editable.isContentEditable) {
    // contentEditable 区域：直接用 Range 替换
    const range = currentRange;
    range.deleteContents();
    range.insertNode(document.createTextNode(newText));
  } else {
    showQuickMessage("当前内容不可编辑，无法自动替换。");
    return;
  }

  if (onlyClose) {
    resultPanel.style.display = "none";
    showQuickMessage("已用润色结果替换原文");
  } else {
    showQuickMessage("已用润色结果替换原文");
  }
}

// 查找最近的可编辑祖先元素（input/textarea/contentEditable）
function findEditableAncestor(node) {
  let current = node;
  while (current && current !== document.body) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      const el = current;
      if (el.tagName === "TEXTAREA") return el;
      if (el.tagName === "INPUT" && el.type === "text") return el;
      if (el.isContentEditable) return el;
    }
    current = current.parentNode;
  }
  return null;
}

// 复制文本到剪贴板
function copyText(text) {
  if (!text) return;
  navigator.clipboard
    .writeText(text)
    .then(() => {
      showQuickMessage("已复制到剪贴板");
    })
    .catch(() => {
      showQuickMessage("复制失败，请稍后重试。");
    });
}

// 简单的轻提示（使用浏览器原生 toast 替代）
function showQuickMessage(msg) {
  if (!msg) return;
  try {
    // 使用浏览器内置提示
    console.log("[智能文本助手]", msg);
  } catch (e) {
    // 忽略
  }
}

// 监听文本选择变化
document.addEventListener("mouseup", () => {
  setTimeout(handleSelectionChange, 0);
});
document.addEventListener("keyup", () => {
  setTimeout(handleSelectionChange, 0);
});

// 点击页面其它地方时，如果没有选中文本则隐藏工具条
document.addEventListener("mousedown", (e) => {
  // 如果点击在工具条或结果面板内部，则不隐藏
  if (
    toolbarContainer &&
    (toolbarContainer.contains(e.target) || (resultPanel && resultPanel.contains(e.target)))
  ) {
    return;
  }
  const selection = window.getSelection();
  if (!selection || !selection.toString().trim()) {
    hideToolbarAndPanel();
  }
});

