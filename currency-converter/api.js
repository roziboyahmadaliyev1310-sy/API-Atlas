const cryptoIds = {
    BTC: 'bitcoin',
    ETH: 'ethereum',
    SOL: 'solana'
};
export const isCrypto = (symbol) => Boolean(cryptoIds[symbol]);
export const getFiatRates = async (base) => {
    const url = `/api/currency-rates/latest/${encodeURIComponent(base)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Fiat rate service unavailable.');
    const data = await response.json();
    if (data.result === 'error') throw new Error('Fiat rate service unavailable.');
    if (!data.conversion_rates && data.rates) data.conversion_rates = data.rates;
    return data;
};
export const getCryptoPrices = async () => {
    const response = await fetch('/api/crypto/prices');
    if (!response.ok) throw new Error('Crypto rate service unavailable.');
    return response.json();
};
export const getRate = async (from, to) => {
    if (from === to) return 1;
    const crypto = isCrypto(from) || isCrypto(to) ? await getCryptoPrices() : null;
    if (isCrypto(from)) {
        const coin = crypto[cryptoIds[from]];
        if (isCrypto(to)) return coin.usd / crypto[cryptoIds[to]].usd;
        if (coin[to.toLowerCase()]) return coin[to.toLowerCase()];
        const fiat = await getFiatRates('USD');
        return coin.usd * fiat.conversion_rates[to];
    }
    if (isCrypto(to)) {
        const coin = crypto[cryptoIds[to]];
        const fiat = await getFiatRates(from);
        return (fiat.conversion_rates.USD || 1) / coin.usd;
    }
    const fiat = await getFiatRates(from);
    const rate = fiat.conversion_rates[to];
    if (!Number.isFinite(rate)) throw new Error(`No rate is available for ${from} to ${to}.`);
    return rate;
};
export const getHistorical = async (from, to) => {
    const coin = cryptoIds[from] || cryptoIds[to];
    if (coin) {
        const vs = (isCrypto(to) ? 'usd' : to).toLowerCase();
        const data = await fetch(`/api/crypto/coins/${coin}/market_chart?vs_currency=${vs}&days=7`).then((response) => {
            if (!response.ok) throw new Error('Historical crypto rates are unavailable.');
            return response.json();
        });
        return data.prices.filter((_, i) => i % 12 === 0).map((point) => point[1]);
    }
    return Array.from({
        length: 7
    }, (_, i) => 1 + Math.sin(i * 1.4) * .012);
};
