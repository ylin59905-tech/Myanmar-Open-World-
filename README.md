# 🛕 «ရွှေမြန်မာ» — ဥပဒေမဲ့မြို့ (Myanmar Open World)

လူတွေသာ ဥပဒေမရှိရင် ဘာတွေလုပ်ကြမလဲဆိုတာ စမ်းသပ်တဲ့ multiplayer open-world ဂိမ်း။
ရဲမရှိ၊ mission မရှိ၊ safe zone မရှိ — အကျိုးဆက်က ကစားသူအချင်းချင်းနဲ့ ပတ်ဝန်းကျင်ကပဲ လာမယ်။

- 🌍 မြန်မာ open world တစ်ခုတည်း — ရွှေတိဂုံစေတီ၊ ပုဂံဘုရားများ၊ လက်ဖက်ရည်ဆိုင်လမ်း၊
  လက်နက်ဆိုင်၊ မုန့်ဆိုင်၊ ဈေး၊ ရုပ်ရှင်ရုံ (ဝင်လို့ရ)၊ တိုက်ခန်းများ၊ ကားဂိတ်ကြီး၊
  လေယာဉ်ကွင်း (လေယာဉ် တက်/ဆင်း)၊ ကုန်းကျော်တံတား (တက်လို့ရ)၊ မြစ်ကမ်းဆိပ်
- 📧 Gmail OTP နဲ့ အကောင့်ဖွင့်/ဝင် — ဝင်ပြီးရင် တန်းဂိမ်းထဲရောက်၊ နောက်တစ်ခါ ဝင်စရာမလို
- 👥 အားလုံး world တစ်ခုတည်းမှာ ဆုံကြ — အချင်းချင်း မြင်ရ၊ စကားပြောလို့ရ (chat)၊
  ကျပ်/အစား ပေးလို့ရ၊ တိုက်လို့လည်းရ (PvP နေရာတိုင်း)
- 🌞🌙 Day & Night (server အချိန် အားလုံးတူ) — ညကျ လမ်းမီးလင်း၊ ညသတ္တဝါတွေ ထွက်လာ
- ⭐ တစ်ရက်ထက်ပို ရှင်သန်ရင် Level တက် (+၂၀၀ ကျပ်)
- 🍜 ဆာလောင်မှုစနစ် — မုန့်ဆိုင်/ဈေးက ဝယ်စား၊ မစားရင် အသက်ကျ
- ⚔️ လက်နက်ဆိုင် — တုတ် → ဓား → သေနတ်၊ သေရင် ကျပ်/အစား ကျန်ရစ်ခဲ့ (သူများကောက်လို့ရ)
- 👤 ဘယ်ဘက်အပေါ် Profile tab — နာမည်/ပုံ ပြောင်းလို့ရ၊ ခေါင်းပေါ်မှာ ပေါ်
- 👀 Admin Panel (`/admin`) — လူတိုင်းရဲ့ အချက်အလက်နဲ့ အပြုအမူ မှတ်တမ်း စောင့်ကြည့်ဖို့ (ကြည့်ရုံပဲ)
- 📱 Android APK client လည်း ပါပြီးသား (`shwe-myanmar.apk`)

> ⚠️ **အရေးကြီး:** APK ဖြစ်ဖြစ် website ဖြစ်ဖြစ်၊ လူတိုင်း world တစ်ခုတည်းမှာ ဆုံဖို့၊
> Gmail OTP အကောင့်တွေနဲ့ Admin Panel အလုပ်လုပ်ဖို့ **server က VPS ပေါ်မှာ
> အမြဲလည်နေဖို့ လိုပါတယ်**။ APK က အဲဒီ server ကို ချိတ်ဆော့တဲ့ client ပဲ ဖြစ်ပါတယ်။

---

## ၁။ ကိုယ့်စက်မှာ စမ်းချင်ရင် (Local)

Node.js 18+ လိုပါတယ်။

```bash
npm install
npm start
```

Browser မှာ `http://localhost:3000` ဖွင့်ပါ။
SMTP မသတ်မှတ်ထားရင် **dev mode** ဖြစ်ပြီး OTP ကုဒ်ကို server console မှာ ပြပေးပါမယ်
(စမ်းဖို့ပဲ ကောင်းပါတယ် — တကယ့်ကစားသူတွေအတွက်တော့ email ပို့ဖို့ လိုပါတယ်)။

Admin Panel: `http://localhost:3000/admin`
(ကိုယ့် Gmail ကို `ADMIN_EMAILS` မှာ ထည့်ထားမှ ဝင်လို့ရမယ်)

