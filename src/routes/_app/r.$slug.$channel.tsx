import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * `/r/<realm>/<channel>` — the shareable channel link.
 *
 * Channels live in the realm route's `?room=` search param, so this path is a
 * thin door: it forwards the channel name (or room id) straight to the realm
 * page, which resolves it by id first and by name second. A redirect rather
 * than a nested layout keeps the realm page exactly as it was.
 */
export const Route = createFileRoute("/_app/r/$slug/$channel")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/r/$slug",
      params: { slug: params.slug },
      search: { room: params.channel },
      replace: true,
    });
  },
});
