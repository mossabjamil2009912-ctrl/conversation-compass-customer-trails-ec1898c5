// Soliscloud Platform API v2 (HMAC-SHA1 signed requests).
import { createHash, createHmac } from "node:crypto";
import type { Reading } from "./types";

const BASE = "https://www.soliscloud.com:13333";
const num = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };

async function call(path: string, body: object): Promise<Record<string, unknown>> {
  const id = process.env["SOLIS_KEY_ID"], secret = process.env["SOLIS_KEY_SECRET"];
  if (!id || !secret) throw new Error("مفاتيح Soliscloud غير مضافة");
  const json = JSON.stringify(body);
  const md5 = createHash("md5").update(json).digest("base64");
  const type = "application/json";
  const date = new Date().toUTCString();
  const sign = createHmac("sha1", secret).update(`POST\n${md5}\n${type}\n${date}\n${path}`).digest("base64");
  const res = await fetch(BASE + path, { method: "POST", headers: { "Content-MD5": md5, "Content-Type": type, Date: date, Authorization: `API ${id}:${sign}` }, body: json });
  const text = await res.text();
  if (!res.ok) throw new Error(`Soliscloud ${res.status}: ${text.slice(0, 200)}`);
  const out = JSON.parse(text) as { success?: boolean; code?: string; msg?: string; data?: Record<string, unknown> };
  if (out.success === false || (out.code && out.code !== "0")) throw new Error(`Soliscloud: ${out.msg ?? out.code}`);
  return out.data ?? {};
}

/** `serial` is the inverter SN. */
export async function solisReading(serial: string): Promise<Reading> {
  const d = await call("/v1/api/inverterDetail", { sn: serial });
  const faults: string[] = [];
  if (Number(d["state"]) === 3) faults.push(String(d["warningInfoData"] ?? d["stateExceptionFlag"] ?? "تنبيه من الإنفرتر"));
  const pv = num(d["pac"]);
  return {
    ts: new Date(num(d["dataTimestamp"]) ?? Date.now()).toISOString(),
    pvKw: pv == null ? null : (String(d["pacStr"] ?? "kW").toLowerCase() === "w" ? pv / 1000 : pv),
    loadKw: num(d["familyLoadPower"]),
    gridKw: num(d["psum"]),
    soc: num(d["batteryCapacitySoc"]),
    batteryV: num(d["batteryVoltage"]),
    dayPvKwh: num(d["eToday"]),
    faults,
  };
}

const kw = (v: unknown, unit: unknown) => { const n = num(v); return n == null ? null : String(unit ?? "kW").toLowerCase() === "w" ? n / 1000 : n; };
const kwh = (v: unknown, unit: unknown) => { const n = num(v); if (n == null) return null; const u = String(unit ?? "kWh").toLowerCase(); return u === "mwh" ? n * 1000 : u === "wh" ? n / 1000 : n; };

/** Whole-station reading (all inverters), used for stations synced from the account. */
export async function solisStationReading(stationId: string): Promise<Reading> {
  const d = await call("/v1/api/stationDetail", { id: stationId });
  const faults: string[] = [];
  if (Number(d["state"]) === 3) faults.push(String(d["alarmMsg"] ?? "تنبيه من المحطة"));
  return {
    ts: new Date(num(d["dataTimestamp"]) ?? Date.now()).toISOString(),
    pvKw: kw(d["power"], d["powerStr"]),
    loadKw: kw(d["familyLoadPower"], d["familyLoadPowerStr"]),
    gridKw: kw(d["psum"], d["psumStr"]),
    soc: num(d["batteryPercent"]),
    batteryV: null,
    dayPvKwh: kwh(d["dayEnergy"], d["dayEnergyStr"]),
    faults,
  };
}

/** Every station visible to the ACTES Soliscloud account. */
export async function solisStations(): Promise<{ id: string; name: string; capacityKwp: number | null }[]> {
  const out: { id: string; name: string; capacityKwp: number | null }[] = [];
  for (let page = 1; page <= 20; page++) {
    const d = await call("/v1/api/userStationList", { pageNo: page, pageSize: 100 });
    const p = (d["page"] ?? {}) as { records?: Record<string, unknown>[]; pages?: number };
    for (const r of p.records ?? []) out.push({ id: String(r["id"]), name: String(r["stationName"] ?? ""), capacityKwp: num(r["capacity"]) });
    if (page >= Number(p.pages ?? 1)) break;
  }
  return out;
}
