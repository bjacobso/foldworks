import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";

export default Alchemy.Stack(
  "Foldworks",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;
    const demo = yield* Cloudflare.Website.Foldkit("Demo", {
      rootDir: "apps/demo",
      memo: { workspaces: [{ cwd: "../../packages" }] },
      domain:
        stage === "prod" ? { name: "foldworks.dev", aliases: ["www.foldworks.dev"] } : undefined,
    });

    return {
      demo: demo.url,
    };
  }),
);
