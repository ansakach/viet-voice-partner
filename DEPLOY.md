# Nói Tiếng Việt - Deployment Guide (Free Version)

## 1. Set up Supabase

1. Go to [supabase.com](https://supabase.com) and create a free project
2. In the SQL Editor, run the contents of `supabase-schema.sql`
3. Go to Settings > API and copy your project URL and anon key
4. Go to Authentication > URL Configuration and add your Vercel domain to Redirect URLs

## 2. Get API Key

Only one paid API: **Anthropic Claude Haiku**

- Get a Claude API key at [console.anthropic.com](https://console.anthropic.com)

Speech recognition and text-to-speech are handled by the browser for free.

## 3. Push to GitHub

1. Create a new repository on [github.com](https://github.com)
2. In Terminal, navigate to this project folder and run:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
git push -u origin main
```

## 4. Deploy to Vercel

1. Go to [vercel.com](https://vercel.com) and import the repo
2. Add these environment variables:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
ANTHROPIC_API_KEY=your-claude-key
```

3. Deploy

## 5. Create Teacher Account

1. Go to your deployed app and sign up
2. Select "Giáo viên" as role
3. In Supabase dashboard, verify the profile has role = 'teacher'

## 6. Add Students

Students sign up themselves at /signup and select "Sinh viên" as role.

## How Speech Works (Free)

- **Speech-to-text**: Browser Web Speech API (SpeechRecognition). Works best in Chrome. Vietnamese language code: vi-VN.
- **Text-to-speech**: Browser SpeechSynthesis API. Uses the device's built-in Vietnamese voice at 0.85x speed.

No OpenAI or Google Cloud API keys needed.

## Cost Estimates (30 students, 15 weeks)

- Claude Haiku: ~$1-2/semester
- Supabase: Free tier
- Vercel: Free tier
- **Total: ~$1-2/semester**
