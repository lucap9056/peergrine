import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { getLocale } from "#/paraglide/runtime";

import "@fortawesome/fontawesome-svg-core/styles.css";
import "#/routes/globals.css";
import faviconUrl from "#/public/favicon.ico";

export const Route = createRootRoute({
  beforeLoad: async () => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("lang", getLocale());
    }
  },

  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Peergrine",
      },
    ],
    links: [
      {
        rel: "icon",
        type: "image/x-icon",
        href: faviconUrl,
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@100..900&family=Poetsen+One&family=Ubuntu:ital,wght@0,300..700;1,300..700&display=swap",
      },
    ],
    scripts: [
      {
        src: "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js",
      },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument() {
  const lang = getLocale();
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
