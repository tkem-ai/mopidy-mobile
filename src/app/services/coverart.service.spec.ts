import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MockConnectionService, provideMockConnection } from '../../testing/connection';
import { image, track } from '../../testing/mopidy';
import { Model } from '../models';
import { ArchiveCoverart, CoverartService, MopidyCoverart } from './coverart.service';
import { LoggingService } from './logging.service';

describe('CoverartService', () => {
  let service: CoverartService;
  let logging: LoggingService;
  let mopidy: { getImages: ReturnType<typeof vi.fn> };
  let archive: { getImages: ReturnType<typeof vi.fn> };

  const a = track('local:track:a');
  const b = track('local:track:b');
  const c = track('local:track:c');

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mopidy = { getImages: vi.fn().mockResolvedValue({}) };
    archive = { getImages: vi.fn().mockResolvedValue({}) };
    TestBed.configureTestingModule({
      providers: [
        { provide: MopidyCoverart, useValue: mopidy },
        { provide: ArchiveCoverart, useValue: archive },
      ],
    });
    service = TestBed.inject(CoverartService);
    logging = TestBed.inject(LoggingService);
    vi.spyOn(logging, 'error');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses no providers by default', async () => {
    await expect(service.getImages([a])).resolves.toEqual({});
    expect(mopidy.getImages).not.toHaveBeenCalled();
    expect(archive.getImages).not.toHaveBeenCalled();
  });

  it('queries the selected providers', async () => {
    service.use(['mopidy']);
    await service.getImages([a]);
    expect(mopidy.getImages).toHaveBeenCalledWith([a]);
    expect(archive.getImages).not.toHaveBeenCalled();
    service.use(['archive', 'mopidy']);
    await service.getImages([b]);
    expect(archive.getImages).toHaveBeenCalledWith([b]);
    expect(mopidy.getImages).toHaveBeenCalledWith([b]);
  });

  it('reports unknown providers', () => {
    service.use(['mopidy', 'bogus', 'lastfm']);
    expect(logging.error).toHaveBeenCalledWith('Invalid coverart service bogus');
    expect(logging.error).toHaveBeenCalledWith('Invalid coverart service lastfm');
  });

  it('selects the smallest image satisfying the requested size', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({
      [a.uri]: [image('large', 300), image('small', 32), image('medium', 64)],
    });
    await expect(service.getImage(a, { width: 64, height: 64 })).resolves.toEqual(image('medium', 64));
    await expect(service.getImage(a, { width: 65, height: 65 })).resolves.toEqual(image('large', 300));
    await expect(service.getImage(a, { width: 10, height: 10 })).resolves.toEqual(image('small', 32));
    await expect(service.getImage(a)).resolves.toEqual(image('small', 32));
  });

  it('falls back to the largest image', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [image('small', 32), image('medium', 64)] });
    await expect(service.getImage(a, { width: 500, height: 500 })).resolves.toEqual(image('medium', 64));
  });

  it('prefers images of unknown size over too small ones', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [image('unknown'), image('small', 32)] });
    await expect(service.getImage(a, { width: 64, height: 64 })).resolves.toEqual(image('unknown'));
    await expect(service.getImage(a, { width: 16, height: 16 })).resolves.toEqual(image('small', 32));
  });

  it('merges images from all providers', async () => {
    service.use(['mopidy', 'archive']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [image('m', 500)] });
    archive.getImages.mockResolvedValue({ [a.uri]: [image('l', 126)], [b.uri]: [image('lb', 64)] });
    await expect(service.getImages([a, b], { width: 100, height: 100 })).resolves.toEqual({
      [a.uri]: image('l', 126),
      [b.uri]: image('lb', 64),
    });
  });

  it('returns null for items without images', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [] });
    await expect(service.getImage(a)).resolves.toBeNull();
    await expect(service.getImages([a])).resolves.toEqual({ [a.uri]: null });
  });

  it('caches results', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [image('a', 64)], [b.uri]: [] });
    await service.getImages([a, b]);
    await service.getImages([a, b]);
    expect(mopidy.getImages).toHaveBeenCalledTimes(1);
    service.clearCache();
    await service.getImages([a]);
    expect(mopidy.getImages).toHaveBeenCalledTimes(2);
  });

  it('only queries uncached items', async () => {
    service.use(['mopidy']);
    mopidy.getImages.mockResolvedValue({ [a.uri]: [image('a', 64)] });
    await service.getImages([a]);
    mopidy.getImages.mockResolvedValue({ [b.uri]: [image('b', 64)] });
    await expect(service.getImages([a, b])).resolves.toEqual({ [a.uri]: image('a', 64), [b.uri]: image('b', 64) });
    expect(mopidy.getImages).toHaveBeenLastCalledWith([b]);
  });

  it('evicts the least recently used entries', async () => {
    service.use(['mopidy']);
    service.maxCache = 2;
    mopidy.getImages.mockImplementation((models: Model[]) =>
      Promise.resolve(Object.fromEntries(models.map((model) => [model.uri, [image(model.uri, 64)]]))),
    );
    await service.getImages([a]);
    await service.getImages([b]);
    await service.getImages([a]); // a is now most recently used
    await service.getImages([c]); // evicts b
    mopidy.getImages.mockClear();
    await service.getImages([a, b, c]);
    expect(mopidy.getImages).toHaveBeenCalledTimes(1);
    expect(mopidy.getImages).toHaveBeenCalledWith([b]);
  });

  it('ignores failing providers', async () => {
    service.use(['mopidy', 'archive']);
    const error = new Error('offline');
    mopidy.getImages.mockRejectedValue(error);
    archive.getImages.mockResolvedValue({ [a.uri]: [image('l', 64)] });
    await expect(service.getImage(a)).resolves.toEqual(image('l', 64));
    expect(logging.error).toHaveBeenCalledWith('Error loading cover art', error);
  });
});

