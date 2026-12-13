import type { CharacterAsset, CharacterStage } from "./types";

/**
 * 캐릭터 에셋 레지스트리. id를 key로 중앙 관리하며,
 * 추후 emoji 필드만 이미지/일러스트 경로로 교체하면 전체 앱에 반영된다.
 */
export const CHARACTER_REGISTRY: Record<string, CharacterAsset> = {
  "focusmon-egg": {
    id: "focusmon-egg",
    stage: "egg",
    name: "포커스몬 알",
    emoji: "🥚",
    description: "아직 깨어나지 않은 포커스몬. 집중 시간을 모으면 부화한다.",
  },
  "focusmon-baby": {
    id: "focusmon-baby",
    stage: "baby",
    name: "아기 포커스몬",
    emoji: "🐣",
    description: "알에서 막 태어난 아기 포커스몬. 조금씩 성장 중이다.",
  },
  "focusmon-adult": {
    id: "focusmon-adult",
    stage: "adult",
    name: "어른 포커스몬",
    emoji: "🐥",
    description: "충분한 EXP를 쌓아 완전히 성장한 포커스몬.",
  },
};

export const CHARACTER_STAGE_ORDER: CharacterStage[] = ["egg", "baby", "adult"];

/** EXP 해금 기준. DB의 complete_focus_session 함수와 반드시 동일하게 유지한다. */
export const EVOLUTION_THRESHOLDS: { id: string; minExp: number }[] = [
  { id: "focusmon-adult", minExp: 200 },
  { id: "focusmon-baby", minExp: 50 },
  { id: "focusmon-egg", minExp: 0 },
];

export const getCharacterForExp = (exp: number): CharacterAsset => {
  const match = EVOLUTION_THRESHOLDS.find((t) => exp >= t.minExp) ?? EVOLUTION_THRESHOLDS.at(-1)!;
  return CHARACTER_REGISTRY[match.id];
};

/** 유저가 고른 대표 캐릭터가 있으면 그것을, 없으면 현재 EXP 기준 캐릭터를 반환한다. */
export const getRepresentativeCharacter = (profile: {
  selected_character_id: string | null;
  exp: number;
}): CharacterAsset => {
  if (profile.selected_character_id) {
    const picked = CHARACTER_REGISTRY[profile.selected_character_id];
    if (picked) return picked;
  }
  return getCharacterForExp(profile.exp);
};

export const getCharacterAsset = (id: string): CharacterAsset | undefined =>
  CHARACTER_REGISTRY[id];

export const getCharacterAssetsByStage = (stage: CharacterStage): CharacterAsset[] =>
  Object.values(CHARACTER_REGISTRY).filter((c) => c.stage === stage);

/** 피로도/진화 단계에 따른 캐릭터 대사. fatigue가 높을수록 우선 적용된다. */
export const getCharacterLine = (stage: CharacterStage, fatigue: number): string => {
  if (fatigue >= 3) return "너무 지쳤어요... 오늘은 좀 쉴래요 😩";
  if (fatigue >= 1) return "조금 피곤하지만 아직 할 수 있어요!";

  switch (stage) {
    case "egg":
      return "두근두근... 곧 태어날 것 같아요!";
    case "baby":
      return "오늘도 같이 집중해봐요!";
    case "adult":
      return "여기까지 함께 와줘서 고마워요. 더 성장해볼까요?";
  }
};
