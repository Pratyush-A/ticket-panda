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

/** The privacy-friendly player address (no tracking cookies until played). */
export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
