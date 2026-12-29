'use client';
import { useEffect, useRef } from 'react';
import { AreaSeries, ColorType, createChart, LineStyle } from 'lightweight-charts';

type P = { bars: { day: string; close: number }[]; entry: number; target: number; stop: number };

export default function Chart({ bars, entry, target, stop }: P) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const c = createChart(ref.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#ffffff' }, textColor: '#586675' },
      grid: { vertLines: { visible: false }, horzLines: { color: '#edf0f3' } },
      rightPriceScale: { borderColor: '#d3dae1' },
      timeScale: { borderColor: '#d3dae1', minBarSpacing: 0.1 },
      handleScroll: false, handleScale: false,
    });
    const s = c.addSeries(AreaSeries, {
      lineColor: '#1d4ed8', topColor: 'rgba(29,78,216,0.16)', bottomColor: 'rgba(29,78,216,0)', lineWidth: 2,
      autoscaleInfoProvider: (base: any) => {
        const r = base();
        if (!r?.priceRange) return r;
        return { ...r, priceRange: {
          minValue: Math.min(r.priceRange.minValue, target, stop), maxValue: Math.max(r.priceRange.maxValue, target, stop),
        } };
      },
    });
    s.setData(bars.map((b) => ({ time: b.day, value: b.close })));
    const line = (price: number, color: string, title: string) =>
      s.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
    line(target, '#0b7a53', 'Target');
    line(entry, '#15212d', 'Entry');
    line(stop, '#b8322a', 'Stop');
    const fit = new ResizeObserver(() => requestAnimationFrame(() => { if (alive) c.timeScale().fitContent(); }));
    let alive = true;
    fit.observe(ref.current);
    return () => { alive = false; fit.disconnect(); c.remove(); };
  }, [bars, entry, target, stop]);
  return <div className="chart" ref={ref} />;
}
