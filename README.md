# Roadster Drop

A web game: a car rides a loop-the-loop, drops off a gantry, and you hold to fire downward thrusters to land it under 2 m/s.

- **Unlock gate**: players paste the link to the post where they saw the game (TikTok, Instagram, X, YouTube Shorts, Facebook, Snapchat). Links are format-checked only.
- **Levels**: higher drops, less gas, a landing pad from level 2, wind from level 3. One crash ends the run.
- **Scoring**: base + softness + gas left + pad bonus, times a ×0.25-per-level combo.
- **Leaderboard**: all-time and weekly, best score per name, stored in Postgres.
- **Garage**: 7 car paints unlocked by progress (saved in the browser).
- **Share card**: 1080×1350 PNG score card, native share or download.
- **Tips**: USDT (TRC20) address with QR code and copy button.

## Run locally
```
npm install
npm start          # http://localhost:3000, in-memory scores
```
Set `DATABASE_URL` to use Postgres. All tables live in their own `roadster_drop` schema (created on boot), so the game can safely share a database with other apps. Optional `RUN_SECRET` keeps run tokens valid across restarts.

## Deploy (Railway)
Add a Postgres database, then set `DATABASE_URL=${{Postgres.DATABASE_URL}}` on the app service.
