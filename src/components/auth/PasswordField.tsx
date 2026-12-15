import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Password box with a show/hide eye button. The eye button is 44px tall
 * to match the 44px touch target rule, and it announces itself to screen
 * readers. Typing is never changed — only how the password is drawn.
 */
export function PasswordField({
  id = "password",
  label = "Password",
  value,
  onChange,
  required = true,
  minLength,
  autoComplete,
  rightSlot,
  strength,
}: {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  rightSlot?: React.ReactNode;
  strength?: { score: number; label: string; hint: string } | null;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {rightSlot}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={show ? "text" : "password"}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 border-divider bg-secondary pr-11"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-[6px] text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      {strength && strength.score > 0 && (
        <div aria-live="polite">
          <div className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={
                  "h-1.5 flex-1 rounded-full " +
                  (i < strength.score
                    ? strength.score >= 3
                      ? "bg-primary"
                      : strength.score === 2
                        ? "bg-amber-400"
                        : "bg-destructive"
                    : "bg-divider")
                }
              />
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{strength.label}</span>
            {strength.hint ? ` — ${strength.hint}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
