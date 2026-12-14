# AI Auto Video Editor (Standalone)

ဗီဒီယို + ညွှန်ကြားချက် ထည့် → Gemini က edit plan ရေး → စစ်/ပြင် → **သင့်စက်ထဲမှာပဲ** ဗီဒီယို ထုတ်။
Server, login, database, Cloudflare, Node.js, npm ဘာမှ မလိုပါ။

## တပ်ဆင်နည်း (XAMPP)
1. အဟောင်း `C:\xampp\htdocs\tiktok-ad-editor` folder ရှိရင် အရင်ဖျက်ပါ (သို့) နာမည်ပြောင်းပါ။
2. ZIP ကို `C:\xampp\htdocs\` ထဲ ဖြည်ပါ။ `C:\xampp\htdocs\tiktok-ad-editor\public\index.html` ဖြစ်ရပါမယ်။
3. XAMPP မှာ **Apache** ကို Start လုပ်ပါ (MySQL မလိုပါ)။
4. Chrome မှာ `http://localhost/tiktok-ad-editor/public/` ဖွင့်ပါ။
5. https://aistudio.google.com/app/apikey က API key ယူပြီး ထည့် → **Test** နှိပ်ပါ။
6. ဗီဒီယို ထည့် → prompt ရေး → **AI နဲ့ စီစဉ်မည်** → plan စစ် → **Render** → **Download**။

`index.html` ကို double-click ဖွင့်ရင် အလုပ်မလုပ်ပါ။

## အရင်ဆုံး သိထားရန်
- **Myanmar:** Google ရဲ့ Gemini API ရနိုင်တဲ့ နိုင်ငံစာရင်းမှာ Myanmar မပါပါ (2026 နိုဝင်ဘာ စစ်ထားချက်)။
  https://ai.google.dev/gemini-api/docs/available-regions
  "User location is not supported" / "တည်နေရာ" error တက်ရင် ဒါကြောင့်ပါ။ "AI မသုံးဘဲ ကိုယ်တိုင်ပြင်" နဲ့တော့ ဆက်သုံးနိုင်ပါတယ်။
- **ဖုန်းနဲ့ သုံးရန်:** `http://192.168.x.x/...` မှာ WebCodecs မရပါ။ HTTPS ပါတဲ့ static hosting ပေါ် `public` folder ထဲက ဖိုင်အားလုံး တင်ပြီး ဖွင့်ပါ။
- **Key လုံခြုံရေး:** key ကို Google ဆီပဲ ပို့ပါတယ်။ သိမ်းခွင့်ပေးမှ browser (localStorage) မှာ သိမ်းပါတယ်။ `localhost` ပေါ်က တခြား project တွေကလည်း အဲဒီ storage ကို ဖတ်နိုင်ပါတယ်။ Google က browser ထဲ key သုံးတာကို မထောက်ခံပါ၊ ဒါကြောင့် ကိုယ်ပိုင် key ကိုယ်ပိုင်စက်မှာပဲ သုံးပါ။ Key ကို ဖိုင်ထဲ မရေးပါနဲ့။

