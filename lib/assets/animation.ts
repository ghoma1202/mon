export type CharacterMood = "studying" | "resting" | "fatigue" | "idle";

/**
 * 상태별 애니메이션 클래스. 이모지에 className으로 붙여 쓴다.
 * 추후 이모지를 이미지/일러스트로 교체해도 클래스 이름과 의미는 그대로 유지된다.
 */
export const CHARACTER_MOOD_CLASS: Record<CharacterMood, string> = {
  studying: "anim-char-studying",
  resting: "anim-char-resting",
  fatigue: "anim-char-fatigue",
  idle: "",
};

export const getCharacterMoodClass = (mood: CharacterMood): string => CHARACTER_MOOD_CLASS[mood];
