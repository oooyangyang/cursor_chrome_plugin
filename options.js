// options.js
// 设置页脚本：用于配置 Kimi API 参数，并保存到 chrome.storage.sync 中。

import { DEFAULT_KIMI_CONFIG } from "./config.js";

// 获取表单元素
const apiUrlInput = document.getElementById("apiUrl");
const apiKeyInput = document.getElementById("apiKey");
const modelInput = document.getElementById("model");
const defaultTranslateTargetSelect = document.getElementById("defaultTranslateTarget");
const defaultReadLanguageSelect = document.getElementById("defaultReadLanguage");
const saveBtn = document.getElementById("saveBtn");
const resetBtn = document.getElementById("resetBtn");
const statusEl = document.getElementById("status");

// 从 storage 中加载配置
function loadOptions() {
  chrome.storage.sync.get(["kimiConfig"], (result) => {
    const config = {
      ...DEFAULT_KIMI_CONFIG,
      ...(result && result.kimiConfig ? result.kimiConfig : {})
    };

    apiUrlInput.value = config.apiUrl || "";
    apiKeyInput.value = config.apiKey || "";
    modelInput.value = config.model || "";
    defaultTranslateTargetSelect.value = config.defaultTranslateTarget || "zh";
    defaultReadLanguageSelect.value = config.defaultReadLanguage || "auto";
  });
}

// 保存配置到 storage
function saveOptions() {
  const newConfig = {
    apiUrl: apiUrlInput.value.trim(),
    apiKey: apiKeyInput.value.trim(),
    model: modelInput.value.trim(),
    defaultTranslateTarget: defaultTranslateTargetSelect.value,
    defaultReadLanguage: defaultReadLanguageSelect.value
  };

  chrome.storage.sync.set({ kimiConfig: newConfig }, () => {
    showStatus("设置已保存");
  });
}

// 恢复默认配置
function resetOptions() {
  apiUrlInput.value = DEFAULT_KIMI_CONFIG.apiUrl || "";
  apiKeyInput.value = DEFAULT_KIMI_CONFIG.apiKey || "";
  modelInput.value = DEFAULT_KIMI_CONFIG.model || "";
  defaultTranslateTargetSelect.value = DEFAULT_KIMI_CONFIG.defaultTranslateTarget || "zh";
  defaultReadLanguageSelect.value = DEFAULT_KIMI_CONFIG.defaultReadLanguage || "auto";
  chrome.storage.sync.set(
    {
      kimiConfig: { ...DEFAULT_KIMI_CONFIG }
    },
    () => {
      showStatus("已恢复默认设置");
    }
  );
}

// 显示状态提示
function showStatus(message) {
  statusEl.textContent = message;
  setTimeout(() => {
    statusEl.textContent = "";
  }, 2000);
}

// 事件绑定
document.addEventListener("DOMContentLoaded", () => {
  loadOptions();

  saveBtn.addEventListener("click", () => {
    saveOptions();
  });

  resetBtn.addEventListener("click", () => {
    resetOptions();
  });
});

