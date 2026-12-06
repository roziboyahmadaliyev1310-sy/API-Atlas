import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 8000;
const mimeTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp'
};

class BadRequestError extends Error {}

function json(response, status, data) {
    response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
    });
    response.end(JSON.stringify(data));
}

function getParams(searchParams, allowed) {
    const params = new URLSearchParams();
    for (const [key, value] of searchParams) {
        if (!allowed.includes(key) || value.length > 300) {
            throw new BadRequestError(`Invalid query parameter: ${key}`);
        }
        params.append(key, value);
    }
    return params;
}

async function fetchUpstream(response, url, headers = {}) {
    let upstream;
    try {
        upstream = await fetch(url, {
            headers,
            signal: AbortSignal.timeout(10000)
        });
    } catch {
        json(response, 502, { error: 'The upstream service is unavailable. Please try again later.' });
        return;
    }

    const body = await upstream.text();
    response.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'cache-control': 'no-store'
    });
    response.end(body);
}

async function handleApi(request, response, url) {
    const { pathname, searchParams } = url;
    const query = (...allowed) => getParams(searchParams, allowed);

    if (pathname === '/api/config') {
        json(response, 200, {
            tmdbConfigured: Boolean(process.env.TMDB_API_KEY),
            openWeatherConfigured: Boolean(process.env.OPENWEATHERMAP_API_KEY)
        });
        return;
    }

    if (pathname === '/api/geocoding/search') {
        const params = query('name', 'count', 'language', 'format', 'countryCode');
        await fetchUpstream(response, `https://geocoding-api.open-meteo.com/v1/search?${params}`);
        return;
    }

    if (pathname === '/api/weather/open-meteo') {
        const params = query(
            'latitude', 'longitude', 'current', 'daily', 'temperature_unit',
            'wind_speed_unit', 'timezone', 'forecast_days'
        );
        await fetchUpstream(response, `https://api.open-meteo.com/v1/forecast?${params}`);
        return;
    }

    if (pathname === '/api/weather/openweather/weather' || pathname === '/api/weather/openweather/forecast') {
        if (!process.env.OPENWEATHERMAP_API_KEY) {
            json(response, 503, { error: 'OpenWeatherMap is not configured on the server.' });
            return;
        }
        const params = query('q', 'lat', 'lon', 'units');
        params.set('appid', process.env.OPENWEATHERMAP_API_KEY);
        const endpoint = pathname.endsWith('/weather') ? 'weather' : 'forecast';
        await fetchUpstream(response, `https://api.openweathermap.org/data/2.5/${endpoint}?${params}`);
        return;
    }

    if (pathname === '/api/currencies/codes') {
        if (searchParams.size) throw new BadRequestError('This endpoint does not accept query parameters.');
        await fetchUpstream(response, 'https://api.frankfurter.dev/v1/currencies');
        return;
    }

    if (pathname === '/api/currencies/exchange') {
        const params = query('base', 'symbols');
        await fetchUpstream(response, `https://api.frankfurter.dev/v1/latest?${params}`);
        return;
    }

    const currencyBase = pathname.match(/^\/api\/currency-rates\/latest\/([A-Z]{3})$/);
    if (currencyBase) {
        if (searchParams.size) throw new BadRequestError('This endpoint does not accept query parameters.');
        const [base] = currencyBase.slice(1);
        const url = process.env.EXCHANGERATE_API_KEY
            ? `https://v6.exchangerate-api.com/v6/${encodeURIComponent(process.env.EXCHANGERATE_API_KEY)}/latest/${base}`
            : `https://open.er-api.com/v6/latest/${base}`;
        await fetchUpstream(response, url);
        return;
    }

    if (pathname === '/api/crypto/prices') {
        if (searchParams.size) throw new BadRequestError('This endpoint does not accept query parameters.');
        await fetchUpstream(
            response,
            'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd,eur,gbp,jpy,cad,aud'
        );
        return;
    }

    const cryptoHistory = pathname.match(/^\/api\/crypto\/coins\/(bitcoin|ethereum|solana)\/market_chart$/);
    if (cryptoHistory) {
        const params = query('vs_currency', 'days');
        await fetchUpstream(response, `https://api.coingecko.com/api/v3${pathname.slice('/api/crypto'.length)}?${params}`);
        return;
    }

    if (pathname === '/api/tmdb/search/movie') {
        if (!process.env.TMDB_API_KEY) {
            json(response, 503, { error: 'TMDB is not configured on the server.' });
            return;
        }
        const params = query('query', 'with_genres', 'year');
        params.set('api_key', process.env.TMDB_API_KEY);
        await fetchUpstream(response, `https://api.themoviedb.org/3/search/movie?${params}`);
        return;
    }

    const movieId = pathname.match(/^\/api\/tmdb\/movie\/(\d+)$/);
    if (movieId) {
        if (!process.env.TMDB_API_KEY) {
            json(response, 503, { error: 'TMDB is not configured on the server.' });
            return;
        }
        if (searchParams.size) throw new BadRequestError('This endpoint does not accept query parameters.');
        await fetchUpstream(
            response,
            `https://api.themoviedb.org/3/movie/${movieId[1]}?api_key=${encodeURIComponent(process.env.TMDB_API_KEY)}`
        );
        return;
    }

    if (pathname === '/api/books/search') {
        const params = query('q', 'maxResults');
        await fetchUpstream(response, `https://www.googleapis.com/books/v1/volumes?${params}`);
        return;
    }

    if (pathname === '/api/countries') {
        if (searchParams.size) throw new BadRequestError('This endpoint does not accept query parameters.');
        await fetchUpstream(response, 'https://raw.githubusercontent.com/annexare/Countries/master/dist/countries.min.json');
        return;
    }

    if (pathname === '/api/wikipedia' || pathname === '/api/wikidata') {
        const params = query(
            'action', 'generator', 'gsrsearch', 'gsrlimit', 'list', 'srsearch',
            'srnamespace', 'srlimit', 'pageids', 'prop', 'coprop', 'ggscoord',
            'ggsradius', 'ggsort', 'ggsnamespace', 'ggslimit', 'ids', 'props',
            'languages', 'format', 'origin'
        );
        const host = pathname === '/api/wikipedia' ? 'en.wikipedia.org' : 'www.wikidata.org';
        await fetchUpstream(response, `https://${host}/w/api.php?${params}`, {
            'user-agent': 'APIAtlas/1.0 (travel discovery web application)'
        });
        return;
    }

    json(response, 404, { error: 'API route not found.' });
}

