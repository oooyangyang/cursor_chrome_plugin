// background.js - MV3 Service Worker（使用 module）
// 负责接受 content script 的消息，并调用 Kimi API 进行解释 / 翻译 / 润色。

import { DEFAULT_KIMI_CONFIG } from "./config.js";

// 从 storage 中获取 Kimi 配置，并与默认配置合并
function getKimiConfig() {
  return new Promise((resolve) => {
    try {
      chrome.storage.sync.get(["kimiConfig"], (result) => {
        const stored = result && result.kimiConfig ? result.kimiConfig : {};
        resolve({
          ...DEFAULT_KIMI_CONFIG,
          ...stored
        });
      });
    } catch (e) {
      // 读取失败时退回默认配置
      resolve({ ...DEFAULT_KIMI_CONFIG });
    }
  });
}

// 调用 Kimi API 的统一封装
// taskType: "explain" | "translate" | "polish"
// payload: { text: string, targetLang?: "zh" | "en" }
async function callKimiApi(taskType, payload) {
  const config = await getKimiConfig();

  if (!config.apiUrl || !config.apiKey) {
    return {
      success: false,
      message: "Kimi 配置缺失，请在 config.js 或插件设置页中填写 apiUrl 和 apiKey。"
    };
  }

  const { text, targetLang } = payload;

  // 根据不同任务类型构造提示词与 messages，适配 Kimi 的 OpenAI 兼容接口
  const finalTargetLang = targetLang || config.defaultTranslateTarget || "zh";

  let systemPrompt = "";
  let userPrompt = "";

  if (taskType === "explain") {
    // 解释：统一用中文解释，语言由模型自行判断
    systemPrompt =
      "你是一个专业的文本解释助手，请使用简体中文，对给定文本进行含义说明，可以适度补充背景，但不要添加与原文无关的内容。";
    userPrompt = `请用简洁、通俗的方式解释下面这段文本：\n\n${text}`;
  } else if (taskType === "translate") {
    // 翻译：根据目标语言输出
    systemPrompt =
      "你是一个专业的中英文翻译助手，只输出翻译结果本身，不要输出解释或额外说明。";
    if (finalTargetLang === "en") {
      userPrompt = `请将下面这段文本翻译成英文：\n\n${text}`;
    } else {
      userPrompt = `请将下面这段文本翻译成简体中文：\n\n${text}`;
    }
  } else if (taskType === "polish") {
    // 润色：默认假定中文，可适度处理英文
    systemPrompt =
      "你是一个中文写作润色助手，请在不改变原意的前提下，使文本更加自然、流畅、书面且易读，只返回润色后的文本本身。";
    userPrompt = `请对下面这段文本进行润色，使其语句通顺自然、表达清晰：\n\n${text}`;
  } else {
    systemPrompt =
      "你是一个文本处理助手，请根据用户的指令对文本进行处理，并只返回处理后的文本本身。";
    userPrompt = text;
  }

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: userPrompt });

  // Kimi（Moonshot）的 chat completions 接口与 OpenAI 兼容
  const body = {
    model: config.model || "kimi-k2-turbo-preview",
    messages,
    temperature: 0.3,
    stream: false
  };

  try {
    const resp = await fetch(config.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // 假设为 Bearer 鉴权，如有不同请根据 Kimi 文档修改
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!resp.ok) {
      return {
        success: false,
        message: `请求失败，状态码：${resp.status}`
      };
    }

    const data = await resp.json();

    // 这里尽量做兼容：优先取常见字段，其次回退为字符串化结果
    const content =
      data.result ||
      data.output ||
      data.text ||
      (Array.isArray(data.choices) && data.choices[0] && (data.choices[0].message?.content || data.choices[0].text)) ||
      JSON.stringify(data);

    return {
      success: true,
      data: content
    };
  } catch (error) {
    return {
      success: false,
      message: "请求失败，请检查网络或 Kimi 接口配置。"
    };
  }
}

// 处理来自 content script 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 只处理我们定义的消息类型
  if (!message || !message.type) {
    return;
  }

  const { type, text, targetLang } = message;

  if (!text || typeof text !== "string" || !text.trim()) {
    sendResponse({
      success: false,
      message: "未获取到有效文本，请重新选择后再试。"
    });
    return;
  }

  // 根据不同类型分发到统一封装
  if (type === "EXPLAIN" || type === "TRANSLATE" || type === "POLISH") {
    const taskTypeMap = {
      EXPLAIN: "explain",
      TRANSLATE: "translate",
      POLISH: "polish"
    };

    callKimiApi(taskTypeMap[type], {
      text,
      targetLang
    }).then((result) => {
      sendResponse(result);
    });

    // 异步响应
    return true;
  }

  // 未知类型直接忽略
  sendResponse({
    success: false,
    message: "不支持的操作类型。"
  });
});

