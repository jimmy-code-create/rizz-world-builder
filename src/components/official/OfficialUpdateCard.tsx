import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { automodRuleLabel } from "@/lib/automod-rules";
import {
  OFFICIAL_UPDATE_KINDS,
  type OfficialUpdateCard as OfficialUpdateCardData,
} from "@/lib/official";

/**
 * A broadcast inside the RIZZ HQ thread.
 *
 * It has to read as a notice from the building, not as a chat bubble: a stamped
 * kind, a title, the body, and one way out. Nothing here is replyable.
 */
export function OfficialUpdateCard({ card }: { card: OfficialUpdateCardData }) {
  const meta = OFFICIAL_UPDATE_KINDS[card.kind];
  const ruleLabel = automodRuleLabel(card.rule);
  return (
    <article className="official-update">
      <div className="official-update__stamp">
        <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span>{meta.label}</span>
        {ruleLabel ? <span className="official-update__rule">{ruleLabel}</span> : null}
        <span className="official-update__note">{meta.note}</span>
      </div>
      <h3 className="official-update__title">{card.title}</h3>
      {card.body ? <p className="official-update__body">{card.body}</p> : null}
      {card.url ? (
        <a
          href={card.url}
          className="official-update__cta"
          {...(card.url.startsWith("/")
            ? {}
            : { target: "_blank", rel: "noopener noreferrer" })}
        >
          Open <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
        </a>
      ) : null}
    </article>
  );
}
