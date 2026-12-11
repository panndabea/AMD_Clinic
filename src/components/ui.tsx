import {
  useEffect,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";

export type Route =
  | "home"
  | "consent"
  | "transcribing"
  | "organizing"
  | "review"
  | "records"
  | "upload"
  | "prepare"
  | "ready"
  | "topic/heart-health"
  | "topic/medications"
  | "topic/allergies"
  | "topic/other-care";
export type Navigate = (route: Route) => void;

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "small" : ""}`}>
      <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="currentColor" />
        <path
          d="M31 33C18 33 16 24 16 16c10 0 17 4 17 15C33 18 42 17 49 17c0 11-4 17-16 17 14 0 16 8 16 15-12 0-17-5-17-15 0 12-8 15-16 15 0-11 5-16 15-16Z"
          fill="#dfff00"
        />
      </svg>
      <span>
        Doctor Zhivago<span className="brand-dot">.</span>
      </span>
    </span>
  );
}
export function Button({
  children,
  icon: Icon,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost";
  children: ReactNode;
}) {
  return (
    <button className={`button ${variant} ${className}`} {...props}>
      {Icon && <Icon size={20} aria-hidden="true" />}
      {children}
    </button>
  );
}
export function Back({
  children = "Back",
  onClick,
}: {
  children?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="back-link" onClick={onClick}>
      <ArrowLeft size={18} />
      {children}
    </button>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function LocalNote({
  children = "Your information stays on this device.",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="local-note">
      <ShieldCheck size={18} />
      <span>{children}</span>
    </div>
  );
}
export function ArrowLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="text-link" onClick={onClick}>
      {children}
      <ArrowRight size={17} />
    </button>
  );
}
export function FolderArt({
  color = "sage",
  large = false,
}: {
  color?: string;
  large?: boolean;
}) {
  return (
    <div
      className={`folder-art ${color} ${large ? "large" : ""}`}
      aria-hidden="true"
    >
      <div className="folder-back" />
      <div className="folder-paper">
        <span />
        <span />
        <span />
      </div>
      <div className="folder-front">
        <svg width="27" height="27" viewBox="0 0 32 32" fill="none">
          <path d="M16 8v16M8 16h16" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab") {
        const nodes = [
          ...(ref.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input, select, textarea, [tabindex="0"]',
          ) || []),
        ];
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (!first) {
          event.preventDefault();
          return;
        }
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
      >
        <div className="modal-header">
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={23} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
