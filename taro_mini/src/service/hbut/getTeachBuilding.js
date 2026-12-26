import cacheManager from "../../utils/memoryCache";
import { hbutRequest } from "../../utils/request";
import {
	extractTeachBuilding,
	extractTeachBuildingCategory,
} from "../../utils/hbut/extractTeachBuilding";
import { isMockMode, mockTeachBuilding, mockTeachBuildingCategory } from "./mock";

const CACHE_KEY_BUILDING = "TeachBuilding";
const CACHE_KEY_CATEGORY = "TeachBuildingCategory";

const API_PATH = "/admin/xsd/pkgl/kjscx/kjscx";

let pending;

async function fetchBuildings() {
	const response = await hbutRequest.get(API_PATH, {
		headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
	});
	const html = response.data;
	if (response.status !== 200 || typeof html !== "string" || !/<select/i.test(html)) {
		throw new Error("教学楼列表暂不可用");
	}
	const buildings = extractTeachBuilding(html);
	const categories = extractTeachBuildingCategory(html);
	if (Object.keys(buildings).length) cacheManager.set(CACHE_KEY_BUILDING, buildings);
	if (Object.keys(categories).length) cacheManager.set(CACHE_KEY_CATEGORY, categories);
	return { buildings, categories };
}

function loadBuildings() {
	if (!pending) pending = fetchBuildings().finally(() => { pending = null; });
	return pending;
}

export async function getTeachBuilding(forceRefresh = false) {
	if (isMockMode()) return mockTeachBuilding();
	const cached = cacheManager.get(CACHE_KEY_BUILDING);
	if (!forceRefresh && cached) return cached;
	const { buildings } = await loadBuildings();
	if (!Object.keys(buildings).length) throw new Error("教学楼列表暂不可用");
	return buildings;
}

export async function getTeachBuildingCategory(forceRefresh = false) {
	if (isMockMode()) return mockTeachBuildingCategory();
	const cached = cacheManager.get(CACHE_KEY_CATEGORY);
	if (!forceRefresh && cached) return cached;
	return (await loadBuildings()).categories;
}
