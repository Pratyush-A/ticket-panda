const ID = /^[A-Za-z0-9_-]{11}$/;

/** The video id in a YouTube address, or null. The server checks the address; this only builds the player address. */
export function youtubeId(address: string): string | null {
  try {
    const url = new URL(address);
    const parts = url.pathname.split('/').filter(Boolean);
    const id = url.hostname.endsWith('youtu.be') ? parts[0] : parts[0] === 'watch' ? url.searchParams.get('v') : parts[1];
    return id && ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * The privacy-friendly player address (no tracking cookies until played). Browsers only let a video start
 * by itself when it is muted, so autoplay is always sent with mute unless the person can unmute.
 */
export function embedUrl(id: string, options: { autoplay?: boolean; mute?: boolean; api?: boolean } = {}): string {
  const extra = `${options.autoplay ? '&autoplay=1' : ''}${options.mute ? '&mute=1' : ''}${options.api ? '&enablejsapi=1' : ''}`;
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0${extra}&playsinline=1`;
}

/** The ordinary watch page, for when a video does not allow itself to be embedded. */
export const watchPage = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
