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
