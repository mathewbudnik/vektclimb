// The line under a picked climb row: + Try, the count, Undo, and the Project bookmark.
import { Link } from "@tanstack/react-router";
import { pressFeedback } from "../design/haptics";
import { triesText } from "./copy";

type Props = {
  climbId: string;
  /** The row's name ("V4 Yellow"), for the buttons' labels. */
  name: string;
  tries: number;
  project: boolean;
  /** Shows the Projects link: the climber has at least one project. */
  hasProjects: boolean;
  onTry: () => void;
  onUndo: () => void;
  onProject: (on: boolean) => void;
};

const ICON = {
  viewBox: "0 0 16 16",
  width: 16,
  height: 16,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

export function TryStrip({
  climbId,
  name,
  tries,
  project,
  hasProjects,
  onTry,
  onUndo,
  onProject,
}: Props) {
  return (
    <div data-try-strip={climbId} className="col-span-2 pb-2 pl-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-try
          aria-label={`${name}, add a try`}
          onPointerDown={() => pressFeedback("tick")}
          onClick={onTry}
          className="vekt-chip px-3 text-[14px]"
        >
          <svg {...ICON}>
            <path d="M8 3v10M3 8h10" strokeLinecap="round" />
          </svg>
          <span>Try</span>
        </button>
        <span
          data-tries={tries}
          aria-live="polite"
          className="text-[14px] font-semibold whitespace-nowrap tabular-nums"
        >
          {triesText(tries)}
        </span>
        {tries > 0 && (
          <button
            type="button"
            data-try-undo
            aria-label={`${name}, undo a try`}
            onClick={onUndo}
            className="vekt-press inline-flex min-h-11 items-center px-2 text-[13px] text-fg-muted"
          >
            Undo
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          data-project
          aria-pressed={project}
          aria-label={`${name}, project`}
          onClick={() => onProject(!project)}
          className={`vekt-chip shrink-0 px-3 text-[14px] ${project ? "text-yours" : ""}`}
        >
          <svg {...ICON} fill={project ? "currentColor" : "none"}>
            <path d="M4 2.5h8v11l-4-2.6-4 2.6z" strokeLinejoin="round" />
          </svg>
          <span>Project</span>
        </button>
      </div>
      {hasProjects && (
        <Link
          to="/projects"
          data-projects-link
          className="vekt-press -mt-1 inline-flex min-h-11 items-center text-[13px] font-medium text-fg-muted underline underline-offset-4"
        >
          All projects
        </Link>
      )}
    </div>
  );
}
