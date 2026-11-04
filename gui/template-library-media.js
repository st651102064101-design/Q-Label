'use strict';

(() => {
  const LIBRARY_IMAGE_HOST = 'https://bartender-images-cdn.bartendercloud.com';
  const LEGACY_S3_PREFIX = 'https://bartender-template-s3-storage-gateway.s3.us-west-2.amazonaws.com/';

  function normalizeLibraryMediaUrl(url) {
    return String(url || '').replace(new RegExp(`^${LEGACY_S3_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), `${LIBRARY_IMAGE_HOST}/`);
  }

  window.QLabelLibraryMedia = Object.freeze({
    normalizeLibraryMediaUrl,
  });
})();
