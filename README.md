<div align="center">

# Third Place

**Find cafes, study spots and community events in NYC.**

A medium-fidelity mobile app prototype, built to run in the browser inside a phone frame.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A520.19-339933?logo=nodedotjs&logoColor=white)
![ngrok](https://img.shields.io/badge/Shared_via-ngrok-1F1E37?logo=ngrok&logoColor=white)

</div>

---

## Features

- **Home tabs:** *Explore* (recommendations based on your preferences), *My Plans* (events you RSVP'd to and events you host) and *Browse All*.
- **Search** across events and places, with filters (seating, WiFi, open till, noise level, power, laptop friendly, sort) once you've searched for something.
- **Voice search** using the browser's speech recognition. It understands requests like *"find me a quiet place to play chess"* and reads the answer aloud.
- **Create Event** with date, time, location, price, capacity and tags (accessibility, setting, pets, vibe, ages).
- **RSVP** to events and see them under *My Plans*.
- **Preferences** for interests, distance, cost and accessibility.

## Run locally

**You need:** [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
git clone git@github.com:Pavithra-Rajan/Third-Place.git
cd Third-Place
npm install
npm run dev
```

Open **http://localhost:3000**.

### Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on port 3000 |
| `npm run build` | Build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Type-check with TypeScript |
| `npx tsx --test src/utils/thirdPlaceLogic.test.ts` | Run the logic tests |

## Share it on your phone with ngrok

[ngrok](https://ngrok.com/) gives your local server a public **HTTPS** link, so you can open the app on a real phone or send it to someone.

HTTPS matters here since browsers only allow microphone access on secure pages.

1. **Install ngrok** and sign up for a free account at [ngrok.com](https://ngrok.com/).
2. **Add your auth token** (once per machine). Copy it from the [ngrok dashboard](https://dashboard.ngrok.com/get-started/your-authtoken):
   ```bash
   ngrok config add-authtoken <YOUR_NGROK_TOKEN>
   ```
3. **Start the app** in one terminal:
   ```bash
   npm run dev
   ```
4. **Start the tunnel** in a second terminal:
   ```bash
   ngrok http 3000
   ```
5. **Open the link** ngrok prints next to `Forwarding` (it looks like `https://xxxx.ngrok-free.app`) on your phone.

Notes:
- The dev server already accepts ngrok hostnames (`allowedHosts: true` in `vite.config.ts`), so no config change is needed.
- The link only works while both terminals are running. 


## Project structure

```
src/
├── App.tsx              # Screens, navigation and app state
├── components/          # Home, Search, Event/Place detail, Create Event, Voice search, ...
├── data/                # Mock events and places
├── types/               # Shared TypeScript types
└── utils/               # Search, filtering, voice search logic and tests
```

## Contributors

- Pavithra Rajan ([@Pavithra-Rajan](https://github.com/Pavithra-Rajan))
- Anna Susan Cherian ([@annasuzan](https://github.com/annasuzan))
- Apoorva Menon ([@Apoorva-Menon](https://github.com/Apoorva-Menon))
