# API Atlas

The homepage is a global travel hub linking the destination planner, weather, currency, and media tools.

Four modular Vanilla JavaScript applications:

- `weather-travel/` - geolocation weather, five-day forecast, units, and travel recommendations.
- `currency-converter/` - fiat and crypto conversion, swap control, persistence, and a Chart.js trend view.
- `media-library/` - TMDB movie search, Google Books search, detail modal, and a local saved list.
- `trip-planner/` - live city or country search with nearby place suggestions and a seven-day itinerary.

The trip planner gets country/capital data from [Countries](https://github.com/annexare/Countries), worldwide city coordinates and live city suggestions from Open-Meteo, named attraction coordinates and popular nearby place suggestions from Wikipedia (ranked with Wikidata sitelinks). Attraction lookup samples multiple nearby areas and searches landmark, museum, monument, park, temple, and related articles; the planner also exposes additional results beyond the seven-day itinerary. Country searches start in the country's capital; entering a city with its country (for example, `Paris, France`) disambiguates duplicate city names. These services need an internet connection; suggestions are based on available Wikipedia coverage and cannot guarantee every attraction or a definitive popularity ranking.

## Run

The Node.js backend serves the apps and proxies external API requests. Use Node.js 20.6 or newer:

```sh
cp .env.example .env
npm start
```

Open `http://localhost:8000/`. For live backend reloads during development, use `npm run dev`.

## API keys

The optional API keys are read by the backend from `.env`; they are not exposed in browser code:

- `TMDB_API_KEY` enables movie search in the media library. Book search works without a key.
- `OPENWEATHERMAP_API_KEY` enables OpenWeatherMap; without it, weather uses Open-Meteo.
- `EXCHANGERATE_API_KEY` optionally selects ExchangeRate-API; without it, fiat rates use the open.er-api service.

Do not commit `.env`. The backend exposes only fixed, read-only routes for the services used by the apps.