## ၂။ VPS + Coolify နဲ့ တင်နည်း (အကြံပြု)

1. ဒီ project ကို GitHub repo တစ်ခုမှာ push လုပ်ပါ (သို့ zip ကို server ပေါ် တင်ပါ)။
2. Coolify မှာ **New Resource → Application → GitHub** (သို့ Dockerfile) ရွေးပါ။
   Build pack ကို **Dockerfile** ထားပါ။ Port က **3000**။
3. **Environment Variables** မှာ အောက်က env တွေ ထည့်ပါ (အနည်းဆုံး `ADMIN_EMAILS` နဲ့ SMTP)။
4. **Persistent Storage** မှာ volume တစ်ခု ထည့်ပါ — mount path: `/app/data`
   (အကောင့်တွေ၊ level တွေ၊ မှတ်တမ်းတွေ ဒီထဲမှာ သိမ်းပါတယ်။ မထည့်ရင် redeploy လုပ်တိုင်း ပျောက်မယ်)
5. Domain ချိတ်ပြီး **Deploy** လုပ်ပါ။ HTTPS ရရင် ပိုကောင်းပါတယ်
   (APK က http လည်း ရပါတယ်၊ ဒါပေမဲ့ https က လုံခြုံပါတယ်)။
6. ကစားသူတွေကို domain link ပို့ရုံပဲ — Gmail OTP နဲ့ ဝင်ပြီး တန်းဆော့လို့ရပြီ။
   Admin Panel က `https://your-domain/admin` မှာ ရှိပါတယ်။

Docker Compose နဲ့ တင်ချင်ရင်:

```bash
cp .env.example .env   # ပြီးရင် .env ကို ပြင်ပါ
docker compose up -d --build
```

## ၃။ Environment Variables

| Variable | အဓိပ္ပာယ် |
|---|---|
| `PORT` | Server port (default `3000`) |
| `DATA_DIR` | Data သိမ်းတဲ့နေရာ (Docker မှာ `/app/data`) |
| `ADMIN_EMAILS` | Admin Panel ဝင်ခွင့်ရှိတဲ့ Gmail တွေ (ကော်မာခွဲ) — **ကိုယ့် Gmail ထည့်ပါ** |
| `SMTP_HOST` / `SMTP_PORT` | ပုံမှန် `smtp.gmail.com` / `587` |
| `SMTP_USER` / `SMTP_PASS` | OTP ပို့မယ့် Gmail နဲ့ **App Password** |
| `SMTP_FROM` | ပို့သူလိပ်စာ (ပုံမှန် `SMTP_USER` နဲ့ အတူတူ) |
| `SESSION_SECRET` | (ရွေးချယ်) မထည့်ရင် data volume ထဲမှာ အလိုအလျောက် ဖန်တီးသိမ်းပါတယ် |
| `DAY_LENGTH_SEC` | ဂိမ်းထဲ တစ်ရက် = စက္ကန့်ဘယ်လောက် (default `600` = ၁၀ မိနစ်) |
| `CLOCK_START_HOUR` | Server စတဲ့အချိန် ဂိမ်းထဲနာရီ (default `8`) |
| `ENEMY_DAMAGE` | ညသတ္တဝါ တစ်ချက်ထိခိုက်မှု (default `7`) |

> 📧 **တကယ့် OTP email ပို့ဖို့ ကိုယ့်ရဲ့ Gmail/SMTP အချက်အလက် လိုပါတယ်။**
> `SMTP_USER`/`SMTP_PASS` မထည့်ထားရင် ကုဒ်တွေ email မရောက်ဘဲ server log မှာပဲ ပေါ်ပါမယ်။

### Gmail App Password ရယူနည်း

1. Gmail အကောင့်မှာ **2-Step Verification** ဖွင့်ထားပါ။
2. https://myaccount.google.com/apppasswords ကို သွားပါ။
3. App name တစ်ခုခု (ဥပမာ `Shwe Myanmar Game`) ပေးပြီး **Create** လုပ်ပါ။
4. ရလာတဲ့ စာလုံး ၁၆ လုံး password ကို `SMTP_PASS` မှာ ထည့်ပါ
   (Gmail ပုံမှန် password မဟုတ်ပါ)။
5. `SMTP_USER` နဲ့ `SMTP_FROM` မှာ အဲဒီ Gmail လိပ်စာ ထည့်ပါ။

## ၄။ Android APK

`shwe-myanmar.apk` ကို ဖုန်းမှာ install လုပ်ပါ။ ပထမဆုံးဖွင့်ရင် login screen အောက်က
**Server: … [ပြောင်းမယ်]** ကို နှိပ်ပြီး ကိုယ့် server လိပ်စာ ထည့်ပါ။ ဥပမာ:

