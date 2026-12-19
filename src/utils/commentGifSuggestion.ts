const reactions = [
  { words: /\b(cuon|hay|dinh qua|xuat sac|tuyet|me qua)\b/, label: "Vỗ tay", query: "applause" },
  { words: /\b(cuoi|haha+|vui|hai|lol|mac cuoi)\b/, label: "Cười", query: "laughing reaction" },
  { words: /\b(buon|khoc|cam dong|roi nuoc mat)\b/, label: "Xúc động", query: "crying reaction" },
  { words: /\b(bat ngo|soc|wow|troi oi|khong the tin)\b/, label: "Bất ngờ", query: "surprised reaction" },
  { words: /\b(so qua|kinh di|giat minh|run qua)\b/, label: "Giật mình", query: "scared reaction" },
  { words: /\b(yeu|de thuong|cute|cam on)\b/, label: "Thả tim", query: "heart reaction" },
];

export function suggestCommentGif(draft: string) {
  const text = draft.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
  if (!/[a-z]{2}/.test(text)) return null;
  // Only a built-in tag can become an external search query, never the draft.
  return reactions.find(({ words }) => words.test(text)) ?? { label: "Biểu cảm", query: "reaction" };
}
