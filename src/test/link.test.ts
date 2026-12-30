import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { getRouter } from "@/router";
import { knownFilter, linkValue } from "@/search/link";

/** What the page receives when this address is opened directly. */
function open(address: string): Record<string, unknown> {
  const router = getRouter();
  router.update({
    ...router.options,
    context: { queryClient: new QueryClient() },
    history: createMemoryHistory({ initialEntries: [address] }),
  });
  const matches = router.matchRoutes(router.latestLocation);
  const page = matches.at(-1);
  expect(page?.routeId).toBe("/");
  return page?.search ?? {};
}

describe("opening a link", () => {
  it("treats a numeric search as text, exactly like typing it", () => {
    expect(open("/?q=100685")["q"]).toBe("100685");
  });

  it("keeps every digit and character of other number-like or special text", () => {
    expect(open("/?q=12345678901234567890")["q"]).toBe("12345678901234567890");
    expect(open("/?q=1e3")["q"]).toBe("1e3");
    expect(open("/?q=001234")["q"]).toBe("001234");
    expect(open("/?q=true")["q"]).toBe("true");
    expect(open("/?q=null")["q"]).toBe("null");
    expect(open("/?q=%5B1%5D")["q"]).toBe("[1]");
    expect(open("/?q=%7B%22a%22%3A1%7D")["q"]).toBe('{"a":1}');
  });

  it("still reads the links the page writes itself", () => {
    expect(open("/?q=%22100685%22")["q"]).toBe("100685");
    expect(open("/?q=lotus+field&state=Kerala&status=Strike+Off")).toEqual({
      q: "lotus field",
      state: "Kerala",
      status: "Strike Off",
    });
  });

  it("reads state and status as text too", () => {
    const page = open("/?state=123&status=true");
    expect(page["state"]).toBe("123");
    expect(page["status"]).toBe("true");
  });

  it("ignores values that are not a single piece of text", () => {
    const page = open("/?q=a&q=b&state=x&state=y&status=");
    expect(page["q"]).toBeUndefined();
    expect(page["state"]).toBeUndefined();
    expect(page["status"]).toBeUndefined();
  });

  it("ignores a state or status the company list does not have", () => {
    const states = ["Kerala", "Delhi"];
    expect(knownFilter("Kerala", states)).toBe("Kerala");
    expect(knownFilter("123", states)).toBe("");
    expect(knownFilter("kerala", states)).toBe("");
    expect(knownFilter("", states)).toBe("");
  });

  it("unwraps only quoted text", () => {
    expect(linkValue('"abc"')).toBe("abc");
    expect(linkValue("100685")).toBe("100685");
    expect(linkValue("abc")).toBe("abc");
  });
});
