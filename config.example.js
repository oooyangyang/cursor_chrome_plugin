// Kimi API 配置示例
// 使用说明：
// 1. 复制本文件为 config.js：cp config.example.js config.js
// 2. 在 config.js 中填写你的 apiUrl 和 apiKey（勿提交 config.js 到 Git）

export const DEFAULT_KIMI_CONFIG = {
  apiUrl: "https://api.moonshot.cn/v1/chat/completions",
  apiKey: "",
  model: "kimi-k2-turbo-preview",
  defaultTranslateTarget: "zh",
  defaultReadLanguage: "auto"
};
