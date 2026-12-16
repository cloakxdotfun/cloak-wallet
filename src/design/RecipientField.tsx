import { useEffect, useId, useRef, useState } from "react";
import type { XSuggestion } from "../lib/protocol";
import { xSuggestionQuery } from "../lib/x-query";
import { IconVerifiedX } from "./icons";

export type RecipientFieldProps = {
  value: string;
  selected: XSuggestion | null;
  disabled?: boolean;
  onChange: (value: string, selected: XSuggestion | null) => void;
  onSearch: (query: string) => Promise<XSuggestion[]>;
  onEnsureSession?: () => Promise<void>;
};

const DEBOUNCE_MS = 280;
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function Avatar({ profile, size = 28 }: { profile: Pick<XSuggestion, "name" | "avatarUrl" | "handle">; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = (profile.name || profile.handle || "?").slice(0, 1).toUpperCase();
  return (
    <span className="recipient-avatar" style={{ width: size, height: size }} aria-hidden>
      <span>{initial}</span>
      {profile.avatarUrl && !failed ? (
        <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : null}
    </span>
  );
}

export function RecipientField(props: RecipientFieldProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{ query: string; items: XSuggestion[]; error?: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const query = props.value.trim();
  const searchKey = xSuggestionQuery(query);
  const searching = open && !props.disabled && !props.selected && !!searchKey;

  useEffect(() => {
    if (!searching) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          await props.onEnsureSession?.();
          const items = await props.onSearch(searchKey);
          if (!cancelled) setResult({ query: searchKey, items });
        } catch (e) {
          if (!cancelled) {
            const raw = e instanceof Error ? e.message : "Suggestions unavailable.";
            const error =
              /same-origin|INVALID_ORIGIN/i.test(raw)
                ? "Handle search isn’t available on this API yet. Paste a full @handle or Cloak Seat."
                : /sign in|unlock|401|UNAUTHORIZED/i.test(raw)
                  ? "Unlock and sign in to Cloak to search handles."
                  : raw;
            setResult({
              query: searchKey,
              items: [],
              error,
            });
          }
        }
      })();
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchKey, searching]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = result?.query === searchKey ? result : null;
  const items = current?.items ?? [];
  const listOpen = searching && items.length > 0;
  const showStatus = searching && !listOpen;

  function choose(profile: XSuggestion) {
    props.onChange(`@${profile.handle}`, profile);
    setOpen(false);
    setActive(-1);
  }

  function clear() {
    props.onChange("", null);
    setResult(null);
    setOpen(true);
  }

  if (props.selected) {
    return (
      <div className="field">
        <label>To</label>
        <div className="recipient-chip">
          <Avatar profile={props.selected} />
          <div className="recipient-chip-meta">
            <div className="recipient-chip-name">
              {props.selected.name}
              {props.selected.verified ? (
                <span className="verified" title="Verified on X">
                  <IconVerifiedX size={15} kind={props.selected.verifiedType} />
                </span>
              ) : null}
            </div>
            <div className="recipient-chip-handle">@{props.selected.handle}</div>
          </div>
          <button type="button" className="icon-btn" onClick={clear} disabled={props.disabled} aria-label="Clear recipient">
            <span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>×</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="field recipient-field" ref={root}>
      <label htmlFor={id}>To</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listOpen}
        aria-controls={listOpen ? `${id}-list` : undefined}
        value={props.value}
        disabled={props.disabled}
        autoComplete="off"
        spellCheck={false}
        placeholder="@handle, Seat, or address"
        onChange={(e) => {
          props.onChange(e.target.value, null);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            setActive(-1);
          }, 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && searching) {
            e.preventDefault();
            setOpen(false);
            setActive(-1);
          } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length) {
            e.preventDefault();
            setOpen(true);
            const last = items.length - 1;
            setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? last : a - 1));
          } else if (e.key === "Enter" && searching && items[active]) {
            e.preventDefault();
            choose(items[active]!);
          }
        }}
      />
      {listOpen ? (
        <ul className="recipient-list" role="listbox" id={`${id}-list`} aria-label="X accounts">
          {items.map((user, index) => (
            <li key={user.id} role="option" aria-selected={active === index} className={active === index ? "on" : ""}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(user)}
                onMouseEnter={() => setActive(index)}
              >
                <Avatar profile={user} />
                <span className="recipient-profile">
                  <span className="recipient-name">
                    <strong>{user.name}</strong>
                    {user.verified ? (
                      <span className="verified" title="Verified on X">
                        <IconVerifiedX size={15} kind={user.verifiedType} />
                      </span>
                    ) : null}
                  </span>
                  <span className="recipient-meta">
                    @{user.handle}
                    {user.followers != null ? ` · ${compact.format(user.followers)} followers` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {showStatus ? (
        <div className="recipient-status" role="status">
          {!current ? "Searching…" : current.error ?? "No matching accounts. Try the full @handle or a Cloak Seat."}
        </div>
      ) : null}
    </div>
  );
}
