import type { TargetItem } from "./prompt";

/**
 * Topic suggestions (GLOSSARY "Topic"). Each lists English words that hint it fits a Prompt; the
 * Topic whose words match the most Vocab Item meanings is suggested. Topics are only suggestions:
 * they're never sent to grading, so ignoring one can't affect the Grade.
 */
const TOPICS: { topic: string; words: string[] }[] = [
  { topic: "A trip you remember", words: ["travel", "trip", "train", "hotel", "sea", "mountain", "photograph", "station", "airport", "visit", "sightseeing"] },
  { topic: "Your favourite food", words: ["eat", "food", "cook", "cooking", "delicious", "restaurant", "drink", "meal", "rice", "breakfast", "lunch", "dinner", "taste"] },
  { topic: "A friend of yours", words: ["friend", "companion", "greet", "greeting", "meet", "talk", "partner", "signal"] },
  { topic: "Your family", words: ["family", "mother", "father", "sister", "brother", "parent", "parents", "child", "children"] },
  { topic: "Your daily routine", words: ["morning", "evening", "night", "wake", "sleep", "bath", "every day", "clock"] },
  { topic: "School or work", words: ["school", "study", "teacher", "student", "work", "company", "office", "class", "test", "between"] },
  { topic: "The seasons and the weather", words: ["weather", "rain", "snow", "summer", "winter", "spring", "autumn", "hot", "cold", "light", "lamp"] },
  { topic: "Your hobbies", words: ["hobby", "music", "sport", "movie", "book", "read", "game", "play", "sing", "song"] },
  { topic: "Your town", words: ["town", "city", "park", "shop", "street", "neighbourhood", "neighborhood", "house", "room"] },
];

const FALLBACK_TOPIC = "Your last weekend";

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A Topic that fits the Prompt's Vocab Items, or a general one if none does. */
export function suggestTopic(targetItems: TargetItem[]): string {
  const meanings = targetItems.filter((i) => i.kind === "vocab").map((i) => i.meaning.toLowerCase());
  let best = { topic: FALLBACK_TOPIC, score: 0 };
  for (const { topic, words } of TOPICS) {
    const pattern = new RegExp(`\\b(${words.map(escape).join("|")})\\b`);
    const score = meanings.filter((m) => pattern.test(m)).length;
    if (score > best.score) best = { topic, score };
  }
  return best.topic;
}
