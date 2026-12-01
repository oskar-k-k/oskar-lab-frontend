import path from "node:path";
import {fileURLToPath} from "node:url";

export const appPorts = {"oskar-lab":10030, chess:10031, "cloth-lab":10032, "neon-vault":10033, portfolio:10034, "core-design":10035, workout:10036, "room-studio":10037, "2d-lab":10038, "inside-llm":10039, "tierlist-matcher":10040, traveltime:10042};
const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

/** Configures an independently built app and optional platform routing. */
export function createAppConfig(name) {
    const platform = name === "oskar-lab";
    const standalone = process.env.APP_STANDALONE === "true";
    const basePath = platform || standalone ? "" : `/apps/${name}`;
    return {
        basePath,
        distDir: standalone ? ".next-standalone" : ".next",
        allowedDevOrigins: ["127.0.0.1", "localhost"],
        reactCompiler: true,
        transpilePackages: ["@oskar-lab/imports", "@oskar-lab/query", "@oskar-lab/api", "@oskar-lab/2d-lab", "@oskar-lab/core", "@oskar-lab/ui", "@oskar-lab/i18n", "@oskar-lab/auth", "@oskar-lab/platform-shell", "@oskar-lab/config"],
        turbopack: {root: workspaceRoot},
        outputFileTracingRoot: workspaceRoot,
        env: {NEXT_PUBLIC_APP_BASE_PATH: basePath},
        async redirects() {
            if (!platform) return ["/account", "/terms", "/privacy", "/impressum"].map(source => ({source, destination:`${process.env.AUTH_PLATFORM_URL ?? "http://localhost:10030"}${source}`, permanent:false, basePath:false}));
            return [
                ...(process.env.AUTH_URL && new URL(process.env.AUTH_URL).hostname === "localhost" ? [{source:"/:path*", has:[{type:"host", value:"127\\.0\\.0\\.1"}], destination:`${new URL(process.env.AUTH_URL).origin}/:path*`, permanent:false}] : []),
                {source:"/apps/core/:path*", destination:"/apps/core-design/:path*", permanent:true},
                {source:"/projects/core/:path*", destination:"/apps/core-design/:path*", permanent:true},
                {source:"/projects/:path+", destination:"/apps/:path+", permanent:true},
                {source:"/projects", destination:"/", permanent:true},
                {source:"/apps", destination:"/", permanent:false},
            ];
        },
        async rewrites() {
            const routes = !platform ? [{source:"/api/auth/:path*", destination:`${process.env.AUTH_PLATFORM_URL ?? "http://localhost:10030"}/api/auth/:path*`, basePath:false}] : Object.entries(appPorts).filter(([id]) => id !== name).map(([id, port]) => ({
                source:`/apps/${id}/:path*`,
                destination:`${process.env[`APP_${id.replaceAll("-", "_").toUpperCase()}_URL`] ?? `http://127.0.0.1:${port}`}/apps/${id}/:path*`,
            }));
            if (process.env.ORBIT_ASSETS_ENABLED !== "true") return routes;
            const assets = platform ? ["/catalog/:path*", "/favicon.ico", "/file.svg", "/globe.svg", "/next.svg", "/vercel.svg", "/window.svg"] : name === "portfolio" ? ["/oskar.jpg"] : [];
            const backend = process.env.AUTH_BACKEND_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:10081";
            return {beforeFiles: assets.map(asset => ({source: `${basePath}${asset}`, destination: `${backend}/public-assets/${name}${asset}`, basePath: false})), afterFiles: routes, fallback: []};
        },
    };
}
