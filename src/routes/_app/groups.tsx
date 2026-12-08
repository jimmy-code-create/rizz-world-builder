import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Groups no longer have a page of their own. Group conversations live inside
 * Messages (the Groups tab plus the New group flow), so an old bookmark or a
 * stale link lands on the inbox instead of a 404.
 */
export const Route = createFileRoute("/_app/groups")({
  beforeLoad: () => {
    throw redirect({ to: "/dms" });
  },
  component: () => null,
});
