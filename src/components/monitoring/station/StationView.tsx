import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight, Sun, Zap, Home, BatteryCharging, Fuel, Leaf, Trees, Wallet, RefreshCw } from "lucide-react";
import logo from "@/assets/actes-logo.png";
import { stationView } from "@/lib/monitoring.functions";
import { useBackLayer } from "@/lib/use-back-layer";
import { alarmAr, shiftDate, todayFor, type Range } from "./station-utils";

type Tab = "overview" | "charts" | "devices" | "battery" | "alarms" | "info" | "sim";
const TABS: { id: Tab; l: string }[] = [
  { id: "overview", l: "نظرة عامة" }, { id: "charts", l: "الرسوم" }, { id: "sim", l: "المحاكاة" }, { id: "devices", l: "الأجهزة" },
  { id: "battery", l: "البطارية" }, { id: "alarms", l: "التنبيهات" }, { id: "info", l: "معلومات" },
];
const f = (n: number | null | undefined, d = 1) => (n == null ? "—" : Number(n).toLocaleString("en", { maximumFractionDigits: d }));
const C = { pv: "var(--primary)", load: "var(--foreground)", grid: "oklch(0.6 0.15 250)", battery: "oklch(0.65 0.17 145)", gen: "oklch(0.7 0.16 70)" };
const STATE: Record<number, { t: string; c: string }> = { 1: { t: "متصلة", c: "bg-primary/10 text-primary" }, 2: { t: "غير متصلة", c: "bg-muted text-muted-foreground" }, 3: { t: "تنبيه", c: "bg-destructive/10 text-destructive" } };

/** SolisCloud-equivalent station screen in the ACTES identity. `pw` absent = customer read-only. */
export function StationView({ systemId, pw, name, expectedDaily, customer }: { systemId: string; pw?: string; name: string; expectedDaily: number | null; tariff: number; customer?: string | undefined }) {
  const [tab, setTab] = useState<Tab>("overview");
  useBackLayer(tab !== "overview", () => setTab("overview"));
  const fn = useServerFn(stationView);
  const get = (part: "overview" | "chart" | "devices" | "alarms", range: Range = "day", date = "") => fn({ data: { pw, systemId, part, range, date } });
  const ov = useQuery({ queryKey: ["st-ov", systemId], queryFn: () => get("overview"), refetchInterval: 120_000 });
  const overview = ov.data?.ok ? ov.data.overview : undefined;
  const stationName = name.trim() || overview?.name || "—";
  const o = overview ? { ...overview, name: stationName } : undefined;
  const st = STATE[o?.state ?? 0] ?? { t: "—", c: "bg-muted" };
  return <div dir="rtl" className="grid gap-3">
    <div className="sticky top-0 z-10 -mx-1 grid gap-2 bg-background/95 px-1 pb-2 pt-1 backdrop-blur">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <img src={logo} alt="ACTES" className="h-8 w-auto shrink-0" />
        <div className="min-w-0"><p className="break-words text-sm font-bold">{stationName}</p><p className="truncate text-[11px] text-muted-foreground"><span dir="ltr">{f(o?.capacityKwp, 1)} kWp</span> · آخر تحديث {o?.updatedAt ? new Date(o.updatedAt).toLocaleString("ar", { dateStyle: "short", timeStyle: "short" }) : "—"}</p></div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${st.c}`}>{st.t}</span>
        <button type="button" aria-label="تحديث" onClick={() => void ov.refetch()} className="shrink-0 rounded-full p-1.5 hover:bg-muted"><RefreshCw className={`h-4 w-4 ${ov.isFetching ? "animate-spin" : ""}`} /></button>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-border" role="tablist">
        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} type="button" onClick={() => setTab(t.id)} className={`shrink-0 border-b-2 px-3 py-1.5 text-xs font-bold ${tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t.l}</button>)}
      </div>
    </div>
    {ov.isLoading ? <p role="status" className="text-sm text-muted-foreground">جارٍ التحميل...</p> : ov.data && !ov.data.ok ? <p role="alert" className="text-sm text-destructive">{ov.data.error}</p> : ov.isError ? <p role="alert" className="text-sm text-destructive">تعذر التحميل</p> : o && <>
      {tab === "overview" && <Overview o={o} />}
      {tab === "charts" && <Charts get={get} id={systemId} />}
      {tab === "devices" && <Devices get={get} id={systemId} only="all" />}
      {tab === "battery" && <><BatteryDay get={get} id={systemId} /><Devices get={get} id={systemId} only="battery" /></>}
      {tab === "alarms" && <Alarms get={get} id={systemId} />}
      {tab === "sim" && <Sim get={get} id={systemId} expectedDaily={expectedDaily} />}
      {tab === "info" && <Info o={o} customer={customer} expectedDaily={expectedDaily} />}
    </>}
  </div>;
}
type Get = (part: "overview" | "chart" | "devices" | "alarms", range?: Range, date?: string) => ReturnType<ReturnType<typeof useServerFn<typeof stationView>>>;
type O = NonNullable<Extract<Awaited<ReturnType<Get>>, { overview: unknown }>["overview"]>;

