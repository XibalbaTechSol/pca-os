import {
  type ComponentRenderProps,
  defineComponent,
} from "@openuidev/react-lang";
import {
  AreaChartCondensed,
  BarChartCondensed,
  HorizontalBarChart,
  LineChartCondensed,
  PieChart,
  RadarChart,
  RadialChart,
  ScatterChart,
  SingleStackedBar,
} from "@openuidev/react-ui/Charts";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import type { ReactNode } from "react";
import { orderedPalette } from "../palette";
import { CHART_PALETTE, PIE_PALETTE } from "../theme";

/**
 * react-ui chart components registered under genui-lib's names and schemas,
 * adapted from GAIA's `apps/web/src/config/openui/components/charts.tsx`.
 * Ensures every chart reads the dark app ThemeProvider with GAIA's palette.
 */

type Props = Record<string, unknown>;
type Point = Record<string, string | number>;

const ui = openuiLibrary.components;

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value == null ? [] : [value];
}

function nodeProps(value: unknown): Props | null {
  if (typeof value !== "object" || value === null) return null;
  const node = value as { type?: unknown; props?: unknown };
  if (node.type === "element") return (node.props as Props | undefined) ?? null;
  return value as Props;
}

export function seriesPoints(labels: unknown, series: unknown): Point[] {
  const names = asArray(labels).map(String);
  const rows = asArray(series);
  if (Array.isArray(rows[0])) {
    return rows.map((row) => {
      const cells = row as unknown[];
      const point: Point = { category: String(cells[0] ?? "") };
      names.slice(1).forEach((name, i) => {
        point[name] = Number(cells[i + 1]) || 0;
      });
      return point;
    });
  }
  const seriesProps = rows
    .map(nodeProps)
    .filter((p): p is Props => p !== null);
  return names.map((category, i) => {
    const point: Point = { category };
    for (const s of seriesProps) {
      const key = String(s.category ?? s.name ?? "Value");
      const vals = asArray(s.values);
      point[key] = Number(vals[i]) || 0;
    }
    return point;
  });
}

function slicePoints(labels: unknown, values: unknown): Point[] {
  const cats = asArray(labels).map(String);
  const vals = asArray(values).map((v) => Number(v) || 0);
  return cats.map((category, i) => ({
    category,
    value: vals[i] ?? 0,
  }));
}

function seriesCount(data: Point[]): number {
  if (!data.length) return 1;
  return Math.max(1, Object.keys(data[0]).filter((k) => k !== "category").length);
}

function text(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v : undefined;
}

function lineVariant(v: unknown): "linear" | "natural" | "step" {
  if (v === "linear" || v === "step") return v;
  return "natural";
}

function barVariant(v: unknown): "grouped" | "stacked" {
  return v === "stacked" ? "stacked" : "grouped";
}

function cartesianDef(
  name: "LineChart" | "AreaChart" | "BarChart" | "HorizontalBarChart",
  renderChart: (ctx: {
    data: Point[];
    props: Props;
    palette: string[];
  }) => ReactNode,
) {
  const base = ui[name];
  return defineComponent({
    name,
    props: base.props,
    description: base.description,
    component: ({ props }: ComponentRenderProps<Props>) => {
      const data = seriesPoints(props.labels, props.series);
      if (!data.length) return null;
      const palette = orderedPalette(CHART_PALETTE, seriesCount(data));
      return renderChart({ data, props, palette });
    },
  });
}

const radarChartDef = defineComponent({
  name: "RadarChart",
  props: ui.RadarChart.props,
  description: ui.RadarChart.description,
  component: ({ props }: ComponentRenderProps<Props>) => {
    const data = seriesPoints(props.labels, props.series);
    if (!data.length) return null;
    return (
      <RadarChart
        data={data}
        categoryKey="category"
        customPalette={orderedPalette(CHART_PALETTE, seriesCount(data))}
        isAnimationActive={false}
      />
    );
  },
});

