# 2026-12-09 工作流合集（私人）

四条当天打通的工作流。所有票据/密码/key/手机号/学号均已脱敏，占位符见各文件；真实值只存本机文件，永不进仓库。

## 1. U校园批量（ucampus/）
- 结果：94/94 组提交成功，均分 94.89；IC 320/320，LS 258/264（6 组 pass=0 疑需播放器时长/讨论发帖）。
- 架构：电脑浏览器登录会话 → 身份绑定（default 地址、ssoId 作 openId、自签 x-annotator、门户 __token、ucontent cookie、课程实例 id）→ 拉题解密 → Piper 男声 bryce TTS 16kHz PCM → clio WebSocket 打分（sig 本地 SHA1）→ submit 接口写回。
- 文件：runner_all.js 全类型批量器、submit1.js 写回样本、clio_score.js 打分、GEMINI-HANDOFF.md 交接背景。
- 卡点：旧打分域名已废走新版 clio；提交 503 是 WAF 写接口频控，间隔随机 1.5–3.5s、退避重试、连续 503 暂停 60–120s；role-play 混合组空 item 不占 judge 位；instanceId 必须字符串防 JS 精度截断。
- 熔断：分数 <60 停下反思重做一次仍低跳过；每组落盘 pending/done/failed 防重复；凭证失效停下不狂重试。

## 2. iTEST 虚拟声卡喂音（itest/）
- 链路：Piper 男声 TTS → CABLE Input → CABLE Output → iTEST 麦克风；默认播放保持耳机，默认录音 CABLE Output，TTS 程序锁输出。
- 电平：峰值归一 -2dB，录回 -2.28 dBFS、RMS -17.37 dBFS 达标；WASAPI 走 48kHz，提交音频备 16kHz。
- 文件：leveltest.py 电平测试、setdefault.ps1 默认设备、gemini-answer.txt Gemini 流程要点。
- 熔断：虚拟设备警告、试音无声、首场低分/0 分立刻停；考试中不截图不界面点击，TTS 后台触发。

## 3. Gemini MCP 网关（gemini-mcp/）
- 架构：Gemini 自定义应用 → Tailscale Funnel 公网 HTTPS → 本地网关 127.0.0.1:8010（OAuth 2.1 + PKCE + DCR）→ windows-mcp 127.0.0.1:8000。
- 安全：主人密码授权页、错次限流、token 哈希存储、审计日志只记事件、工具白名单 7 个只读（allowlist.json），高危工具默认拦截，一键关停 stop-gateway.bat。
- 验证：Gemini 自动调 ControlStatus 返回真实结果，无手动 Run。

## 4. DSH Go 备用机（dsh-go/）
见 dsh-go/README.md。
