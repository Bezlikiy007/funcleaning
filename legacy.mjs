// Only the former production hostname moves. Keep Google verification and
// other Worker hosts separate from the Pages site and the Stripe sandbox.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "funcleaning.skokegor47.workers.dev" &&
        ["GET", "HEAD"].includes(request.method) &&
        !/^\/google[a-f0-9]+(?:\.html)?$/.test(url.pathname)) {
      url.hostname = "funcleaning.pages.dev";
      if (url.pathname === "/index.html") url.pathname = "/";
      if (url.pathname === "/book.html") url.pathname = "/book";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  }
};
