# 推送到 GitHub 的步骤

本地已完成：`git init`、首次提交（`config.js` 已被 .gitignore 排除，不会上传）。

## 1. 在 GitHub 上新建空仓库

1. 打开：**https://github.com/new**
2. **Repository name**：例如 `cursor_chrome_plugin`（或你喜欢的名字）
3. **Description**（可选）：智能文本助手 Chrome 插件
4. 选择 **Public** 或 **Private**
5. **不要**勾选 “Add a README file”、“Add .gitignore”、“Choose a license”（我们本地已有）
6. 点击 **Create repository**

## 2. 在本地添加远程并推送

在项目目录 `c:\Users\admin\Desktop\cursor_chrome_plugin` 下执行（把 `你的用户名` 和 `仓库名` 换成你自己的）：

```bash
git remote add origin https://github.com/你的用户名/仓库名.git
git branch -M main
git push -u origin main
```

例如仓库名为 `cursor_chrome_plugin`、用户名为 `zhangsan` 时：

```bash
git remote add origin https://github.com/zhangsan/cursor_chrome_plugin.git
git branch -M main
git push -u origin main
```

创建仓库后，GitHub 页面上也会显示上述命令，可直接复制使用。

## 3. 若已安装 GitHub CLI

也可在项目目录下执行（会引导你在网页创建仓库并自动关联）：

```bash
gh repo create cursor_chrome_plugin --public --source=. --remote=origin --push
```

---

推送完成后，可删除本文件（`PUSH_TO_GITHUB.md`）或保留作备忘。
