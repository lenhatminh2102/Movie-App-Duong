'use strict';

const { cached, getJson, normTitle } = require('./utils');

const API_ROOT = 'https://api.themoviedb.org/3';
const CACHE_TTL = 15 * 60 * 1000;

async function tmdb(path, params) {
  const url = new URL(API_ROOT + path);
  url.search = new URLSearchParams(params);
  return getJson(url, {
    headers: { Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}` },
    timeout: 3500
  });
}

async function findProviderMovie(credit, providers) {
  const type = credit.media_type === 'tv' ? 'series' : 'movie';
  const year = parseInt(credit.release_date || credit.first_air_date, 10);
  const titles = [...new Set([credit.title || credit.name, credit.original_title || credit.original_name].filter(Boolean))];
  const names = new Set(titles.map(normTitle).filter(Boolean));
  if (!year || !names.size) return null;

  for (const title of titles) {
    const results = await Promise.allSettled(providers.map(provider => provider.search(title)));
    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue;
      const match = (result.value || []).find(item => item.slug && item.type === type
        && Number(item.year) === year
        && [item.name, item.originalName].some(name => names.has(normTitle(name))));
      if (match) return providers[index].toMeta(match);
    }
  }
  return null;
}

async function searchActorMovies(query, providers) {
  if (!process.env.TMDB_READ_TOKEN || !providers.length) return [];
  return cached(`actor-search:${query.toLowerCase()}`, CACHE_TTL, async () => {
    const people = await tmdb('/search/person', { query, language: 'vi-VN' });
    if (!people) return null;
    const candidates = (people.results || []).filter(person => Number.isSafeInteger(person.id) && !person.adult);
    const exact = candidates.filter(person => normTitle(person.name) === normTitle(query));
    const actors = exact.length ? exact.slice(0, 2) : candidates.slice(0, 1);
    const filmographies = await Promise.all(actors.map(actor =>
      tmdb(`/person/${actor.id}/combined_credits`, { language: 'en-US' })
    ));
    if (filmographies.some(result => !result)) return null;

    const credits = new Map();
    for (const item of filmographies.flatMap(result => result.cast || [])) {
      if (!item.adult && ['movie', 'tv'].includes(item.media_type)) {
        credits.set(`${item.media_type}:${item.id}`, item);
      }
    }
    const popular = [...credits.values()].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 10);
    const metas = await Promise.all(popular.map(credit => findProviderMovie(credit, providers)));
    return [...new Map(metas.filter(Boolean).map(meta => [meta.id, meta])).values()];
  });
}

module.exports = { searchActorMovies };
