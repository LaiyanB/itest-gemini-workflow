# 大模型接口层
OpenAI兼容接口，改三个环境变量即可接中转站/DeepSeek/Gemini兼容端点/Ember等。
用法：LLM_BASE_URL=... LLM_API_KEY=... LLM_MODEL=... python llm_client.py "question"
ucampus/itest流程答题环节调用 llm_client.answer(question) 即可，TTS与提交层不变。
