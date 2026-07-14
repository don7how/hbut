import { defineConfig } from "@tarojs/cli";
import devConfig from "./dev";
import prodConfig from "./prod";

export default defineConfig(async (merge, { command, mode }) => {
	const baseConfig = {
		projectName: "zqw",
		date: "2026-4-27",
		designWidth: 750,
		deviceRatio: {
			640: 2.34 / 2,
			750: 1,
			375: 2,
			828: 1.81 / 2,
		},
		sourceRoot: "src",
		outputRoot: `dist/${process.env.TARO_ENV}`,
		plugins: ["@tarojs/plugin-generator"],
		copy: {
			patterns: [],
			options: {},
		},
		framework: "react",
		compiler: {
			type: "vite",
			vitePlugins: [{
				name: "es-target",
				config: () => ({ build: { target: "es2020" } }),
			}, {
				// taro-icons 的 .js 源码含 JSX，vite 默认不转译，这里用 esbuild 补一道
				name: "fix-taro-icons-jsx",
				async transform(code, id) {
					if (id.includes("node_modules/taro-icons") && id.endsWith(".js")) {
						const esbuild = await import("esbuild");
						const result = await esbuild.transform(code, { loader: "jsx" });
						return { code: result.code, map: result.map || null };
					}
				},
			}],
		},
		mini: {
			optimizeMainPackage: {
				enable: true,
			},
			postcss: {
				pxtransform: {
					enable: true,
					config: {},
				},
				cssModules: {
					enable: false,
					config: {
						namingPattern: "module",
						generateScopedName: "[name]__[local]___[hash:base64:5]",
					},
				},
			},
		},
	};

	process.env.BROWSERSLIST_ENV = process.env.NODE_ENV;

	if (process.env.NODE_ENV === "development") {
		return merge({}, baseConfig, devConfig);
	}
	return merge({}, baseConfig, prodConfig);
});
