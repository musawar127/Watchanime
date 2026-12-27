/**
 * Same-origin API proxy for Watchanime.
 * Keeps browser requests on the Pages domain and forwards them to the API Worker.
 */
export const onRequest = async ({ request }: { request: Request }): Promise<Response> => {
  const upstreamUrl = new URL(request.url);
  upstreamUrl.protocol = "https:";
  upstreamUrl.hostname = "watchanime-api.musawar127.workers.dev";
  upstreamUrl.port = "";

  return fetch(new Request(upstreamUrl.toString(), request));
};
