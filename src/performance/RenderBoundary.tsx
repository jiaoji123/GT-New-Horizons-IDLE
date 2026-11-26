import { Profiler, type ProfilerOnRenderCallback, type ReactNode } from "react";
import { recordReactRender, type RenderSection } from "./metrics";

const onRender: ProfilerOnRenderCallback = (id, _phase, actualDuration) => {
  recordReactRender(id as RenderSection, actualDuration);
};

/** Keep the boundary mounted when monitoring is toggled, preserving all game component state. */
export function RenderBoundary({ section, children }: { section: RenderSection; children: ReactNode }) {
  return <Profiler id={section} onRender={onRender}>{children}</Profiler>;
}
