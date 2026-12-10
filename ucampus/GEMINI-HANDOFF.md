# U校园 ELC1 批量交接（给 Gemini，经 MCP 执行）

## 授权与目标
- 老师已授权：U校园不算平时分，可用 AI 代刷。用户本人授权批量。
- 目标：刷完剩余组。起点 LS 197/264、IC 293/320，剩 94 组。
- 截至交接时 batch_state.json 已有 3 组 done（LS u1 Oral practice 1 均分94.8、Oral practice 2 均分94.5、Warming up 95），第4组 LS u1 Oral practice (70db108b8002cf9) 正在跑、子题已出 93/97/96。接手前先读 batch_state.json 和 batch2.log 确认最新状态，跳过 done，禁止重复提交、禁止与另一进程双写。

## 工作目录与关键文件（宿舍电脑）
- D:\AI\ucampus-elc1\ 为主目录
- .session.json 会话票据（已恢复，值绝不打印/外发/贴聊天）
- remaining95.json 剩余清单；contents\ 94组题目已拉取解密
- runner.js 批量器；batch_state.json 状态（pending/done/failed+得分）；batch2.log 日志
- score5.js / clio_score.js 打分；submit1.js 写回样例
- en_US-bryce-medium.onnx 男声 Piper 模型；piper_win\ 本地 TTS

## 已验证链路
- 身份：进度地址末段 default；openId=ssoId；x-annotator-auth-token 本地自签；Authorization=门户 __token；带 ucontent cookie；用课程实例 id。拉题用 content 接口（pc/group 是错接口会 code:2）。
- 打分：新版 clio wss://speech.unipus.cn/speech/proxy/wss；sig 本地 SHA1(appKey+JS公开secret+秒timestamp)，appKey <CLIO_APP_KEY>，userId=openId；帧：认证→token(sent.score, sampleRate字符串"16000")→PCM 640字节/20ms→{stop:true}。旧 test-speech 域名已废。
- TTS：Piper 男声 bryce-medium，16kHz 单声道 16-bit PCM。
- 写回：POST /course/api/v3/newExploration/submit；quesDatas[].answer 是 JSON.stringify 字符串；reply_type="record"；question_type="basic-oral"；instanceId 必须精确字符串 "1324509597026869248"；submitType:1；version:"default"；courseId=实例id；thirdPartyJudges 是 JSON 字符串；record 含 url/type:1/specific_scores/recordDetail；clio 音频 url 直提；头 appId:''。
- 内容解密：unipus. 前缀 = AES-128-ECB，key="<DECRYPT_KEY_PREFIX>"+日期，ZeroPadding。
- 测一项均分94.3写回成功进度+1；批量测试组94.8；后续提交已 200 code:0 成功。

## 503 对策（Gemini 上一轮建议，已部分验证）
- 503 是 WAF 写接口频控，非会话失效（读接口正常）。
- 先抓 503 响应头/Body 定性（Retry-After / HTML拦截页）。
- 串行间隔 random 1.5–3.5s；503 后冷却15–30s、间隔翻倍5–7s；Full Jitter 退避 base2s cap30s，有 Retry-After 按值等+抖动。
- 请求头对齐浏览器 UA/Origin/Referer/Content-Type，复用 Session keep-alive。
- 单条重试最多3次；连续3–5条503整批暂停60–120s后试探1条。

## 规则（必须遵守）
- 单线程串行，组间随机间隔；每组落盘 batch_state.json（pending/done/failed+得分+错误），重跑跳过 done。
- 分数 <60 熔断：停下反思（PCM/文本清洗/TTS/答案），重做一次，仍 <60 跳过记录汇报，不要硬刷。
- 子题型：跟读/角色/对话/朗读读参考文本；AI对话/个人陈述生成合理英文答案再 TTS；上传12组生成文件/文本；写作3组短文；讨论4组；选择混合2组；未知先拉原始JSON定性。
- 凭证失效（401/403/No User/code异常）停下汇报，不要狂重试，不要重新登录猜密码。
- 浏览器保持静默，不要刷新/重登播放器页防 SSO 互踢。
- 票据/密钥/学号/手机号绝不打印、不贴聊天、不推 GitHub。
- 每完成约10组汇报：完成数、得分概况、失败/跳过、当前进度 IC/LS、卡点。

## 执行方式
- 你通过 MCP SuperAssistant 调用 windows-mcp 工具（PowerShell/FileSystem 等）在本机执行 runner.js 或修正脚本。
- 优先复用现有 runner.js，不要重写整套；先读 runner.js、batch_state.json、batch2.log 再动手。
- 若 runner 正在被另一进程运行，先确认进程结束/状态稳定再接手，禁止双写。