async function handleStatic(request, response, pathname) {
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(pathname);
    } catch {
        json(response, 400, { error: 'Invalid URL path.' });
        return;
    }

    const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const segments = relativePath.split(/[\\/]/);
    if (segments.some((segment) => segment.startsWith('.') || segment === 'node_modules' || segment === '.venv')) {
        json(response, 404, { error: 'Not found.' });
        return;
    }
    const filePath = path.resolve(root, relativePath);
    if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
        json(response, 403, { error: 'Forbidden.' });
        return;
    }
    if (path.basename(filePath).startsWith('.')) {
        json(response, 404, { error: 'Not found.' });
        return;
    }

    try {
        const fileStat = await stat(filePath);
        const resolvedPath = fileStat.isDirectory() ? path.join(filePath, 'index.html') : filePath;
        const contents = await readFile(resolvedPath);
        response.writeHead(200, {
            'content-type': mimeTypes[path.extname(resolvedPath)] || 'application/octet-stream',
            'content-length': contents.length
        });
        response.end(request.method === 'HEAD' ? undefined : contents);
    } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') {
            json(response, 404, { error: 'Not found.' });
            return;
        }
        throw error;
    }
}

const server = createServer(async (request, response) => {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    try {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            json(response, 405, { error: 'Method not allowed.' });
            return;
        }
        if (url.pathname.startsWith('/api/')) {
            if (request.method !== 'GET') {
                json(response, 405, { error: 'Method not allowed.' });
                return;
            }
            await handleApi(request, response, url);
            return;
        }
        await handleStatic(request, response, url.pathname);
    } catch (error) {
        if (error instanceof BadRequestError) {
            json(response, 400, { error: error.message });
            return;
        }
        console.error('Request failed.', error);
        json(response, 500, { error: 'The server could not complete the request.' });
    }
});

server.listen(port, () => {
    console.log(`API Atlas is running at http://localhost:${port}`);
});
