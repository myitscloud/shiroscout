import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn()", () => {
  it("returns empty string for no inputs", () => {
    expect(cn()).toBe("");
  });

  it("returns a single class name", () => {
    expect(cn("foo")).toBe("foo");
  });

  it("joins multiple class names", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("filters out falsy values", () => {
    expect(cn("foo", false, "bar", undefined, null, "baz")).toBe("foo bar baz");
  });

  it("handles conditional class expressions", () => {
    const isActive = true;
    const isDisabled = false;
    expect(cn("base", isActive && "active", isDisabled && "disabled")).toBe(
      "base active"
    );
  });

  it("merges Tailwind classes (later overrides earlier)", () => {
    // cn uses twMerge under the hood
    expect(cn("px-4 py-2", "px-6")).toBe("py-2 px-6");
  });

  it("handles class-variance-authority style arrays", () => {
    expect(cn(["foo", "bar"], "baz")).toBe("foo bar baz");
  });

  it("handles object syntax", () => {
    expect(cn({ foo: true, bar: false, baz: true })).toBe("foo baz");
  });
});
