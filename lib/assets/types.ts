export type CharacterStage = "egg" | "baby" | "adult";

export interface CharacterAsset {
  id: string;
  stage: CharacterStage;
  name: string;
  /** 이모지 플레이스홀더. 추후 일러스트/SVG/PNG로 1:1 교체 예정 */
  emoji: string;
  description: string;
}

export type FurnitureId = "bed" | "desk" | "lamp" | "bookshelf";

export interface FurnitureAsset {
  id: FurnitureId;
  name: string;
  /** 이모지 플레이스홀더. 추후 일러스트/SVG/PNG로 1:1 교체 예정 */
  emoji: string;
  price: number;
}
