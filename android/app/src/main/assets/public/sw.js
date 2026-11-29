/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "402b66900e731ca748771b6fc5e7a068"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "83acdeb4ee9fd84c1a908c19fa7fdca5"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8d48dcb43a6ef8ab606b7e0571d37565"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0e7e85d367f30c987d8f4705b36fa173"
  }, {
    "url": "index.html",
    "revision": "b9c6d48fd5d2f622665ea7b19e7e41b8"
  }, {
    "url": "icon.svg",
    "revision": "c7c4621d0c1bd79f0399b57cc552fc65"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "acc891400c7cd2834f7c33f072299bbf"
  }, {
    "url": "assets/web-DdxG2-BJ.js",
    "revision": null
  }, {
    "url": "assets/web-DEuOJT12.js",
    "revision": null
  }, {
    "url": "assets/web-DA4MeaJP.js",
    "revision": null
  }, {
    "url": "assets/web-CtFveHXM.js",
    "revision": null
  }, {
    "url": "assets/web-ChnDZUKB.js",
    "revision": null
  }, {
    "url": "assets/web-CULC5yuL.js",
    "revision": null
  }, {
    "url": "assets/web-BaIYxwzo.js",
    "revision": null
  }, {
    "url": "assets/index-DiQIj8Hi.js",
    "revision": null
  }, {
    "url": "assets/index-BXTdA2nj.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "acc891400c7cd2834f7c33f072299bbf"
  }, {
    "url": "icon.svg",
    "revision": "c7c4621d0c1bd79f0399b57cc552fc65"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0e7e85d367f30c987d8f4705b36fa173"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8d48dcb43a6ef8ab606b7e0571d37565"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "83acdeb4ee9fd84c1a908c19fa7fdca5"
  }, {
    "url": "manifest.webmanifest",
    "revision": "12689169297dcdcaba5ef4ea8b88a664"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/uploads\//, /^\/oauth\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