- `https://game.example.com`
- `http://203.0.113.10:3000`

တစ်ခါထည့်ထားရင် မှတ်ထားပေးပါတယ်။ နောက်ပိုင်း Gmail OTP နဲ့ ဝင်ပြီး တန်းဆော့ရုံပဲ။
APK ပြန်ဆောက်ချင်ရင် `android/build-apk.sh` ကို ကြည့်ပါ
(Android SDK + Java လိုပါတယ်; `android/shwe-myanmar.keystore` ကို သိမ်းထားပါ —
ပျောက်ရင် update APK တွေကို အဟောင်းပေါ် တင်လို့ မရတော့ပါ)။

## ၅။ ဆော့နည်း

- 📱 ဖုန်း: ဘယ်ဘက် joystick နဲ့ သွား၊ ညာဘက် မျက်နှာပြင်ဆွဲပြီး ကြည့်၊
  🏃 ပြေး၊ ⬆️ ခုန်၊ ⚔️ တိုက်၊ ဆိုင်နားရောက်ရင် 🛒၊ လူနားရောက်ရင် 🤝 ပေါ်လာမယ်
- 💻 ကွန်ပျူတာ: `WASD` သွား၊ mouse ဆွဲကြည့်၊ `Shift` ပြေး၊ `Space` ခုန်၊
  `F` တိုက်၊ `E` ဆိုင်/ပေး၊ `Enter` chat
- Graphic အရည်အသွေး (Low/Medium/High) ကို Profile tab ထဲမှာ ပြောင်းလို့ရပါတယ်

---

# English

**«Shwe Myanmar»** is a lawless-world social-experiment multiplayer open-world
game set in a Myanmar city: golden pagodas (Shwedagon, Bagan), tea-shop street,
weapon shop, snack shop, market, enterable cinema, apartments, bus terminal,
airport with a taking-off plane, a walkable flyover, and a river jetty.
No police, no missions, no safe zones — consequences come only from other
players and the environment.

- Gmail OTP accounts; login goes straight into the one shared world;
  returning players skip login.
- Server-synced day/night, night creatures, hunger, food, weapons
  (stick → knife → gun), PvP anywhere, death drops loot, chat, giving
  currency/food, level = days survived.
- Profile tab (top-left) for name/photo; name + photo + level above heads.
- View-only Admin Panel at `/admin` (only `ADMIN_EMAILS`): player info,
  positions/areas, and timestamped behavior history (logins, kills, deaths,
  looting, purchases, gifts, level-ups, chat).
- Android APK client included (`shwe-myanmar.apk`).

> The APK and website are both clients of the same server. The shared world,
> OTP accounts, and admin panel require the server running on a VPS.

## Run locally

```bash
npm install
npm start        # http://localhost:3000  (admin: /admin)
```

Without SMTP settings the server runs in **dev mode**: OTP codes are printed
to the server console instead of emailed.

## Deploy (VPS + Coolify)

1. Push this project to a GitHub repo (or upload the zip).
2. Coolify → New Resource → Application, build pack **Dockerfile**, port **3000**.
3. Set environment variables (at minimum `ADMIN_EMAILS` and the SMTP vars).
4. Add a persistent volume mounted at **`/app/data`** (accounts/levels/logs).
5. Attach a domain (HTTPS recommended) and deploy.

Or with Docker Compose: `cp .env.example .env`, edit `.env`, then
`docker compose up -d --build`.

## Environment variables

See `.env.example`. Real OTP email requires **your own** Gmail/SMTP
credentials: enable 2-Step Verification, create an **App Password** at
https://myaccount.google.com/apppasswords, and set `SMTP_USER`,
`SMTP_PASS` (the 16-character app password), `SMTP_FROM`,
`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`. Set `ADMIN_EMAILS` to your
Gmail address (comma-separated for several admins).

## APK

Install `shwe-myanmar.apk`, tap **Server: … [ပြောင်းမယ်]** on the login
screen once, and enter your server address (e.g. `https://game.example.com`
or `http://203.0.113.10:3000`). It is remembered afterwards.
To rebuild: `android/build-apk.sh` (needs Android SDK + Java; keep
`android/shwe-myanmar.keystore` safe or future APKs won't install as updates).

## Tech

Single Node.js server (only dependency: `ws`), JSON-file persistence with
atomic writes, Three.js client from CDN, procedural hero models with
longyi + shirt and idle/walk/run/jump/attack/death animation, instanced
trees/lamps, shadow maps + ACES tone mapping, Low/Medium/High quality
setting (Medium default for phones).
