const poster = (path) => path ? `https://image.tmdb.org/t/p/w500${path}` : '';
let serverConfigRequest;
async function isTmdbConfigured() {
    if (!serverConfigRequest) {
        serverConfigRequest = fetch('/api/config')
            .then((response) => {
                if (!response.ok) throw new Error('Backend configuration is unavailable.');
                return response.json();
            })
            .then((config) => config.tmdbConfigured)
            .catch((error) => {
                serverConfigRequest = undefined;
                throw error;
            });
    }
    return serverConfigRequest;
}
export async function searchMovies(query = 'popular', filters = {}) {
    if (!await isTmdbConfigured()) return [];
    const params = new URLSearchParams({
        query,
        ...(filters.genre && {
            with_genres: filters.genre
        }),
        ...(filters.year && {
            year: filters.year
        })
    });
    const response = await fetch(`/api/tmdb/search/movie?${params}`);
    if (!response.ok) throw new Error('Movie service unavailable.');
    const data = await response.json();
    return data.results.map((item) => ({
        id: `movie-${item.id}`,
        sourceId: item.id,
        type: 'movie',
        title: item.title,
        year: item.release_date?.slice(0, 4) || '—',
        rating: item.vote_average?.toFixed(1) || '—',
        image: poster(item.poster_path),
        summary: item.overview
    }));
}
export async function searchBooks(query) {
    const params = new URLSearchParams({ q: query, maxResults: '20' });
    const response = await fetch(`/api/books/search?${params}`);
    if (!response.ok) throw new Error('Book service unavailable.');
    const data = await response.json();
    return (data.items || []).map((item) => {
        const info = item.volumeInfo;
        return {
            id: `book-${item.id}`,
            sourceId: item.id,
            type: 'book',
            title: info.title,
            year: info.publishedDate?.slice(0, 4) || '—',
            rating: info.averageRating?.toFixed(1) || '—',
            image: info.imageLinks?.thumbnail?.replace('http:', 'https:') || '',
            summary: info.description || 'No description available.',
            author: info.authors?.join(', ') || 'Unknown author'
        };
    });
}
export async function getMovieDetails(id) {
    const response = await fetch(`/api/tmdb/movie/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error('Could not load details.');
    return response.json();
}
export const demoStories = [{
    id: 'demo-1',
    type: 'movie',
    title: 'Add your first search',
    year: '—',
    rating: '★',
    image: '',
    summary: 'Set TMDB_API_KEY on the backend to search the full film catalogue.'
}, {
    id: 'demo-2',
    type: 'book',
    title: 'The shelves are waiting',
    year: '—',
    rating: '★',
    image: '',
    summary: 'Book search works immediately through the Google Books API.'
}];
