# nmdoobot 双向私聊机器人

访客私聊前必须先过 Cloudflare Turnstile 验证，验证后消息转发给管理员，管理员回复即回访客。

## 部署顺序（严格按序）
1. BotFather 创建机器人拿 Token；@userinfobot 拿管理员 UID。
2. Cloudflare Turnstile 新建站点，Domain 填 `workers.dev`，Managed，保存 Site/Secret Key。
3. Workers 创建 Worker `nmdoobot`，先 Deploy 默认代码。
4. Settings → Variables 添加：`BOT_TOKEN`、`ADMIN_UID`、`BOT_SECRET`（自己随机一串）、`TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET_KEY`；KV 绑定变量名 `NMDOOBOT`（新建 KV 空间）。Save and Deploy。
5. Edit code 粘贴 `worker.js` 全文，Deploy。
6. 浏览器访问 `https://nmdoobot.<子域>.workers.dev/registerWebhook?key=<BOT_SECRET>` 返回 ok。
7. Telegram 给机器人发 /start 测试；小号测试验证流程。

## 命令
- 管理员回复访客消息 = 回复访客
- 管理员回复访客消息发 `/block` 屏蔽，`/unblock` 解除（也可 `/block 用户ID`）
- 验证有效期 30 天

## 实际部署
- 代码部署到现有 Worker `cmbot-optimized`，复用 ENV_* 密钥/变量与 KV `NMDOOBOT`。
- 本仓库已连接 Cloudflare Workers Builds，推送 main 自动部署。
- Webhook: `/registerWebhook?key=<ENV_BOT_SECRET>`。
- 构建分支：main。
- 构建令牌已更新。
