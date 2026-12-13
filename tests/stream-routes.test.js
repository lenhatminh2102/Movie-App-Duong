const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');

process.env.PROVIDERS = 'kkphim,phim4k';
const { KKphimProvider } = require('../src/providers/kkphim');
const { Phim4kProvider } = require('../src/providers/phim4k');

test('animated feature with Full metadata is a playable movie even from an old series card', async t => {
  const slug = 'conan-full-fixture';
  const upstream = {
    slug, name: 'Phim hoạt hình dài', type: 'hoathinh', episode_current: 'Full', episode_total: 1
  };
  t.mock.method(KKphimProvider.prototype, 'request', async () => ({
    status: true,
    movie: upstream,
    episodes: [{server_name:'Vietsub',server_data:[
      {name:'Full',slug:'full',link_m3u8:'https://example.test/conan.m3u8'}
    ]}]
  }));
  const { providerMovieType } = require('../src/utils');
  assert.equal(providerMovieType(upstream), 'movie');
  assert.equal(providerMovieType({...upstream,episode_current:'Tập 1',episode_total:12}), 'series');
  assert.equal(providerMovieType({...upstream,episode_total:12}, [{items:[{name:'Full'}]}]), 'series');

  const server = express().use(require('../src/routes')).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { meta } = await fetch(`${base}/meta/series/kk_${slug}.json?web=1`).then(r => r.json());
  assert.equal(meta.type, 'movie');
  assert.equal(meta.videos, undefined);
  const legacy = await fetch(`${base}/meta/series/kk_${slug}.json`).then(r => r.json());
  assert.equal(legacy.meta.type, 'series');
  assert.equal(legacy.meta.videos[0].id, `kk_${slug}:1:1`);
  const { streams } = await fetch(`${base}/stream/movie/${meta.id}.json?web=1`).then(r => r.json());
  assert.equal(streams[0].url, 'https://example.test/conan.m3u8');
});

test('movie backup route skips wrong editions and returns the matching alternate source', async t => {
  const lookups = [];
  t.mock.method(KKphimProvider.prototype, 'detail', async () => ({
    type: 'movie', name: 'Phim kiểm thử', originalName: 'Test Film', year: 2025, imdbId: 'tt12345'
  }));
  t.mock.method(Phim4kProvider.prototype, 'search', async () => [
    { slug: 'older', originalName: 'Test Film', year: 1990 },
    { slug: 'other-imdb', originalName: 'Test Film', year: 2025, imdbId: 'tt99999' },
    { slug: 'series', type: 'series', originalName: 'Test Film', year: 2025 },
    { slug: 'matching', originalName: 'Test Film', year: 2025 }
  ]);
  t.mock.method(Phim4kProvider.prototype, 'streamsFromSlug', async slug => {
    lookups.push(slug);
    return [{ name: 'Phim4K · Vietsub', url: 'https://example.test/film.m3u8' }];
  });

  const server = express().use(require('../src/routes')).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/stream/movie/kk_fixture.json?web=1&alternates=1`);
  assert.equal(response.status, 200);
  const { streams } = await response.json();
  assert.deepEqual(lookups, ['matching']);
  assert.equal(streams[0].name, 'Phim4K · Vietsub');
});

test('actor search returns playable provider cards and rejects wrong year and type', async t => {
  const previousToken = process.env.TMDB_READ_TOKEN;
  delete process.env.TMDB_READ_TOKEN;
  t.after(() => {
    if (previousToken === undefined) delete process.env.TMDB_READ_TOKEN;
    else process.env.TMDB_READ_TOKEN = previousToken;
  });
  const requests = [];
  const fetchLocal = global.fetch;
  t.mock.method(global, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.hostname !== 'api.themoviedb.org') return fetchLocal(input, options);
    requests.push({ path: url.pathname, query: url.searchParams.get('query'), authorization: options.headers.Authorization });
    if (url.pathname === '/3/search/person') return Response.json({ results: [{ id: 21, name: 'Diễn viên A' }] });
    return Response.json({ cast: [
      { id: 1, media_type: 'movie', title: 'Action Film', release_date: '2024-06-01', popularity: 12 },
      { id: 2, media_type: 'tv', name: 'Missing Show', first_air_date: '2019-01-01' }
    ] });
  });
  t.mock.method(KKphimProvider.prototype, 'search', async title => title === 'Action Film' ? [
    { slug: 'old-version', name: 'Action Film', type: 'movie', year: 1990 },
    { slug: 'wrong-type', name: 'Action Film', type: 'series', year: 2024 },
    { slug: 'action-film', name: 'Phim hành động', originalName: 'Action Film', type: 'movie', year: 2024 }
  ] : []);
  t.mock.method(Phim4kProvider.prototype, 'search', async () => []);

  const server = express().use(require('../src/routes')).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const search = `http://127.0.0.1:${server.address().port}/api/actor-search?q=${encodeURIComponent('Diễn viên A')}`;
  assert.deepEqual(await fetch(search).then(response => response.json()), { metas: [] });
  assert.equal(requests.length, 0);

  process.env.TMDB_READ_TOKEN = 'mock-token';
  const { metas } = await fetch(search).then(response => response.json());
  assert.deepEqual(metas.map(movie => [movie.id, movie.type, movie.name]), [['kk_action-film', 'movie', 'Phim hành động']]);
  assert.deepEqual(requests, [
    { path: '/3/search/person', query: 'Diễn viên A', authorization: 'Bearer mock-token' },
    { path: '/3/person/21/combined_credits', query: null, authorization: 'Bearer mock-token' }
  ]);
});