describe('MopidyCoverart', () => {
  let provider: MopidyCoverart;
  let connection: MockConnectionService;

  beforeEach(() => {
    connection = new MockConnectionService();
    TestBed.configureTestingModule({ providers: [provideMockConnection(connection)] });
    provider = TestBed.inject(MopidyCoverart);
  });

  it('gets images from the server', async () => {
    connection.mopidy.library.getImages.mockResolvedValue({
      'local:track:a': [{ __model__: 'Image', uri: 'http://img/a', width: 100, height: 100 }],
      'local:track:b': [],
      'local:track:c': null,
    });
    const result = await provider.getImages([track('local:track:a'), track('local:track:b'), track('local:track:c')]);
    expect(connection.mopidy.library.getImages).toHaveBeenCalledWith({
      uris: ['local:track:a', 'local:track:b', 'local:track:c'],
    });
    expect(result).toEqual({
      'local:track:a': [{ __model__: 'Image', uri: 'http://img/a', width: 100, height: 100 }],
      'local:track:b': [],
      'local:track:c': [],
    });
  });

  it('resolves absolute image paths against the server URL', async () => {
    connection.settings = { webSocketUrl: 'wss://mopidy.local:6680/mopidy/ws/' };
    connection.mopidy.library.getImages.mockResolvedValue({
      'local:track:a': [{ uri: '/local/images/a.jpg' }, { uri: 'http://other/b.jpg' }],
    });
    const result = await provider.getImages([track('local:track:a')]);
    expect(result['local:track:a'].map((img) => img.uri)).toEqual([
      'https://mopidy.local:6680/local/images/a.jpg',
      'http://other/b.jpg',
    ]);
  });

  it('uses http for ws servers and drops credentials', async () => {
    connection.settings = { webSocketUrl: 'ws://user:secret@192.168.1.10:6680/mopidy/ws/' };
    connection.mopidy.library.getImages.mockResolvedValue({
      'local:track:a': [{ uri: '/local/a.jpg', width: 640, height: 480 }],
    });
    const result = await provider.getImages([track('local:track:a')]);
    expect(result['local:track:a']).toEqual([{ uri: 'http://192.168.1.10:6680/local/a.jpg', width: 640, height: 480 }]);
    connection.settings = { webSocketUrl: 'wss://music.example.com/mopidy/ws/' };
    const secure = await provider.getImages([track('local:track:a')]);
    expect(secure['local:track:a'][0].uri).toBe('https://music.example.com/local/a.jpg');
  });

  it('keeps absolute paths without a server URL', async () => {
    connection.settings = { webSocketUrl: '' };
    connection.mopidy.library.getImages.mockResolvedValue({ 'local:track:a': [{ uri: '/a.jpg' }] });
    const result = await provider.getImages([track('local:track:a')]);
    expect(result['local:track:a']).toEqual([{ uri: '/a.jpg' }]);
  });

  it('skips stream URIs', async () => {
    await expect(provider.getImages([track('http://stream/x'), track('file:///a.mp3'), track('rtsp://x')])).resolves.toEqual(
      {},
    );
    expect(connection.mopidy.library.getImages).not.toHaveBeenCalled();
    connection.mopidy.library.getImages.mockResolvedValue({ 'spotify:track:1': [] });
    await provider.getImages([track('https://stream/y'), track('spotify:track:1')]);
    expect(connection.mopidy.library.getImages).toHaveBeenCalledWith({ uris: ['spotify:track:1'] });
  });
});

