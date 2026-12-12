import { describe, it, expect } from "vitest";
import { forecast, dailyHistory } from "../src/lib/forecast";
import { hashPassword, verifyPassword } from "../src/lib/password";
const points = (values: number[]) =>
  values.map((quantity, i) => ({
    date: `2026-09-${String(i + 1).padStart(2, "0")}`,
    quantity,
  }));
describe("Simple Exponential Smoothing", () => {
  it("predicts before observing, without leakage", () => {
    const f = forecast(points([10, 20, 30]), 10, 7, 2, 0.5);
    expect(f.fitted.map((p) => p.predicted)).toEqual([null, 10, 15]);
    expect(f.dailyDemand).toBe(22.5);
    expect(f.mae).toBe(12.5);
    expect(f.rmse).toBeCloseTo(Math.sqrt(162.5));
    expect(f.mape).toBe(50);
  });
  it("uses lead time, safety stock and review period for planning", () => {
    const f = forecast(points(Array(10).fill(10)), 50, 7, 20, 0.3, 14);
    expect(f.safetyStock).toBe(0);
    expect(f.reorderPoint).toBe(70);
    expect(f.target).toBe(210);
    expect(f.recommended).toBe(160);
    expect(f.status).toBe("low_stock");
    expect(f.daysOfCover).toBe(5);
  });
  it("handles zero demand without division by zero or invented MAPE", () => {
    const f = forecast(points(Array(10).fill(0)), 10, 7, 5);
    expect(f.mape).toBeNull();
    expect(f.daysOfCover).toBeNull();
    expect(f.dailyDemand).toBe(0);
    expect(f.recommended).toBe(0);
  });
  it("uses minimum thresholds until seven complete days are available", () => {
    const f = forecast(points([100, 120]), 10, 7, 5);
    expect(f.ready).toBe(false);
    expect(f.reorderPoint).toBe(5);
    expect(f.target).toBe(5);
    expect(f.status).toBe("healthy");
  });
  it("never labels empty inventory as healthy", () =>
    expect(forecast([], 0, 7, 0).status).toBe("out_of_stock"));
  it("rejects invalid smoothing and demand", () => {
    expect(() => forecast([], 0, 7, 5, 0)).toThrow();
    expect(() => forecast(points([-1]), 0, 7, 5)).toThrow();
  });
  it("fills missing complete days with zeros and excludes registration and current day", () => {
    expect(
      dailyHistory(
        "2026-09-01T10:00:00Z",
        [
          { date: "2026-09-02", quantity: 5 },
          { date: "2026-09-04", quantity: 99 },
        ],
        new Date("2026-09-04T12:00:00Z"),
      ),
    ).toEqual([
      { date: "2026-09-02", quantity: 5 },
      { date: "2026-09-03", quantity: 0 },
    ]);
  });
  it("caps the history to 90 days", () =>
    expect(
      dailyHistory("2020-01-01", [], new Date("2026-09-04T12:00:00Z")),
    ).toHaveLength(90));
});
it("hashes passwords with independent salts and verifies them", () => {
  const a = hashPassword("correct password");
  const b = hashPassword("correct password");
  expect(a).not.toBe(b);
  expect(verifyPassword("correct password", a)).toBe(true);
  expect(verifyPassword("wrong", a)).toBe(false);
});
