# SmogWise 🌫️

**SmogWise** is an AI-powered urban air pollution assistant designed to help people make informed everyday decisions during periods of poor air quality.

It combines air-quality data, deterministic environmental analysis and AI-assisted recommendations to help users understand pollution conditions, reduce exposure and adopt more sustainable habits.

## Features

- **Air Quality Dashboard:** View air quality information and pollution conditions for selected locations.
- **AQI Insights:** Understand AQI categories, pollution trends and their implications.
- **Pollution Forecast:** Explore available forecast data and relatively lower-pollution periods.
- **Personalized Daily Planner:** Get recommendations tailored to lifestyle and household preferences.
- **Indoor Air Guidance:** Receive practical ventilation and indoor pollution-reduction suggestions.
- **Sustainable Alternatives:** Explore more sustainable everyday choices.
- **Impact Estimation:** Understand estimated environmental impacts of selected actions.
- **AI Assistant:** Interact with an AI-powered assistant for pollution-related guidance.

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Gemini API
- Open-Meteo Air Quality API
- Zod
- Vercel

*The technology list should be updated to reflect the actual dependencies and services used by the project.*

## Architecture

SmogWise combines deterministic domain logic with AI-assisted recommendations.

- Deterministic logic handles AQI interpretation, pollution-window analysis, ventilation guidance and impact calculations where implemented.
- Open-Meteo provides air-quality and related environmental data.
- Gemini is integrated through the server-side API for AI-assisted planning and conversations.
- Validation and server-side request handling are used to support safer API interactions.

## Running Locally

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/SmogWise.git
cd SmogWise
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create the required local environment file based on the project's `.env.example`.

Add the required API keys and configuration values.

**Never commit API keys or secrets.**

### 4. Start the development server

```bash
npm run dev
```

### 5. Build for production

```bash
npm run build
```

## Limitations

- Air-quality information may represent grid-level estimates rather than measurements at an exact street or indoor location.
- Forecasts are estimates and are not guarantees of safe environmental conditions.
- Impact calculations represent estimates based on assumptions and available inputs.

## Project Status

An ongoing AI-assisted development project focused on making urban air pollution information and everyday mitigation strategies more accessible.

---

*Built as an AI-assisted development project.*
