import { describe,it,expect } from "vitest";
import { parseDiscoveryFeedback,responseRate } from "./rlgDiscoveryFeedback";
describe("discovery feedback model",()=>{
  it("allows both questions or either question alone",()=>{
    expect(parseDiscoveryFeedback({businessSlug:"local-place",novelty:"new",intent:"yes"})).toEqual({businessSlug:"local-place",novelty:"new",intent:"yes"});
    expect(parseDiscoveryFeedback({businessSlug:"local-place",novelty:null,intent:"maybe"})).not.toBeNull();
    expect(parseDiscoveryFeedback({businessSlug:"local-place",novelty:"known_learned",intent:null})).not.toBeNull();
  });
  it("rejects empty, malformed and identity or transaction claims",()=>{
    for(const value of [null,[],{}, {businessSlug:"local-place",novelty:null,intent:null},{businessSlug:"bad slug",novelty:"new",intent:null},{businessSlug:"local-place",novelty:"new",intent:"paid"},{businessSlug:"local-place",novelty:"new",intent:null,driverSlug:"forged"},{businessSlug:"local-place",novelty:"new",intent:null,amount:99}]) expect(parseDiscoveryFeedback(value)).toBeNull();
  });
  it("uses the answered denominator and distinguishes zero responses",()=>{
    expect(responseRate(2,3)).toBe("67%");
    expect(responseRate(0,3)).toBe("0%");
    expect(responseRate(0,0)).toBe("Not enough responses");
  });
});
