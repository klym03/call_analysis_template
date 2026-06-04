"use client";

import { Suspense, lazy } from "react";
import type { ComponentProps } from "react";
import type { HeroMetric } from "./hero-chart";

/**
 * Code-split wrapper around HeroChart. Recharts (~100KB gzipped) plus its
 * friends get bundled into a separate chunk loaded only when the chart is
 * actually rendered — keeps the initial route JS lighter.
 */
const HeroChartImpl = lazy(() =>
  import("./hero-chart").then((m) => ({ default: m.HeroChart })),
);

type Props = ComponentProps<typeof HeroChartImpl>;

export function HeroChart(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-border/60 bg-card p-5">
          <div className="mb-6 grid max-w-md grid-cols-2 gap-5">
            <div className="h-10 w-24 animate-pulse rounded bg-muted" />
            <div className="h-10 w-24 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-[280px] animate-pulse rounded bg-muted/40" />
        </div>
      }
    >
      <HeroChartImpl {...props} />
    </Suspense>
  );
}

export type { HeroMetric };
