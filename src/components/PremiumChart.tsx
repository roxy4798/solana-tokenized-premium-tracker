// Premium history chart — TradingView Lightweight Charts (official library).
// One line series: daily premium % (onchain pool close vs CoinGecko reference
// close). Threshold lines show the user's alert levels. No mock data: the
// parent passes only points computed from live API responses.

import {
  createChart,
  type IChartApi,
  LineSeries,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';

export interface PremiumPoint {
  time: number; // unix seconds (day)
  value: number; // premium %
}

interface Props {
  points: PremiumPoint[];
  upperPct: number;
  lowerPct: number;
  height?: number;
}

export function PremiumChart({
  points,
  upperPct,
  lowerPct,
  height = 260,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: { background: { color: 'transparent' }, textColor: '#94a3b8' },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.12)' },
        horzLines: { color: 'rgba(148,163,184,0.12)' },
      },
      rightPriceScale: { borderColor: 'rgba(148,163,184,0.3)' },
      timeScale: { borderColor: 'rgba(148,163,184,0.3)', timeVisible: false },
      crosshair: { mode: 1 },
    });
    chartRef.current = chart;
    const onResize = () =>
      chart.applyOptions({ width: containerRef.current?.clientWidth ?? 600 });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [height]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    // Rebuild series whenever data changes (simple + reliable for 30 points).
    const series = chart.addSeries(LineSeries, {
      color: '#22d3ee',
      lineWidth: 2,
      priceFormat: { type: 'percent' },
      title: 'Premium %',
    });
    series.setData(
      points.map((p) => ({
        time: p.time as UTCTimestamp,
        value: p.value / 100,
      })),
    );
    const zero = chart.addSeries(LineSeries, {
      color: 'rgba(148,163,184,0.6)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    if (points.length > 0) {
      zero.setData([
        { time: points[0].time as UTCTimestamp, value: 0 },
        { time: points[points.length - 1].time as UTCTimestamp, value: 0 },
      ]);
    }
    const upper = chart.addSeries(LineSeries, {
      color: 'rgba(244,63,94,0.7)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const lower = chart.addSeries(LineSeries, {
      color: 'rgba(34,197,94,0.7)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    if (points.length > 0) {
      const t0 = points[0].time as UTCTimestamp;
      const t1 = points[points.length - 1].time as UTCTimestamp;
      upper.setData([
        { time: t0, value: upperPct / 100 },
        { time: t1, value: upperPct / 100 },
      ]);
      lower.setData([
        { time: t0, value: lowerPct / 100 },
        { time: t1, value: lowerPct / 100 },
      ]);
    }
    chart.timeScale().fitContent();
    return () => {
      chart.removeSeries(series);
      chart.removeSeries(zero);
      chart.removeSeries(upper);
      chart.removeSeries(lower);
    };
  }, [points, upperPct, lowerPct]);

  if (points.length === 0) {
    return (
      <div className="panel-empty">
        No premium history yet — history needs a pool with daily candles.
      </div>
    );
  }
  return <div ref={containerRef} className="chart-wrap" style={{ height }} />;
}