const pieChartDef = defineComponent({
  name: "PieChart",
  props: ui.PieChart.props,
  description: ui.PieChart.description,
  component: ({ props }: ComponentRenderProps<Props>) => {
    const data = slicePoints(props.labels, props.values);
    if (!data.length) return null;
    return (
      <PieChart
        data={data}
        categoryKey="category"
        dataKey="value"
        variant={props.variant === "donut" ? "donut" : "pie"}
        appearance={
          props.appearance === "semiCircular" ? "semiCircular" : "circular"
        }
        customPalette={orderedPalette(PIE_PALETTE, data.length)}
        isAnimationActive={false}
      />
    );
  },
});

const radialChartDef = defineComponent({
  name: "RadialChart",
  props: ui.RadialChart.props,
  description: ui.RadialChart.description,
  component: ({ props }: ComponentRenderProps<Props>) => {
    const data = slicePoints(props.labels, props.values);
    if (!data.length) return null;
    return (
      <RadialChart
        data={data}
        categoryKey="category"
        dataKey="value"
        customPalette={orderedPalette(PIE_PALETTE, data.length)}
        isAnimationActive={false}
      />
    );
  },
});

const singleStackedBarChartDef = defineComponent({
  name: "SingleStackedBarChart",
  props: ui.SingleStackedBarChart.props,
  description: ui.SingleStackedBarChart.description,
  component: ({ props }: ComponentRenderProps<Props>) => {
    const data = slicePoints(props.labels, props.values);
    if (!data.length) return null;
    return (
      <SingleStackedBar
        data={data}
        categoryKey="category"
        dataKey="value"
        customPalette={orderedPalette(PIE_PALETTE, data.length)}
      />
    );
  },
});

const scatterChartDef = defineComponent({
  name: "ScatterChart",
  props: ui.ScatterChart.props,
  description: ui.ScatterChart.description,
  component: ({ props }: ComponentRenderProps<Props>) => {
    const data = asArray(props.datasets)
      .map(nodeProps)
      .filter((p): p is Props => !!p)
      .map((dataset) => ({
        name: String(dataset.name ?? ""),
        data: asArray(dataset.points)
          .map(nodeProps)
          .filter((p): p is Props => !!p)
          .map((pt) => ({
            x: Number(pt.x),
            y: Number(pt.y),
            ...(pt.z == null ? {} : { z: Number(pt.z) }),
          })),
      }));
    if (!data.length) return null;
    return (
      <ScatterChart
        data={data}
        xAxisDataKey="x"
        yAxisDataKey="y"
        xAxisLabel={text(props.xLabel)}
        yAxisLabel={text(props.yLabel)}
        customPalette={orderedPalette(CHART_PALETTE, data.length)}
        isAnimationActive={false}
      />
    );
  },
});

export const chartDefs = [
  cartesianDef("LineChart", ({ data, props, palette }) => (
    <LineChartCondensed
      data={data}
      categoryKey="category"
      variant={lineVariant(props.variant)}
      xAxisLabel={text(props.xLabel)}
      yAxisLabel={text(props.yLabel)}
      customPalette={palette}
      isAnimationActive={false}
    />
  )),
  cartesianDef("AreaChart", ({ data, props, palette }) => (
    <AreaChartCondensed
      data={data}
      categoryKey="category"
      variant={lineVariant(props.variant)}
      xAxisLabel={text(props.xLabel)}
      yAxisLabel={text(props.yLabel)}
      customPalette={palette}
      isAnimationActive={false}
    />
  )),
  cartesianDef("BarChart", ({ data, props, palette }) => (
    <BarChartCondensed
      data={data}
      categoryKey="category"
      variant={barVariant(props.variant)}
      xAxisLabel={text(props.xLabel)}
      yAxisLabel={text(props.yLabel)}
      customPalette={palette}
      isAnimationActive={false}
    />
  )),
  cartesianDef("HorizontalBarChart", ({ data, props, palette }) => (
    <HorizontalBarChart
      data={data}
      categoryKey="category"
      variant={barVariant(props.variant)}
      xAxisLabel={text(props.xLabel)}
      yAxisLabel={text(props.yLabel)}
      customPalette={palette}
      isAnimationActive={false}
    />
  )),
  radarChartDef,
  pieChartDef,
  radialChartDef,
  singleStackedBarChartDef,
  scatterChartDef,
];
