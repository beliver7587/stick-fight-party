# GitHub发布指南

## ⚠️ 重要安全提示

**请立即修改GitHub密码！** 您在聊天中提供了密码，这是非常不安全的。

建议：
1. 访问 https://github.com/settings/security 修改密码
2. 在 https://github.com/settings/tokens 创建个人访问令牌（代替密码）
3. 不要在任何地方记录密码

---

## 📝 Git仓库初始化步骤

### 步骤1: 初始化本地Git仓库
```bash
cd f:\网页游戏

# 初始化Git仓库
git init

# 添加所有文件（.gitignore会自动排除敏感文件）
git add .

# 创建首次提交
git commit -m "Initial commit: Stick Fight Party open source release

- 6 unique guns with distinct firing modes
- Ammo system with reload mechanics
- Health system (100 HP)
- Skin system with decorations
- Server-authoritative combat logic
- Client-side rendering with PixiJS v8
- Mobile controller with virtual joystick
- MIT License for open source

Features:
- Semi-auto, Full-auto, Pump-action, Bolt-action firing modes
- Magazine capacity and reload system
- Recoil and spread mechanics
- Distance-based damage attenuation
- Stickman characters with segmented body parts
- Minimalist flat solid-color art style"
```

### 步骤2: 在GitHub创建远程仓库

1. 访问 https://github.com/new
2. 填写仓库信息：
   - Repository name: `stick-fight-party`
   - Description: `A multiplayer stickman battle arena game with gun-based combat system`
   - Public/Private: 选择 Public（公开）
   - Initialize: **不要勾选** "Add a README file"（本地已有README）
   - License: **不要选择**（本地已有MIT LICENSE）

3. 点击 "Create repository"

### 步骤3: 连接远程仓库并推送

**方式A: 使用HTTPS（推荐新手）**
```bash
# 添加远程仓库（替换 YOUR_USERNAME 为您的GitHub用户名）
git remote add origin https://github.com/beliver7587/stick-fight-party.git

# 推送到GitHub（首次推送）
git push -u origin master

# 如果提示输入密码，请使用个人访问令牌而不是密码
# 创建令牌: https://github.com/settings/tokens
```

**方式B: 使用SSH（推荐长期使用）**
```bash
# 1. 生成SSH密钥（如果还没有）
ssh-keygen -t ed25519 -C "your_email@example.com"

# 2. 查看公钥并复制
cat ~/.ssh/id_ed25519.pub

# 3. 在GitHub添加SSH密钥
#    Settings -> SSH and GPG keys -> New SSH key -> 粘贴公钥

# 4. 添加远程仓库（使用SSH）
git remote add origin git@github.com:beliver7587/stick-fight-party.git

# 5. 推送到GitHub
git push -u origin master
```

### 步骤4: 验证发布成功

访问您的仓库页面：https://github.com/beliver7587/stick-fight-party

检查以下文件是否正确显示：
- ✅ README.md（项目介绍）
- ✅ LICENSE（MIT许可证）
- ✅ .gitignore（排除敏感文件）
- ✅ shared/types.ts（共享类型定义）
- ✅ pc-client/（PC端代码）
- ✅ mobile-client/（移动端代码）
- ✅ server/（服务器代码）

**不应该出现的文件**：
- ❌ deploy/（已排除）
- ❌ nginx.conf（已排除）
- ❌ *.sh（已排除）
- ❌ *.pem, *.key（已排除）
- ❌ .env（已排除）

---

## 🔐 已排除的敏感文件

.gitignore已配置排除以下文件：
- `deploy/` 目录（所有部署脚本）
- `nginx.conf`（nginx配置）
- `*.sh`（所有Shell脚本）
- `*.pem`, `*.key`, `*.crt`（SSL证书）
- `.env`, `.env.*`（环境变量）
- `server/config/`（服务器配置）
- `node_modules/`（依赖包）

---

## 📊 推送后的工作

### 1. 创建GitHub Pages（可选）
- Settings -> Pages -> Source: Deploy from branch
- Branch: master, Folder: / (root)
- 访问: https://beliver7587.github.io/stick-fight-party

### 2. 添加项目标签
- 在仓库页面点击 "Topics"
- 添加标签: game, multiplayer, websocket, pixijs, react, typescript

### 3. 编写更多文档（可选）
- `CONTRIBUTING.md`（贡献指南）
- `CHANGELOG.md`（版本更新日志）
- `docs/`（详细文档目录）

### 4. 设置保护规则
- Settings -> Branches -> Add rule
- Protect master branch（要求PR审核）

---

## 🎯 推送命令快速参考

```bash
# 查看当前状态
git status

# 查看已排除的文件
git status --ignored

# 添加新文件
git add filename

# 提交修改
git commit -m "描述修改内容"

# 推送到GitHub
git push origin master

# 从GitHub拉取更新
git pull origin master
```

---

**重要**: 请立即修改GitHub密码并使用个人访问令牌！不要在文档、代码、聊天中记录密码。