import os, json, urllib.request
BASE_URL=os.environ.get("LLM_BASE_URL","https://api.deepseek.com/v1").rstrip("/")
API_KEY=os.environ.get("LLM_API_KEY","")
MODEL=os.environ.get("LLM_MODEL","deepseek-chat")
def chat(messages, temperature=0.3):
    if not API_KEY: raise RuntimeError("set LLM_API_KEY")
    req=urllib.request.Request(BASE_URL+"/chat/completions",data=json.dumps({"model":MODEL,"messages":messages,"temperature":temperature}).encode(),headers={"Authorization":f"Bearer {API_KEY}","Content-Type":"application/json"})
    with urllib.request.urlopen(req,timeout=120) as r:
        return json.load(r)["choices"][0]["message"]["content"]
def answer(question):
    return chat([{"role":"system","content":"Answer concisely in English."},{"role":"user","content":question}])
if __name__=="__main__":
    import sys; print(answer(sys.argv[1] if len(sys.argv)>1 else "Say hello"))