function Section({ t, children }: { t: string; children: React.ReactNode }) {
  return <section className="grid gap-2"><h3 className="text-xs font-bold text-muted-foreground">{t}</h3>{children}</section>;
}
function Stat({ l, v, u, icon }: { l: string; v: string; u?: string; icon?: React.ReactNode }) {
  return <div className="rounded-xl border border-border bg-card px-2.5 py-2"><p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">{icon}{l}</p><p className="truncate text-base font-bold" dir="ltr">{v}{u && v !== "—" && <span className="ms-1 text-[11px] font-normal text-muted-foreground">{u}</span>}</p></div>;
}
const G = "grid grid-cols-2 gap-2 sm:grid-cols-4";
function Overview({ o }: { o: O }) {
  const cur = o.currency || "";
  return <div className="grid gap-4">
    <EnergyFlow o={o} />
    <Section t="الإنتاج"><div className={G}>
      <Stat l="الآن" v={f(o.powerKw, 2)} u="kW" /><Stat l="اليوم" v={f(o.dayKwh)} u="kWh" /><Stat l="الشهر" v={f(o.monthKwh, 0)} u="kWh" /><Stat l="السنة" v={f(o.yearKwh, 0)} u="kWh" />
      <Stat l="الكلي" v={f(o.totalKwh, 0)} u="kWh" /><Stat l="استهلاك اليوم" v={f(o.dayLoadKwh)} u="kWh" /><Stat l="شراء من الشبكة اليوم" v={f(o.dayGridBuyKwh)} u="kWh" /><Stat l="البطارية" v={f(o.soc, 0)} u="%" />
    </div></Section>
    <Section t="البيئة والدخل (من SolisCloud)"><div className={G}>
      <Stat icon={<Leaf className="h-3 w-3" />} l="تجنّب CO₂" v={f(o.co2Ton, 1)} u="طن" /><Stat icon={<Trees className="h-3 w-3" />} l="أشجار مكافئة" v={f(o.trees, 0)} />
      <Stat icon={<Wallet className="h-3 w-3" />} l="دخل اليوم" v={f(o.dayIncome, 0)} u={cur} /><Stat icon={<Wallet className="h-3 w-3" />} l="الدخل الكلي" v={f(o.totalIncome, 0)} u={cur} />
    </div></Section>
  </div>;
}
function EnergyFlow({ o }: { o: O }) {
  const node = (icon: React.ReactNode, l: string, v: string, cls: string) => <div className={`flex flex-col items-center gap-1 rounded-2xl border border-border bg-card p-2 text-center ${cls}`}>{icon}<span className="text-xs text-muted-foreground">{l}</span><b dir="ltr" className="text-sm">{v}</b></div>;
  const bat = o.batteryKw ?? 0, grid = o.gridKw ?? 0;
  const line = (on: boolean) => <div className={`h-1 rounded-full ${on ? "animate-pulse bg-primary" : "bg-muted"}`} />;
  return <div className="rounded-xl border border-border p-3">
    <p className="mb-2 text-xs font-bold text-muted-foreground">تدفق الطاقة الآن</p>
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      {node(<Sun className="h-6 w-6 text-primary" />, "الألواح", `${f(o.powerKw, 2)} kW`, "")}
      <div className="w-6">{line((o.powerKw ?? 0) > 0)}</div>
      {node(<Home className="h-6 w-6" />, "الأحمال", `${f(o.loadKw, 2)} kW`, "")}
      <div className="w-full">{line(bat !== 0)}</div><div className="flex justify-center"><Zap className="h-8 w-8 text-primary" /></div><div className="w-full">{line(grid !== 0)}</div>
      {node(<BatteryCharging className="h-6 w-6" style={{ color: C.battery }} />, bat < 0 ? "البطارية (تفريغ)" : bat > 0 ? "البطارية (شحن)" : "البطارية", `${f(Math.abs(bat), 2)} kW · ${f(o.soc, 0)}%`, "")}
      <div />
      {node(<Fuel className="h-6 w-6" style={{ color: C.grid }} />, grid < 0 ? "الشبكة/المولد (تصدير)" : "الشبكة/المولد", `${f(Math.abs(grid), 2)} kW`, "")}
    </div>
  </div>;
}
function Charts({ get, id }: { get: Get; id: string }) {
  const [range, setRange] = useState<Range>("day");
  const [date, setDate] = useState(todayFor("day"));
  const [show, setShow] = useState({ pv: true, load: true, battery: true, grid: true, gen: true });
  const q = useQuery({ queryKey: ["st-ch", id, range, date], queryFn: () => get("chart", range, range === "total" ? "" : date) });
  const pts = q.data?.ok ? q.data.chart ?? [] : [];
  const pick = (r: Range) => { setRange(r); setDate(todayFor(r)); };
  const L: Record<keyof typeof show, string> = { pv: "الإنتاج", load: "الاستهلاك", battery: "البطارية", grid: "الشبكة", gen: "المولد" };
  const keys = (Object.keys(show) as (keyof typeof show)[]).filter((k) => show[k] && (range === "day" || k !== "gen"));
  return <div className="grid gap-2">
    <div className="grid grid-cols-4 gap-1">{(["day", "month", "year", "total"] as Range[]).map((r) => <button key={r} type="button" onClick={() => pick(r)} className={`rounded-lg py-1.5 text-sm font-bold ${range === r ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{{ day: "يوم", month: "شهر", year: "سنة", total: "الكل" }[r]}</button>)}</div>
    {range !== "total" && <div className="flex items-center justify-between gap-2">
      <button type="button" aria-label="السابق" onClick={() => setDate(shiftDate(range, date, -1))} className="rounded-full p-2 hover:bg-muted"><ChevronRight className="h-5 w-5" /></button>
      <input aria-label="التاريخ" type={range === "day" ? "date" : range === "month" ? "month" : "number"} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm" dir="ltr" />
      <button type="button" aria-label="التالي" onClick={() => setDate(shiftDate(range, date, 1))} className="rounded-full p-2 hover:bg-muted"><ChevronLeft className="h-5 w-5" /></button>
    </div>}
    <div className="flex flex-wrap gap-1">{(Object.keys(show) as (keyof typeof show)[]).filter((k) => range === "day" || k !== "gen").map((k) => <button key={k} type="button" aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })} className={`rounded-full border px-2 py-0.5 text-xs ${show[k] ? "border-primary" : "border-border opacity-50"}`}><span className="me-1 inline-block h-2 w-2 rounded-full" style={{ background: C[k] }} />{L[k]}</button>)}</div>
    <div className="h-72 rounded-xl border border-border p-1" dir="ltr">
      {q.isLoading ? <p role="status" className="p-4 text-sm text-muted-foreground">جارٍ التحميل...</p> : q.data && !q.data.ok ? <p role="alert" className="p-4 text-sm text-destructive">{q.data.error}</p> : pts.length === 0 ? <p className="p-4 text-sm text-muted-foreground">لا توجد بيانات لهذه الفترة</p> :
        <ResponsiveContainer width="100%" height="100%">
          {range === "day" ? <AreaChart data={pts}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="t" fontSize={10} minTickGap={20} /><YAxis fontSize={10} width={36} unit="" /><Tooltip formatter={(v: number) => `${f(v, 2)} kW`} />
            {keys.map((k) => <Area key={k} type="monotone" dataKey={k} name={L[k]} stroke={C[k]} fill={C[k]} fillOpacity={k === "pv" ? 0.25 : 0.05} strokeWidth={2} dot={false} />)}</AreaChart>
          : <BarChart data={pts}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="t" fontSize={10} tickFormatter={(t: string) => (range === "month" ? t.slice(8) : range === "year" ? t.slice(5) : t)} /><YAxis fontSize={10} width={44} /><Tooltip formatter={(v: number) => `${f(v)} kWh`} />
            {keys.map((k) => <Bar key={k} dataKey={k} name={L[k]} fill={C[k]} radius={[3, 3, 0, 0]} />)}</BarChart>}
        </ResponsiveContainer>}
    </div>
    <p className="text-xs text-muted-foreground">{range === "day" ? "القدرة بالكيلوواط خلال اليوم" : "الطاقة بالكيلوواط ساعة"}</p>
  </div>;
}
function BatteryDay({ get, id }: { get: Get; id: string }) {
  const q = useQuery({ queryKey: ["st-ch", id, "day", todayFor("day")], queryFn: () => get("chart", "day", todayFor("day")) });
  const pts = q.data?.ok ? q.data.chart ?? [] : [];
  return <div className="h-56 rounded-2xl border border-border p-1" dir="ltr">
    <p className="px-2 text-sm font-bold" dir="rtl">شحن البطارية وقدرتها اليوم</p>
    {pts.length > 0 && <ResponsiveContainer width="100%" height="88%"><ComposedChart data={pts}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="t" fontSize={10} minTickGap={20} /><YAxis yAxisId="a" fontSize={10} width={32} domain={[0, 100]} /><YAxis yAxisId="b" orientation="right" fontSize={10} width={36} /><Tooltip /><Legend />
      <Area yAxisId="b" dataKey="battery" name="قدرة البطارية kW" stroke={C.battery} fill={C.battery} fillOpacity={0.15} dot={false} /><Line yAxisId="a" dataKey="soc" name="الشحن %" stroke={C.pv} strokeWidth={2} dot={false} /></ComposedChart></ResponsiveContainer>}
  </div>;
}
function Devices({ get, id, only }: { get: Get; id: string; only: "all" | "battery" }) {
  const q = useQuery({ queryKey: ["st-dev", id], queryFn: () => get("devices"), refetchInterval: 300_000 });
  if (q.isLoading) return <p role="status" className="text-sm text-muted-foreground">جارٍ تحميل الأجهزة...</p>;
  if (q.data && !q.data.ok) return <p role="alert" className="text-sm text-destructive">{q.data.error}</p>;
  const list = (q.data?.ok ? q.data.devices ?? [] : []).filter((d) => only === "all" || d.battery);
  if (!list.length) return <p className="text-sm text-muted-foreground">{only === "battery" ? "لا توجد بطاريات" : "لا توجد أجهزة"}</p>;
  return <div className="grid gap-2">{list.map((d) => <details key={d.sn} className="rounded-xl border border-border bg-card px-3 py-2">
    <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <span className="min-w-0"><b className="block truncate">{only === "battery" ? `بطارية ${d.battery?.type ?? ""}` : d.kind === "logger" ? "جهاز الاتصال (Datalogger)" : `إنفرتر ${d.model}`}</b><span className="block text-xs text-muted-foreground" dir="ltr">{d.sn}</span></span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${(STATE[d.state] ?? STATE[2]!).c}`}>{(STATE[d.state] ?? STATE[2]!).t}</span>
    </summary>
    <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
      {only === "battery" && d.battery ? <>
        <Row l="الشحن" v={`${f(d.battery.soc, 0)}%`} /><Row l="الصحة" v={`${f(d.battery.soh, 0)}%`} /><Row l="الجهد" v={`${f(d.battery.v)} V`} /><Row l="التيار" v={`${f(d.battery.a)} A`} /><Row l="القدرة" v={`${f(d.battery.kw, 2)} kW`} /><Row l="الحرارة" v={`${f(d.battery.tempC)} °C`} />
      </> : d.kind === "inverter" && <>
        <Row l="القدرة الآن" v={`${f(d.powerKw, 2)} kW`} /><Row l="إنتاج اليوم" v={`${f(d.dayKwh)} kWh`} /><Row l="الإنتاج الكلي" v={`${f(d.totalKwh, 0)} kWh`} /><Row l="الحرارة" v={`${f(d.tempC)} °C`} /><Row l="التردد" v={`${f(d.freq, 2)} Hz`} />
        {d.phases.map((p) => <Row key={p.n} l={`الطور ${p.n}`} v={`${f(p.v)} V · ${f(p.a)} A`} />)}
        {d.strings.map((s) => <Row key={s.n} l={`سلسلة PV${s.n}`} v={`${f(s.v)} V · ${f(s.a)} A`} />)}
        {d.battery && <Row l="البطارية" v={`${f(d.battery.soc, 0)}% · ${f(d.battery.kw, 2)} kW`} />}
      </>}
    </div>
  </details>)}</div>;
}
function Row({ l, v }: { l: string; v: string }) { return <div className="min-w-0 rounded-lg bg-muted/50 px-2 py-1.5"><p className="truncate text-[11px] text-muted-foreground">{l}</p><p className="truncate text-sm font-bold" dir="ltr">{v}</p></div>; }
function Alarms({ get, id }: { get: Get; id: string }) {
  const q = useQuery({ queryKey: ["st-al", id], queryFn: () => get("alarms"), refetchInterval: 120_000 });
  if (q.isLoading) return <p role="status" className="text-sm text-muted-foreground">جارٍ التحميل...</p>;
  if (q.data && !q.data.ok) return <p role="alert" className="text-sm text-destructive">{q.data.error}</p>;
  const list = [...(q.data?.ok ? q.data.alarms ?? [] : [])].sort((x, y) => Number(y.open) - Number(x.open) || Date.parse(y.at) - Date.parse(x.at));
  if (!list.length) return <p className="text-sm text-muted-foreground">لا توجد تنبيهات</p>;
  return <div className="grid gap-2">{list.map((a, i) => <div key={i} className={`rounded-xl border px-3 py-2 text-sm ${a.open ? "border-destructive/40" : "border-border opacity-70"}`}>
    <div className="flex items-center justify-between gap-2"><b>{alarmAr(a.msg)}</b><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${a.open ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>{a.open ? "قائم" : "انتهى"}</span></div>
    <p className="text-xs text-muted-foreground" dir="ltr">{a.code} · {a.device} · {new Date(a.at).toLocaleString("ar")}</p>
  </div>)}</div>;
}
function Sim({ get, id, expectedDaily }: { get: Get; id: string; expectedDaily: number | null }) {
  const year = todayFor("year");
  const q = useQuery({ queryKey: ["st-ch", id, "year", year], queryFn: () => get("chart", "year", year) });
  const pts = (q.data?.ok ? q.data.chart ?? [] : []).map((p) => { const [y, m] = p.t.split("-").map(Number); const days = new Date(y!, m!, 0).getDate(); const exp = expectedDaily == null ? null : Math.round(expectedDaily * days); return { t: p.t.slice(5), actual: p.pv, expected: exp }; });
  const tA = pts.reduce((s, p) => s + (p.actual ?? 0), 0), tE = pts.reduce((s, p) => s + (p.expected ?? 0), 0);
  return <div className="grid gap-2">
    <div className="grid grid-cols-3 gap-2"><Stat l="الفعلي هذه السنة" v={f(tA, 0)} u="kWh" /><Stat l="المتوقع" v={expectedDaily == null ? "—" : f(tE, 0)} u="kWh" /><Stat l="نسبة الأداء" v={expectedDaily != null && tE ? f((tA / tE) * 100, 0) : "—"} u="%" /></div>
    <div className="h-72 rounded-xl border border-border p-1" dir="ltr">{pts.length > 0 && <ResponsiveContainer width="100%" height="100%"><ComposedChart data={pts}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="t" fontSize={10} /><YAxis fontSize={10} width={44} /><Tooltip /><Legend />
      <Bar dataKey="actual" name="الفعلي" fill={C.pv} radius={[3, 3, 0, 0]} />{expectedDaily != null && <Line dataKey="expected" name="المتوقع (دراسة الأداء)" stroke={C.load} strokeDasharray="5 4" strokeWidth={2} />}</ComposedChart></ResponsiveContainer>}</div>
    <p className="text-xs text-muted-foreground">{expectedDaily == null ? "الإنتاج الفعلي من SolisCloud. يظهر المتوقع عند إضافة دراسة أداء سنوي للمحطة." : `المتوقع من «دراسة الأداء السنوي» للمحطة: ${f(expectedDaily)} kWh يومياً.`}</p>
  </div>;
}
function Info({ o, customer, expectedDaily }: { o: O; customer?: string | undefined; expectedDaily: number | null }) {
  return <div className="grid grid-cols-2 gap-2 text-sm">
    <Row l="اسم المحطة" v={o.name} /><Row l="القدرة المركبة" v={`${f(o.capacityKwp)} kWp`} /><Row l="الموقع" v={o.address || "—"} /><Row l="تاريخ التشغيل" v={o.installDate || "—"} />
    {customer && <Row l="العميل" v={customer} />}<Row l="الإنتاج المتوقع سنوياً" v={expectedDaily == null ? "—" : `${f(expectedDaily * 365, 0)} kWh`} />
    {o.lat != null && o.lng != null && <iframe title="موقع المحطة" className="col-span-2 h-56 w-full rounded-2xl border border-border" src={`https://www.openstreetmap.org/export/embed.html?bbox=${o.lng - 0.01},${o.lat - 0.01},${o.lng + 0.01},${o.lat + 0.01}&marker=${o.lat},${o.lng}`} />}
  </div>;
}
