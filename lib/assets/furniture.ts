import type { FurnitureAsset, FurnitureId } from "./types";

/**
 * 가구 에셋 레지스트리. id를 key로 중앙 관리하며,
 * 추후 emoji 필드만 이미지/일러스트 경로로 교체하면 전체 앱에 반영된다.
 */
export const FURNITURE_REGISTRY: Record<FurnitureId, FurnitureAsset> = {
  bed: {
    id: "bed",
    name: "침대",
    emoji: "🛏️",
    price: 50,
  },
  desk: {
    id: "desk",
    name: "책상",
    emoji: "🪑",
    price: 30,
  },
  lamp: {
    id: "lamp",
    name: "스탠드",
    emoji: "🪔",
    price: 20,
  },
  bookshelf: {
    id: "bookshelf",
    name: "책장",
    emoji: "📚",
    price: 40,
  },
};

export const getFurnitureAsset = (id: FurnitureId): FurnitureAsset => FURNITURE_REGISTRY[id];

export const getAllFurnitureAssets = (): FurnitureAsset[] => Object.values(FURNITURE_REGISTRY);
