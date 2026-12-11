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
define(['./workbox-43e44e5a'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "84c6f3f5d025a7aee4193c0676845aac"
  }, {
    "url": "pwa-512x512.png",
    "revision": "85c1147b833b2ccb1a22ab8870a5966e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a7445fb01c64fbf8b860c8511ee21dc8"
  }, {
    "url": "index.html",
    "revision": "2253f4e3bde519d430d0e0007ec81881"
  }, {
    "url": "icon.svg",
    "revision": "138130c2cced4b00a57d6edba0fef8fc"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "0556cee537592ca4865b444d818e66df"
  }, {
    "url": "src/assets/images/subject_physics_art_1796735882710.jpg",
    "revision": "a6a966cb597044fe2a107c5861635b46"
  }, {
    "url": "src/assets/images/subject_math_art_1796735881133.jpg",
    "revision": "c4d24c6d98e9ff373a51e58e56ad5738"
  }, {
    "url": "src/assets/images/subject_geography_art_1796735883004.jpg",
    "revision": "0baa399b3103154989db1dd5b81e81fc"
  }, {
    "url": "src/assets/images/subject_cs_art_1796735882514.jpg",
    "revision": "1a42588884779711bfc87cfbf4dce846"
  }, {
    "url": "src/assets/images/subject_chemistry_art_1796735882389.jpg",
    "revision": "8a7d4f944a406c2d676e357fab04398a"
  }, {
    "url": "src/assets/images/subject_biology_art_1796735881341.jpg",
    "revision": "af1c727217f769dc3c369c866f00acdc"
  }, {
    "url": "src/assets/images/leaderboard_podium_minimal_1796665373827.jpg",
    "revision": "6b32f0b4c8a9a6b47cfe816ea88e972e"
  }, {
    "url": "src/assets/images/hero_study_atelier_1796658630790.jpg",
    "revision": "5d34a7cfa2a76ad7392a115ea16dcd4b"
  }, {
    "url": "src/assets/images/course_physics_mechanics_1796658632072.jpg",
    "revision": "4469f649aa7b92a1f41aac19d435501d"
  }, {
    "url": "src/assets/images/course_organic_chem_1796658632762.jpg",
    "revision": "ad66977508706e3fa17a5ace43a1c08e"
  }, {
    "url": "src/assets/images/course_geography_earth_1796658631936.jpg",
    "revision": "1ef5f50af234adfc148d11e2ac697e01"
  }, {
    "url": "src/assets/images/course_calculus_waves_1796658632221.jpg",
    "revision": "d0cd5c8fafa8bdc1b7a7d9f09e03dbb4"
  }, {
    "url": "fonts/Lora-Regular.ttf",
    "revision": "893d31492f14f8e1d567a557ba2898f7"
  }, {
    "url": "fonts/Lora-Italic.ttf",
    "revision": "44b8854ef47c4fae39d64553cf8414d3"
  }, {
    "url": "fonts/Lora-Bold.ttf",
    "revision": "04b2528f94a051543a1186426dcf9afb"
  }, {
    "url": "assets/purify.es-B_dfWLHp.js",
    "revision": null
  }, {
    "url": "assets/index.es-BfEcIG0Z.js",
    "revision": null
  }, {
    "url": "assets/index-FiYtqBCm.css",
    "revision": null
  }, {
    "url": "assets/index-DHY4r-6S.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-LW7ToxrO.js",
    "revision": null
  }, {
    "url": "assets/KaTeX_Typewriter-Regular-D3Ib7_Hf.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Typewriter-Regular-CO6r4hn1.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Typewriter-Regular-C0xS9mPB.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size4-Regular-Dl5lxZxV.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size4-Regular-DWFBv043.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size4-Regular-BF-4gkZK.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size3-Regular-DgpXs0kz.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size3-Regular-CTq5MqoE.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size2-Regular-oD1tc_U0.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size2-Regular-Dy4dx90m.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size2-Regular-B7gKUWhC.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size1-Regular-mCD8mA8B.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size1-Regular-Dbsnue_I.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Size1-Regular-C195tn64.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Script-Regular-D5yQViql.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Script-Regular-D3wIWfF6.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Script-Regular-C5JkGWo-.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Regular-DDBCnlJ7.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Regular-CS6fqUqJ.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Regular-BNo7hRIc.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Italic-YYjJ1zSn.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Italic-DN2j7dab.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Italic-C3H0VqGB.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Bold-DbIhKOiC.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Bold-D1sUS0GD.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_SansSerif-Bold-CFMepnvq.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-Italic-t53AETM-.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-Italic-flOr_0UB.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-Italic-DA0__PXp.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-BoldItalic-iY-2wyZ7.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-BoldItalic-CZnvNsCZ.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Math-BoldItalic-B3XSjfu4.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Regular-ypZvNtVU.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Regular-Dr94JaBh.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Regular-B22Nviop.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Italic-NWA7e6Wa.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Italic-BMLOBm91.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Italic-3WenGoN9.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-BoldItalic-SpSLRI95.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-BoldItalic-DzxPMmG6.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-BoldItalic-DxDJ3AOS.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Bold-waoOVXN0.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Bold-Jm3AIy58.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Main-Bold-Cx986IdX.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Regular-Dxdc4cR9.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Regular-CTYiF6lA.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Regular-CB_wures.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Bold-CL6g_b3V.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Bold-BsDP51OF.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Fraktur-Bold-BdnERNNW.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Regular-wX97UBjC.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Regular-Di6jR-x-.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Regular-CTRA-rTL.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Bold-Dq_IR9rO.woff2",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Bold-BEiXGLvX.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_Caligraphic-Bold-ATXxdsX0.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_AMS-Regular-DRggAlZN.ttf",
    "revision": null
  }, {
    "url": "assets/KaTeX_AMS-Regular-DMm9YOAa.woff",
    "revision": null
  }, {
    "url": "assets/KaTeX_AMS-Regular-BQhdFMY1.woff2",
    "revision": null
  }, {
    "url": "assets/subjects/history.svg",
    "revision": null
  }, {
    "url": "assets/subjects/english.svg",
    "revision": null
  }, {
    "url": "assets/subjects/economics.svg",
    "revision": null
  }, {
    "url": "assets/images/subject_physics_art_1796735882710.jpg",
    "revision": null
  }, {
    "url": "assets/images/subject_math_art_1796735881133.jpg",
    "revision": null
  }, {
    "url": "assets/images/subject_geography_art_1796735883004.jpg",
    "revision": null
  }, {
    "url": "assets/images/subject_cs_art_1796735882514.jpg",
    "revision": null
  }, {
    "url": "assets/images/subject_chemistry_art_1796735882389.jpg",
    "revision": null
  }, {
    "url": "assets/images/subject_biology_art_1796735881341.jpg",
    "revision": null
  }, {
    "url": "assets/images/leaderboard_podium_minimal_1796665373827.jpg",
    "revision": null
  }, {
    "url": "assets/images/hero_study_atelier_1796658630790.jpg",
    "revision": null
  }, {
    "url": "assets/images/course_physics_mechanics_1796658632072.jpg",
    "revision": null
  }, {
    "url": "assets/images/course_organic_chem_1796658632762.jpg",
    "revision": null
  }, {
    "url": "assets/images/course_geography_earth_1796658631936.jpg",
    "revision": null
  }, {
    "url": "assets/images/course_calculus_waves_1796658632221.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/images__2__973d014c.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/images__1__0014a0c5.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/images_093f9cc2.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "0556cee537592ca4865b444d818e66df"
  }, {
    "url": "icon.svg",
    "revision": "138130c2cced4b00a57d6edba0fef8fc"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a7445fb01c64fbf8b860c8511ee21dc8"
  }, {
    "url": "pwa-512x512.png",
    "revision": "85c1147b833b2ccb1a22ab8870a5966e"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "84c6f3f5d025a7aee4193c0676845aac"
  }, {
    "url": "fonts/Lora-Bold.ttf",
    "revision": "04b2528f94a051543a1186426dcf9afb"
  }, {
    "url": "fonts/Lora-Italic.ttf",
    "revision": "44b8854ef47c4fae39d64553cf8414d3"
  }, {
    "url": "fonts/Lora-Regular.ttf",
    "revision": "893d31492f14f8e1d567a557ba2898f7"
  }, {
    "url": "manifest.webmanifest",
    "revision": "1fcdfa66b652d0ed2d703a870c0b2ca2"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^\/api\/.*/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 15,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 25,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
