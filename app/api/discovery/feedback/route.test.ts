import {afterEach,describe,expect,it,vi} from "vitest";
import {POST} from "./route";
afterEach(()=>vi.unstubAllGlobals());
describe("retired discovery feedback writer",()=>{
  it("does not write or redirect to any storage in any environment",async()=>{
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    const result=await POST();
    expect(result.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