## ပြောင်းလဲထားတာ
- ဖြုတ်: login/register/logout, invite code, usage limit, Worker (`src/`), D1 (`schema.sql`), `wrangler.toml`, `package.json`, `_headers`, `api.js`
- အသစ်: `gemini.js` (browser → Google တိုက်ရိုက်၊ Files API resumable upload), `shared/prompt.js`, `.htaccess`, root `index.html`
- မူရင်းဗီဒီယို ပို့ (default) သို့ 360p မိတ္တူ ပို့ ရွေးနိုင်၊ upload/processing progress, Cancel
- API settings: show/hide, test, save, clear, status, error ရှင်းလင်းချက်
- Path အားလုံး relative ဖြစ်အောင် ပြင် (subfolder မှာ အလုပ်လုပ်)
- `vendor/*.mjs` → `*.js` (Apache MIME ပြဿနာ ကာကွယ်)
- Preset 8 မျိုး၊ ဗီဒီယို တစ်ခုချင်း ဖြုတ်၊ cut preview၊ caption အချိန်ပြင်/အသစ်ထည့်၊ plan reset၊ AI မသုံးဘဲ ပြင်
- အသံ volume ၂ ခု၊ soft limiter၊ ဖတ်မရတဲ့ သီချင်းကို တိတ်တိတ်ကျော်မသွားဘဲ error ပြ
- Render setting: Standard / Low Memory / Performance Saver (4GB ဖုန်းကို အလိုလို Low Memory)
- MediaRecorder fallback: ဗီဒီယို decoder တစ်ခုပဲ ဖွင့်၊ WebM ထွက်ရင် WebM လို့ ပြ
- UI အသစ်၊ device test page က effect/transition အားလုံး စမ်း

## ကန့်သတ်ချက်များ
- Source စုစုပေါင်း 120s / 10 clips၊ output 720x1280, 30fps, အများဆုံး 30s (CTA 2s ပါ)
- ဖုန်း/ဖိုင်ပေါ် မူတည်ပြီး MP4 မရနိုင်ဘဲ 540p/360p WebM ထွက်နိုင်၊ render က real-time ကြာ၊ frame ကျနိုင်
- HEVC (H.265) ကို စက်တချို့ မဖတ်နိုင် → ကင်မရာမှာ H.264 ရွေးပါ
- MKV လို format ကို Gemini မလက်ခံ → "မိတ္တူသေး" ရွေးပါ
- Speed ပြောင်းရင် အသံ pitch ပြောင်း၊ 0.6x အောက် / 2.2x အထက် မူရင်းအသံ ပိတ်
- Cut preview က မူရင်းအပိုင်းပဲ ပြ (effect မပါ)
- Tab/app ကူးရင် render ရပ်/နှေးနိုင်
- AI ရဲ့ plan နဲ့ မြန်မာ စာတန်း မှန်ကန်မှုကို Render မလုပ်ခင် ကိုယ်တိုင် စစ်ပါ
- Model အမည်တွေ အချိန်ကြာရင် ပြောင်းနိုင် → "Custom model ID" မှာ ရိုက်ထည့်ပါ
- Upload ဖိုင်ကို ခွဲခြမ်းပြီးရင် ဖျက်ခိုင်းပါတယ်။ Cancel/error/tab ပိတ်ရင် Google ဘက်မှာ ခဏ ကျန်နိုင်ပါတယ် (အလိုလို သက်တမ်းကုန်)

## စမ်းပြီးတာ / မစမ်းရသေးတာ
**စမ်းပြီး** (ကွန်ပျူတာ headless Chrome + Apache subfolder): UI ခလုတ်များ၊ key save/clear၊ error များ၊ render (WebCodecs + MediaRecorder)၊ effects 15 + blur fill၊ transitions 13၊ download၊ cancel။ Gemini ကို **အတု (mock)** နဲ့ စမ်းထားပါတယ်။

**မစမ်းရသေး:** Google Gemini အစစ် (upload + plan)၊ Android / Helio G25 ဖုန်း အစစ်၊ XAMPP on Windows၊ Safari/Firefox။

### သင် စစ်ရန်
1. **Test** ခလုတ် → Connected ဖြစ်ရမယ်
2. ၁၀ စက္ကန့်လောက် ဗီဒီယိုတိုနဲ့ AI plan အရင်စမ်း
3. ဖုန်းမှာ `test.html` → Run test → report ကို Copy
မရရင် error စာသား (API key မပါအောင်) နဲ့ test report ကို ပို့ပါ။

## License
mediabunny, @mediabunny/aac-encoder (`public/vendor/*.LICENSE`)၊ AAC encoder ထဲမှာ FFmpeg (LGPL)၊ Noto Sans Myanmar (`public/fonts/OFL.txt`)
