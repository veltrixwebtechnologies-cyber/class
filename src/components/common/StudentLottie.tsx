import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import studentAsset from "@/assets/student.lottie.asset.json";
import attendanceAsset from "@/assets/attendance.lottie.asset.json";
import { cn } from "@/lib/utils";

const LazyPlayer = lazy(() =>
  import("@lottiefiles/dotlottie-react").then((m) => ({ default: m.DotLottieReact })),
);

type Props = {
  className?: string;
  /** Accessible description; omit for purely decorative use. */
  label?: string;
  loop?: boolean;
};

function Player({ src, className, label, loop = true }: Props & { src: string }) {
  return (
    <div
      className={cn("pointer-events-none select-none", className)}
      role={label ? "img" : "presentation"}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <ClientOnly fallback={<div className="h-full w-full" />}>
        <Suspense fallback={<div className="h-full w-full" />}>
          <LazyPlayer src={src} autoplay loop={loop} style={{ width: "100%", height: "100%" }} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}

/** Animated student illustration (dotLottie), client-only. */
export function StudentLottie(props: Props) {
  return <Player src={studentAsset.url} {...props} />;
}

/** Animated attendance roll-call illustration (dotLottie), client-only. */
export function AttendanceLottie(props: Props) {
  return <Player src={attendanceAsset.url} {...props} />;
}

export default StudentLottie;
