/* jshint worker: true */
/* globals caches, fetch, URL */

// Service worker for the Mopidy Mobile Web client.
//
// The Web client registers this script as "sw.js?v=<version>", so every
// release uses its own cache and removes the caches of earlier releases.
// Only requests for the Web client's own files are handled; requests to
// Mopidy's HTTP API, other Web clients and other hosts are left alone.

;(function() {
  'use strict';

  var cachePrefix = 'mopidy-mobile-';
  var version = new URL(self.location.href).searchParams.get('v') || 'develop';
  var cacheName = cachePrefix + version;
  var scope = self.registration.scope;
  var indexUrl = scope + 'index.html';

  function noop() {
  }

  function fromCache(request, options) {
    return caches.open(cacheName).then(function(cache) {
      return cache.match(request, options);
    });
  }

  function fromNetwork(request) {
    return fetch(request).then(function(response) {
      var copy;
      // only cache complete responses for the Web client's own files
      if (response.ok && response.type === 'basic') {
        copy = response.clone();
        caches.open(cacheName).then(function(cache) {
          return cache.put(request, copy);
        }).catch(noop);
      }
      return response;
    });
  }

  // index.html and manifest.json are rendered by the Mopidy server with
  // its current configuration, so only use the cache when it is unreachable.
  function networkFirst(request) {
    return fromNetwork(request).catch(function(error) {
      return fromCache(request).then(function(response) {
        if (response || request.mode !== 'navigate') {
          return response;
        }
        // e.g. the directory itself, which redirects to index.html
        return fromCache(indexUrl, {ignoreSearch: true});
      }).then(function(response) {
        if (response) {
          return response;
        }
        throw error;
      });
    });
  }

  // files requested with a version parameter never change for that version
  function cacheFirst(request) {
    return fromCache(request).then(function(response) {
      return response || fromNetwork(request);
    });
  }

  // other files, e.g. fonts and images referenced by stylesheets
  function staleWhileRevalidate(request) {
    return fromCache(request).then(function(response) {
      var network = fromNetwork(request);
      if (response) {
        network.catch(noop);
        return response;
      }
      return network;
    });
  }

  self.addEventListener('install', function(event) {
    event.waitUntil(self.skipWaiting());
  });

  self.addEventListener('activate', function(event) {
    event.waitUntil(caches.keys().then(function(names) {
      return Promise.all(names.filter(function(name) {
        return name.indexOf(cachePrefix) === 0 && name !== cacheName;
      }).map(function(name) {
        return caches.delete(name);
      }));
    }).then(function() {
      return self.clients.claim();
    }));
  });

  self.addEventListener('fetch', function(event) {
    var request = event.request;
    var url = new URL(request.url);
    var path;

    if (request.method !== 'GET' || request.url.indexOf(scope) !== 0) {
      return;
    }
    path = url.pathname.substr(new URL(scope).pathname.length);
    if (request.mode === 'navigate' || path === 'index.html' || path === 'manifest.json') {
      event.respondWith(networkFirst(request));
    } else if (url.searchParams.has('v')) {
      event.respondWith(cacheFirst(request));
    } else {
      event.respondWith(staleWhileRevalidate(request));
    }
  });
})();
