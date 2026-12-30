/**
 * Same-origin sitemap proxy for Watchanime.
 * Pages Functions forwards the sitemap request to the API Worker.
 */
export const onRequest = async ({ request }: { request: Request }): Promise<Response> => {
  const upstreamUrl = new URL(request.url);
  upstreamUrl.protocol = "https:";
  upstreamUrl.hostname = "watchanime-api.musawar127.workers.dev";
  upstreamUrl.port = "";

  return fetch(new Request(upstreamUrl.toString(), request));
};