describe('ArchiveCoverart', () => {
  let provider: ArchiveCoverart;
  let loaded: string[];

  class FakeImage {
    width = 0;
    height = 0;
    onload: (() => void) | null = null;
    onerror: ((error: unknown) => void) | null = null;
    onabort: ((error: unknown) => void) | null = null;

    set src(value: string) {
      loaded.push(value);
      queueMicrotask(() => {
        if (value.includes('missing')) {
          this.onerror?.(new Event('error'));
        } else {
          this.width = 1200;
          this.height = 1200;
          this.onload?.();
        }
      });
    }
  }

  beforeEach(() => {
    loaded = [];
    vi.stubGlobal('Image', FakeImage);
    provider = TestBed.inject(ArchiveCoverart);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('provides front cover images for albums with a MusicBrainz ID', async () => {
    const album: Model = { __model__: 'Album', uri: 'local:album:1', musicbrainz_id: 'mbid-1' };
    await expect(provider.getImages([album])).resolves.toEqual({
      'local:album:1': [
        { uri: 'https://coverartarchive.org/release/mbid-1/front', width: 1200, height: 1200 },
        { uri: 'https://coverartarchive.org/release/mbid-1/front-250', width: 250, height: 250 },
        { uri: 'https://coverartarchive.org/release/mbid-1/front-500', width: 500, height: 500 },
      ],
    });
    expect(loaded).toEqual(['https://coverartarchive.org/release/mbid-1/front']);
  });

  it('uses the album of tracks and shares requests', async () => {
    const t1 = track('local:track:1', { album: { musicbrainz_id: 'mbid-1' } });
    const t2 = track('local:track:2', { album: { musicbrainz_id: 'mbid-1' } });
    const result = await provider.getImages([t1, t2]);
    expect(loaded).toHaveLength(1);
    expect(result['local:track:1']).toHaveLength(3);
    expect(result['local:track:2']).toEqual(result['local:track:1']);
  });

  it('skips models without a release ID', async () => {
    const result = await provider.getImages([
      { __model__: 'Artist', uri: 'local:artist:1', musicbrainz_id: 'mbid-artist' },
      { __model__: 'Album', uri: 'local:album:1', name: 'No ID' },
      track('local:track:1', { musicbrainz_id: 'mbid-track' }),
    ]);
    expect(result).toEqual({});
    expect(loaded).toEqual([]);
  });

  it('returns no images when loading fails', async () => {
    const album: Model = { __model__: 'Album', uri: 'local:album:1', musicbrainz_id: 'missing' };
    await expect(provider.getImages([album])).resolves.toEqual({ 'local:album:1': [] });
  });
});
